"""Project-level actions that operate on related MongoDB records."""

import copy
import re
from datetime import datetime, timezone

from bson import ObjectId
from bson.errors import InvalidId
from rest_framework.response import Response
from rest_framework.views import APIView

from .domain_views import can_write, log_activity, org_filter, public_document
from .mongo import database


def available_project_key(db, organization_id, requested_key, source_key):
    if requested_key:
        candidate = requested_key.strip().upper()
        if not re.fullmatch(r'[A-Z][A-Z0-9_-]{1,15}', candidate):
            return None, 'Project keys must start with a letter and contain 2–16 letters, numbers, hyphens, or underscores.'
        if db.projects.find_one({'organization_id': organization_id, 'key': candidate}):
            return None, 'That project key is already in use in this workspace.'
        return candidate, None

    stem = re.sub(r'[^A-Z0-9_-]', '', str(source_key or 'OT').upper())[:10] or 'OT'
    suffix = '-COPY'
    candidate = f'{stem[:16-len(suffix)]}{suffix}'
    version = 2
    while db.projects.find_one({'organization_id': organization_id, 'key': candidate}):
        marker = f'-C{version}'
        candidate = f'{stem[:16-len(marker)]}{marker}'
        version += 1
    return candidate, None


class ProjectCloneView(APIView):
    """Copy a project plan, including tasks, milestones, and planned budgets."""

    def post(self, request, project_id):
        if not can_write(request.user, 'projects'):
            return Response({'detail': 'Only project managers can clone projects.'}, status=403)
        if not isinstance(request.data, dict):
            return Response({'detail': 'Send a JSON object.'}, status=400)
        unknown = set(request.data) - {'name', 'key'}
        if unknown:
            return Response({'detail': f'Unknown fields: {", ".join(sorted(unknown))}.'}, status=400)
        try:
            source_id = ObjectId(project_id)
        except (InvalidId, TypeError):
            return Response({'detail': 'Project not found.'}, status=404)

        db = database()
        source = db.projects.find_one({
            '_id': source_id, **org_filter(request), 'archived': {'$ne': True},
        })
        if not source:
            return Response({'detail': 'Project not found.'}, status=404)

        name = request.data.get('name', f"{source.get('name', 'Project')} copy")
        if not isinstance(name, str) or not name.strip() or len(name.strip()) > 160:
            return Response({'detail': 'Project name must be between 1 and 160 characters.'}, status=400)
        requested_key = request.data.get('key')
        if requested_key is not None and not isinstance(requested_key, str):
            return Response({'detail': 'Project key must be text.'}, status=400)
        key, error = available_project_key(db, request.user.organization_id, requested_key, source.get('key'))
        if error:
            return Response({'detail': error}, status=400)

        now = datetime.now(timezone.utc).isoformat()
        cloned_project_id = ObjectId()
        project = copy.deepcopy(source)
        project.pop('_id', None)
        project.update({
            '_id': cloned_project_id,
            'name': name.strip(),
            'key': key,
            'status': 'On track',
            'progress': 0,
            'archived': False,
            'archived_at': None,
            'organization_id': request.user.organization_id,
            'created_by': request.user.id,
            'created_at': now,
            'updated_at': now,
            'cloned_from': str(source_id),
        })

        source_tasks = list(db.tasks.find({
            **org_filter(request), 'project_id': str(source_id), 'archived': {'$ne': True},
        }).sort('created_at', 1))
        source_milestones = list(db.milestones.find({
            **org_filter(request), 'project_id': str(source_id), 'archived': {'$ne': True},
        }).sort('created_at', 1))
        source_budgets = list(db.budgets.find({
            **org_filter(request), 'project_id': str(source_id), 'archived': {'$ne': True},
        }).sort('created_at', 1))

        task_ids = {str(row['_id']): ObjectId() for row in source_tasks}
        milestone_ids = {str(row['_id']): ObjectId() for row in source_milestones}
        tasks = []
        for index, source_task in enumerate(source_tasks, start=1):
            task = copy.deepcopy(source_task)
            task.pop('_id', None)
            task.update({
                '_id': task_ids[str(source_task['_id'])],
                'key': f'{key}-{index:03d}',
                'project_id': str(cloned_project_id),
                'project': name.strip(),
                'status': 'Backlog',
                'completed': False,
                'progress': 0,
                'actual_hours': 0,
                'sprint_id': '',
                'created_by': request.user.id,
                'created_at': now,
                'updated_at': now,
                'organization_id': request.user.organization_id,
            })
            task['parent_id'] = str(task_ids.get(str(source_task.get('parent_id')), ''))
            task['milestone_id'] = str(milestone_ids.get(str(source_task.get('milestone_id')), ''))
            task['dependencies'] = [
                str(task_ids[str(dependency)]) for dependency in source_task.get('dependencies', [])
                if str(dependency) in task_ids
            ]
            tasks.append(task)

        milestones = []
        for source_milestone in source_milestones:
            milestone = copy.deepcopy(source_milestone)
            milestone.pop('_id', None)
            milestone.update({
                '_id': milestone_ids[str(source_milestone['_id'])],
                'project_id': str(cloned_project_id),
                'status': 'Not started',
                'progress': 0,
                'completed_at': None,
                'created_by': request.user.id,
                'created_at': now,
                'updated_at': now,
                'organization_id': request.user.organization_id,
            })
            milestones.append(milestone)

        budgets = []
        for source_budget in source_budgets:
            budget = copy.deepcopy(source_budget)
            budget.pop('_id', None)
            budget.update({
                '_id': ObjectId(),
                'project_id': str(cloned_project_id),
                'created_by': request.user.id,
                'created_at': now,
                'updated_at': now,
                'organization_id': request.user.organization_id,
            })
            budgets.append(budget)

        db.projects.insert_one(project)
        try:
            if tasks:
                db.tasks.insert_many(tasks)
            if milestones:
                db.milestones.insert_many(milestones)
            if budgets:
                db.budgets.insert_many(budgets)
        except Exception:
            db.tasks.delete_many({'project_id': str(cloned_project_id), **org_filter(request)})
            db.milestones.delete_many({'project_id': str(cloned_project_id), **org_filter(request)})
            db.budgets.delete_many({'project_id': str(cloned_project_id), **org_filter(request)})
            db.projects.delete_one({'_id': cloned_project_id, **org_filter(request)})
            raise

        log_activity(
            request, 'cloned', 'projects', cloned_project_id,
            f"Cloned {source.get('key')} into {key} with {len(tasks)} tasks, {len(milestones)} milestones, and {len(budgets)} budgets",
        )
        return Response({
            'project': public_document(project),
            'copied': {'tasks': len(tasks), 'milestones': len(milestones), 'budgets': len(budgets)},
        }, status=201)
