"""Keep MongoDB connection setup in one small, reusable module."""

from django.conf import settings
from pymongo import MongoClient

_client = None


def database():
    global _client
    if _client is None:
        _client = MongoClient(settings.MONGODB_URI, serverSelectionTimeoutMS=2000)
    return _client[settings.MONGODB_DATABASE]


def document_to_json(document):
    """Turn MongoDB's ObjectId into a string that JSON can return."""
    document['id'] = str(document.pop('_id'))
    return document
