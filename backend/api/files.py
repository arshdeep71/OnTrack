from datetime import datetime, timezone

from bson import ObjectId
from bson.errors import InvalidId
from django.http import HttpResponse
from gridfs import GridFSBucket
from rest_framework.response import Response
from rest_framework.views import APIView

from .domain_views import can_write, log_activity, org_filter, public_document, visible_project_ids
from .mongo import database


class DocumentsView(APIView):
    def get(self, request):
        rows = database().documents.find({**org_filter(request), 'project_id': {'$in': visible_project_ids(request)}}).sort('created_at', -1)
        return Response([public_document(row) for row in rows])

    def post(self, request):
        if not can_write(request.user, 'documents'):
            return Response({'detail': 'Your role cannot upload documents.'}, status=403)
        uploaded_file = request.FILES.get('file')
        project_id = request.data.get('project_id', '')
        if not uploaded_file or not project_id:
            return Response({'detail': 'Send a file and project_id using multipart form data.'}, status=400)
        if project_id not in visible_project_ids(request):
            return Response({'detail': 'Choose a project available in your portal.'}, status=400)
        db = database()
        file_id = GridFSBucket(db).upload_from_stream(
            uploaded_file.name, uploaded_file,
            metadata={'organization_id': request.user.organization_id, 'content_type': uploaded_file.content_type or 'application/octet-stream'},
        )
        metadata = {
            'name': uploaded_file.name, 'project_id': project_id,
            'content_type': uploaded_file.content_type or 'application/octet-stream',
            'size': uploaded_file.size, 'file_id': str(file_id),
            'organization_id': request.user.organization_id, 'uploaded_by': request.user.id,
            'created_at': datetime.now(timezone.utc).isoformat(),
        }
        document_id = db.documents.insert_one(metadata).inserted_id
        log_activity(request, 'uploaded', 'documents', document_id, f'Uploaded {uploaded_file.name}')
        return Response(public_document(db.documents.find_one({'_id': document_id})), status=201)


class DocumentDetailView(APIView):
    def get_document(self, request, record_id):
        try:
            document_id = ObjectId(record_id)
        except InvalidId:
            return None
        return database().documents.find_one({'_id': document_id, **org_filter(request), 'project_id': {'$in': visible_project_ids(request)}})

    def get(self, request, record_id):
        document = self.get_document(request, record_id)
        return Response(public_document(document)) if document else Response({'detail': 'Document not found.'}, status=404)

    def delete(self, request, record_id):
        if not can_write(request.user, 'documents'):
            return Response({'detail': 'Your role cannot delete documents.'}, status=403)
        document = self.get_document(request, record_id)
        if not document:
            return Response({'detail': 'Document not found.'}, status=404)
        db = database()
        GridFSBucket(db).delete(ObjectId(document['file_id']))
        db.documents.delete_one({'_id': document['_id']})
        log_activity(request, 'deleted', 'documents', record_id, f"Deleted {document['name']}")
        return Response(status=204)


class DocumentDownloadView(DocumentDetailView):
    def get(self, request, record_id):
        document = self.get_document(request, record_id)
        if not document:
            return Response({'detail': 'Document not found.'}, status=404)
        stream = GridFSBucket(database()).open_download_stream(ObjectId(document['file_id']))
        response = HttpResponse(stream.read(), content_type=document['content_type'])
        response['Content-Disposition'] = f'attachment; filename="{document["name"]}"'
        return response
