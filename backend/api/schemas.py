"""Allowed fields and required fields for MongoDB records."""

SCHEMAS = {
    'projects': {
        'required': ['name', 'key'],
        'fields': {
            'name': 'text', 'key': 'text', 'owner': 'text', 'owner_id': 'text',
            'initials': 'text', 'color': 'color', 'progress': 'percent',
            'status': ('choice', ['On track', 'At risk', 'Delayed', 'Completed', 'On hold']),
            'due': 'text', 'start_date': 'text', 'end_date': 'text',
            'description': 'text', 'budget': 'number', 'currency': 'text',
            'template': ('choice', ['Custom', 'Software delivery', 'Construction', 'Research', 'Event']),
            'team_id': 'text', 'department_id': 'text', 'batch_id': 'text', 'section_id': 'text',
            'manager_id': 'text', 'member_ids': 'list', 'client_id': 'text', 'client_read_only': 'boolean',
        },
    },
    'milestones': {
        'required': ['name', 'project_id'],
        'fields': {'name': 'text', 'project_id': 'text', 'description': 'text', 'due_date': 'text', 'baseline_date': 'text', 'status': 'text', 'progress': 'percent', 'completed_at': 'text', 'submission_note': 'text', 'review_note': 'text', 'reviewed_by': 'text', 'reviewed_at': 'text'},
    },
    'tasks': {
        'required': ['key', 'title', 'project_id'],
        'fields': {
            'key': 'text', 'title': 'text', 'project_id': 'text', 'project': 'text',
            'description': 'text', 'assignee_id': 'text', 'assignee': 'text',
            'due': 'text', 'due_date': 'text', 'initials': 'text', 'color': 'color',
            'category': 'text', 'priority': ('choice', ['Lowest', 'Low', 'Medium', 'High', 'Highest']),
            'status': ('choice', ['Backlog', 'To Do', 'In Progress', 'In Review', 'Done', 'Submitted', 'Teacher Approved', 'Changes Requested']),
            'completed': 'boolean', 'progress': 'percent', 'estimated_hours': 'number',
            'actual_hours': 'number', 'duration_days': 'number', 'dependencies': 'list',
            'milestone_id': 'text', 'sprint_id': 'text', 'work_type': 'text',
            'parent_id': 'text', 'labels': 'list', 'story_points': 'number',
            'checklist': 'list', 'reporter': 'text',
            'team_id': 'text',
        },
    },
    'budgets': {
        'required': ['project_id', 'name', 'planned_amount'],
        'fields': {'project_id': 'text', 'name': 'text', 'planned_amount': 'number', 'currency': 'text', 'period_start': 'text', 'period_end': 'text', 'category': 'text'},
    },
    'expenses': {
        'required': ['project_id', 'amount', 'category'],
        'fields': {'project_id': 'text', 'amount': 'number', 'currency': 'text', 'category': 'text', 'description': 'text', 'expense_date': 'text', 'receipt_id': 'text', 'approved': 'boolean'},
    },
    'time_logs': {
        'required': ['project_id', 'hours', 'work_date'],
        'fields': {'project_id': 'text', 'task_id': 'text', 'hours': 'number', 'work_date': 'text', 'description': 'text', 'hourly_rate': 'number'},
    },
    'resources': {
        'required': ['name'],
        'fields': {'name': 'text', 'user_id': 'text', 'role': 'text', 'capacity_hours': 'number', 'allocated_hours': 'number', 'hourly_rate': 'number', 'project_ids': 'list', 'available_from': 'text', 'available_to': 'text'},
    },
    'teams': {
        'required': ['name'],
        'fields': {'name': 'text', 'description': 'text', 'member_ids': 'list', 'project_ids': 'list', 'team_lead_id': 'text', 'teacher_id': 'text', 'guide_id': 'text', 'department_id': 'text', 'batch_id': 'text', 'section_id': 'text'},
    },
    'departments': {
        'required': ['name'],
        'fields': {'name': 'text', 'code': 'text', 'head_id': 'text', 'teacher_ids': 'list', 'academic_year': 'text'},
    },
    'batches': {
        'required': ['name', 'department_id'],
        'fields': {'name': 'text', 'department_id': 'text', 'academic_year': 'text', 'start_date': 'text', 'end_date': 'text'},
    },
    'sections': {
        'required': ['name', 'batch_id'],
        'fields': {'name': 'text', 'batch_id': 'text', 'department_id': 'text', 'teacher_id': 'text', 'academic_year': 'text'},
    },
    'evaluations': {
        'required': ['project_id', 'student_id'],
        'fields': {'project_id': 'text', 'team_id': 'text', 'student_id': 'text', 'teacher_id': 'text', 'rubric': 'list', 'marks': 'number', 'max_marks': 'number', 'feedback': 'text', 'published': 'boolean'},
    },
    'peer_reviews': {
        'required': ['project_id', 'reviewee_id'],
        'fields': {'project_id': 'text', 'team_id': 'text', 'reviewer_id': 'text', 'reviewee_id': 'text', 'collaboration_score': 'score', 'contribution_score': 'score', 'feedback': 'text', 'anonymous': 'boolean', 'cycle': 'text'},
    },
    'meeting_notes': {
        'required': ['team_id', 'title'],
        'fields': {'team_id': 'text', 'title': 'text', 'meeting_date': 'text', 'notes': 'text', 'action_items': 'list'},
    },
    'risks': {
        'required': ['project_id', 'title'],
        'fields': {'project_id': 'text', 'title': 'text', 'description': 'text', 'probability': 'score', 'impact': 'score', 'status': ('choice', ['Open', 'Monitoring', 'Mitigated', 'Closed']), 'owner_id': 'text', 'response_plan': 'text', 'due_date': 'text'},
    },
    'issues': {
        'required': ['project_id', 'title'],
        'fields': {'project_id': 'text', 'title': 'text', 'description': 'text', 'severity': ('choice', ['Low', 'Medium', 'High', 'Critical']), 'status': ('choice', ['Open', 'In Progress', 'Resolved', 'Closed']), 'assignee_id': 'text', 'due_date': 'text'},
    },
    'change_requests': {
        'required': ['project_id', 'title'],
        'fields': {
            'project_id': 'text', 'title': 'text', 'description': 'text', 'reason': 'text',
            'raised_by': 'text', 'impact_schedule_days': 'number', 'impact_cost': 'number',
            'status': ('choice', ['Pending', 'Approved', 'Rejected']), 'review_note': 'text',
        },
    },
    'decisions': {
        'required': ['project_id', 'title'],
        'fields': {
            'project_id': 'text', 'title': 'text', 'description': 'text', 'decision_date': 'text',
            'owner': 'text', 'participants': 'list', 'linked_task_id': 'text', 'outcome': 'text',
        },
    },
    'lessons': {
        'required': ['project_id', 'title'],
        'fields': {
            'project_id': 'text', 'title': 'text', 'description': 'text', 'category': 'text',
            'owner': 'text', 'preventive_action': 'text', 'captured_at': 'text',
        },
    },
    'notifications': {
        'required': ['title', 'message'],
        'fields': {'title': 'text', 'message': 'text', 'type': 'text', 'read': 'boolean', 'user_id': 'text', 'project_id': 'text', 'link': 'text'},
    },
}

MANAGER_ONLY = {'projects', 'milestones', 'budgets', 'resources', 'teams', 'departments', 'batches', 'sections'}
READ_ONLY_ROLES = {'Stakeholder', 'Stakeholder/Client', 'Executive', 'Client'}
MANAGER_ROLES = {'Admin', 'Project Manager', 'HOD', 'Department Head'}
