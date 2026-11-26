"""MongoDB CRUD and calculations for the OnTrack project modules."""

import csv
import io
from datetime import date, datetime, timedelta, timezone

from bson import ObjectId
from bson.errors import InvalidId
from django.http import HttpResponse
from rest_framework.response import Response
from rest_framework.views import APIView

from .auth_views import PROFILES, ROLES
from .mongo import database, document_to_json
from .schemas import MANAGER_ONLY, MANAGER_ROLES, READ_ONLY_ROLES, SCHEMAS

SYSTEM_FIELDS = {'organization_id', 'created_at', 'updated_at', 'created_by'}


def org_filter(request):
    return {'organization_id': request.user.organization_id}


def active_org_filter(request):
    return {**org_filter(request), 'archived': {'$ne': True}}


def visible_query(request, resource):
    """Limit list and detail reads to the signed-in user's project/team scope."""
    query = org_filter(request)
    role = request.user.role
    profile = (database().organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}).get('profile') if ObjectId.is_valid(request.user.organization_id) else None
    db = database()
    if role in {'Teacher', 'Team Lead', 'Student'} and profile == 'Education':
        condition = {'teacher_id': request.user.id, 'guide_id': request.user.id} if role == 'Teacher' else {'team_lead_id': request.user.id} if role == 'Team Lead' else {'member_ids': request.user.id}
        keys = list(condition)
        team_match = [{key: request.user.id} for key in keys]
        if role == 'Teacher':
            taught_section_ids = [str(section['_id']) for section in db.sections.find({'organization_id': request.user.organization_id, 'teacher_id': request.user.id}, {'_id': 1})]
            if taught_section_ids:
                team_match.append({'section_id': {'$in': taught_section_ids}})
        team_docs = list(db.teams.find({'organization_id': request.user.organization_id, '$or': team_match}))
        team_ids = [str(team['_id']) for team in team_docs]
        project_docs = list(db.projects.find({'organization_id': request.user.organization_id, 'team_id': {'$in': team_ids}})) if team_ids else []
        project_ids = [str(project['_id']) for project in project_docs]
        if resource == 'teams':
            query['_id'] = {'$in': [ObjectId(value) for value in team_ids]}
        elif resource == 'projects':
            query['_id'] = {'$in': [ObjectId(value) for value in project_ids]}
        elif resource == 'tasks':
            scopes = [{'team_id': {'$in': team_ids}}, {'project_id': {'$in': project_ids}}]
            if role == 'Student':
                scopes.append({'assignee_id': request.user.id})
            query['$or'] = scopes
        elif resource == 'evaluations' and role == 'Student':
            query['student_id'] = request.user.id
            query['published'] = True
        elif resource == 'peer_reviews' and role == 'Student':
            query['$or'] = [{'reviewer_id': request.user.id}, {'reviewee_id': request.user.id}]
        elif resource == 'meeting_notes':
            query['team_id'] = {'$in': team_ids}
        elif 'project_id' in SCHEMAS.get(resource, {}).get('fields', {}):
            query['project_id'] = {'$in': project_ids}
        elif resource == 'milestones':
            query['project_id'] = {'$in': project_ids}
        else:
            query['_id'] = {'$in': []}
    elif role == 'Client':
        project_ids = request.user.project_ids
        if resource in {'budgets', 'expenses', 'time_logs'}:
            query['_id'] = {'$in': []}
        elif resource == 'projects':
            try:
                query['_id'] = {'$in': [ObjectId(value) for value in project_ids]}
            except (InvalidId, TypeError):
                query['_id'] = {'$in': []}
        elif resource == 'tasks' or 'project_id' in SCHEMAS.get(resource, {}).get('fields', {}):
            query['project_id'] = {'$in': project_ids}
        else:
            query['_id'] = {'$in': []}
    elif role in {'Department Head', 'HOD'}:
        if not request.user.department_id:
            query['_id'] = {'$in': []}
        elif resource == 'departments':
            try:
                query['_id'] = ObjectId(request.user.department_id)
            except (InvalidId, TypeError):
                query['_id'] = {'$in': []}
        elif resource in {'batches', 'sections', 'teams', 'projects'}:
            query['department_id'] = request.user.department_id
        elif resource == 'tasks' or 'project_id' in SCHEMAS.get(resource, {}).get('fields', {}):
            project_ids = [str(row['_id']) for row in db.projects.find({**org_filter(request), 'department_id': request.user.department_id}, {'_id': 1})]
            query['project_id'] = {'$in': project_ids}
        else:
            query['_id'] = {'$in': []}
    elif role == 'Team Member':
        if resource == 'tasks':
            query['assignee_id'] = request.user.id
        elif resource == 'teams':
            query['member_ids'] = request.user.id
        elif resource == 'projects':
            query['member_ids'] = request.user.id
        elif 'project_id' in SCHEMAS.get(resource, {}).get('fields', {}):
            query['project_id'] = {'$in': request.user.project_ids}
    return query


def visible_project_ids(request):
    return [str(row['_id']) for row in database().projects.find(visible_query(request, 'projects'), {'_id': 1})]


def public_document(document):
    if document is None:
        return None
    return document_to_json(document)


def workspace_for(request):
    if not hasattr(request, '_ontrack_workspace'):
        request._ontrack_workspace = database().organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}
    return request._ontrack_workspace


def portal_document(request, resource, document):
    item = public_document(document)
    workspace = workspace_for(request)
    if item and resource == 'projects' and (workspace.get('profile') == 'Education' or workspace.get('modules', {}).get('budget', True) is False):
        item.pop('budget', None)
        item.pop('currency', None)
    if item and request.user.role == 'Client' and resource == 'projects':
        item.pop('budget', None)
        item.pop('currency', None)
    if item and resource == 'peer_reviews' and item.get('anonymous') and request.user.role not in MANAGER_ROLES | {'Admin', 'Teacher'}:
        item.pop('reviewer_id', None)
    return item


def log_activity(request, action, resource, resource_id, summary):
    database().activity_logs.insert_one({
        'organization_id': request.user.organization_id,
        'user_id': request.user.id,
        'username': request.user.username,
        'action': action,
        'resource': resource,
        'resource_id': str(resource_id),
        'summary': summary,
        'created_at': datetime.now(timezone.utc).isoformat(),
    })


def log_task_history(request, task_id, action, changes):
    database().task_history.insert_one({
        'organization_id': request.user.organization_id,
        'task_id': str(task_id),
        'action': action,
        'changes': changes,
        'user_id': request.user.id,
        'username': request.user.username,
        'created_at': datetime.now(timezone.utc).isoformat(),
    })


def can_write(user, resource):
    if user.role in READ_ONLY_ROLES:
        return False
    try:
        workspace = database().organizations.find_one({'_id': ObjectId(user.organization_id)}) or {}
    except InvalidId:
        return False
    if resource in {'budgets', 'expenses'} and workspace.get('modules', {}).get('budget', True) is False:
        return False
    if resource == 'evaluations' and workspace.get('modules', {}).get('teacher_evaluation', True) is False:
        return False
    if resource == 'peer_reviews' and workspace.get('modules', {}).get('peer_review', True) is False:
        return False
    if workspace.get('profile') == 'Education':
        if resource in {'budgets', 'expenses'}:
            return False
        allowed = {
            'Teacher': {'projects', 'teams', 'milestones', 'tasks', 'risks', 'issues', 'documents', 'evaluations'},
            'Team Lead': {'tasks', 'milestones', 'time_logs', 'risks', 'issues', 'documents', 'meeting_notes'},
            'Student': {'tasks', 'time_logs', 'documents', 'peer_reviews'},
        }
        if user.role in {'Admin', 'HOD'}:
            return True
        return resource in allowed.get(user.role, set())
    elif user.role == 'Department Head':
        if resource not in {'expenses', 'resources', 'risks', 'issues'}:
            return False
    elif user.role == 'Team Member':
        if resource not in {'tasks', 'time_logs', 'risks', 'issues', 'documents'}:
            return False
    if user.role not in MANAGER_ROLES | {'Team Member', 'Teacher', 'Team Lead', 'Student'}:
        permissions = workspace.get('role_permissions', {}).get(user.role, [])
        return '*' in permissions or resource in permissions
    if resource in MANAGER_ONLY and user.role not in MANAGER_ROLES:
        return False
    return True


