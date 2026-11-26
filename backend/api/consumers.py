from urllib.parse import parse_qs

import jwt
from asgiref.sync import sync_to_async
from bson import ObjectId
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.conf import settings

from .mongo import database


class NotificationConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        values = parse_qs(self.scope['query_string'].decode())
        token = values.get('token', [''])[0]
        try:
            claims = jwt.decode(token, settings.SECRET_KEY, algorithms=['HS256'])
            if claims.get('token_type') != 'access':
                raise jwt.InvalidTokenError
            user = await sync_to_async(database().users.find_one)({'_id': ObjectId(claims['user_id']), 'is_active': True})
        except Exception:
            user = None
        if not user:
            await self.close(code=4401)
            return
        self.group = f"ontrack_notifications_{user['_id']}"
        await self.channel_layer.group_add(self.group, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, 'group'):
            await self.channel_layer.group_discard(self.group, self.channel_name)

    async def notification_message(self, event):
        await self.send_json(event['notification'])
