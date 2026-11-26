"""One-time, expiring Education workspace invitations."""
import secrets
from datetime import datetime, timedelta, timezone

from bson import ObjectId
from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.core.mail import send_mail
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .auth_views import EDUCATION_ROLES
from .domain_views import log_activity, org_filter
from .mongo import database
from .tokens import create_token


def _invite_allowed(request, role):
    if request.user.role == 'Admin':
        return role in {'HOD', 'Teacher', 'Team Lead', 'Student'}
    if request.user.role == 'HOD':
        return role in {'Teacher', 'Team Lead', 'Student'}
    if request.user.role == 'Teacher':
        return role == 'Student'
    return False


class EducationInvitationsView(APIView):
    def get(self, request):
        if request.user.role not in {'Admin', 'HOD', 'Teacher'}:
            return Response({'detail': 'Your role cannot view invitations.'}, status=403)
        query = {**org_filter(request), 'status': 'pending'}
        if request.user.role == 'Teacher':
            query['created_by'] = request.user.id
        elif request.user.role == 'HOD':
            query['department_id'] = request.user.department_id or '__unassigned__'
        rows = database().invitations.find(query).sort('created_at', -1).limit(200)
        return Response([{
            'id': str(row['_id']), 'email': row['email'], 'role': row['role'],
            'section_id': row.get('section_id', ''), 'expires_at': row['expires_at'],
            'status': row['status'],
        } for row in rows])

    def post(self, request):
        db = database()
        org = db.organizations.find_one({'_id': ObjectId(request.user.organization_id)}) or {}
        if org.get('profile') != 'Education':
            return Response({'detail': 'Email invitations from this page are for Education workspaces.'}, status=400)
        if request.user.role not in {'Admin', 'HOD', 'Teacher'}:
            return Response({'detail': 'Your role cannot invite workspace members.'}, status=403)
        email = str(request.data.get('email', '')).strip().lower()
        role = str(request.data.get('role', '')).strip()
        section_id = str(request.data.get('section_id', '')).strip()
        department_id = request.user.department_id if request.user.role == 'HOD' else ''
        if '@' not in email or role not in EDUCATION_ROLES or not _invite_allowed(request, role):
            return Response({'detail': 'Enter a valid email and a role you are allowed to invite.'}, status=400)
        if db.users.find_one({'organization_id': request.user.organization_id, 'email': email}):
            return Response({'detail': 'This email already has a workspace account.'}, status=409)
        if db.invitations.find_one({'organization_id': request.user.organization_id, 'email': email, 'status': 'pending'}):
            return Response({'detail': 'A pending invitation already exists for this email.'}, status=409)
        if request.user.role == 'Teacher':
            taught_sections = [str(row['_id']) for row in db.sections.find({**org_filter(request), 'teacher_id': request.user.id}, {'_id': 1})]
            if section_id not in taught_sections:
                return Response({'detail': 'Teachers can invite students only into their assigned sections.'}, status=403)
        if role == 'Student' and section_id:
            try:
                section = db.sections.find_one({'_id': ObjectId(section_id), **org_filter(request)})
            except Exception:
                section = None
            if not section:
                return Response({'detail': 'Choose a section in this university.'}, status=400)
            department_id = section.get('department_id', department_id)
            if request.user.role == 'HOD' and department_id != request.user.department_id:
                return Response({'detail': 'HODs can invite students only into their assigned department.'}, status=403)
        token = secrets.token_urlsafe(32)
        now = datetime.now(timezone.utc)
        expires = now + timedelta(hours=48)
        record = {
            'organization_id': request.user.organization_id, 'email': email, 'role': role,
            'section_id': section_id, 'department_id': department_id,
            'token_hash': make_password(token), 'status': 'pending',
            'created_by': request.user.id, 'created_at': now.isoformat(), 'expires_at': expires.isoformat(),
        }
        invite_id = db.invitations.insert_one(record).inserted_id
        base_url = getattr(settings, 'FRONTEND_BASE_URL', 'http://127.0.0.1:5174').rstrip('/')
        invite_url = f'{base_url}/login?invite={token}'
        subject = f"You're invited to join {org.get('name', 'OnTrack')}"
        body = f"You have been invited to join {org.get('name', 'this university')} on OnTrack as {role}.\n\nSet your password using this one-time link (expires in 48 hours):\n{invite_url}\n\nNo password is sent by email."
        sent = False
        reason = ''
        sent_today = db.email_logs.count_documents({'organization_id': request.user.organization_id, 'created_at': {'$gte': now.replace(hour=0, minute=0, second=0, microsecond=0).isoformat()}})
        try:
            if sent_today >= 90:
                raise RuntimeError('Daily email safety limit reached; use the copied invitation link.')
            sent = send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [email], fail_silently=False) == 1
            reason = 'console' if 'console' in settings.EMAIL_BACKEND.lower() else 'smtp'
        except Exception as exc:
            reason = str(exc)[:500]
        db.email_logs.insert_one({
            'organization_id': request.user.organization_id, 'type': 'invite', 'to': email,
            'subject': subject, 'status': 'sent' if sent else 'failed', 'mode': reason,
            'created_at': now.isoformat(), 'created_by': request.user.id,
        })
        log_activity(request, 'invited', 'users', invite_id, f'Invited {email} as {role}')
        return Response({'id': str(invite_id), 'email': email, 'role': role, 'invite_url': invite_url, 'email_sent': sent, 'email_mode': reason, 'expires_at': expires.isoformat()}, status=201)