def validate_payload(resource, payload, partial=False):
    schema = SCHEMAS[resource]
    if not isinstance(payload, dict):
        return None, 'Send a JSON object.'
    allowed = set(schema['fields']) | {'custom_fields', 'archived'}
    unknown = set(payload) - allowed - SYSTEM_FIELDS
    if unknown:
        return None, f"Unknown fields: {', '.join(sorted(unknown))}."
    values = {key: value for key, value in payload.items() if key in allowed}
    missing = [key for key in schema['required'] if key not in values and not partial]
    if missing:
        return None, f"Required fields: {', '.join(missing)}."
    for key, value in values.items():
        if key == 'custom_fields':
            if not isinstance(value, dict):
                return None, 'custom_fields must be an object.'
            continue
        rule = 'boolean' if key == 'archived' else schema['fields'][key]
        if isinstance(rule, tuple):
            kind, options = rule
        else:
            kind, options = rule, None
        valid = {
            'text': lambda x: isinstance(x, str) and len(x) <= 4000,
            'number': lambda x: isinstance(x, (int, float)) and not isinstance(x, bool) and x >= 0,
            'percent': lambda x: isinstance(x, (int, float)) and not isinstance(x, bool) and 0 <= x <= 100,
            'score': lambda x: isinstance(x, int) and not isinstance(x, bool) and 1 <= x <= 5,
            'boolean': lambda x: isinstance(x, bool),
            'list': lambda x: isinstance(x, list),
            'color': lambda x: isinstance(x, str) and len(x) == 7 and x.startswith('#'),
            'choice': lambda x: x in options,
        }[kind](value)
        if not valid:
            return None, f'Invalid value for {key}.'
    return values, None


class ResourceListView(APIView):
    """GET and POST for each Mongo resource; routes pass resource='projects'."""
    resource = None

    def get(self, request):
        collection = database()[self.resource]
        query = visible_query(request, self.resource)
        workspace = database().organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}
        if self.resource in {'budgets', 'expenses'} and (workspace.get('profile') == 'Education' or workspace.get('modules', {}).get('budget', True) is False):
            return Response([])
        if request.user.role == 'Client' and self.resource in {'budgets', 'expenses', 'time_logs'}:
            return Response([])
        if ((self.resource == 'evaluations' and workspace.get('modules', {}).get('teacher_evaluation', True) is False)
                or (self.resource == 'peer_reviews' and workspace.get('modules', {}).get('peer_review', True) is False)):
            return Response([])
        if request.query_params.get('include_archived') != 'true':
            query['archived'] = {'$ne': True}
        if self.resource == 'tasks' and request.query_params.get('my') == 'true':
            query['assignee_id'] = request.user.id
        for key in ('project_id', 'status', 'completed', 'user_id'):
            value = request.query_params.get(key)
            if value is not None:
                query[key] = value.lower() == 'true' if key == 'completed' else value
        if self.resource == 'notifications':
            query['user_id'] = request.user.id
        if self.resource == 'time_logs' and request.user.role not in MANAGER_ROLES:
            query['user_id'] = request.user.id
        try:
            limit = min(max(int(request.query_params.get('limit', 100)), 1), 500)
        except ValueError:
            limit = 100
        rows = collection.find(query).sort('created_at', -1).limit(limit)
        return Response([portal_document(request, self.resource, row) for row in rows])

    def post(self, request):
        if request.user.role in {'Student', 'Team Member'} and self.resource == 'tasks':
            return Response({'detail': 'Use your assigned task list to update work; only a team lead or manager can create tasks.'}, status=403)
        if request.user.role == 'Client' and self.resource in {'projects', 'tasks', 'teams', 'milestones'}:
            return Response({'detail': 'Clients have read-only project access.'}, status=403)
        if not can_write(request.user, self.resource):
            return Response({'detail': 'Your role cannot create this record.'}, status=403)
        values, error = validate_payload(self.resource, request.data)
        if error:
            return Response({'detail': error}, status=400)
        if self.resource == 'projects' and ('budget' in values or 'currency' in values):
            workspace = database().organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}
            if workspace.get('profile') == 'Education' or workspace.get('modules', {}).get('budget', True) is False:
                return Response({'detail': 'Budget fields are disabled for this workspace.'}, status=400)
        if 'project_id' in values:
            try:
                project_id = ObjectId(values['project_id'])
            except (InvalidId, TypeError):
                project_id = None
            project = database().projects.find_one({'_id': project_id, **visible_query(request, 'projects'), 'archived': {'$ne': True}}) if project_id else None
            if not project:
                return Response({'detail': 'Choose a project in this workspace.'}, status=400)
        else:
            project = None
        db = database()
        if self.resource == 'teams' and (db.organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}).get('profile') == 'Education':
            member_ids = values.get('member_ids', [])
            if len(member_ids) < 4 or len(member_ids) > 5 or len(set(member_ids)) != len(member_ids):
                return Response({'detail': 'An education team must contain 4 or 5 unique members.'}, status=400)
            section_id = values.get('section_id', '')
            try:
                section = db.sections.find_one({'_id': ObjectId(section_id), **org_filter(request)}) if section_id else None
            except (InvalidId, TypeError):
                section = None
            if not section:
                return Response({'detail': 'Choose a valid section before forming this team.'}, status=400)
            values.setdefault('department_id', section.get('department_id', ''))
            values.setdefault('batch_id', section.get('batch_id', ''))
            for member_id in member_ids:
                try:
                    member = db.users.find_one({'_id': ObjectId(member_id), **org_filter(request)})
                except (InvalidId, TypeError):
                    member = None
                if not member or member.get('role') not in {'Student', 'Team Lead'} or member.get('section_id') != section_id:
                    return Response({'detail': 'Team members must be students or the team lead in the selected section.'}, status=400)
                if db.teams.find_one({**org_filter(request), 'member_ids': member_id, 'archived': {'$ne': True}}):
                    return Response({'detail': 'A student can belong to only one active team.'}, status=409)
            lead_id = values.get('team_lead_id')
            if not lead_id or lead_id not in member_ids:
                return Response({'detail': 'Choose a team lead from this team.'}, status=400)
            try:
                lead = db.users.find_one({'_id': ObjectId(lead_id), **org_filter(request), 'role': 'Team Lead'})
            except (InvalidId, TypeError):
                lead = None
            if not lead:
                return Response({'detail': 'The selected team lead must have the Team Lead role.'}, status=400)
            guide_id = values.get('guide_id') or values.get('teacher_id') or request.user.id
            try:
                guide = db.users.find_one({'_id': ObjectId(guide_id), **org_filter(request), 'role': 'Teacher'})
            except (InvalidId, TypeError):
                guide = None
            if not guide:
                return Response({'detail': 'Assign a teacher as the team guide.'}, status=400)
            if request.user.role == 'Teacher' and section.get('teacher_id') != request.user.id:
                return Response({'detail': 'Teachers can form teams only in sections assigned to them.'}, status=403)
            values.update({'teacher_id': section.get('teacher_id') or guide_id, 'guide_id': guide_id})
            if request.user.role == 'Teacher':
                values['teacher_id'] = request.user.id
        if self.resource == 'projects' and (db.organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}).get('profile') == 'Education':
            team_id = values.get('team_id')
            if not team_id:
                return Response({'detail': 'Each education project must belong to one team.'}, status=400)
            try:
                team = db.teams.find_one({'_id': ObjectId(team_id), **visible_query(request, 'teams'), 'archived': {'$ne': True}})
            except (InvalidId, TypeError):
                team = None
            if not team:
                return Response({'detail': 'Choose a team you are allowed to manage.'}, status=400)
            if db.projects.find_one({'organization_id': request.user.organization_id, 'team_id': team_id, 'archived': {'$ne': True}}):
                return Response({'detail': 'This team already has its one project.'}, status=409)
            if len(team.get('member_ids', [])) < 4 or len(team.get('member_ids', [])) > 5:
                return Response({'detail': 'The team needs 4 or 5 members before it can receive a project.'}, status=400)
            values.update({key: team.get(key, '') for key in ('department_id', 'batch_id', 'section_id') if not values.get(key)})
        if self.resource in {'batches', 'sections', 'teams'}:
            parent_fields = {'batches': ('department_id', 'departments'), 'sections': ('batch_id', 'batches'), 'teams': ('section_id', 'sections')}
            if self.resource in parent_fields:
                parent_field, parent_resource = parent_fields[self.resource]
                parent_id = values.get(parent_field)
                if parent_id:
                    try:
                        parent = db[parent_resource].find_one({'_id': ObjectId(parent_id), **org_filter(request), 'archived': {'$ne': True}})
                    except (InvalidId, TypeError):
                        parent = None
                    if not parent:
                        return Response({'detail': f'Choose a valid {parent_field.replace("_id", "")} in this workspace.'}, status=400)
                    if self.resource == 'batches' and request.user.role == 'HOD' and parent_id != request.user.department_id:
                        return Response({'detail': 'HODs can create batches only in their assigned department.'}, status=403)
                    if self.resource == 'sections':
                        values.setdefault('department_id', parent.get('department_id', ''))
                        if request.user.role == 'HOD' and parent.get('department_id') != request.user.department_id:
                            return Response({'detail': 'HODs can create sections only in their assigned department.'}, status=403)
                        teacher_id = values.get('teacher_id')
                        if teacher_id:
                            try:
                                teacher = db.users.find_one({'_id': ObjectId(teacher_id), **org_filter(request), 'role': 'Teacher'})
                            except (InvalidId, TypeError):
                                teacher = None
                            if not teacher:
                                return Response({'detail': 'Choose a teacher account in this university.'}, status=400)
                            if request.user.role == 'HOD' and teacher.get('department_id') not in {'', request.user.department_id}:
                                return Response({'detail': 'Choose a teacher assigned to your department.'}, status=400)
        if self.resource == 'departments' and values.get('head_id'):
            try:
                head = db.users.find_one({'_id': ObjectId(values['head_id']), **org_filter(request), 'role': 'HOD'})
            except (InvalidId, TypeError):
                head = None
            if not head:
                return Response({'detail': 'Choose an HOD account in this university as the department head.'}, status=400)
        if self.resource == 'tasks' and project:
            team_id = project.get('team_id')
            if team_id:
                values.setdefault('team_id', team_id)
                if values.get('team_id') != team_id:
                    return Response({'detail': 'A task must stay inside its project team.'}, status=400)
                assignee_id = values.get('assignee_id')
                team = db.teams.find_one({'_id': ObjectId(team_id), 'organization_id': request.user.organization_id})
                if assignee_id and team and assignee_id not in team.get('member_ids', []) and assignee_id != team.get('team_lead_id'):
                    return Response({'detail': 'Assign the task to a member of this project team.'}, status=400)
            elif values.get('assignee_id') and values['assignee_id'] not in project.get('member_ids', []):
                return Response({'detail': 'Add the assignee to this project before assigning work.'}, status=400)
        if self.resource in {'evaluations', 'peer_reviews'}:
            if self.resource == 'evaluations':
                values.setdefault('teacher_id', request.user.id)
            else:
                values['reviewer_id'] = request.user.id
            team_id = values.get('team_id') or (project or {}).get('team_id')
            if team_id:
                try:
                    team = db.teams.find_one({'_id': ObjectId(team_id), 'organization_id': request.user.organization_id})
                except (InvalidId, TypeError):
                    team = None
                if not team:
                    return Response({'detail': 'Choose a team in this workspace.'}, status=400)
                values['team_id'] = team_id
                values.setdefault('project_id', str(db.projects.find_one({'team_id': team_id, 'organization_id': request.user.organization_id})['_id']))
                for member_field in ('student_id', 'reviewer_id', 'reviewee_id'):
                    member_id = values.get(member_field)
                    if member_id and member_id not in team.get('member_ids', []):
                        return Response({'detail': f'{member_field} must identify a student in this team.'}, status=400)
                if self.resource == 'peer_reviews' and values.get('reviewer_id') == values.get('reviewee_id'):
                    return Response({'detail': 'You cannot submit a peer review for yourself.'}, status=400)
        if self.resource == 'tasks':
            values.setdefault('project', project.get('name', ''))
            values.setdefault('status', 'Backlog')
            values.setdefault('priority', 'Medium')
            values.setdefault('completed', False)
        if self.resource == 'milestones':
            values.setdefault('status', 'Planned')
        if self.resource == 'time_logs':
            values['user_id'] = request.user.id
            values['username'] = request.user.username
            values['timesheet_status'] = 'draft'
        if self.resource == 'change_requests':
            if values.get('status', 'Pending') != 'Pending':
                return Response({'detail': 'New change requests must start as Pending.'}, status=400)
            values['status'] = 'Pending'
            values.setdefault('raised_by', request.user.username)
        now = datetime.now(timezone.utc).isoformat()
        values.update({
            'organization_id': request.user.organization_id,
            'created_by': request.user.id,
            'created_at': now,
            'updated_at': now,
        })
        if self.resource == 'notifications':
            values.setdefault('user_id', request.user.id)
            values.setdefault('read', False)
            try:
                target_user = database().users.find_one({'_id': ObjectId(values['user_id']), 'organization_id': request.user.organization_id})
            except (InvalidId, TypeError):
                target_user = None
            if not target_user:
                return Response({'detail': 'Notification recipient is not in this workspace.'}, status=400)
        collection = database()[self.resource]
        result = collection.insert_one(values)
        saved = collection.find_one({'_id': result.inserted_id})
        if self.resource == 'departments' and saved.get('head_id'):
            db.users.update_one({'_id': ObjectId(saved['head_id']), **org_filter(request)}, {'$set': {'department_id': str(saved['_id'])}})
        if self.resource == 'sections' and saved.get('teacher_id'):
            db.users.update_one({'_id': ObjectId(saved['teacher_id']), **org_filter(request)}, {'$set': {'department_id': saved.get('department_id', '')}})
        if self.resource == 'projects' and saved.get('client_id'):
            try:
                client_id = ObjectId(saved['client_id'])
            except (InvalidId, TypeError):
                client_id = None
            client = database().users.find_one({'_id': client_id, 'organization_id': request.user.organization_id, 'role': 'Client'}) if client_id else None
            if not client:
                collection.delete_one({'_id': result.inserted_id})
                return Response({'detail': 'Choose a Client account from this workspace.'}, status=400)
            if saved.get('client_read_only', True):
                database().users.update_one({'_id': client_id}, {'$addToSet': {'project_ids': str(result.inserted_id)}})
        if self.resource == 'projects':
            from .project_templates import seed_project_template
            seed_project_template(request, saved)
        result_document = public_document(saved)
        label = values.get('name') or values.get('title') or values.get('key') or self.resource
        log_activity(request, 'created', self.resource, result.inserted_id, f'Created {label}')
        if self.resource == 'tasks':
            log_task_history(request, result.inserted_id, 'created', [{'field': key, 'to': value} for key, value in values.items()])
        if self.resource == 'notifications':
            from .realtime import publish_notification
            publish_notification(values['user_id'], result_document)
        return Response(result_document, status=201)


