from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer


def publish_notification(user_id, notification):
    layer = get_channel_layer()
    async_to_sync(layer.group_send)(
        f'ontrack_notifications_{user_id}',
        {'type': 'notification.message', 'notification': notification},
    )
