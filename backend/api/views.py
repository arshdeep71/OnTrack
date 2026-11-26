from pymongo.errors import PyMongoError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .mongo import database


class HealthView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        try:
            database().command('ping')
            return Response({'status': 'ok', 'service': 'OnTrack API', 'database': 'MongoDB connected'})
        except PyMongoError:
            return Response({'status': 'error', 'service': 'OnTrack API', 'database': 'MongoDB unavailable'}, status=503)