class ResourceDetailView(APIView):
    resource = None

    def get_document(self, request, record_id):
        if self.resource in {'budgets', 'expenses'}:
            workspace = database().organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}
            if request.user.role == 'Client' or workspace.get('profile') == 'Education' or workspace.get('modules', {}).get('budget', True) is False:
                return None
        if self.resource == 'time_logs' and request.user.role == 'Client':
            return None
        workspace = database().organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}
        if ((self.resource == 'evaluations' and workspace.get('modules', {}).get('teacher_evaluation', True) is False)
                or (self.resource == 'peer_reviews' and workspace.get('modules', {}).get('peer_review', True) is False)):
            return None
        try:
            object_id = ObjectId(record_id)
        except InvalidId:
            return None
        query = {'_id': object_id, **visible_query(request, self.resource)}
        if self.resource == 'evaluations' and request.user.role == 'Student':
            query['published'] = True
        if self.resource == 'notifications':
            query['user_id'] = request.user.id
        if self.resource == 'time_logs' and request.user.role not in MANAGER_ROLES:
            query['user_id'] = request.user.id
        return database()[self.resource].find_one(query)

    def get(self, request, record_id):
        record = self.get_document(request, record_id)
        return Response(portal_document(request, self.resource, record)) if record else Response({'detail': 'Record not found.'}, status=404)

    def patch(self, request, record_id):
        if not can_write(request.user, self.resource):
            return Response({'detail': 'Your role cannot update this record.'}, status=403)
        record = self.get_document(request, record_id)
        if not record:
            return Response({'detail': 'Record not found.'}, status=404)
        if self.resource == 'time_logs' and request.user.role not in MANAGER_ROLES:
            if record.get('user_id') != request.user.id:
                return Response({'detail': 'You can only edit your own time entries.'}, status=403)
            if record.get('timesheet_status') in {'submitted', 'approved'}:
                return Response({'detail': 'Submitted or approved time entries are locked.'}, status=409)
        values, error = validate_payload(self.resource, request.data, partial=True)
        if error:
            return Response({'detail': error}, status=400)
        if self.resource == 'tasks' and request.user.role in {'Student', 'Team Member'}:
            if record.get('assignee_id') != request.user.id:
                return Response({'detail': 'You can update only tasks assigned to you.'}, status=403)
            editable_fields = {'status', 'progress', 'completed', 'actual_hours'}
            if set(values) - editable_fields:
                return Response({'detail': 'You can update only task status, progress, completion, and actual hours.'}, status=403)
            if request.user.role == 'Student' and 'status' in values and values['status'] not in {'To Do', 'In Progress', 'Submitted'}:
                return Response({'detail': 'Students can move work to To Do, In Progress, or Submitted. A teacher approves submitted work.'}, status=400)
            if request.user.role == 'Student' and values.get('completed') is True:
                return Response({'detail': 'A teacher marks submitted work complete after review.'}, status=400)
        if self.resource == 'tasks' and 'status' in values:
            workspace = database().organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}
            if workspace.get('profile') == 'Education' and values['status'] == 'Teacher Approved':
                return Response({'detail': 'Only a teacher milestone approval can mark work Teacher Approved.'}, status=400)
        if self.resource == 'milestones' and request.data.get('status'):
            workspace = database().organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}
            if workspace.get('profile') == 'Education':
                return Response({'detail': 'Submit or review milestones using the milestone workflow actions.'}, status=400)
        if self.resource == 'change_requests' and 'status' in values:
            return Response({'detail': 'Use the approval action to decide a change request.'}, status=400)
        if 'project_id' in values:
            project_id = values['project_id']
            try:
                project_object_id = ObjectId(project_id)
            except (InvalidId, TypeError):
                project_object_id = None
            project = database().projects.find_one({'_id': project_object_id, **visible_query(request, 'projects'), 'archived': {'$ne': True}}) if project_object_id else None
            if not project:
                return Response({'detail': 'Choose a project in this workspace.'}, status=400)
            if self.resource == 'tasks':
                values['project'] = project.get('name', '')
        else:
            project = None
            if self.resource == 'tasks':
                try:
                    current_project_id = ObjectId(record.get('project_id', ''))
                except (InvalidId, TypeError):
                    current_project_id = None
                project = database().projects.find_one({'_id': current_project_id, **visible_query(request, 'projects')}) if current_project_id else None
        if self.resource == 'departments' and 'head_id' in values and values['head_id']:
            try:
                new_head = database().users.find_one({'_id': ObjectId(values['head_id']), **org_filter(request), 'role': 'HOD'})
            except (InvalidId, TypeError):
                new_head = None
            if not new_head:
                return Response({'detail': 'Choose an HOD account in this university as the department head.'}, status=400)
        if self.resource == 'projects' and 'team_id' in values:
            workspace = database().organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}
            if workspace.get('profile') == 'Education':
                team_id = values['team_id']
                try:
                    team = database().teams.find_one({'_id': ObjectId(team_id), **visible_query(request, 'teams')})
                except (InvalidId, TypeError):
                    team = None
                duplicate = database().projects.find_one({'organization_id': request.user.organization_id, 'team_id': team_id, '_id': {'$ne': record['_id']}, 'archived': {'$ne': True}})
                if not team or duplicate:
                    return Response({'detail': 'Choose an available team you are allowed to manage.'}, status=409)
                values.update({key: team.get(key, '') for key in ('department_id', 'batch_id', 'section_id') if not values.get(key)})
        if self.resource == 'projects' and ('budget' in values or 'currency' in values):
            workspace = database().organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}
            if workspace.get('profile') == 'Education' or workspace.get('modules', {}).get('budget', True) is False:
                return Response({'detail': 'Budget fields are disabled for this workspace.'}, status=400)
        if self.resource == 'tasks' and project:
            expected_team_id = project.get('team_id')
            if expected_team_id:
                if values.get('team_id', expected_team_id) != expected_team_id:
                    return Response({'detail': 'A task must stay inside its project team.'}, status=400)
                values['team_id'] = expected_team_id
                assignee_id = values.get('assignee_id', record.get('assignee_id'))
                team = database().teams.find_one({'_id': ObjectId(expected_team_id), 'organization_id': request.user.organization_id})
                if assignee_id and team and assignee_id not in team.get('member_ids', []) and assignee_id != team.get('team_lead_id'):
                    return Response({'detail': 'Assign the task to a member of this project team.'}, status=400)
            else:
                member_ids = project.get('member_ids', [])
                assignee_id = values.get('assignee_id', record.get('assignee_id'))
                if assignee_id and assignee_id not in member_ids:
                    return Response({'detail': 'Add the assignee to this project before assigning work.'}, status=400)
        values['updated_at'] = datetime.now(timezone.utc).isoformat()
        if self.resource == 'tasks':
            changes = [
                {'field': key, 'from': record.get(key), 'to': value}
                for key, value in values.items()
                if key != 'updated_at' and record.get(key) != value
            ]
        else:
            changes = []
        database()[self.resource].update_one({'_id': record['_id']}, {'$set': values})
        saved = database()[self.resource].find_one({'_id': record['_id']})
        if self.resource == 'departments' and 'head_id' in values:
            old_head_id = record.get('head_id')
            new_head_id = saved.get('head_id')
            if old_head_id and old_head_id != new_head_id:
                database().users.update_one({'_id': ObjectId(old_head_id), **org_filter(request), 'department_id': str(record['_id'])}, {'$unset': {'department_id': ''}})
            if new_head_id:
                database().users.update_one({'_id': ObjectId(new_head_id), **org_filter(request)}, {'$set': {'department_id': str(record['_id'])}})
        if self.resource == 'projects' and ({'client_id', 'client_read_only'} & set(values)):
            old_client_id = record.get('client_id')
            new_client_id = saved.get('client_id')
            try:
                new_client_object_id = ObjectId(new_client_id) if new_client_id else None
            except (InvalidId, TypeError):
                new_client_object_id = None
            new_client = database().users.find_one({'_id': new_client_object_id, 'organization_id': request.user.organization_id, 'role': 'Client'}) if new_client_object_id else None
            if new_client_id and not new_client:
                database()[self.resource].update_one({'_id': record['_id']}, {'$set': {'client_id': old_client_id}})
                return Response({'detail': 'Choose a Client account from this workspace.'}, status=400)
            if old_client_id and (old_client_id != new_client_id or not saved.get('client_read_only', True)):
                try:
                    database().users.update_one({'_id': ObjectId(old_client_id)}, {'$pull': {'project_ids': str(record['_id'])}})
                except (InvalidId, TypeError):
                    pass
            if new_client_id and saved.get('client_read_only', True):
                database().users.update_one({'_id': new_client_object_id}, {'$addToSet': {'project_ids': str(record['_id'])}})
        log_activity(request, 'updated', self.resource, record['_id'], f"Updated {record.get('name') or record.get('title') or self.resource}")
        if self.resource == 'tasks' and changes:
            log_task_history(request, record['_id'], 'updated', changes)
        return Response(public_document(saved))