class AcceptEducationInvitationView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        token = str(request.data.get('token', ''))
        username = str(request.data.get('username', '')).strip()
        password = str(request.data.get('password', ''))
        if len(token) < 30 or not username or len(password) < 8:
            return Response({'detail': 'Provide the invitation link, your name, and a password of at least 8 characters.'}, status=400)
        now = datetime.now(timezone.utc).isoformat()
        db = database()
        invite = next((row for row in db.invitations.find({'status': 'pending', 'expires_at': {'$gt': now}}).limit(1000) if check_password(token, row.get('token_hash', ''))), None)
        if not invite:
            return Response({'detail': 'This invitation is invalid, expired, or already used.'}, status=400)
        if db.users.find_one({'$or': [{'username': username}, {'email': invite['email']}]}):
            return Response({'detail': 'That username or email already has an account.'}, status=409)
        org = db.organizations.find_one({'_id': ObjectId(invite['organization_id'])})
        if not org or org.get('profile') != 'Education' or invite.get('role') not in org.get('roles', EDUCATION_ROLES):
            return Response({'detail': 'This workspace invitation is no longer valid.'}, status=400)
        section = None
        if invite.get('section_id'):
            try:
                section = db.sections.find_one({'_id': ObjectId(invite['section_id']), 'organization_id': invite['organization_id']})
            except Exception:
                section = None
        department_id = (section or {}).get('department_id') or invite.get('department_id', '')
        user = {
            'username': username, 'email': invite['email'], 'password_hash': make_password(password),
            'role': invite['role'], 'organization_id': invite['organization_id'], 'is_active': True,
            'section_id': invite.get('section_id', ''), 'department_id': department_id,
            'team_ids': [], 'project_ids': [],
            'created_at': now,
        }
        user_id = db.users.insert_one(user).inserted_id
        claimed = db.invitations.update_one({'_id': invite['_id'], 'status': 'pending', 'token_hash': invite['token_hash']}, {'$set': {'status': 'accepted', 'accepted_at': now, 'accepted_user_id': str(user_id), 'token_hash': ''}})
        if not claimed.modified_count:
            db.users.delete_one({'_id': user_id})
            return Response({'detail': 'This invitation was already used.'}, status=409)
        user['_id'] = user_id
        return Response({'user': {
            'id': str(user_id), 'username': username, 'email': invite['email'], 'role': invite['role'],
            'organization_id': invite['organization_id'], 'section_id': invite.get('section_id', ''),
            'department_id': department_id,
            'team_ids': [], 'project_ids': [],
        }, 'tokens': {'access': create_token(user_id), 'refresh': create_token(user_id, 'refresh')}}, status=201)
