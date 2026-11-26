from datetime import datetime, timedelta, timezone

import jwt
from bson import ObjectId
from bson.errors import InvalidId
from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .mongo import database, document_to_json
from .tokens import create_token

COMPANY_ROLES = ['Admin', 'Executive', 'Department Head', 'Project Manager', 'Team Member', 'Client']
EDUCATION_ROLES = ['Admin', 'HOD', 'Teacher', 'Team Lead', 'Student']
ROLES = COMPANY_ROLES
PROFILES = {'Education': EDUCATION_ROLES, 'Private company': COMPANY_ROLES, 'Government': COMPANY_ROLES}


def public_user(user):
    return {
        'id': str(user['_id']), 'username': user['username'], 'email': user['email'],
        'role': user.get('role', 'Team Member'),
        'organization_id': user.get('organization_id', ''),
        'department_id': user.get('department_id', ''), 'section_id': user.get('section_id', ''),
        'team_ids': user.get('team_ids', []), 'project_ids': user.get('project_ids', []),
    }


class RegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        username = str(request.data.get('username', '')).strip()
        email = str(request.data.get('email', '')).strip().lower()
        password = str(request.data.get('password', ''))
        org_name = str(request.data.get('organization', '')).strip() or f"{username}'s workspace"
        profile = str(request.data.get('profile', 'Private company')).strip()
        if profile not in PROFILES:
            return Response({'detail': 'Choose Education, Government, or Private company.'}, status=400)
        if not username or not email or len(password) < 8:
            return Response({'detail': 'Enter username, email, and a password of at least 8 characters.'}, status=400)
        db = database()
        db.users.create_index('username', unique=True)
        db.users.create_index('email', unique=True)
        if db.users.find_one({'$or': [{'username': username}, {'email': email}]}):
            return Response({'detail': 'That username or email is already registered.'}, status=400)
        organization = {
            'name': org_name, 'profile': profile,
            'roles': PROFILES[profile], 'modules': {'budget': profile != 'Education', 'peer_review': profile == 'Education', 'teacher_evaluation': profile == 'Education'},
            'workflows': ['Backlog', 'To Do', 'In Progress', 'In Review', 'Done'],
            'role_permissions': {}, 'custom_fields': [], 'terminology': {},
            'created_at': datetime.now(timezone.utc).isoformat(),
        }
        organization_id = str(db.organizations.insert_one(organization).inserted_id)
        user = {
            'username': username, 'email': email, 'password_hash': make_password(password),
            'role': 'Admin', 'organization_id': organization_id, 'is_active': True,
            'weekly_report': False, 'created_at': datetime.now(timezone.utc).isoformat(),
        }
        user_id = db.users.insert_one(user).inserted_id
        user['_id'] = user_id
        return Response({'user': public_user(user), 'tokens': {
            'access': create_token(user_id), 'refresh': create_token(user_id, 'refresh'),
        }}, status=201)


class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        username_or_email = str(request.data.get('username', '')).strip()
        password = str(request.data.get('password', ''))
        user = database().users.find_one({'$or': [
            {'username': username_or_email}, {'email': username_or_email.lower()},
        ], 'is_active': True})
        if not user or not check_password(password, user['password_hash']):
            return Response({'detail': 'Username/email or password is incorrect.'}, status=401)
        return Response({'user': public_user(user), 'tokens': {
            'access': create_token(user['_id']), 'refresh': create_token(user['_id'], 'refresh'),
        }})


class RefreshTokenView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        try:
            claims = jwt.decode(request.data.get('refresh', ''), settings.SECRET_KEY, algorithms=['HS256'])
            if claims.get('token_type') != 'refresh':
                raise jwt.InvalidTokenError
            user_id = ObjectId(claims['user_id'])
            user = database().users.find_one({'_id': user_id, 'is_active': True})
        except (jwt.InvalidTokenError, InvalidId, KeyError, TypeError):
            user = None
        if not user:
            return Response({'detail': 'Refresh token is invalid or expired.'}, status=401)
        return Response({'access': create_token(user['_id'])})


class MeView(APIView):
    def get(self, request):
        user = database().users.find_one({'_id': ObjectId(request.user.id)})
        return Response(public_user(user))