class MilestoneWorkflowView(APIView):
    """Student project milestone submission and teacher approval workflow."""
    def post(self, request, record_id, action):
        db = database()
        workspace = db.organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}
        if workspace.get('profile') != 'Education':
            return Response({'detail': 'Milestone workflow actions are only enabled for Education workspaces.'}, status=400)
        try:
            milestone_id = ObjectId(record_id)
        except (InvalidId, TypeError):
            return Response({'detail': 'Milestone not found.'}, status=404)
        milestone = db.milestones.find_one({'_id': milestone_id, **visible_query(request, 'milestones'), 'archived': {'$ne': True}})
        if not milestone:
            return Response({'detail': 'Milestone not found in your portal scope.'}, status=404)
        now = datetime.now(timezone.utc).isoformat()
        if action == 'submit':
            if request.user.role != 'Team Lead':
                return Response({'detail': 'Only the team lead can submit a milestone for review.'}, status=403)
            tasks = list(db.tasks.find({**org_filter(request), 'milestone_id': str(milestone_id), 'archived': {'$ne': True}}))
            if tasks and any(task.get('status') not in {'Submitted', 'Teacher Approved'} for task in tasks):
                return Response({'detail': 'Submit all milestone tasks before sending the milestone for review.'}, status=409)
            note = request.data.get('submission_note', '')
            if not isinstance(note, str) or len(note) > 2000:
                return Response({'detail': 'Submission note must be 2000 characters or fewer.'}, status=400)
            db.milestones.update_one({'_id': milestone_id}, {'$set': {
                'status': 'Submitted', 'submission_note': note.strip(), 'submitted_by': request.user.id,
                'submitted_at': now, 'updated_at': now,
            }})
            team = db.teams.find_one({'organization_id': request.user.organization_id, 'team_lead_id': request.user.id})
            recipients = [team.get('guide_id') or team.get('teacher_id')] if team else []
            message = f"{milestone.get('name')} was submitted for teacher review."
        elif action in {'approve', 'reject', 'request-changes'}:
            if request.user.role not in {'Teacher', 'HOD', 'Admin'}:
                return Response({'detail': 'Only the assigned teacher or department administrator can review milestones.'}, status=403)
            if milestone.get('status') not in {'Submitted', 'Pending review'}:
                return Response({'detail': 'Only submitted milestones can be reviewed.'}, status=409)
            note = request.data.get('review_note', '')
            if not isinstance(note, str) or len(note) > 2000:
                return Response({'detail': 'Review note must be 2000 characters or fewer.'}, status=400)
            status = {'approve': 'Approved', 'reject': 'Rejected', 'request-changes': 'Changes Requested'}[action]
            db.milestones.update_one({'_id': milestone_id}, {'$set': {
                'status': status, 'review_note': note.strip(), 'reviewed_by': request.user.id,
                'reviewed_at': now, 'updated_at': now,
            }})
            milestone_tasks = list(db.tasks.find({**org_filter(request), 'milestone_id': str(milestone_id), 'archived': {'$ne': True}}))
            if milestone_tasks:
                task_status = 'Teacher Approved' if action == 'approve' else 'Changes Requested'
                db.tasks.update_many({'_id': {'$in': [task['_id'] for task in milestone_tasks]}}, {'$set': {
                    'status': task_status, 'completed': action == 'approve', 'updated_at': now,
                }})
            project = db.projects.find_one({'_id': ObjectId(milestone['project_id']), **org_filter(request)})
            recipients = []
            if project and project.get('team_id'):
                team = db.teams.find_one({'_id': ObjectId(project['team_id']), **org_filter(request)})
                if team:
                    recipients = list(team.get('member_ids', []))
            message = f"{milestone.get('name')} was {status.lower()}. {note.strip()}".strip()
            if action == 'approve' and project:
                all_tasks = list(db.tasks.find({**org_filter(request), 'project_id': milestone['project_id'], 'archived': {'$ne': True}}))
                approved = sum(task.get('status') in {'Teacher Approved', 'Done'} for task in all_tasks)
                progress = round(approved / len(all_tasks) * 100) if all_tasks else 100
                db.projects.update_one({'_id': project['_id']}, {'$set': {'progress': progress, 'updated_at': now}})
        else:
            return Response({'detail': 'Choose submit, approve, reject, or request-changes.'}, status=400)
        db.milestones.update_one({'_id': milestone_id}, {'$set': {'updated_at': now}})
        for recipient_id in set(value for value in recipients if value):
            db.notifications.insert_one({
                'organization_id': request.user.organization_id, 'user_id': recipient_id,
                'title': 'Milestone update', 'message': message, 'type': 'milestone',
                'project_id': milestone.get('project_id'), 'read': False, 'created_at': now,
            })
        log_activity(request, action, 'milestones', milestone_id, f"{action.title()} milestone {milestone.get('name')}")
        return Response(public_document(db.milestones.find_one({'_id': milestone_id})))

    def delete(self, request, record_id):
        if not can_write(request.user, self.resource):
            return Response({'detail': 'Your role cannot delete this record.'}, status=403)
        record = self.get_document(request, record_id)
        if not record:
            return Response({'detail': 'Record not found.'}, status=404)
        if self.resource == 'time_logs' and request.user.role not in MANAGER_ROLES:
            if record.get('user_id') != request.user.id:
                return Response({'detail': 'You can only archive your own time entries.'}, status=403)
            if record.get('timesheet_status') in {'submitted', 'approved'}:
                return Response({'detail': 'Submitted or approved time entries are locked.'}, status=409)
        if record.get('archived'):
            return Response({'detail': 'This record is already in the recycle bin.'}, status=409)
        now = datetime.now(timezone.utc).isoformat()
        database()[self.resource].update_one({'_id': record['_id']}, {'$set': {
            'archived': True, 'archived_at': now, 'updated_at': now,
        }})
        log_activity(request, 'archived', self.resource, record['_id'], f"Archived {record.get('name') or record.get('title') or self.resource}")
        return Response(status=204)


