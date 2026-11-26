# OnTrack backend

Django REST Framework serves the API. All OnTrack accounts, workspace settings, and project records are stored in MongoDB. SQLite is only used by Django's optional built-in admin.

## Run locally

1. Start MongoDB at `mongodb://127.0.0.1:27017`.
2. Copy `.env.example` to `.env` and set a private `DJANGO_SECRET_KEY`.
3. Run `python -m pip install -r requirements.txt`.
4. Run `python manage.py migrate` (for Django admin/session tables).
5. Run `python -m daphne -b 127.0.0.1 -p 8001 config.asgi:application`.

The frontend is a separate Vite app in `../frontend`. The API base URL is `http://127.0.0.1:8001/api/`.

## Login

`POST /api/auth/register/` accepts `{ "username", "email", "password", "organization" }` and creates a workspace Admin. `POST /api/auth/token/` accepts `{ "username", "password" }`. Both return MongoDB-backed user details and JWT access/refresh tokens. Send `Authorization: Bearer <access-token>` to protected endpoints. Refresh with `POST /api/auth/token/refresh/` and `{ "refresh": "..." }`.

## API modules

- Workspace and roles: `/api/organizations/me/`, `/api/users/`, `/api/teams/`.
- Projects, milestones, tasks: `/api/projects/`, `/api/milestones/`, `/api/tasks/`.
- Project cloning: `POST /api/projects/<id>/clone/` duplicates the project plan, tasks, milestones, and planned budgets with fresh IDs and reset progress. Admins and Project Managers can clone projects; actual expenses and time logs are not copied.
- Project templates: choose Software delivery, Construction, Research, or Event when creating a project to add editable starter tasks and milestones. Custom projects start empty.
- Sprint planning: `GET/POST /api/projects/<id>/sprints/`; start or complete with `POST /api/sprints/<id>/start/` and `/complete/`. Completing a sprint returns unfinished work to the project backlog.
- Task collaboration: `/api/tasks/<id>/comments/` supports threaded replies and `@username` notifications; `/api/tasks/<id>/history/` returns field changes.
- Recycle bin: `DELETE /api/<module>/<id>/` archives a record; `/api/recycle-bin/` lists archived records and `POST /api/recycle-bin/<module>/<id>/restore/` restores one.
- Money and staffing: `/api/budgets/`, `/api/expenses/`, `/api/time-logs/`, `/api/resources/`.
- Weekly timesheets: `GET /api/timesheets/?week=YYYY-MM-DD`, `POST /api/timesheets/submit/`, manager queue `GET /api/timesheets/approvals/`, and `POST /api/timesheets/<id>/decision/` with `decision=approve|return`.
- Change control: `/api/change-requests/` supports project-scoped requests; Admins and Project Managers decide a pending item with `POST /api/change-requests/<id>/decision/` and `{ "decision": "approve|reject", "note": "..." }`. Decisions and lessons learned use `/api/decisions/` and `/api/lessons/`.
- Risks and issues: `/api/risks/`, `/api/issues/`.
- Documents: `POST /api/documents/` with multipart fields `file` and `project_id`; download via `/api/documents/<id>/download/`.
- Alerts and audit: `/api/notifications/`, `/api/activity/`; WebSocket: `/ws/notifications/?token=<access-token>`.
- Dashboards and analytics: `/api/dashboard/`, `/api/analytics/portfolio/`, `/api/analytics/risk-heatmap/`, `/api/analytics/evm/<project-id>/`, `/api/analytics/health/<project-id>/`, `/api/analytics/critical-path/<project-id>/`, `/api/analytics/prediction/<project-id>/?schedule_change=10&cost_change=5`.
- Reports: `/api/reports/?export=json|csv|xlsx|pdf`; weekly summary: `/api/reports/weekly/`.

List routes accept GET and POST. Record routes accept GET, PATCH, and DELETE. Team roles restrict writes; Stakeholder and Executive roles are read-only. Every write is scoped to the signed-in user's workspace and recorded in the activity log.

## Scheduled work

Set `REDIS_URL` in `.env`, start Redis, and run `python -m celery -A config worker -l info --pool=solo` plus `python -m celery -A config beat -l info`. Beat checks deadlines hourly and sends opted-in weekly report emails. Configure SMTP variables in `.env` to send real email; the default email backend prints to the console. For local WebSockets without Redis, Django uses an in-memory channel layer; use Redis for multiple server processes.

## Code map

- `api/auth_views.py` and `api/authentication.py`: MongoDB users and JWT.
- `api/domain_views.py`: CRUD, permissions, dashboard calculations, and exports.
- `api/schemas.py`: fields accepted for each MongoDB record type.
- `api/files.py`: MongoDB GridFS upload/download.
- `api/tasks.py`: scheduled deadline reminders and weekly email reports.
- `api/consumers.py`: real-time notifications.
