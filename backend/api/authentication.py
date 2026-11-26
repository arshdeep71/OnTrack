"""JWT authentication for user records stored in MongoDB."""

from datetime import datetime, timezone

import jwt
from bson import ObjectId
from bson.errors import InvalidId
from django.conf import settings
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed

from .mongo import database


class MongoUser:
    def __init__(self, document):
        self.id = str(document['_id'])
        self.username = document['username']
        self.email = document['email']
        self.role = document.get('role', 'Team Member')
        self.organization_id = document.get('organization_id', '')
        self.department_id = document.get('department_id', '')
        self.section_id = document.get('section_id', '')
        self.team_ids = document.get('team_ids', [])
        self.project_ids = document.get('project_ids', [])
        self.is_active = document.get('is_active', True)
        self.is_authenticated = True


class MongoJWTAuthentication(BaseAuthentication):
    def authenticate(self, request):
        header = request.headers.get('Authorization', '')
        if not header:
            return None
        scheme, _, token = header.partition(' ')
        if scheme.lower() != 'bearer' or not token:
            raise AuthenticationFailed('Use Authorization: Bearer <access token>.')
        try:
            claims = jwt.decode(token, settings.SECRET_KEY, algorithms=['HS256'])
            if claims.get('token_type') != 'access':
                raise AuthenticationFailed('An access token is required.')
            user_id = ObjectId(claims['user_id'])
            document = database().users.find_one({'_id': user_id, 'is_active': True})
        except (jwt.InvalidTokenError, KeyError, TypeError, InvalidId):
            raise AuthenticationFailed('The access token is invalid or expired.')
        if not document:
            raise AuthenticationFailed('The user for this token is no longer active.')
        return MongoUser(document), claims