class OrganizationView(APIView):
    def get(self, request):
        try:
            org_id = ObjectId(request.user.organization_id)
        except InvalidId:
            return Response({'detail': 'Workspace not found.'}, status=404)
        org = database().organizations.find_one({'_id': org_id})
        return Response(public_document(org)) if org else Response({'detail': 'Workspace not found.'}, status=404)

    def patch(self, request):
        if request.user.role != 'Admin':
            return Response({'detail': 'Only an Admin can edit workspace settings.'}, status=403)
        allowed = {'name', 'profile', 'roles', 'role_permissions', 'workflows', 'custom_fields', 'terminology', 'modules'}
        unknown = set(request.data) - allowed
        if unknown:
            return Response({'detail': f'Unknown fields: {", ".join(sorted(unknown))}.'}, status=400)
        if 'profile' in request.data and request.data['profile'] not in PROFILES:
            return Response({'detail': 'Choose Education, Government, or Private company.'}, status=400)
        if 'modules' in request.data:
            modules = request.data['modules']
            if not isinstance(modules, dict) or any(not isinstance(value, bool) for value in modules.values()):
                return Response({'detail': 'modules must be an object of boolean settings.'}, status=400)
        try:
            org_id = ObjectId(request.user.organization_id)
        except InvalidId:
            return Response({'detail': 'Workspace not found.'}, status=404)
        updates = dict(request.data)
        current_org = database().organizations.find_one({'_id': org_id}) or {}
        next_profile = updates.get('profile', current_org.get('profile', 'Private company'))
        profile_changed = next_profile != current_org.get('profile', 'Private company')
        if profile_changed:
            old_profile = current_org.get('profile', 'Private company')
            role_maps = {
                ('Education', 'Private company'): {'HOD': 'Department Head', 'Teacher': 'Project Manager', 'Team Lead': 'Team Member', 'Student': 'Team Member'},
                ('Education', 'Government'): {'HOD': 'Department Head', 'Teacher': 'Project Manager', 'Team Lead': 'Team Member', 'Student': 'Team Member'},
                ('Private company', 'Education'): {'Department Head': 'HOD', 'Project Manager': 'Teacher', 'Team Member': 'Student', 'Executive': 'HOD', 'Client': 'Student'},
                ('Government', 'Education'): {'Department Head': 'HOD', 'Project Manager': 'Teacher', 'Team Member': 'Student', 'Executive': 'HOD', 'Client': 'Student'},
                ('Private company', 'Government'): {},
                ('Government', 'Private company'): {},
            }
            role_map = role_maps.get((old_profile, next_profile), {})
            for old_role, new_role in role_map.items():
                database().users.update_many({'organization_id': request.user.organization_id, 'role': old_role}, {'$set': {'role': new_role}})
            updates['roles'] = PROFILES[next_profile]
            modules = dict(current_org.get('modules', {}))
            modules.update({'budget': next_profile != 'Education', 'peer_review': next_profile == 'Education', 'teacher_evaluation': next_profile == 'Education'})
            updates['modules'] = modules
            updates['role_permissions'] = {}
        if next_profile == 'Education':
            updates.setdefault('modules', dict(current_org.get('modules', {})))
            updates['modules']['budget'] = False
        database().organizations.update_one({'_id': org_id}, {'$set': updates})
        org = database().organizations.find_one({'_id': org_id})
        log_activity(request, 'updated', 'organizations', org_id, 'Updated workspace settings')
        return Response(public_document(org))


