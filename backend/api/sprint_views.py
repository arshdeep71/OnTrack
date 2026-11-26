"""Sprint planning endpoints backed by MongoDB."""

from datetime import datetime, timezone

from bson import ObjectId
from bson.errors import InvalidId
from rest_framework.response import Response
from rest_framework.views import APIView

from .domain_views import can_write, log_activity, org_filter, public_document
from .mongo import database


class ProjectSprintsView(APIView):
    def get_project(self, request, project_id):
        try:
            project_object_id = ObjectId(project_id)
        except (InvalidId, TypeError):
            return None
        return database().projects.find_one({'_id': project_object_id, **org_filter(request), 'archived': {'$ne': True}})

    def get(self, request, project_id):
        project = self.get_project(request, project_id)
        if not project:
            return Response({'detail': 'Project not found.'}, status=404)
        rows = database().sprints.find({
            **org_filter(request), 'project_id': str(project['_id']), 'archived': {'$ne': True},
        }).sort('created_at', -1)
        return Response([public_document(row) for row in rows])

    def post(self, request, project_id):
        if not can_write(request.user, 'projects'):
            return Response({'detail': 'Only project managers can create a sprint.'}, status=403)
        project = self.get_project(request, project_id)
        if not project:
            return Response({'detail': 'Project not found.'}, status=404)
        name = str(request.data.get('name', '')).strip()
        goal = str(request.data.get('goal', '')).strip()
        start_date = str(request.data.get('start_date', '')).strip()
        end_date = str(request.data.get('end_date', '')).strip()
        task_ids = request.data.get('task_ids', [])
        if not name or len(name) > 160:
            return Response({'detail': 'Enter a sprint name of 1–160 characters.'}, status=400)
        if not isinstance(task_ids, list) or len(task_ids) > 500:
            return Response({'detail': 'task_ids must be a list of up to 500 task ids.'}, status=400)
        if start_date and end_date and start_date > end_date:
            return Response({'detail': 'The sprint end date must be on or after its start date.'}, status=400)
        db = database()
        valid_tasks = list(db.tasks.find({
            **org_filter(request), 'project_id': str(project['_id']), '_id': {'$in': [ObjectId(value) for value in task_ids if ObjectId.is_valid(str(value))]}, 'archived': {'$ne': True},
        })) if task_ids else []
        if len(valid_tasks) != len(set(task_ids)):
            return Response({'detail': 'Every selected task must belong to this project.'}, status=400)
        now = datetime.now(timezone.utc).isoformat()
        sprint = {
            'organization_id': request.user.organization_id,
            'project_id': str(project['_id']),
            'name': name,
            'goal': goal,
            'start_date': start_date,
            'end_date': end_date,
            'status': 'Planning',
            'created_by': request.user.id,
            'created_at': now,
            'updated_at': now,
        }
        sprint_id = db.sprints.insert_one(sprint).inserted_id
        for task in valid_tasks:
            db.tasks.update_one({'_id': task['_id']}, {'$set': {'sprint_id': str(sprint_id), 'updated_at': now}})
        log_activity(request, 'created', 'sprints', sprint_id, f'Created sprint {name}')
        return Response(public_document(db.sprints.find_one({'_id': sprint_id})), status=201)


class SprintActionView(APIView):
    action = None

    def post(self, request, sprint_id):
        if not can_write(request.user, 'projects'):
            return Response({'detail': 'Only project managers can change sprint status.'}, status=403)
        try:
            object_id = ObjectId(sprint_id)
        except (InvalidId, TypeError):
            return Response({'detail': 'Sprint not found.'}, status=404)
        db = database()
        query = {'_id': object_id, **org_filter(request), 'archived': {'$ne': True}}
        sprint = db.sprints.find_one(query)
        if not sprint:
            return Response({'detail': 'Sprint not found.'}, status=404)
        now = datetime.now(timezone.utc).isoformat()
        if self.action == 'start':
            active = db.sprints.find_one({
                **org_filter(request), 'project_id': sprint['project_id'], 'status': 'Active',
                '_id': {'$ne': object_id}, 'archived': {'$ne': True},
            })
            if active:
                return Response({'detail': 'Complete the active sprint before starting another.'}, status=409)
            if sprint.get('status') != 'Planning':
                return Response({'detail': 'Only a planned sprint can be started.'}, status=409)
            db.sprints.update_one({'_id': object_id}, {'$set': {'status': 'Active', 'started_at': now, 'updated_at': now}})
            action_label = 'started'
        elif self.action == 'complete':
            if sprint.get('status') != 'Active':
                return Response({'detail': 'Only an active sprint can be completed.'}, status=409)
            db.sprints.update_one({'_id': object_id}, {'$set': {'status': 'Completed', 'completed_at': now, 'updated_at': now}})
            db.tasks.update_many({
                **org_filter(request), 'sprint_id': str(object_id), 'status': {'$ne': 'Done'}, 'archived': {'$ne': True},
            }, {'$set': {'sprint_id': '', 'status': 'Backlog', 'updated_at': now}})
            action_label = 'completed'
        else:
            return Response({'detail': 'Unsupported sprint action.'}, status=404)
        log_activity(request, action_label, 'sprints', object_id, f"{action_label.title()} sprint {sprint.get('name')}")
        return Response(public_document(db.sprints.find_one({'_id': object_id})))
