"""Starter tasks and milestones for project templates."""

from datetime import datetime, timezone

from bson import ObjectId

from .mongo import database


PROJECT_TEMPLATES = {
    'Software delivery': {
        'milestones': ['Plan the release', 'Build and validate', 'Launch and review'],
        'tasks': ['Confirm scope and success measures', 'Break work into deliverable tasks', 'Review and test the release', 'Prepare launch and handover'],
    },
    'Construction': {
        'milestones': ['Design and permits', 'Construction', 'Inspection and handover'],
        'tasks': ['Confirm requirements and site access', 'Complete design and permit review', 'Track construction work packages', 'Complete safety and quality inspection'],
    },
    'Research': {
        'milestones': ['Research design', 'Data collection', 'Analysis and publication'],
        'tasks': ['Define the research question', 'Prepare the study protocol', 'Collect and validate data', 'Analyze findings and prepare report'],
    },
    'Event': {
        'milestones': ['Plan and book', 'Registration and promotion', 'Event delivery and review'],
        'tasks': ['Confirm goals, audience, and budget', 'Book venue and key suppliers', 'Launch registration and promotion', 'Deliver event and record follow-up actions'],
    },
}


def seed_project_template(request, project):
    """Create a small editable starting plan; Custom projects stay empty."""
    template = PROJECT_TEMPLATES.get(project.get('template'))
    if not template:
        return

    db = database()
    now = datetime.now(timezone.utc).isoformat()
    project_id = str(project['_id'])
    milestones = []
    for index, title in enumerate(template['milestones'], start=1):
        milestones.append({
            '_id': ObjectId(),
            'name': title,
            'project_id': project_id,
            'description': '',
            'status': 'Not started',
            'progress': 0,
            'organization_id': request.user.organization_id,
            'created_by': request.user.id,
            'created_at': now,
            'updated_at': now,
        })

    tasks = []
    for index, title in enumerate(template['tasks'], start=1):
        tasks.append({
            '_id': ObjectId(),
            'key': f"{project.get('key')}-{index:03d}",
            'title': title,
            'project_id': project_id,
            'project': project.get('name', ''),
            'status': 'Backlog',
            'priority': 'Medium',
            'completed': False,
            'progress': 0,
            'estimated_hours': 0,
            'actual_hours': 0,
            'organization_id': request.user.organization_id,
            'created_by': request.user.id,
            'created_at': now,
            'updated_at': now,
        })

    if milestones:
        db.milestones.insert_many(milestones)
    if tasks:
        db.tasks.insert_many(tasks)