class UsersView(APIView):
    def get(self, request):
        if request.user.role not in {'Admin', 'HOD', 'Teacher'}:
            return Response({'detail': 'Your portal cannot manage workspace users.'}, status=403)
        query = {'organization_id': request.user.organization_id}
        if request.user.role == 'Teacher':
            section_ids = [str(row['_id']) for row in database().sections.find({'organization_id': request.user.organization_id, 'teacher_id': request.user.id}, {'_id': 1})]
            team_ids = [str(row['_id']) for row in database().teams.find({'organization_id': request.user.organization_id, '$or': [{'teacher_id': request.user.id}, {'guide_id': request.user.id}, {'section_id': {'$in': section_ids}}]}, {'_id': 1})]
            query.update({'role': 'Student', '$or': [{'section_id': {'$in': section_ids}}, {'team_ids': {'$in': team_ids}}]})
        elif request.user.role == 'HOD':
            if not request.user.department_id:
                query['_id'] = {'$in': []}
            else:
                section_ids = [str(row['_id']) for row in database().sections.find({'organization_id': request.user.organization_id, 'department_id': request.user.department_id}, {'_id': 1})]
                query['$or'] = [{'department_id': request.user.department_id}, {'section_id': {'$in': section_ids}}]
        rows = database().users.find(query).sort('username', 1)
        return Response([{
            'id': str(row['_id']), 'username': row['username'], 'email': row['email'],
            'role': row.get('role'), 'is_active': row.get('is_active', True),
            'department_id': row.get('department_id', ''), 'section_id': row.get('section_id', ''),
            'team_ids': row.get('team_ids', []), 'project_ids': row.get('project_ids', []),
        } for row in rows])

    def post(self, request):
        if request.user.role not in {'Admin', 'HOD', 'Teacher'}:
            return Response({'detail': 'Your portal cannot add workspace users.'}, status=403)
        from django.contrib.auth.hashers import make_password
        username = str(request.data.get('username', '')).strip()
        email = str(request.data.get('email', '')).strip().lower()
        password = str(request.data.get('password', ''))
        role = str(request.data.get('role', 'Team Member'))
        weekly_report = bool(request.data.get('weekly_report', False))
        org = database().organizations.find_one({'_id': ObjectId(request.user.organization_id)})
        roles = (org or {}).get('roles', ROLES)
        if request.user.role == 'Teacher' and role != 'Student':
            return Response({'detail': 'Teachers can add students only.'}, status=403)
        if request.user.role == 'HOD' and role not in {'Teacher', 'Team Lead', 'Student'}:
            return Response({'detail': 'HODs can add teachers, team leads, or students.'}, status=403)
        if not username or not email or len(password) < 8 or role not in roles:
            return Response({'detail': 'Provide username, email, an 8-character password, and a workspace role.'}, status=400)
        academic_fields = {key: request.data.get(key, '') for key in ('department_id', 'section_id') if isinstance(request.data.get(key, ''), str)}
        list_fields = {key: request.data.get(key, []) for key in ('team_ids', 'project_ids') if isinstance(request.data.get(key, []), list)}
        db = database()
        if db.users.find_one({'$or': [{'username': username}, {'email': email}]}):
            return Response({'detail': 'That username or email already exists.'}, status=400)
        user_id = db.users.insert_one({
            'username': username, 'email': email, 'password_hash': make_password(password),
            'role': role, 'organization_id': request.user.organization_id, 'is_active': True,
            'weekly_report': weekly_report, **academic_fields, **list_fields,
            'created_at': datetime.now(timezone.utc).isoformat(),
        }).inserted_id
        log_activity(request, 'created', 'users', user_id, f'Added {username} as {role}')
        return Response({'id': str(user_id), 'username': username, 'email': email, 'role': role}, status=201)


class UserDetailView(APIView):
    def patch(self, request, record_id):
        if request.user.role not in {'Admin', 'HOD'}:
            return Response({'detail': 'Your portal cannot edit workspace users.'}, status=403)
        try:
            user_id = ObjectId(record_id)
        except InvalidId:
            return Response({'detail': 'User not found.'}, status=404)
        target = database().users.find_one({'_id': user_id, 'organization_id': request.user.organization_id})
        if not target:
            return Response({'detail': 'User not found.'}, status=404)
        if request.user.role == 'HOD' and (not request.user.department_id or target.get('department_id') != request.user.department_id):
            return Response({'detail': 'HODs can edit users only in their assigned department.'}, status=403)
        updates = {}
        if 'role' in request.data:
            org = database().organizations.find_one({'_id': ObjectId(request.user.organization_id)})
            if request.data['role'] not in (org or {}).get('roles', ROLES):
                return Response({'detail': 'Choose a role configured in this workspace.'}, status=400)
            updates['role'] = request.data['role']
        if 'is_active' in request.data:
            if not isinstance(request.data['is_active'], bool):
                return Response({'detail': 'is_active must be true or false.'}, status=400)
            updates['is_active'] = request.data['is_active']
        if 'weekly_report' in request.data:
            if not isinstance(request.data['weekly_report'], bool):
                return Response({'detail': 'weekly_report must be true or false.'}, status=400)
            updates['weekly_report'] = request.data['weekly_report']
        for key in ('department_id', 'section_id'):
            if key in request.data:
                if not isinstance(request.data[key], str):
                    return Response({'detail': f'{key} must be text.'}, status=400)
                updates[key] = request.data[key]
        for key in ('team_ids', 'project_ids'):
            if key in request.data:
                if not isinstance(request.data[key], list) or not all(isinstance(value, str) for value in request.data[key]):
                    return Response({'detail': f'{key} must be a list of IDs.'}, status=400)
                updates[key] = request.data[key]
        if set(request.data) - {'role', 'is_active', 'weekly_report', 'department_id', 'section_id', 'team_ids', 'project_ids'}:
            return Response({'detail': 'Only role, status, report preference, and portal assignments can be changed here.'}, status=400)
        if not updates:
            return Response({'detail': 'Send at least one allowed field to update.'}, status=400)
        database().users.update_one({'_id': user_id}, {'$set': updates})
        log_activity(request, 'updated', 'users', user_id, f"Updated {target['username']}")
        return Response({'id': str(user_id), 'username': target['username'], **updates})


class RecycleBinView(APIView):
    """Recover archived workspace records without permanently deleting data."""
    resources = ('projects', 'milestones', 'tasks', 'teams', 'budgets', 'expenses', 'time_logs', 'resources', 'risks', 'issues', 'change_requests', 'decisions', 'lessons')

    def get(self, request):
        db = database()
        archived = []
        for resource in self.resources:
            for record in db[resource].find({**org_filter(request), 'archived': True}).sort('archived_at', -1).limit(200):
                item = public_document(record)
                item['resource'] = resource
                item['label'] = record.get('name') or record.get('title') or record.get('key') or resource.replace('_', ' ').title()
                archived.append(item)
        archived.sort(key=lambda item: item.get('archived_at') or '', reverse=True)
        return Response(archived[:500])

    def post(self, request, resource, record_id):
        if resource not in self.resources:
            return Response({'detail': 'Resource cannot be restored here.'}, status=404)
        if not can_write(request.user, resource):
            return Response({'detail': 'Your role cannot restore this record.'}, status=403)
        try:
            object_id = ObjectId(record_id)
        except (InvalidId, TypeError):
            return Response({'detail': 'Record not found.'}, status=404)
        query = {'_id': object_id, **org_filter(request), 'archived': True}
        record = database()[resource].find_one(query)
        if not record:
            return Response({'detail': 'Archived record not found.'}, status=404)
        now = datetime.now(timezone.utc).isoformat()
        database()[resource].update_one({'_id': object_id}, {'$set': {'archived': False, 'archived_at': None, 'updated_at': now}})
        log_activity(request, 'restored', resource, object_id, f"Restored {record.get('name') or record.get('title') or resource}")
        restored = database()[resource].find_one({'_id': object_id})
        return Response(public_document(restored))


