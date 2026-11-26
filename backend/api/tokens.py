from datetime import datetime, timedelta, timezone

import jwt
from django.conf import settings


def create_token(user_id, token_type='access'):
    lifetime = timedelta(days=7) if token_type == 'refresh' else timedelta(minutes=60)
    now = datetime.now(timezone.utc)
    return jwt.encode({
        'user_id': str(user_id),
        'token_type': token_type,
        'iat': now,
        'exp': now + lifetime,
    }, settings.SECRET_KEY, algorithm='HS256')

