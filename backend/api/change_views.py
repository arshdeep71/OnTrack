"""Manager decisions for project change requests."""

from datetime import datetime, timezone

from bson import ObjectId
from bson.errors import InvalidId
from rest_framework.response import Response
from rest_framework.views import APIView

from .domain_views import MANAGER_ROLES, log_activity, org_filter
from .mongo import database, document_to_json


class ChangeRequestDecisionView(APIView):
    def post(self, request, record_id):
        if request.user.role not in MANAGER_ROLES:
            return Response({'detail': 'Only Admins and Project Managers can decide change requests.'}, status=403)
        decision = request.data.get('decision')
        note = request.data.get('note', '')
        if decision not in {'approve', 'reject'}:
            return Response({'detail': 'Choose approve or reject.'}, status=400)
        if not isinstance(note, str) or len(note) > 1000:
            return Response({'detail': 'Review note must be 1000 characters or fewer.'}, status=400)
        try:
            object_id = ObjectId(record_id)
        except (InvalidId, TypeError):
            return Response({'detail': 'Change request not found.'}, status=404)
        db = database()
        change_request = db.change_requests.find_one({
            '_id': object_id, **org_filter(request), 'archived': {'$ne': True},
        })
        if not change_request:
            return Response({'detail': 'Change request not found.'}, status=404)
        if change_request.get('status', 'Pending') != 'Pending':
            return Response({'detail': 'This change request has already been decided.'}, status=409)
        status = 'Approved' if decision == 'approve' else 'Rejected'
        now = datetime.now(timezone.utc).isoformat()
        db.change_requests.update_one({'_id': object_id}, {'$set': {
            'status': status,
            'review_note': note.strip(),
            'reviewed_by': request.user.username,
            'reviewed_by_id': request.user.id,
            'reviewed_at': now,
            'updated_at': now,
        }})
        log_activity(request, status.lower(), 'change_requests', object_id, f"{status} change request {change_request.get('title')}")
        recipient = change_request.get('created_by')
        if recipient:
            notification = {
                'organization_id': request.user.organization_id,
                'user_id': recipient,
                'title': f'Change request {status.lower()}',
                'message': f"{change_request.get('title')} was {status.lower()}.",
                'type': 'change_request',
                'project_id': change_request.get('project_id'),
                'read': False,
                'created_at': now,
            }
            db.notifications.insert_one(notification)
            from .realtime import publish_notification
            publish_notification(recipient, notification)
        return Response(document_to_json(db.change_requests.find_one({'_id': object_id})))