class DashboardView(APIView):
    def get(self, request):
        db = database()
        org = {**visible_query(request, 'projects'), 'archived': {'$ne': True}}
        task_scope = {**visible_query(request, 'tasks'), 'archived': {'$ne': True}}
        projects = list(db.projects.find(org))
        tasks = list(db.tasks.find(task_scope))
        risk_scope = {**visible_query(request, 'risks'), 'archived': {'$ne': True}}
        risks = list(db.risks.find(risk_scope))
        workspace = db.organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}
        if workspace.get('profile') == 'Education' or request.user.role == 'Client' or workspace.get('modules', {}).get('budget', True) is False:
            expenses, budgets = [], []
        else:
            expenses = list(db.expenses.find({**visible_query(request, 'expenses'), 'archived': {'$ne': True}}))
            budgets = list(db.budgets.find({**visible_query(request, 'budgets'), 'archived': {'$ne': True}}))
        planned_budget = sum(float(item.get('planned_amount', 0)) for item in budgets)
        spent = sum(float(item.get('amount', 0)) for item in expenses)
        dashboard_tasks = tasks
        if workspace.get('profile') == 'Education' and request.user.role == 'Student':
            dashboard_tasks = [item for item in tasks if item.get('assignee_id') == request.user.id]
        status_counts = {name: sum(1 for item in projects if item.get('status') == name) for name in ['On track', 'At risk', 'Delayed', 'Completed']}
        education = None
        if workspace.get('profile') == 'Education':
            teams = list(db.teams.find({**visible_query(request, 'teams'), 'archived': {'$ne': True}}))
            today = date.today().isoformat()
            team_health = []
            contributions = []
            teacher_rollups = {}
            for team in teams:
                team_id = str(team['_id'])
                project = next((item for item in projects if item.get('team_id') == team_id), None)
                project_tasks = [item for item in tasks if item.get('team_id') == team_id or (project and item.get('project_id') == str(project['_id']))]
                overdue = sum(1 for item in project_tasks if (item.get('due_date') or item.get('due') or '') < today and item.get('status') not in {'Done', 'Teacher Approved'})
                approved_count = sum(item.get('status') in {'Teacher Approved', 'Done'} for item in project_tasks)
                progress = round(approved_count / len(project_tasks) * 100) if project_tasks else float(project.get('progress', 0) or 0) if project else 0
                health = 'red' if (project and project.get('status') == 'Delayed') or overdue >= 3 else 'amber' if (project and project.get('status') == 'At risk') or overdue else 'green'
                teacher_id = team.get('teacher_id') or team.get('guide_id', '')
                if teacher_id:
                    rollup = teacher_rollups.setdefault(teacher_id, {'teacher_id': teacher_id, 'teams': 0, 'green': 0, 'amber': 0, 'red': 0, 'overdue_tasks': 0})
                    rollup['teams'] += 1
                    rollup[health] += 1
                    rollup['overdue_tasks'] += overdue
                team_health.append({
                    'id': team_id, 'name': team.get('name', 'Team'), 'project': project.get('name') if project else '',
                    'progress': progress, 'health': health, 'overdue_tasks': overdue,
                    'teacher_id': teacher_id,
                    'team_lead_id': team.get('team_lead_id', ''),
                })
                project_id = str(project['_id']) if project else ''
                for member_id in team.get('member_ids', []):
                    student = db.users.find_one({'_id': ObjectId(member_id), **org_filter(request)}, {'username': 1}) if ObjectId.is_valid(member_id) else None
                    member_tasks = [task for task in project_tasks if task.get('assignee_id') == member_id]
                    logs_query = {**org_filter(request), 'user_id': member_id, 'archived': {'$ne': True}}
                    if project_id:
                        logs_query['project_id'] = project_id
                    hours = sum(float(item.get('hours', 0)) for item in db.time_logs.find(logs_query, {'hours': 1}))
                    reviews = list(db.peer_reviews.find({**org_filter(request), 'reviewee_id': member_id}, {'contribution_score': 1}))
                    scores = [float(item['contribution_score']) for item in reviews if item.get('contribution_score') is not None]
                    contributions.append({
                        'team_id': team_id, 'team': team.get('name', 'Team'), 'student_id': member_id,
                        'student': student.get('username', 'Student') if student else 'Student',
                        'tasks': len(member_tasks), 'approved_tasks': sum(task.get('status') in {'Teacher Approved', 'Done'} for task in member_tasks),
                        'hours': round(hours, 1), 'activity': db.activity_logs.count_documents({**org_filter(request), 'user_id': member_id, 'resource': 'tasks'}),
                        'peer_rating': round(sum(scores) / len(scores), 1) if scores else None,
                    })
            project_ids = [str(project['_id']) for project in projects]
            milestone_query = {**org_filter(request), 'project_id': {'$in': project_ids}, 'archived': {'$ne': True}}
            pending_milestones = db.milestones.count_documents({**milestone_query, 'status': {'$in': ['Submitted', 'submitted', 'Pending review']}})
            education = {
                'team_count': len(teams), 'red_teams': sum(team['health'] == 'red' for team in team_health),
                'amber_teams': sum(team['health'] == 'amber' for team in team_health),
                'overdue_tasks': sum(team['overdue_tasks'] for team in team_health),
                'pending_milestones': pending_milestones, 'teams': team_health,
                'teacher_rollups': [
                    {**rollup, 'teacher': (db.users.find_one({'_id': ObjectId(rollup['teacher_id']), **org_filter(request)}, {'username': 1}) or {}).get('username', 'Teacher')}
                    for rollup in teacher_rollups.values() if ObjectId.is_valid(rollup['teacher_id'])
                ], 'contributions': contributions,
            }
        return Response({
            'profile': workspace.get('profile', 'Private company'),
            'role': request.user.role,
            'modules': workspace.get('modules', {}),
            'education': education,
            'metrics': {
                'activeProjects': sum(1 for item in projects if item.get('status') != 'Completed'),
                'tasksCompleted': sum(1 for item in dashboard_tasks if item.get('completed') or item.get('status') in {'Done', 'Teacher Approved'}),
                'tasksTotal': len(dashboard_tasks), 'atRiskProjects': status_counts['At risk'],
                'openRisks': sum(1 for item in risks if item.get('status') not in ['Closed', 'Mitigated']),
                'plannedBudget': planned_budget, 'actualCost': spent,
                'budgetUtilizedPercent': round(spent / planned_budget * 100, 1) if planned_budget else 0,
            },
            'project_status': status_counts,
            'projects': [portal_document(request, 'projects', item) for item in projects],
            'tasks': [public_document(item) for item in dashboard_tasks[:20]],
        })


