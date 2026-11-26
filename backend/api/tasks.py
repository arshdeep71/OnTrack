from datetime import date, datetime, timedelta, timezone

from celery import shared_task
from django.core.mail import send_mail

from .mongo import database
from .realtime import publish_notification


@shared_task
def create_deadline_reminders():
    """Notify assignees about tasks due today or tomorrow."""
    db = database()
    today = date.today()
    tomorrow = today + timedelta(days=1)
    due_tasks = db.tasks.find({'due_date': {'$in': [today.isoformat(), tomorrow.isoformat()]}})
    for task in due_tasks:
        user_id = task.get('assignee_id')
        if not user_id:
            continue
        query = {'type': 'deadline', 'task_id': str(task['_id']), 'user_id': user_id, 'reminder_date': today.isoformat()}
        if db.notifications.find_one(query):
            continue
        notification = {
            **query,
            'organization_id': task.get('organization_id', ''),
            'title': 'Task deadline reminder',
            'message': f"{task.get('title', 'Task')} is due {task['due_date']}.",
            'read': False,
            'created_at': datetime.now(timezone.utc).isoformat(),
        }
        result = db.notifications.insert_one(notification)
        notification['id'] = str(result.inserted_id)
        publish_notification(user_id, notification)
    return 'Deadline reminders checked.'


@shared_task
def send_weekly_reports():
    """Email reports to workspace users who opted in."""
    db = database()
    sent = 0
    for user in db.users.find({'is_active': True, 'weekly_report': True}):
        org = {'organization_id': user['organization_id']}
        projects = list(db.projects.find(org))
        tasks = list(db.tasks.find(org))
        open_risks = db.risks.count_documents({**org, 'status': {'$nin': ['Closed', 'Mitigated']}})
        completed = sum(bool(task.get('completed') or task.get('status') == 'Done') for task in tasks)
        body = (
            f"OnTrack weekly report for {user['username']}:\n\n"
            f"Projects: {len(projects)}\nCompleted tasks: {completed} of {len(tasks)}\n"
            f"Open risks: {open_risks}\n"
        )
        send_mail('Your OnTrack weekly project report', body, None, [user['email']], fail_silently=False)
        sent += 1
    return f'Sent {sent} weekly report emails.'
