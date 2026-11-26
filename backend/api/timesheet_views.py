"""Weekly timesheet submission and manager approval endpoints."""

from datetime import date, datetime, timedelta, timezone

from bson import ObjectId
from bson.errors import InvalidId
from rest_framework.response import Response
from rest_framework.views import APIView

from .domain_views import MANAGER_ROLES, log_activity, org_filter, public_document
from .mongo import database


def week_bounds(raw_week=None):
    try:
        requested = date.fromisoformat(raw_week) if raw_week else datetime.now(timezone.utc).date()
    except (TypeError, ValueError):
        return None, None
    monday = requested - timedelta(days=requested.weekday())
    return monday, monday + timedelta(days=7)


class TimesheetView(APIView):
    def get(self, request):
        start, end = week_bounds(request.query_params.get('week'))
        if not start:
            return Response({'detail': 'Use a valid ISO date in the week parameter.'}, status=400)
        start_text, end_text = start.isoformat(), end.isoformat()
        db = database()
        query = {
            **org_filter(request),
            'user_id': request.user.id,
            'work_date': {'$gte': start_text, '$lt': end_text},
            'archived': {'$ne': True},
        }
        entries = list(db.time_logs.find(query).sort('work_date', 1))
        timesheet = db.timesheets.find_one({
            **org_filter(request), 'user_id': request.user.id, 'week_start': start_text,
        })
        hours = round(sum(float(entry.get('hours', 0)) for entry in entries), 2)
        return Response({
            'week_start': start_text,
            'week_end': (end - timedelta(days=1)).isoformat(),
            'hours': hours,
            'entries': [public_document(entry) for entry in entries],
            'timesheet_id': str(timesheet['_id']) if timesheet else None,
            'status': timesheet.get('status', 'draft') if timesheet else 'draft',
            'submitted_at': timesheet.get('submitted_at') if timesheet else None,
            'reviewed_at': timesheet.get('reviewed_at') if timesheet else None,
            'reviewer': timesheet.get('reviewer') if timesheet else None,
            'review_note': timesheet.get('review_note', '') if timesheet else '',
        })

    def post(self, request):
        if request.user.role in {'Stakeholder', 'Stakeholder/Client', 'Executive'}:
            return Response({'detail': 'Your role cannot submit time.'}, status=403)
        raw_week = request.data.get('week_start')
        start, end = week_bounds(raw_week)
        if not start or raw_week != start.isoformat():
            return Response({'detail': 'week_start must be the Monday of the week in YYYY-MM-DD format.'}, status=400)
        db = database()
        existing = db.timesheets.find_one({
            **org_filter(request), 'user_id': request.user.id, 'week_start': start.isoformat(),
        })
        if existing and existing.get('status') in {'submitted', 'approved'}:
            return Response({'detail': 'This week has already been submitted for approval.'}, status=409)
        entries = list(db.time_logs.find({
            **org_filter(request), 'user_id': request.user.id,
            'work_date': {'$gte': start.isoformat(), '$lt': end.isoformat()},
            'timesheet_status': {'$nin': ['submitted', 'approved']},
            'archived': {'$ne': True},
        }))
        if not entries:
            return Response({'detail': 'Add at least one time entry in this week before submitting.'}, status=400)
        now = datetime.now(timezone.utc).isoformat()
        total_hours = round(sum(float(entry.get('hours', 0)) for entry in entries), 2)
        record = {
            'organization_id': request.user.organization_id,
            'user_id': request.user.id,
            'username': request.user.username,
            'week_start': start.isoformat(),
            'week_end': (end - timedelta(days=1)).isoformat(),
            'hours': total_hours,
            'status': 'submitted',
            'submitted_at': now,
            'reviewed_at': None,
            'reviewer_id': None,
            'reviewer': None,
            'review_note': '',
            'updated_at': now,
        }
        if existing:
            db.timesheets.update_one({'_id': existing['_id']}, {'$set': record})
            timesheet_id = existing['_id']
        else:
            record['created_at'] = now
            timesheet_id = db.timesheets.insert_one(record).inserted_id
        entry_ids = [entry['_id'] for entry in entries]
        db.time_logs.update_many({'_id': {'$in': entry_ids}}, {'$set': {
            'timesheet_status': 'submitted', 'timesheet_id': str(timesheet_id), 'updated_at': now,
        }})
        log_activity(request, 'submitted', 'timesheets', timesheet_id, f"Submitted {total_hours:g} hours for week of {start.isoformat()}")
        return Response({'id': str(timesheet_id), **record}, status=200 if existing else 201)


class TimesheetApprovalsView(APIView):
    def get(self, request):
        if request.user.role not in MANAGER_ROLES:
            return Response({'detail': 'Only Admins and Project Managers can review timesheets.'}, status=403)
        rows = database().timesheets.find({
            **org_filter(request), 'status': 'submitted', 'archived': {'$ne': True},
        }).sort('submitted_at', 1).limit(500)
        return Response([public_document(row) for row in rows])


class TimesheetDecisionView(APIView):
    def post(self, request, timesheet_id):
        if request.user.role not in MANAGER_ROLES:
            return Response({'detail': 'Only Admins and Project Managers can review timesheets.'}, status=403)
        decision = request.data.get('decision')
        if decision not in {'approve', 'return'}:
            return Response({'detail': 'Choose approve or return.'}, status=400)
        note = request.data.get('note', '')
        if not isinstance(note, str) or len(note) > 1000:
            return Response({'detail': 'Review note must be 1000 characters or fewer.'}, status=400)
        try:
            object_id = ObjectId(timesheet_id)
        except (InvalidId, TypeError):
            return Response({'detail': 'Timesheet not found.'}, status=404)
        db = database()
        query = {'_id': object_id, **org_filter(request), 'status': 'submitted'}
        timesheet = db.timesheets.find_one(query)
        if not timesheet:
            return Response({'detail': 'Submitted timesheet not found.'}, status=404)
        now = datetime.now(timezone.utc).isoformat()
        status = 'approved' if decision == 'approve' else 'rejected'
        db.timesheets.update_one({'_id': object_id}, {'$set': {
            'status': status, 'reviewed_at': now, 'reviewer_id': request.user.id,
            'reviewer': request.user.username, 'review_note': note.strip(), 'updated_at': now,
        }})
        db.time_logs.update_many({
            **org_filter(request), 'timesheet_id': str(object_id),
        }, {'$set': {'timesheet_status': status, 'updated_at': now}})
        updated = db.timesheets.find_one({'_id': object_id})
        log_activity(request, status, 'timesheets', object_id, f"{status.title()} {timesheet.get('username')}'s week of {timesheet.get('week_start')}")
        notification = {
            'organization_id': request.user.organization_id,
            'user_id': timesheet['user_id'],
            'title': 'Timesheet approved' if decision == 'approve' else 'Timesheet returned',
            'message': f"Your timesheet for the week of {timesheet.get('week_start')} was {status}.",
            'type': 'timesheet', 'read': False, 'created_at': now,
        }
        db.notifications.insert_one(notification)
        from .realtime import publish_notification
        publish_notification(notification['user_id'], notification)
        return Response(public_document(updated))
