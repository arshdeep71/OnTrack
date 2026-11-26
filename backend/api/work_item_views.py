"""Task discussion and revision history endpoints."""

import re
from datetime import datetime, timezone

from bson import ObjectId
from bson.errors import InvalidId
from rest_framework.response import Response
from rest_framework.views import APIView

from .domain_views import can_write, log_activity, org_filter, public_document, visible_query
from .mongo import database


def task_for_user(request, task_id):
    try:
        task_object_id = ObjectId(task_id)
    except (InvalidId, TypeError):
        return None
    return database().tasks.find_one({'_id': task_object_id, **visible_query(request, 'tasks')})


class TaskCommentsView(APIView):
    """List comments or add a comment/reply to a task."""

    def get(self, request, task_id):
        if request.user.role == 'Client':
            return Response({'detail': 'Client portals do not expose internal task comments.'}, status=403)
        task = task_for_user(request, task_id)
        if not task:
            return Response({'detail': 'Task not found.'}, status=404)
        comments = database().task_comments.find({
            'organization_id': request.user.organization_id,
            'task_id': str(task['_id']),
        }).sort('created_at', 1)
        return Response([public_document(item) for item in comments])

    def post(self, request, task_id):
        task = task_for_user(request, task_id)
        if not task:
            return Response({'detail': 'Task not found.'}, status=404)
        if not can_write(request.user, 'tasks'):
            return Response({'detail': 'Your role cannot comment on tasks.'}, status=403)
        body = request.data.get('body')
        if not isinstance(body, str) or not body.strip() or len(body) > 5000:
            return Response({'detail': 'Enter a comment of 1–5000 characters.'}, status=400)
        parent_id = request.data.get('parent_id')
        if parent_id:
            try:
                parent = database().task_comments.find_one({
                    '_id': ObjectId(parent_id),
                    'organization_id': request.user.organization_id,
                    'task_id': str(task['_id']),
                })
            except (InvalidId, TypeError):
                parent = None
            if not parent:
                return Response({'detail': 'Reply target not found on this task.'}, status=400)
        now = datetime.now(timezone.utc).isoformat()
        record = {
            'organization_id': request.user.organization_id,
            'task_id': str(task['_id']),
            'parent_id': str(parent_id) if parent_id else None,
            'body': body.strip(),
            'author_id': request.user.id,
            'author': request.user.username,
            'created_at': now,
            'updated_at': now,
        }
        collection = database().task_comments
        inserted_id = collection.insert_one(record).inserted_id
        saved = collection.find_one({'_id': inserted_id})
        comment = public_document(saved)
        log_activity(request, 'commented', 'tasks', task['_id'], f"Commented on {task.get('key') or task.get('title')}")

        mentioned_names = {name.lower() for name in re.findall(r'@([\w.-]{1,64})', body)}
        if mentioned_names:
            recipients = database().users.find({
                'organization_id': request.user.organization_id,
                'is_active': True,
                'username': {'$in': list(mentioned_names)},
            })
            for recipient in recipients:
                if str(recipient['_id']) == request.user.id:
                    continue
                notification = {
                    'organization_id': request.user.organization_id,
                    'user_id': str(recipient['_id']),
                    'title': 'You were mentioned',
                    'message': f"{request.user.username} mentioned you on {task.get('key') or task.get('title')}.",
                    'type': 'mention',
                    'project_id': task.get('project_id'),
                    'link': f"/home?task={task['_id']}",
                    'read': False,
                    'created_at': now,
                }
                database().notifications.insert_one(notification)
                from .realtime import publish_notification
                publish_notification(notification['user_id'], notification)
        return Response(comment, status=201)


class TaskHistoryView(APIView):
    def get(self, request, task_id):
        if request.user.role == 'Client':
            return Response({'detail': 'Client portals do not expose internal task history.'}, status=403)
        task = task_for_user(request, task_id)
        if not task:
            return Response({'detail': 'Task not found.'}, status=404)
        history = database().task_history.find({
            'organization_id': request.user.organization_id,
            'task_id': str(task['_id']),
        }).sort('created_at', -1).limit(100)
        return Response([public_document(item) for item in history])