class AnalyticsView(APIView):
    """One view for /analytics/<kind>/[<project_id>/]."""
    kind = None

    def get(self, request, project_id=None):
        db = database()
        project_scope = {**visible_query(request, 'projects'), 'archived': {'$ne': True}}
        task_scope = {**visible_query(request, 'tasks'), 'archived': {'$ne': True}, **({'project_id': project_id} if project_id else {})}
        risk_scope = {**visible_query(request, 'risks'), 'archived': {'$ne': True}}
        projects = list(db.projects.find(project_scope))
        tasks = list(db.tasks.find(task_scope))
        risks = list(db.risks.find(risk_scope))
        workspace = db.organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}
        finance_enabled = workspace.get('profile') != 'Education' and request.user.role != 'Client' and workspace.get('modules', {}).get('budget', True)
        if self.kind == 'evm' and not finance_enabled:
            return Response({'detail': 'Earned value analytics require the budget module.'}, status=403)
        if request.user.role == 'Client' and self.kind == 'prediction':
            return Response({'detail': 'Cost and delay predictions are not available in the client portal.'}, status=403)
        expense_scope = {**visible_query(request, 'expenses'), 'archived': {'$ne': True}, **({'project_id': project_id} if project_id else {})}
        time_scope = {**visible_query(request, 'time_logs'), 'archived': {'$ne': True}, **({'project_id': project_id} if project_id else {})}
        expenses = list(db.expenses.find(expense_scope)) if finance_enabled else []
        budgets = list(db.budgets.find({**visible_query(request, 'budgets'), 'archived': {'$ne': True}, **({'project_id': project_id} if project_id else {})})) if finance_enabled else []
        time_logs = list(db.time_logs.find(time_scope))
        project = next((p for p in projects if str(p['_id']) == project_id), None) if project_id else None

        if self.kind == 'portfolio':
            return Response({'projects': len(projects), 'on_track': sum(p.get('status') == 'On track' for p in projects), 'at_risk': sum(p.get('status') == 'At risk' for p in projects), 'delayed': sum(p.get('status') == 'Delayed' for p in projects), 'completed': sum(p.get('status') == 'Completed' for p in projects), 'open_risks': sum(r.get('status') not in ['Closed', 'Mitigated'] for r in risks), 'projects_data': [portal_document(request, 'projects', p) for p in projects]})
        if self.kind == 'risk-heatmap':
            cells = [{'probability': p, 'impact': i, 'count': sum(r.get('probability') == p and r.get('impact') == i and r.get('status') not in ['Closed', 'Mitigated'] for r in risks)} for p in range(1, 6) for i in range(1, 6)]
            return Response({'cells': cells, 'risks': [public_document(r) for r in risks]})
        if self.kind == 'health':
            if not project:
                return Response({'detail': 'Project not found.'}, status=404)
            project_tasks = list(db.tasks.find({**visible_query(request, 'tasks'), 'project_id': project_id, 'archived': {'$ne': True}}))
            project_risks = list(db.risks.find({**visible_query(request, 'risks'), 'project_id': project_id, 'status': {'$nin': ['Closed', 'Mitigated']}, 'archived': {'$ne': True}}))
            completion = float(project.get('progress', 0))
            task_completion = (sum(bool(t.get('completed') or t.get('status') == 'Done') for t in project_tasks) / len(project_tasks) * 100) if project_tasks else completion
            risk_penalty = min(40, len(project_risks) * 10)
            score = max(0, min(100, round(completion * .55 + task_completion * .45 - risk_penalty)))
            return Response({'project_id': project_id, 'score': score, 'status': 'green' if score >= 75 else 'amber' if score >= 50 else 'red', 'task_completion': round(task_completion), 'open_risks': len(project_risks)})
        if self.kind == 'evm':
            if not project:
                return Response({'detail': 'Project not found.'}, status=404)
            bac = float(project.get('budget', 0) or sum(float(b.get('planned_amount', 0)) for b in budgets))
            progress = float(project.get('progress', 0))
            if tasks:
                progress = sum(float(t.get('progress', 100 if t.get('completed') or t.get('status') == 'Done' else 0)) for t in tasks) / len(tasks)
            ev = bac * progress / 100
            pv = bac * self.schedule_progress(project)
            ac = sum(float(e.get('amount', 0)) for e in expenses) + sum(float(t.get('hours', 0)) * float(t.get('hourly_rate', 0)) for t in time_logs)
            return Response({'project_id': project_id, 'BAC': bac, 'PV': round(pv, 2), 'EV': round(ev, 2), 'AC': round(ac, 2), 'SPI': round(ev / pv, 3) if pv else 0, 'CPI': round(ev / ac, 3) if ac else 0, 'curve': self.evm_curve(project, bac, tasks)})
        if self.kind == 'critical-path':
            return Response(self.critical_path(tasks))
        if self.kind == 'prediction':
            if not project:
                return Response({'detail': 'Project not found.'}, status=404)
            base_days = sum(float(t.get('duration_days', 1)) for t in tasks if not t.get('completed'))
            schedule_change = max(-50, min(100, float(request.query_params.get('schedule_change', 0))))
            cost_change = max(-50, min(100, float(request.query_params.get('cost_change', 0))))
            progress = max(1, float(project.get('progress', 0)))
            remaining_cost = max(0, float(project.get('budget', 0)) - sum(float(e.get('amount', 0)) for e in expenses))
            return Response({'project_id': project_id, 'what_if': {'schedule_change_percent': schedule_change, 'cost_change_percent': cost_change}, 'estimated_days_remaining': round(base_days * (1 - schedule_change / 100), 1), 'estimated_cost_to_complete': round(remaining_cost * (1 + cost_change / 100), 2), 'projected_completion_percent': min(100, round(progress + (100 - progress) * max(.1, 1 + schedule_change / 100), 1))})
        return Response({'detail': 'Unknown analytics type.'}, status=404)

    @staticmethod
    def schedule_progress(project):
        try:
            start = date.fromisoformat(project['start_date'][:10])
            end = date.fromisoformat(project['end_date'][:10])
            total = max(1, (end - start).days)
            return max(0, min(1, (date.today() - start).days / total))
        except (KeyError, TypeError, ValueError):
            return 0

    @staticmethod
    def evm_curve(project, budget, tasks):
        rows = sorted(tasks, key=lambda task: task.get('due_date', ''))
        if not rows:
            return [{'label': project.get('due', 'Current'), 'PV': round(budget * .75, 2), 'EV': round(budget * float(project.get('progress', 0)) / 100, 2)}]
        cumulative = 0
        curve = []
        for task in rows:
            cumulative += 1
            curve.append({'label': task.get('due_date', task.get('key', str(cumulative))), 'PV': round(budget * cumulative / len(rows), 2), 'EV': round(budget * sum(bool(t.get('completed') or t.get('status') == 'Done') for t in rows[:cumulative]) / len(rows), 2)})
        return curve

    @staticmethod
    def critical_path(tasks):
        by_id = {str(task['_id']): task for task in tasks}
        by_key = {task.get('key'): task for task in tasks}
        duration, path, visiting = {}, {}, set()

        def longest(task):
            key = str(task['_id'])
            if key in duration:
                return duration[key], path[key]
            if key in visiting:
                return 0, []
            visiting.add(key)
            deps = [by_id.get(dep) or by_key.get(dep) for dep in task.get('dependencies', [])]
            deps = [dep for dep in deps if dep]
            best_days, best_path = max((longest(dep) for dep in deps), default=(0, []))
            visiting.remove(key)
            duration[key] = best_days + float(task.get('duration_days', 1))
            path[key] = best_path + [task.get('key', key)]
            return duration[key], path[key]

        totals = [longest(task) for task in tasks]
        longest_days, critical = max(totals, default=(0, []))
        return {'critical_path_task_keys': critical, 'estimated_duration_days': round(longest_days, 1), 'tasks_analyzed': len(tasks)}


class ReportView(APIView):
    def get(self, request):
        db = database()
        workspace = db.organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}
        data = {name: list(db[name].find({**visible_query(request, name), 'archived': {'$ne': True}})) for name in ['projects', 'tasks', 'risks', 'milestones']}
        if workspace.get('profile') != 'Education' and request.user.role != 'Client' and workspace.get('modules', {}).get('budget', True):
            data['expenses'] = list(db.expenses.find({**visible_query(request, 'expenses'), 'archived': {'$ne': True}}))
        else:
            data['expenses'] = []
        if request.user.role == 'Client':
            for project in data['projects']:
                project.pop('budget', None)
                project.pop('currency', None)
        # Use `export` because DRF reserves `format` for renderer selection.
        export_format = request.query_params.get('export', 'json').lower()
        if export_format == 'json':
            return Response({name: [public_document(row) for row in rows] for name, rows in data.items()})
        if export_format == 'csv':
            output = io.StringIO()
            writer = csv.DictWriter(output, fieldnames=['name', 'key', 'status', 'progress', 'budget', 'due'])
            writer.writeheader()
            writer.writerows([{key: project.get(key, '') for key in writer.fieldnames} for project in data['projects']])
            response = HttpResponse(output.getvalue(), content_type='text/csv')
            response['Content-Disposition'] = 'attachment; filename="ontrack-projects.csv"'
            return response
        if export_format == 'xlsx':
            from openpyxl import Workbook
            workbook = Workbook()
            for index, name in enumerate(data):
                sheet = workbook.active if index == 0 else workbook.create_sheet()
                sheet.title = name.title()
                rows = [public_document(row) for row in data[name]]
                columns = sorted({key for row in rows for key in row if key != 'id'}) or ['id']
                sheet.append(columns)
                for row in rows:
                    sheet.append([str(row.get(column, '')) for column in columns])
            stream = io.BytesIO()
            workbook.save(stream)
            response = HttpResponse(stream.getvalue(), content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
            response['Content-Disposition'] = 'attachment; filename="ontrack-report.xlsx"'
            return response
        if export_format == 'pdf':
            from reportlab.lib.pagesizes import letter
            from reportlab.pdfgen import canvas
            stream = io.BytesIO()
            pdf = canvas.Canvas(stream, pagesize=letter)
            y = 750
            pdf.setFont('Helvetica-Bold', 18)
            pdf.drawString(48, y, 'OnTrack project report')
            y -= 32
            pdf.setFont('Helvetica', 10)
            for project in data['projects']:
                line = f"{project.get('key', '')}  {project.get('name', '')}  |  {project.get('status', '')}  |  {project.get('progress', 0)}%"
                pdf.drawString(48, y, line[:110])
                y -= 18
                if y < 50:
                    pdf.showPage()
                    y = 750
            pdf.save()
            response = HttpResponse(stream.getvalue(), content_type='application/pdf')
            response['Content-Disposition'] = 'attachment; filename="ontrack-report.pdf"'
            return response
        return Response({'detail': 'Choose export=json, csv, xlsx, or pdf.'}, status=400)


class WeeklyReportView(APIView):
    def get(self, request):
        db = database()
        org = active_org_filter(request)
        projects = list(db.projects.find(org))
        risks = list(db.risks.find({**org, 'status': {'$nin': ['Closed', 'Mitigated']}}))
        tasks = list(db.tasks.find(org))
        return Response({'generated_at': datetime.now(timezone.utc).isoformat(), 'summary': {'projects': len(projects), 'completed_tasks': sum(bool(t.get('completed') or t.get('status') == 'Done') for t in tasks), 'total_tasks': len(tasks), 'open_risks': len(risks)}, 'projects': [public_document(p) for p in projects], 'open_risks': [public_document(r) for r in risks]})


class ActivityView(APIView):
    def get(self, request):
        try:
            limit = min(max(int(request.query_params.get('limit', 100)), 1), 500)
        except ValueError:
            limit = 100
        rows = database().activity_logs.find(org_filter(request)).sort('created_at', -1).limit(limit)
        return Response([public_document(row) for row in rows])
