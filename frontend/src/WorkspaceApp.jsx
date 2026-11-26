import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, ArrowDownToLine, ArrowRight, Bell, BriefcaseBusiness, CalendarDays, Check, ChevronDown, CircleHelp, Clock3, FileText, FolderKanban, Gauge, LayoutDashboard, ListTodo, LogOut, MoreHorizontal, Plus, Search, Settings, ShieldAlert, Trash2, Upload, Users, Wallet, X } from 'lucide-react';
import { ACCESS_KEY, API, REFRESH_KEY, USER_KEY, request } from './AuthPages.jsx';
import './workspace.css';
import './task-detail.css';
import './sprints.css';
import './timesheets.css';

const nav = [
  { group: 'WORKSPACE', items: [['For you', LayoutDashboard], ['Projects', FolderKanban], ['My work', ListTodo], ['Board', Check], ['Backlog', ListTodo], ['Sprints', CalendarDays], ['Timeline', CalendarDays]] },
  { group: 'PLAN & TRACK', items: [['Teams', Users], ['Budget & expenses', Wallet], ['Expenses', Wallet], ['Time tracking', Clock3], ['Resources', BriefcaseBusiness], ['Risks & issues', ShieldAlert], ['Issues', AlertTriangle], ['Change requests', BriefcaseBusiness], ['Decision log', FileText], ['Lessons learned', FileText]] },
  { group: 'ACADEMIC STRUCTURE', items: [['Departments', Users], ['Batches', CalendarDays], ['Sections', LayoutDashboard], ['Members', Users]] },
  { group: 'INSIGHTS', items: [['Analytics', Gauge], ['Reports', FileText], ['Documents', FileText], ['Activity log', Activity], ['Settings', Settings]] },
  { group: 'ADMINISTRATION', items: [['Recycle bin', Trash2]] },
];

const portalPages = {
  Education: {
    Admin: ['For you', 'Overview', 'Departments', 'Batches', 'Sections', 'Members', 'Teams', 'Projects', 'Reports', 'Analytics', 'Documents', 'Activity log', 'Settings'],
    HOD: ['For you', 'Overview', 'Departments', 'Batches', 'Sections', 'Members', 'Teams', 'Projects', 'Reports', 'Analytics', 'Activity log'],
    Teacher: ['For you', 'Members', 'Projects', 'Teams', 'My work', 'Board', 'Timeline', 'Time tracking', 'Risks & issues', 'Evaluations', 'Documents', 'Reports'],
    'Team Lead': ['For you', 'Projects', 'Teams', 'My work', 'Board', 'Backlog', 'Timeline', 'Time tracking', 'Meeting notes', 'Risks & issues', 'Documents'],
    Student: ['For you', 'Teams', 'My work', 'Board', 'Timeline', 'Time tracking', 'Peer reviews', 'Evaluations', 'Documents'],
  },
  'Private company': {
    Executive: ['For you', 'Overview', 'Projects', 'Analytics', 'Reports', 'Risks & issues', 'Documents', 'Activity log'],
    'Department Head': ['For you', 'Projects', 'Teams', 'Resources', 'Expenses', 'Reports', 'Analytics', 'Risks & issues'],
    'Project Manager': null,
    'Team Member': ['For you', 'Projects', 'My work', 'Board', 'Backlog', 'Timeline', 'Time tracking', 'Documents', 'Risks & issues', 'Teams'],
    Client: ['For you', 'Projects', 'Timeline', 'Reports'],
    'Stakeholder/Client': ['For you', 'Projects', 'Timeline', 'Reports'],
  },
  Government: {
    Executive: ['For you', 'Overview', 'Projects', 'Analytics', 'Reports', 'Risks & issues', 'Documents', 'Activity log'],
    'Department Head': ['For you', 'Projects', 'Teams', 'Resources', 'Expenses', 'Reports', 'Analytics', 'Risks & issues'],
    'Project Manager': null,
    'Team Member': ['For you', 'Projects', 'My work', 'Board', 'Backlog', 'Timeline', 'Time tracking', 'Documents', 'Risks & issues', 'Teams'],
    Client: ['For you', 'Projects', 'Timeline', 'Reports'],
    'Stakeholder/Client': ['For you', 'Projects', 'Timeline', 'Reports'],
  },
};

const educationTours = {
  Admin: [
    ['Overview', 'Start here for a university-wide snapshot of teams, delivery health, and pending reviews.'],
    ['Departments', 'Create departments and assign each department head.'],
    ['Batches', 'Add an academic batch under its department, with the academic year and dates.'],
    ['Sections', 'Create sections inside a batch and assign a teacher to each section.'],
    ['Members', 'Invite HODs, teachers, team leads, and students. Invitees set their own passwords.'],
    ['Teams', 'Create teams of 4–5 students, assign a team lead, and select a teacher guide.'],
    ['Projects', 'Give each team its single project, then add milestones and work items.'],
    ['Reports', 'Export current workspace reports for review and presentation.'],
  ],
  HOD: [
    ['Overview', 'Review department team health, overdue tasks, and milestones waiting for review.'],
    ['Departments', 'Check the department and its academic-year information.'],
    ['Batches', 'Organize project work by academic batch.'],
    ['Sections', 'Review sections and their assigned teachers.'],
    ['Members', 'Invite teachers, team leads, or students into the university.'],
    ['Teams', 'Monitor teams in your department and open a team to inspect progress.'],
    ['Reports', 'Export department progress for reporting.'],
  ],
  Teacher: [
    ['Members', 'Invite students into a section you teach.'],
    ['Teams', 'Form teams from students in your assigned sections and assign a guide.'],
    ['Projects', 'Review the projects assigned to the teams you guide.'],
    ['My work', 'See tasks and work items available to your role.'],
    ['Timeline', 'Review milestones and approve, return, or request changes on submissions.'],
    ['Evaluations', 'Enter marks and feedback for student project work.'],
    ['Reports', 'Export available project and department summaries.'],
  ],
  'Team Lead': [
    ['Projects', 'Open the project assigned to your team.'],
    ['My work', 'Break project work into tasks and assign them to team members.'],
    ['Board', 'Move tasks through To Do, In Progress, and Submitted.'],
    ['Backlog', 'Keep upcoming work organized before it is started.'],
    ['Timeline', 'Track project milestones and submit completed milestones for teacher review.'],
    ['Time tracking', 'Log work hours for the current week.'],
    ['Risks & issues', 'Record blockers early so your teacher can help.'],
  ],
  Student: [
    ['My work', 'Find your assigned tasks and update their progress.'],
    ['Board', 'View your team board and submit completed tasks for review.'],
    ['Time tracking', 'Record the hours you spent on project work.'],
    ['Peer reviews', 'Submit feedback about teammates when a review cycle is open.'],
    ['Evaluations', 'View marks and feedback published by your teacher.'],
    ['Documents', 'Open files shared with your project team.'],
  ],
};

function navigationFor(profile, role, modules = {}) {
  const configuredPages = portalPages[profile]?.[role];
  return nav.map(group => ({ ...group, items: group.items.filter(([label]) => {
    if (configuredPages && !configuredPages.includes(label)) return false;
    if (profile === 'Education' && ['Budget & expenses', 'Expenses'].includes(label)) return false;
    if (modules.budget === false && ['Budget & expenses', 'Expenses'].includes(label)) return false;
    return true;
  }) })).filter(group => group.items.length);
}

const resources = {
  Projects: { endpoint: '/projects/', label: 'Project', fields: [
    { name: 'name', label: 'Project name', required: true }, { name: 'key', label: 'Project key', required: true }, { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'status', label: 'Health status', type: 'select', options: ['On track', 'At risk', 'Delayed', 'Completed', 'On hold'] }, { name: 'template', label: 'Project template', type: 'select', options: ['Custom', 'Software delivery', 'Construction', 'Research', 'Event'] }, { name: 'owner', label: 'Project owner' },
    { name: 'start_date', label: 'Start date', type: 'date' }, { name: 'end_date', label: 'Target date', type: 'date' }, { name: 'budget', label: 'Budget', type: 'number' },
    { name: 'team_id', label: 'Team ID' }, { name: 'department_id', label: 'Department ID' }, { name: 'batch_id', label: 'Batch ID' }, { name: 'section_id', label: 'Section ID' }, { name: 'manager_id', label: 'Project manager user ID' }, { name: 'member_ids', label: 'Member user IDs (comma separated)', type: 'list' }, { name: 'client_id', label: 'Optional client user ID' }, { name: 'client_read_only', label: 'Client access is read-only', type: 'checkbox' },
  ], columns: ['name', 'key', 'status', 'progress', 'owner', 'end_date'] },
  'My work': { endpoint: '/tasks/', label: 'Task', fields: [
    { name: 'title', label: 'Task title', required: true }, { name: 'key', label: 'Work item key', required: true }, { name: 'project_id', label: 'Project', type: 'project', required: true },
    { name: 'description', label: 'Description', type: 'textarea' }, { name: 'status', label: 'Status', type: 'select', options: ['Backlog', 'To Do', 'In Progress', 'In Review', 'Done'] },
    { name: 'priority', label: 'Priority', type: 'select', options: ['Lowest', 'Low', 'Medium', 'High', 'Highest'] }, { name: 'assignee', label: 'Assignee' },
    { name: 'due_date', label: 'Due date', type: 'date' }, { name: 'estimated_hours', label: 'Estimate (hours)', type: 'number' }, { name: 'actual_hours', label: 'Hours worked', type: 'number' }, { name: 'assignee_id', label: 'Assignee user ID' }, { name: 'team_id', label: 'Team ID' }, { name: 'dependencies', label: 'Dependency IDs or keys (comma separated)', type: 'list' }, { name: 'milestone_id', label: 'Milestone ID' },
  ], columns: ['key', 'title', 'project', 'status', 'priority', 'due_date'] },
  Timeline: { endpoint: '/milestones/', label: 'Milestone', fields: [
    { name: 'name', label: 'Milestone name', required: true }, { name: 'project_id', label: 'Project', type: 'project', required: true }, { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'due_date', label: 'Due date', type: 'date' }, { name: 'status', label: 'Status' }, { name: 'progress', label: 'Progress (%)', type: 'number' },
  ], columns: ['name', 'project_id', 'status', 'progress', 'due_date'] },
  Teams: { endpoint: '/teams/', label: 'Team', fields: [{ name: 'name', label: 'Team name', required: true }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'department_id', label: 'Department ID' }, { name: 'batch_id', label: 'Batch ID' }, { name: 'section_id', label: 'Section ID' }, { name: 'teacher_id', label: 'Section teacher user ID' }, { name: 'guide_id', label: 'Team guide teacher user ID' }, { name: 'team_lead_id', label: 'Team lead user ID' }, { name: 'member_ids', label: 'Student/member user IDs (comma separated)', type: 'list' }], columns: ['name', 'section_id', 'guide_id', 'team_lead_id'] },
  Departments: { endpoint: '/departments/', label: 'Department', fields: [{ name: 'name', label: 'Department name', required: true }, { name: 'code', label: 'Department code' }, { name: 'head_id', label: 'HOD user ID' }, { name: 'academic_year', label: 'Academic year' }], columns: ['name', 'code', 'head_id', 'academic_year'] },
  Batches: { endpoint: '/batches/', label: 'Batch', fields: [{ name: 'name', label: 'Batch name', required: true }, { name: 'department_id', label: 'Department ID', required: true }, { name: 'academic_year', label: 'Academic year' }, { name: 'start_date', label: 'Start date', type: 'date' }, { name: 'end_date', label: 'End date', type: 'date' }], columns: ['name', 'department_id', 'academic_year', 'start_date', 'end_date'] },
  Sections: { endpoint: '/sections/', label: 'Section', fields: [{ name: 'name', label: 'Section name', required: true }, { name: 'batch_id', label: 'Batch ID', required: true }, { name: 'department_id', label: 'Department ID' }, { name: 'teacher_id', label: 'Section teacher user ID' }, { name: 'academic_year', label: 'Academic year' }], columns: ['name', 'batch_id', 'teacher_id', 'academic_year'] },
  Members: { endpoint: '/education/invitations/', label: 'Invitation', fields: [{ name: 'email', label: 'Email address', required: true }, { name: 'role', label: 'Role', type: 'select', options: ['HOD', 'Teacher', 'Team Lead', 'Student'] }, { name: 'section_id', label: 'Section ID for student invitations' }], columns: ['email', 'role', 'section_id', 'expires_at'] },
  Evaluations: { endpoint: '/evaluations/', label: 'Evaluation', fields: [{ name: 'project_id', label: 'Project', type: 'project', required: true }, { name: 'team_id', label: 'Team ID' }, { name: 'student_id', label: 'Student user ID', required: true }, { name: 'rubric', label: 'Rubric criteria (comma separated)', type: 'list' }, { name: 'marks', label: 'Marks awarded', type: 'number' }, { name: 'max_marks', label: 'Maximum marks', type: 'number' }, { name: 'feedback', label: 'Teacher feedback', type: 'textarea' }, { name: 'published', label: 'Published', type: 'checkbox' }], columns: ['student_id', 'project_id', 'marks', 'max_marks', 'published', 'feedback'] },
  'Peer reviews': { endpoint: '/peer-reviews/', label: 'Peer review', fields: [{ name: 'project_id', label: 'Project', type: 'project', required: true }, { name: 'team_id', label: 'Team ID' }, { name: 'reviewee_id', label: 'Teammate user ID', required: true }, { name: 'collaboration_score', label: 'Collaboration (1–5)', type: 'number' }, { name: 'contribution_score', label: 'Contribution (1–5)', type: 'number' }, { name: 'feedback', label: 'Feedback', type: 'textarea' }, { name: 'anonymous', label: 'Anonymous', type: 'checkbox' }, { name: 'cycle', label: 'Review period' }], columns: ['reviewee_id', 'project_id', 'collaboration_score', 'contribution_score', 'cycle'] },
  'Meeting notes': { endpoint: '/meeting-notes/', label: 'Meeting note', fields: [{ name: 'team_id', label: 'Team ID', required: true }, { name: 'title', label: 'Meeting title', required: true }, { name: 'meeting_date', label: 'Meeting date', type: 'date' }, { name: 'notes', label: 'Notes', type: 'textarea' }, { name: 'action_items', label: 'Action items (comma separated)', type: 'list' }], columns: ['title', 'team_id', 'meeting_date', 'action_items'] },
  'Budget & expenses': { endpoint: '/budgets/', label: 'Budget', fields: [
    { name: 'name', label: 'Budget name', required: true }, { name: 'project_id', label: 'Project', type: 'project', required: true }, { name: 'planned_amount', label: 'Planned amount', type: 'number', required: true }, { name: 'currency', label: 'Currency' }, { name: 'category', label: 'Category' }, { name: 'period_start', label: 'Period start', type: 'date' }, { name: 'period_end', label: 'Period end', type: 'date' },
  ], columns: ['name', 'project_id', 'category', 'planned_amount', 'currency'] },
  Expenses: { endpoint: '/expenses/', label: 'Expense', fields: [{ name: 'project_id', label: 'Project', type: 'project', required: true }, { name: 'amount', label: 'Amount', type: 'number', required: true }, { name: 'currency', label: 'Currency' }, { name: 'category', label: 'Category', required: true }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'expense_date', label: 'Expense date', type: 'date' }], columns: ['project_id', 'amount', 'currency', 'category', 'description', 'expense_date'] },
  'Time tracking': { endpoint: '/time-logs/', label: 'Time entry', fields: [
    { name: 'project_id', label: 'Project', type: 'project', required: true }, { name: 'task_id', label: 'Task ID' }, { name: 'hours', label: 'Hours', type: 'number', required: true }, { name: 'work_date', label: 'Work date', type: 'date', required: true }, { name: 'description', label: 'Work description', type: 'textarea' },
  ], columns: ['project_id', 'task_id', 'hours', 'work_date', 'description'] },
  Resources: { endpoint: '/resources/', label: 'Resource', fields: [{ name: 'name', label: 'Name', required: true }, { name: 'role', label: 'Role' }, { name: 'capacity_hours', label: 'Weekly capacity (hours)', type: 'number' }, { name: 'allocated_hours', label: 'Allocated hours', type: 'number' }], columns: ['name', 'role', 'capacity_hours', 'allocated_hours'] },
  'Risks & issues': { endpoint: '/risks/', label: 'Risk', fields: [
    { name: 'title', label: 'Risk title', required: true }, { name: 'project_id', label: 'Project', type: 'project', required: true }, { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'probability', label: 'Probability (1–5)', type: 'select', options: ['1', '2', '3', '4', '5'] }, { name: 'impact', label: 'Impact (1–5)', type: 'select', options: ['1', '2', '3', '4', '5'] },
    { name: 'status', label: 'Status', type: 'select', options: ['Open', 'Monitoring', 'Mitigated', 'Closed'] }, { name: 'response_plan', label: 'Mitigation plan', type: 'textarea' }, { name: 'due_date', label: 'Review date', type: 'date' },
  ], columns: ['title', 'project_id', 'probability', 'impact', 'status', 'due_date'] },
  Issues: { endpoint: '/issues/', label: 'Issue', fields: [{ name: 'title', label: 'Issue title', required: true }, { name: 'project_id', label: 'Project', type: 'project', required: true }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'severity', label: 'Severity', type: 'select', options: ['Low', 'Medium', 'High', 'Critical'] }, { name: 'status', label: 'Status', type: 'select', options: ['Open', 'In Progress', 'Resolved', 'Closed'] }, { name: 'due_date', label: 'Due date', type: 'date' }], columns: ['title', 'project_id', 'severity', 'status', 'due_date'] },
  'Change requests': { endpoint: '/change-requests/', label: 'Change request', fields: [{ name: 'project_id', label: 'Project', type: 'project', required: true }, { name: 'title', label: 'Request title', required: true }, { name: 'description', label: 'Requested change', type: 'textarea' }, { name: 'reason', label: 'Business reason', type: 'textarea' }, { name: 'impact_schedule_days', label: 'Schedule impact (days)', type: 'number' }, { name: 'impact_cost', label: 'Cost impact', type: 'number' }], columns: ['title', 'project_id', 'raised_by', 'impact_schedule_days', 'impact_cost', 'status'] },
  'Decision log': { endpoint: '/decisions/', label: 'Decision', fields: [{ name: 'project_id', label: 'Project', type: 'project', required: true }, { name: 'title', label: 'Decision title', required: true }, { name: 'description', label: 'Context', type: 'textarea' }, { name: 'outcome', label: 'Decision made', type: 'textarea' }, { name: 'owner', label: 'Decision owner' }, { name: 'decision_date', label: 'Decision date', type: 'date' }, { name: 'participants', label: 'Participants (comma separated)' }], columns: ['title', 'project_id', 'owner', 'decision_date', 'outcome'] },
  'Lessons learned': { endpoint: '/lessons/', label: 'Lesson', fields: [{ name: 'project_id', label: 'Project', type: 'project', required: true }, { name: 'title', label: 'Lesson title', required: true }, { name: 'description', label: 'What happened', type: 'textarea' }, { name: 'category', label: 'Category' }, { name: 'owner', label: 'Owner' }, { name: 'preventive_action', label: 'Preventive action', type: 'textarea' }], columns: ['title', 'project_id', 'category', 'owner', 'created_at'] },
};

const boardStatuses = ['Backlog', 'To Do', 'In Progress', 'In Review', 'Done'];
const educationBoardStatuses = ['To Do', 'In Progress', 'Submitted', 'Teacher Approved', 'Changes Requested'];
function canManageResource(user, org, resource) {
  if (!user || !resource || ['Client', 'Stakeholder/Client', 'Stakeholder', 'Executive'].includes(user.role)) return false;
  if (org?.profile === 'Education') {
    const permissions = {
      Admin: '*', HOD: '*', Teacher: ['Members', 'Teams', 'Projects', 'Timeline', 'Evaluations', 'My work', 'Risks & issues'],
      'Team Lead': ['My work', 'Timeline', 'Meeting notes', 'Risks & issues'],
      Student: ['Peer reviews'],
    };
    return permissions[user.role] === '*' || permissions[user.role]?.includes(resource) || false;
  }
  if (user.role === 'Team Member') return false;
  if (user.role === 'Department Head') return ['Teams', 'Expenses', 'Risks & issues', 'Issues', 'Resources'].includes(resource);
  return ['Admin', 'Project Manager'].includes(user.role);
}
function mondayOf(dateValue) { const value=new Date(`${dateValue}T12:00:00`); value.setDate(value.getDate()-((value.getDay()+6)%7)); return `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`; }
function currentWeekMonday() { return mondayOf(new Date().toLocaleDateString('en-CA')); }
const labelFor = key => key.replaceAll('_', ' ').replace(/\b\w/g, char => char.toUpperCase());
const display = (value, key) => {
  if (value === null || value === undefined || value === '') return '—';
  if (key === 'project_id' && typeof value === 'string') return value;
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

function clearSession() { [ACCESS_KEY, REFRESH_KEY, USER_KEY].forEach(key => localStorage.removeItem(key)); window.location.assign('/login'); }

export default function WorkspaceApp() {
  const [active, setActive] = useState(window.location.pathname === '/dashboard' ? 'Overview' : 'For you');
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; } });
  const [org, setOrg] = useState(null);
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [sprintProject, setSprintProject] = useState('');
  const [sprints, setSprints] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState(false);
  const [modalConfig, setModalConfig] = useState(null);
  const [editRow, setEditRow] = useState(null);
  const [saveBusy, setSaveBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({});
  const [inviteLink, setInviteLink] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [analytics, setAnalytics] = useState({});
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showTour, setShowTour] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [taskComments, setTaskComments] = useState([]);
  const [taskHistory, setTaskHistory] = useState([]);
  const [taskDetailLoading, setTaskDetailLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [timesheetWeek, setTimesheetWeek] = useState(currentWeekMonday);
  const [timesheet, setTimesheet] = useState(null);
  const [timesheetApprovals, setTimesheetApprovals] = useState([]);

  const projectName = useCallback((id) => projects.find(project => project.id === id)?.name || id || '—', [projects]);
  const loadShell = useCallback(async () => {
    const [me, projectRows, taskRows, organization, summary, inbox] = await Promise.all([
      request('/auth/me/'), request('/projects/'), request('/tasks/'), request('/organizations/me/'), request('/dashboard/'), request('/notifications/'),
    ]);
    setUser(me); localStorage.setItem(USER_KEY, JSON.stringify(me));
    setProjects(Array.isArray(projectRows) ? projectRows : []); setTasks(Array.isArray(taskRows) ? taskRows : []);
    setOrg(organization); setDashboard(summary); setNotifications(Array.isArray(inbox) ? inbox : []);
  }, []);

  async function loadTimesheetData(week=timesheetWeek, role=user?.role) {
    const isManager=['Admin','Project Manager'].includes(role);
    const [summary, approvals]=await Promise.all([
      request(`/timesheets/?week=${encodeURIComponent(week)}`),
      isManager?request('/timesheets/approvals/'):Promise.resolve([]),
    ]);
    setTimesheet(summary); setTimesheetApprovals(Array.isArray(approvals)?approvals:[]);
  }

  useEffect(() => {
    if (!localStorage.getItem(ACCESS_KEY)) { window.location.replace('/login'); return; }
    document.title = 'OnTrack workspace';
    loadShell().catch(err => { setError(err.message); if (err.message.toLowerCase().includes('credential') || err.message.toLowerCase().includes('token')) clearSession(); }).finally(() => setLoading(false));
    const token = localStorage.getItem(ACCESS_KEY);
    const socketBase = API.startsWith('http')
      ? API.replace(/^http/, 'ws').replace(/\/api$/, '')
      : `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}`;
    const socketUrl = `${socketBase}/ws/notifications/?token=${encodeURIComponent(token)}`;
    let socket;
    try {
      socket = new WebSocket(socketUrl);
      socket.onmessage = event => { try { const message = JSON.parse(event.data); setNotifications(current => [message, ...current]); } catch { /* ignore malformed event */ } };
    } catch { /* API remains usable if WebSocket is unavailable */ }
    return () => socket?.close();
  }, [loadShell]);

  useEffect(() => { if (projects.length && !projects.some(project=>project.id===sprintProject)) setSprintProject(projects[0].id); else if (!projects.length && sprintProject) setSprintProject(''); }, [sprintProject, projects]);

  useEffect(() => {
    if (active==='Time tracking') loadTimesheetData().catch(err=>setError(err.message));
  }, [active, timesheetWeek, user?.role]);

  const resource = resources[active];
  const fetchResource = useCallback(async (config) => {
    if (!config) { setRows([]); return; }
    setLoading(true); setError('');
    try { const endpoint = active === 'My work' && user?.role === 'Student' && config.endpoint === '/tasks/' ? '/tasks/?my=true' : config.endpoint; const result = await request(endpoint); setRows(Array.isArray(result) ? result : []); }
    catch (err) { setError(err.message); setRows([]); }
    finally { setLoading(false); }
  }, [active, user?.role]);

  useEffect(() => {
    if (resource) fetchResource(resource);
    else if (active === 'Analytics') {
      setLoading(true); setError('');
      Promise.all([request('/analytics/portfolio/'), request('/analytics/risk-heatmap/')])
        .then(([portfolio, heatmap]) => setAnalytics({ portfolio, heatmap }))
        .catch(err => setError(err.message)).finally(() => setLoading(false));
    } else if (active === 'Sprints' && sprintProject) {
      setLoading(true); setError('');
      request(`/projects/${sprintProject}/sprints/`).then(result=>setSprints(Array.isArray(result)?result:[])).catch(err=>setError(err.message)).finally(()=>setLoading(false));
    } else if (active === 'Documents') fetchResource({ endpoint: '/documents/' });
    else if (active === 'Recycle bin') { setLoading(true); setError(''); request('/recycle-bin/').then(result=>setRows(Array.isArray(result)?result:[])).catch(err=>setError(err.message)).finally(()=>setLoading(false)); }
    else if (active === 'Activity log') fetchResource({ endpoint: '/activity/' });
    else if (active === 'Overview') { setLoading(true); request('/dashboard/').then(setDashboard).catch(err => setError(err.message)).finally(() => setLoading(false)); }
  }, [active, resource, fetchResource, sprintProject]);

  const initials = (user?.username || 'OT').split(/[\s._-]+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join('');
  const activeTasks = tasks.filter(task => `${task.title} ${task.key} ${task.project || ''}`.toLowerCase().includes(query.toLowerCase()));
  const activeProjects = projects.filter(project => `${project.name} ${project.key} ${project.status || ''}`.toLowerCase().includes(query.toLowerCase()));
  const visibleRows = useMemo(() => rows.filter(row => Object.values(row).some(value => String(value ?? '').toLowerCase().includes(query.toLowerCase()))), [rows, query]);

  function openCreate(configOrEvent = resource) { let config = configOrEvent?.fields ? configOrEvent : resource; if (!config) return; if (config.endpoint === '/education/invitations/') { const roles = user?.role === 'Teacher' ? ['Student'] : user?.role === 'HOD' ? ['Teacher', 'Team Lead', 'Student'] : ['HOD', 'Teacher', 'Team Lead', 'Student']; config = { ...config, fields: config.fields.map(field => field.name === 'role' ? { ...field, options: roles } : field) }; } setModalConfig(config); setEditRow(null); setForm({}); setFormError(''); setModal(true); }
  function openEdit(row, config = resource) { if (!config) return; setModalConfig(config); setEditRow(row); setForm(Object.fromEntries((config.fields || []).map(field => [field.name, field.type === 'date' ? String(row[field.name] || '').slice(0, 10) : row[field.name] ?? '']))); setFormError(''); setModal(true); }
  async function saveRecord(event) {
    event.preventDefault(); setSaveBusy(true); setFormError('');
    const config = modalConfig;
    const payload = {};
      for (const field of config.fields) {
      const raw = form[field.name];
        if (field.type === 'checkbox') { payload[field.name] = Boolean(raw); continue; }
        if (raw === '' || raw === undefined || raw === null) continue;
        payload[field.name] = field.type==='list'||field.name==='participants'?raw.split(',').map(name=>name.trim()).filter(Boolean):field.type === 'number' || ['probability','impact'].includes(field.name) ? Number(raw) : raw;
    }
    try {
      const saved = await request(`${config.endpoint}${editRow ? `${editRow.id}/` : ''}`, { method: editRow ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
      if (config.endpoint === '/education/invitations/') setInviteLink(saved.invite_url || '');
      setModal(false); await fetchResource(resource || config); await loadShell(); if(active==='Time tracking')await loadTimesheetData();
    } catch (err) { setFormError(err.message); }
    finally { setSaveBusy(false); }
  }

  async function milestoneAction(row, action) {
    try {
      const note = window.prompt(action === 'submit' ? 'Add a short submission note (optional):' : 'Add teacher feedback (optional):') || '';
      await request(`/milestones/${row.id}/${action}/`, {
        method: 'POST', body: JSON.stringify(action === 'submit' ? { submission_note: note } : { review_note: note }),
      });
      await fetchResource(resource); await loadShell();
    } catch (err) { setError(err.message); }
  }

  async function updateTask(task, changes) {
    try {
      const changed = await request(`/tasks/${task.id}/`, { method: 'PATCH', body: JSON.stringify(changes) });
      setTasks(current => current.map(item => item.id === task.id ? changed : item));
      setRows(current => current.map(item => item.id === task.id ? changed : item));
      await loadShell();
    } catch (err) { setError(err.message); }
  }

  async function archiveRecord(row, config = resource) {
    if (!config || !row?.id) return;
    try { await request(`${config.endpoint}${row.id}/`, { method: 'DELETE' }); await fetchResource(config); await loadShell(); }
    catch (err) { setError(err.message); }
  }

  async function cloneProject(row) {
    try {
      const result = await request(`/projects/${row.id}/clone/`, { method: 'POST', body: JSON.stringify({}) });
      await fetchResource(resources.Projects);
      await loadShell();
      setActive('Projects');
      setError('');
      if (result?.project) setRows(current => [result.project, ...current.filter(project => project.id !== result.project.id)]);
    } catch (err) { setError(err.message); }
  }

  async function restoreRecord(row) {
    try { await request(`/recycle-bin/${row.resource}/${row.id}/restore/`, { method: 'POST' }); const restored=await request('/recycle-bin/'); setRows(Array.isArray(restored)?restored:[]); await loadShell(); }
    catch (err) { setError(err.message); }
  }

  async function createSprint(payload) {
    const created=await request(`/projects/${sprintProject}/sprints/`,{method:'POST',body:JSON.stringify(payload)}); setSprints(current=>[created,...current]); await loadShell();
  }

  async function sprintAction(sprint, action) {
    try { const changed=await request(`/sprints/${sprint.id}/${action}/`,{method:'POST'}); setSprints(current=>current.map(item=>item.id===changed.id?changed:item)); await loadShell(); }
    catch (err) { setError(err.message); }
  }

  async function assignSprintTask(task,sprintId) {
    await updateTask(task,{sprint_id:sprintId||''});
  }

  async function submitTimesheet() {
    await request('/timesheets/submit/',{method:'POST',body:JSON.stringify({week_start:timesheetWeek})});
    await loadTimesheetData();
  }

  async function reviewTimesheet(sheet,decision) {
    try { await request(`/timesheets/${sheet.id}/decision/`,{method:'POST',body:JSON.stringify({decision})}); await loadTimesheetData(); }
    catch(err) { setError(err.message); }
  }

  async function decideChangeRequest(row,decision) {
    try { await request(`/change-requests/${row.id}/decision/`,{method:'POST',body:JSON.stringify({decision})}); await fetchResource(resource); await loadShell(); }
    catch(err) { setError(err.message); }
  }

  async function openTask(task) {
    setSelectedTask(task); setTaskComments([]); setTaskHistory([]); setCommentText(''); setTaskDetailLoading(true);
    try {
      const [comments, history] = await Promise.all([request(`/tasks/${task.id}/comments/`), request(`/tasks/${task.id}/history/`)]);
      setTaskComments(Array.isArray(comments) ? comments : []); setTaskHistory(Array.isArray(history) ? history : []);
    } catch (err) { setError(err.message); }
    finally { setTaskDetailLoading(false); }
  }

  async function addTaskComment(event, parentId = null) {
    event.preventDefault(); if (!selectedTask || !commentText.trim()) return;
    setCommentBusy(true);
    try {
      const comment = await request(`/tasks/${selectedTask.id}/comments/`, { method: 'POST', body: JSON.stringify({ body: commentText.trim(), parent_id: parentId }) });
      setTaskComments(current => [...current, comment]); setCommentText('');
    } catch (err) { setError(err.message); }
    finally { setCommentBusy(false); }
  }

  async function uploadDocument(event) {
    event.preventDefault(); const formElement = event.currentTarget; const selected = formElement.elements.file.files[0];
    if (!selected) return;
    setUploadBusy(true); setError('');
    const body = new FormData(); body.append('file', selected); body.append('project_id', formElement.elements.project_id.value);
    try {
      await request('/documents/', { method: 'POST', body });
      formElement.reset(); await fetchResource({ endpoint: '/documents/' });
    } catch (err) { setError(err.message); }
    finally { setUploadBusy(false); }
  }

  async function downloadReport(exportType) {
    const token = localStorage.getItem(ACCESS_KEY);
    try {
      const response = await fetch(`${API}/reports/?export=${exportType}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.detail || `Download failed (${response.status})`); }
      const blob = await response.blob(); const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
      anchor.href = url; anchor.download = `ontrack-report.${exportType === 'xlsx' ? 'xlsx' : exportType}`; anchor.click(); URL.revokeObjectURL(url);
    } catch (err) { setError(err.message); }
  }

  async function loadProjectAnalytics(projectId) {
    if (!projectId) return;
    try {
      const [health, evm, prediction, criticalPath] = await Promise.all([
        request(`/analytics/health/${projectId}/`), request(`/analytics/evm/${projectId}/`), request(`/analytics/prediction/${projectId}/`), request(`/analytics/critical-path/${projectId}/`),
      ]);
      setAnalytics(current => ({ ...current, selectedProject: projectId, health, evm, prediction, criticalPath }));
    } catch (err) { setError(err.message); }
  }

  async function markNotificationRead(notification) {
    if (notification.read) return;
    try { const updated = await request(`/notifications/${notification.id}/`, { method: 'PATCH', body: JSON.stringify({ read: true }) }); setNotifications(current => current.map(item => item.id === notification.id ? updated : item)); }
    catch (err) { setError(err.message); }
  }

  function setPage(name) { setActive(name); setError(''); setQuery(''); }
  const visibleNav = useMemo(() => navigationFor(org?.profile || 'Private company', user?.role || 'Team Member', org?.modules || {}), [org?.profile, org?.modules, user?.role]);
  const unread = notifications.filter(notification => !notification.read).length;
  useEffect(() => { if (org && !visibleNav.some(group => group.items.some(([label]) => label === active))) setActive('For you'); }, [org, visibleNav, active]);

  return <div className="ot-workspace ot-shell">
    <header className="ot-appbar"><a href="/home" className="ot-appbrand"><span className="ot-brand-mark"><Activity size={18}/></span><span>OnTrack</span></a><button className="ot-workspace-switch" onClick={()=>setPage('Settings')}><span className="ot-workspace-avatar">{(org?.name || 'O')[0]?.toUpperCase()}</span><span>{org?.name || 'My workspace'}</span><ChevronDown size={14}/></button><div className="ot-appbar-spacer"/><label className="ot-search"><Search size={16}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search this workspace"/><kbd>/</kbd></label><button className="ot-create-button" onClick={()=>resource?openCreate():setPage('Projects')}><Plus size={16}/> Create</button><div className="ot-notification-wrap"><button className="ot-icon-button ot-bell" aria-label={`Notifications, ${unread} unread`} onClick={()=>setShowNotifications(!showNotifications)}><Bell size={18}/>{unread>0&&<i>{unread>9?'9+':unread}</i>}</button>{showNotifications&&<div className="ot-notification-popover"><div><b>Notifications</b><button onClick={()=>setShowNotifications(false)} aria-label="Close"><X size={15}/></button></div>{notifications.length?notifications.slice(0,7).map(item=><button key={item.id} className={item.read?'':'unread'} onClick={()=>markNotificationRead(item)}><b>{item.title}</b><span>{item.message}</span></button>):<p>You’re all caught up.</p>}</div>}</div>{org?.profile==='Education'&&<button className="ot-icon-button ot-tour-button" aria-label={`Guided tour for ${user?.role||'your role'}`} title={`Guided tour · ${user?.role||''}`} onClick={()=>{setTourStep(0);setShowTour(true);}}><CircleHelp size={17}/><span>Tour</span></button>}<button className="ot-icon-button" aria-label="Help" onClick={()=>setPage('Help')}><CircleHelp size={18}/></button><button className="ot-profile" onClick={clearSession} title="Sign out"><span>{initials}</span></button></header>
    <aside className="ot-sidebar"><div className="ot-org-summary"><span className="ot-workspace-avatar">{(org?.name || 'O')[0]?.toUpperCase()}</span><div><b>{org?.name || 'My workspace'}</b><small>{user?.role || 'Team member'}</small></div><button onClick={()=>setPage('Settings')} aria-label="Workspace settings"><MoreHorizontal size={17}/></button></div><div className="ot-side-scroll">{visibleNav.map(group=><section className="ot-nav-group" key={group.group}><div className="ot-side-caption">{group.group}</div>{group.items.map(([label,Icon])=><button key={label} title={label} className={active===label?'active':''} onClick={()=>setPage(label)}><Icon size={17}/><span>{label}</span>{label==='Projects'&&<small>{projects.length}</small>}</button>)}</section>)}<section className="ot-nav-group"><div className="ot-side-caption">PROJECTS <button className="ot-add-small" onClick={()=>setPage('Projects')} aria-label="View projects"><Plus size={14}/></button></div>{projects.slice(0,5).map((project,index)=><button className="ot-project-shortcut" key={project.id||index} onClick={()=>setPage('Projects')}><i style={{background:project.color||['#1868db','#22a06b','#a548a0','#cf9f02'][index%4]}}/><span>{project.name}</span></button>)}</section></div><div className="ot-sidebar-bottom"><button onClick={()=>setPage('Settings')}><Settings size={16}/> Workspace settings</button><div className="ot-side-user"><span>{initials}</span><div><b>{user?.username||'OnTrack user'}</b><small>{user?.role||'Team member'}</small></div><button aria-label="Sign out" onClick={clearSession}><LogOut size={15}/></button></div></div></aside>
    <main className="ot-home-main"><div className="ot-home-inner"><div className="ot-breadcrumb"><span>Workspace</span><i>/</i><b>{active}</b></div>
      {error&&<div className="ot-home-error"><b>Something didn’t load.</b> {error}<button onClick={()=>resource?fetchResource(resource):loadShell()}>Retry</button></div>}
      {active==='For you'&&<HomePage projects={activeProjects} tasks={user?.role==='Student'?activeTasks.filter(task=>task.assignee_id===user.id):activeTasks} dashboard={dashboard} loading={loading} setPage={setPage} projectName={projectName} profile={org?.profile} role={user?.role}/>}
      {active==='Overview'&&<OverviewPage dashboard={dashboard} projects={projects} tasks={tasks} loading={loading} setPage={setPage}/>}
      {active==='Time tracking'&&<TimesheetPage week={timesheetWeek} onWeekChange={value=>setTimesheetWeek(mondayOf(value))} summary={timesheet} approvals={timesheetApprovals} canReview={['Admin','Project Manager'].includes(user?.role)} loading={loading} onSubmit={submitTimesheet} onDecision={reviewTimesheet} onLogTime={()=>openCreate(resources['Time tracking'])}/>}
      {resource&&active!=='Time tracking'&&<ResourcePage title={active} config={resource} rows={visibleRows} projects={projects} loading={loading} onCreate={canManageResource(user, org, active)?openCreate:undefined} onEdit={canManageResource(user, org, active)?openEdit:undefined} onOpen={active==='My work'?openTask:undefined} onArchive={canManageResource(user, org, active)?row=>archiveRecord(row,resource):undefined} onClone={active==='Projects'&&['Admin','Project Manager'].includes(user?.role)?cloneProject:undefined} onDecision={active==='Change requests'&&['Admin','Project Manager'].includes(user?.role)?decideChangeRequest:undefined} onMilestoneAction={active==='Timeline'&&org?.profile==='Education'?milestoneAction:undefined} inviteLink={active==='Members'?inviteLink:''} userRole={user?.role}/>}
      {active==='Sprints'&&<SprintsPage projects={projects} projectId={sprintProject} onProjectChange={setSprintProject} sprints={sprints} tasks={tasks} loading={loading} onCreate={createSprint} onAction={sprintAction} onAssign={assignSprintTask} onNavigate={setPage}/>}
      {active==='Board'&&<BoardPage tasks={activeTasks} projects={projects} loading={loading} onUpdate={updateTask} onCreate={user?.role==='Team Lead'?()=>openCreate(resources['My work']):undefined} onOpen={openTask} role={user?.role} statuses={org?.profile==='Education'?educationBoardStatuses:boardStatuses}/>}
      {active==='Backlog'&&<BacklogPage tasks={activeTasks} loading={loading} onUpdate={updateTask} onOpen={openTask} statuses={org?.profile==='Education'?educationBoardStatuses:boardStatuses}/>}
      {active==='Documents'&&<DocumentsPage documents={visibleRows} projects={projects} loading={loading} onUpload={uploadDocument} uploadBusy={uploadBusy}/>}
      {active==='Activity log'&&<ResourcePage title="Activity log" config={{label:'Activity',columns:['action','resource','summary','username','created_at']}} rows={visibleRows} projects={projects} loading={loading}/>}
      {active==='Analytics'&&<AnalyticsPage projects={projects} loading={loading} analytics={analytics} onSelectProject={loadProjectAnalytics} setPage={setPage}/>}
      {active==='Reports'&&<ReportsPage onDownload={downloadReport} loading={loading}/>}
      {active==='Settings'&&<SettingsPage org={org} setOrg={setOrg} onError={setError}/>}
      {active==='Recycle bin'&&<RecycleBinPage rows={visibleRows} loading={loading} onRestore={restoreRecord}/>}
      {active==='Help'&&<section className="ot-module-page"><div className="ot-module-heading"><div><span className="ot-eyebrow">ONTRACK HELP</span><h1>How can we help?</h1><p>Use the workspace navigation to manage projects, tasks, risks, budgets, and reports.</p></div></div><div className="ot-help-grid">{[['Manage project work','Create projects, organize milestones, and keep task status current.','Projects'],['See delivery signals','Review project health, risk scores, and earned value metrics.','Analytics'],['Share a project update','Export a clear PDF, Excel, or CSV report.','Reports']].map(([title,body,destination])=><button key={title} onClick={()=>setPage(destination)}><b>{title}</b><span>{body}</span><ArrowRight size={16}/></button>)}</div></section>}
      <footer className="ot-home-footer"><span>OnTrack · Project monitoring, made clear.</span><span><i/> Workspace connected</span></footer>
    </div></main>
    {modal&&modalConfig&&<div className="ot-modal-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)setModal(false);}}><form className="ot-record-modal" onSubmit={saveRecord}><header><div><span className="ot-eyebrow">{editRow?'UPDATE':'ADD TO'} WORKSPACE</span><h2>{editRow?`Edit ${modalConfig.label.toLowerCase()}`:`Create ${modalConfig.label.toLowerCase()}`}</h2></div><button type="button" onClick={()=>setModal(false)} aria-label="Close dialog"><X size={19}/></button></header><div className="ot-modal-fields">{modalConfig.fields.map(field=><label key={field.name} className={field.type==='textarea'?'wide':''}><span>{field.label}{field.required&&<i> *</i>}</span>{field.type==='checkbox'?<input type="checkbox" checked={Boolean(form[field.name])} onChange={event=>setForm({...form,[field.name]:event.target.checked})}/>:field.type==='textarea'?<textarea required={field.required} value={form[field.name]||''} onChange={event=>setForm({...form,[field.name]:event.target.value})}/>:field.type==='select'?<select required={field.required} value={form[field.name]??field.options[0]} onChange={event=>setForm({...form,[field.name]:event.target.value})}>{field.options.map(option=><option key={option}>{option}</option>)}</select>:field.type==='project'?<select required={field.required} value={form[field.name]||''} onChange={event=>setForm({...form,[field.name]:event.target.value})}><option value="">Select a project</option>{projects.map(project=><option value={project.id} key={project.id}>{project.name} · {project.key}</option>)}</select>:<input required={field.required} type={field.type==='number'?'number':field.type==='date'?'date':'text'} min={field.type==='number'?'0':undefined} step={field.type==='number'?'any':undefined} value={form[field.name]||''} onChange={event=>setForm({...form,[field.name]:event.target.value})}/>}</label>)}</div>{formError&&<div className="ot-auth-error">{formError}</div>}<footer><button type="button" onClick={()=>setModal(false)}>Cancel</button><button type="submit" disabled={saveBusy}>{saveBusy?'Saving…':editRow?'Save changes':`Create ${modalConfig.label.toLowerCase()}`}</button></footer></form></div>}
    {selectedTask&&<TaskDetailPanel task={selectedTask} projectName={projectName(selectedTask.project_id)} comments={taskComments} history={taskHistory} loading={taskDetailLoading} comment={commentText} setComment={setCommentText} commentBusy={commentBusy} onComment={addTaskComment} onClose={()=>setSelectedTask(null)}/>}
    {showTour&&<GuidedTourModal role={user?.role||'Student'} stepIndex={tourStep} onStep={setTourStep} onClose={()=>setShowTour(false)} onNavigate={setPage}/>}
  </div>;
}

function GuidedTourModal({role,stepIndex,onStep,onClose,onNavigate}) {
  const steps=educationTours[role]||educationTours.Student;
  const [page,description]=steps[stepIndex]||steps[0];
  const finish=()=>{onClose();onNavigate(page);};
  return <div className="ot-modal-backdrop ot-tour-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}><section className="ot-tour-card" role="dialog" aria-modal="true" aria-labelledby="ot-tour-title"><header><span className="ot-tour-icon"><CircleHelp size={19}/></span><button type="button" aria-label="Close guided tour" onClick={onClose}><X size={18}/></button></header><span className="ot-eyebrow">{role.toUpperCase()} · UNIVERSITY PORTAL TOUR</span><h2 id="ot-tour-title">{page}</h2><p>{description}</p><div className="ot-tour-progress" aria-label={`Step ${stepIndex+1} of ${steps.length}`}>{steps.map((_,index)=><i key={index} className={index===stepIndex?'active':index<stepIndex?'complete':''}/>)}</div><div className="ot-tour-count">Step {stepIndex+1} of {steps.length}</div><footer><button type="button" className="ot-tour-secondary" onClick={()=>stepIndex?onStep(stepIndex-1):onClose()}>{stepIndex?'Back':'Close'}</button><button type="button" className="ot-tour-secondary" onClick={finish}>Open {page}</button><button type="button" className="ot-tour-primary" onClick={()=>stepIndex===steps.length-1?finish():onStep(stepIndex+1)}>{stepIndex===steps.length-1?'Finish tour':'Next'}</button></footer></section></div>;
}

function HomePage({projects,tasks,dashboard,loading,setPage,projectName,profile,role}) {
  const metrics=dashboard?.metrics||{};
  const education=dashboard?.education||{};
  const isEducation=profile==='Education';
  const isClient=['Client','Stakeholder/Client'].includes(role);
  const cards=isEducation
    ? [['Teams in scope',education.team_count??0,Users,'#1868db','Teams'],['Teams needing attention',education.red_teams??0,AlertTriangle,'#e5484d','Teams'],['Overdue tasks',education.overdue_tasks??0,Clock3,'#cf9f02','My work'],['Milestones to review',education.pending_milestones??0,Check,'#22a06b','Timeline']]
    : isClient
      ? [['Shared projects',projects.length,FolderKanban,'#1868db','Projects'],['Tasks complete',`${metrics.tasksCompleted??0} / ${metrics.tasksTotal??tasks.length}`,Check,'#22a06b','My work'],['Open risks',metrics.openRisks??0,AlertTriangle,'#cf9f02','Risks & issues']]
      : role==='Executive'
        ? [['Portfolio projects',metrics.activeProjects??projects.length,FolderKanban,'#1868db','Projects'],['At-risk projects',metrics.atRiskProjects??0,AlertTriangle,'#cf9f02','Risks & issues'],['Open risks',metrics.openRisks??0,ShieldAlert,'#e5484d','Risks & issues'],['Budget utilized',`${metrics.budgetUtilizedPercent??0}%`,Wallet,'#a548a0','Analytics']]
        : [['Active projects',metrics.activeProjects??projects.length,FolderKanban,'#1868db','Projects'],['Tasks complete',`${metrics.tasksCompleted??tasks.filter(t=>t.completed||t.status==='Done').length} / ${metrics.tasksTotal??tasks.length}`,Check,'#22a06b','My work'],['Open risks',metrics.openRisks??'—',AlertTriangle,'#cf9f02','Risks & issues'],['Budget used',`${metrics.budgetUtilizedPercent??0}%`,Wallet,'#a548a0','Budget & expenses']];
  const heading=isEducation?({HOD:'Department overview',Teacher:'Your teaching teams','Team Lead':'Team workspace',Student:'My learning workspace'}[role]||'University overview'):({Executive:'Portfolio overview','Department Head':'Department overview','Project Manager':'Project delivery','Team Member':'My work',Client:'Shared project view'}[role]||'Welcome back');
  const subtitle=isEducation?({HOD:'See section health, team progress, and reviews across your department.',Teacher:'Monitor your teams, overdue work, and milestones awaiting review.','Team Lead':'Coordinate your project tasks, dependencies, and team deadlines.',Student:'Track your assigned work, team progress, and teacher feedback.'}[role]||'Track academic projects and team progress in one place.'):isClient?'A read-only summary of the project shared with you.':'Pick up where you left off and see what’s moving across your projects.';
  return <><div className="ot-home-heading"><div><span className="ot-eyebrow">{isEducation?'EDUCATION PORTAL':`${role||'TEAM MEMBER'} PORTAL`}</span><h1>{heading}</h1><p>{subtitle}</p></div><button className="ot-outline-action" onClick={()=>setPage(isEducation?'Teams':'Projects')}><FolderKanban size={16}/> {isEducation?'View teams':'Browse projects'}</button></div>
    <div className="ot-stat-grid">{cards.map(([label,value,Icon,color,target])=><button className="ot-stat-card" key={label} onClick={()=>setPage(target)}><span>{label}<i style={{'--stat-color':color}}><Icon size={17}/></i></span><b>{loading?'…':value}</b><small>{isEducation?'Current portal data':'From your workspace data'}</small></button>)}</div>
    {isEducation&&<section className="ot-section"><div className="ot-section-head"><div><h2>Team health</h2><p>Progress and delivery signals for teams you can access.</p></div><button onClick={()=>setPage('Teams')}>Open team list <ArrowRight size={15}/></button></div><div className="ot-data-table"><table><thead><tr><th>TEAM</th><th>PROJECT</th><th>PROGRESS</th><th>HEALTH</th><th>OVERDUE</th></tr></thead><tbody>{(education.teams||[]).map(team=><tr key={team.id}><td>{team.name}</td><td>{team.project||'No project yet'}</td><td>{team.progress}%</td><td><span className={`ot-status ot-status-${team.health}`}>{team.health}</span></td><td>{team.overdue_tasks}</td></tr>)}</tbody></table>{!loading&&!(education.teams||[]).length&&<div className="ot-table-state">Teams assigned to your portal will appear here.</div>}</div></section>}
    {isEducation&&role==='HOD'&&<section className="ot-section"><div className="ot-section-head"><div><h2>Teacher roll-up</h2><p>Team health and overdue work by teacher.</p></div></div><div className="ot-data-table"><table><thead><tr><th>TEACHER</th><th>TEAMS</th><th>GREEN</th><th>AMBER</th><th>RED</th><th>OVERDUE TASKS</th></tr></thead><tbody>{(education.teacher_rollups||[]).map(item=><tr key={item.teacher_id}><td>{item.teacher}</td><td>{item.teams}</td><td>{item.green}</td><td>{item.amber}</td><td>{item.red}</td><td>{item.overdue_tasks}</td></tr>)}</tbody></table>{!loading&&!(education.teacher_rollups||[]).length&&<div className="ot-table-state">Teacher team summaries will appear here.</div>}</div></section>}
    {isEducation&&['HOD','Teacher'].includes(role)&&<section className="ot-section"><div className="ot-section-head"><div><h2>Student contribution</h2><p>Assigned tasks, teacher-approved work, logged hours, and peer rating.</p></div></div><div className="ot-data-table"><table><thead><tr><th>STUDENT</th><th>TEAM</th><th>TASKS</th><th>APPROVED</th><th>HOURS</th><th>PEER RATING</th></tr></thead><tbody>{(education.contributions||[]).map(item=><tr key={`${item.team_id}-${item.student_id}`}><td>{item.student}</td><td>{item.team}</td><td>{item.tasks}</td><td>{item.approved_tasks}</td><td>{item.hours}</td><td>{item.peer_rating??'—'}</td></tr>)}</tbody></table>{!loading&&!(education.contributions||[]).length&&<div className="ot-table-state">Contribution data appears when students have assigned work.</div>}</div></section>}
    <section className="ot-section"><div className="ot-section-head"><div><h2>{isEducation?'Projects in your scope':'Projects'}</h2><p>{isClient?'Only projects shared with your account.':'Recent projects you can access.'}</p></div><button onClick={()=>setPage('Projects')}>View all projects <ArrowRight size={15}/></button></div>{loading?<div className="ot-loading-grid"><span/><span/><span/></div>:projects.length?<div className="ot-project-grid">{projects.slice(0,6).map((project,index)=><button className="ot-project-card" key={project.id||index} onClick={()=>setPage('Projects')}><span className="ot-project-icon" style={{'--project-color':project.color||['#1868db','#22a06b','#a548a0','#cf9f02'][index%4]}}><FolderKanban size={19}/></span><span className="ot-project-card-copy"><b>{project.name}</b><small>{project.key||'PROJECT'} <i>·</i> {project.status||'Active'}</small></span><ArrowRight className="ot-project-arrow" size={16}/><div className="ot-project-progress"><i><b style={{width:`${project.progress||0}%`}}/></i><span>{project.progress||0}% complete</span></div></button>)}</div>:<EmptyState label="No projects yet" detail="Projects assigned to your portal will appear here." action={isClient?undefined:'Create project'} onClick={isClient?undefined:()=>setPage('Projects')}/>}</section>
    {!isClient&&<section className="ot-section"><div className="ot-section-head"><div><h2>{isEducation?'Recent team work':'Recent work'}</h2><p>{isEducation?'Latest tasks visible in your team scope.':'Latest task updates across your workspace.'}</p></div><button onClick={()=>setPage('My work')}>View my work <ArrowRight size={15}/></button></div><div className="ot-work-table"><WorkTableHead/><RecentRows tasks={tasks.slice(0,6)} projectName={projectName}/>{!loading&&!tasks.length&&<div className="ot-no-work">No tasks have been added yet.</div>}</div></section>}
  </>;
}

function OverviewPage({dashboard,projects,tasks,loading,setPage}) {
  const metrics=dashboard?.metrics||{};
  return <section className="ot-module-page"><div className="ot-module-heading"><div><span className="ot-eyebrow">PROJECT CONTROL</span><h1>Portfolio overview</h1><p>Live delivery, budget, and workload signals from MongoDB.</p></div><button className="ot-create-button" onClick={()=>setPage('Projects')}><Plus size={16}/> New project</button></div><div className="ot-stat-grid">{[['Active projects',metrics.activeProjects??projects.length,FolderKanban,'#1868db'],['Tasks complete',`${metrics.tasksCompleted??0} / ${metrics.tasksTotal??tasks.length}`,Check,'#22a06b'],['At-risk projects',metrics.atRiskProjects??0,AlertTriangle,'#cf9f02'],['Budget utilized',`${metrics.budgetUtilizedPercent??0}%`,Wallet,'#a548a0']].map(([label,value,Icon,color])=><div className="ot-stat-card" key={label}><span>{label}<i style={{'--stat-color':color}}><Icon size={17}/></i></span><b>{loading?'…':value}</b><small>Live workspace metric</small></div>)}</div><section className="ot-section"><div className="ot-section-head"><div><h2>Project overview</h2><p>Current delivery status for each project.</p></div></div>{projects.length?<div className="ot-data-table"><Rows projects={projects} projectName={()=>''} projectMode/></div>:<EmptyState label="No projects yet" detail="Create your first project to see delivery health here." action="Create project" onClick={()=>setPage('Projects')}/>}</section><section className="ot-section"><div className="ot-section-head"><div><h2>Work needing attention</h2><p>Tasks still in progress or past their due date.</p></div><button onClick={()=>setPage('My work')}>Open work list <ArrowRight size={15}/></button></div><div className="ot-work-table"><WorkTableHead/><RecentRows tasks={tasks.filter(t=>t.status!=='Done').slice(0,8)} projectName={id=>projects.find(p=>p.id===id)?.name||id}/>{!tasks.some(task=>task.status!=='Done')&&<div className="ot-no-work">No work needs attention right now.</div>}</div></section></section>;
}

function ResourcePage({title,config,rows,projects,loading,onCreate,onEdit,onOpen,onArchive,onClone,onDecision,onMilestoneAction,inviteLink,userRole}) {
  const [copied, setCopied] = useState(false);
  const titleText=title==='Activity log'?'Workspace activity':title;
  const canReview = ['Teacher','HOD','Admin'].includes(userRole);
  const canSubmit = userRole === 'Team Lead';
  return <section className="ot-module-page"><div className="ot-module-heading"><div><span className="ot-eyebrow">WORKSPACE MODULE</span><h1>{titleText}</h1><p>{title==='Activity log'?'Recent changes made by people in this workspace.':title==='Members'?'Invite people to this university and track pending invitations.':`Manage ${titleText.toLowerCase()} with shared, up-to-date project data.`}</p></div>{onCreate&&<button className="ot-create-button" onClick={onCreate}><Plus size={16}/> {title==='Members'?'Invite member':`New ${config.label.toLowerCase()}`}</button>}</div>{inviteLink&&<div className="ot-invite-link-panel"><div><b>Invitation created</b><span>This one-time link expires in 48 hours. Copy it as a backup if email is delayed.</span><code>{inviteLink}</code></div><button onClick={()=>navigator.clipboard.writeText(inviteLink).then(()=>setCopied(true))}>{copied?'Copied':'Copy invite link'}</button></div>}<div className="ot-list-toolbar"><span>{rows.length} {rows.length===1?'record':'records'}</span><button onClick={()=>window.print()}><ArrowDownToLine size={15}/> Print list</button></div><div className="ot-data-table"><table><thead><tr>{config.columns.map(column=><th key={column}>{labelFor(column)}</th>)}{(onEdit||onOpen||onArchive||onClone||onDecision||onMilestoneAction)&&<th>Actions</th>}</tr></thead><tbody>{rows.map((row,index)=><tr key={row.id||index}>{config.columns.map(column=><td key={column}>{column==='project'||column==='project_id'?projects.find(project=>project.id===(row.project_id||row[column]))?.name||row.project||row[column]||'—':column==='status'?<span className="ot-status">{display(row[column],column)}</span>:<span title={display(row[column],column)}>{display(row[column],column)}</span>}</td>)}{(onEdit||onOpen||onArchive||onClone||onDecision||onMilestoneAction)&&<td>{onOpen&&<button className="ot-row-action" onClick={()=>onOpen(row)}>Open</button>} {onEdit&&<button className="ot-row-action" onClick={()=>onEdit(row)}>Edit</button>} {onClone&&<button className="ot-row-action" onClick={()=>onClone(row)}>Clone</button>} {onDecision&&row.status==='Pending'&&<><button className="ot-row-action" onClick={()=>onDecision(row,'approve')}>Approve</button><button className="ot-row-action ot-return-action" onClick={()=>onDecision(row,'reject')}>Reject</button></>} {onMilestoneAction&&canSubmit&&row.status!=='Submitted'&&row.status!=='Approved'&&<button className="ot-row-action" onClick={()=>onMilestoneAction(row,'submit')}>Submit</button>} {onMilestoneAction&&canReview&&row.status==='Submitted'&&<><button className="ot-row-action" onClick={()=>onMilestoneAction(row,'approve')}>Approve</button><button className="ot-row-action ot-return-action" onClick={()=>onMilestoneAction(row,'reject')}>Return</button><button className="ot-row-action" onClick={()=>onMilestoneAction(row,'request-changes')}>Request changes</button></>} {onArchive&&<button className="ot-row-action ot-archive-action" onClick={()=>onArchive(row)}>Archive</button>}</td>}</tr>)}</tbody></table>{loading&&<div className="ot-table-state">Loading workspace records…</div>}{!loading&&!rows.length&&<EmptyState label={`No ${titleText.toLowerCase()} yet`} detail="Add a record to make it visible to your workspace." action={onCreate?`Create ${config.label.toLowerCase()}`:undefined} onClick={onCreate}/>}</div></section>;
}

function BoardPage({tasks,projects,loading,onUpdate,onCreate,onOpen,role,statuses=boardStatuses}) {
  const [dragged,setDragged]=useState(null);
  return <section className="ot-module-page"><div className="ot-module-heading"><div><span className="ot-eyebrow">PLAN & TRACK</span><h1>Team board</h1><p>Move a task to a new column to update its status.</p></div>{onCreate&&<button className="ot-create-button" onClick={onCreate}><Plus size={16}/> Add task</button>}</div><div className="ot-kanban">{statuses.map(status=><section className="ot-kanban-column" key={status} onDragOver={event=>event.preventDefault()} onDrop={()=>{if(dragged&&dragged.status!==status&&status!=='Teacher Approved')onUpdate(dragged,{status,completed:status==='Done'});setDragged(null);}}><header><span><i className={`ot-column-dot ${status.toLowerCase().replaceAll(' ','-')}`}/>{status}</span><small>{tasks.filter(task=>(task.status||'To Do')===status).length}</small></header>{tasks.filter(task=>(task.status||'To Do')===status).map(task=><article className="ot-kanban-card" key={task.id} draggable onDragStart={()=>setDragged(task)}><button className="ot-card-open" onClick={()=>onOpen(task)}>{task.key||'TASK'} · {projects.find(project=>project.id===task.project_id)?.key||''}<b>{task.title}</b></button><footer><span>{task.priority||'Medium'}</span><select aria-label={`Change status for ${task.title}`} value={task.status||'To Do'} onChange={event=>onUpdate(task,{status:event.target.value,completed:event.target.value==='Done'})}>{statuses.filter(option=>option!=='Teacher Approved'||task.status===option).map(option=><option key={option}>{option}</option>)}</select></footer></article>)}{loading&&<p className="ot-empty-column">Loading…</p>}{!loading&&!tasks.some(task=>(task.status||'To Do')===status)&&<p className="ot-empty-column">{status==='Teacher Approved'?'Approved tasks appear here':'Drop a task here'}</p>}</section>)}</div></section>;
}

function BacklogPage({tasks,loading,onUpdate,onOpen,statuses=boardStatuses}) {
  const backlog=tasks.filter(task=>['Backlog','To Do',undefined].includes(task.status));
  return <section className="ot-module-page"><div className="ot-module-heading"><div><span className="ot-eyebrow">PLAN & TRACK</span><h1>Backlog</h1><p>Prioritize upcoming work, then move it into delivery.</p></div></div><div className="ot-data-table"><table><thead><tr><th>KEY</th><th>WORK ITEM</th><th>PRIORITY</th><th>STATUS</th><th>DUE</th><th/></tr></thead><tbody>{backlog.map(task=><tr key={task.id}><td>{task.key}</td><td><button className="ot-text-link" onClick={()=>onOpen(task)}>{task.title}</button></td><td>{task.priority||'Medium'}</td><td><select className="ot-inline-select" value={task.status||'Backlog'} onChange={event=>onUpdate(task,{status:event.target.value})}>{statuses.map(status=><option key={status}>{status}</option>)}</select></td><td>{task.due_date||task.due||'—'}</td><td><button className="ot-row-action" onClick={()=>onOpen(task)}>Open</button></td></tr>)}</tbody></table>{loading&&<div className="ot-table-state">Loading backlog…</div>}{!loading&&!backlog.length&&<EmptyState label="Your backlog is clear" detail="Add tasks to a project to plan upcoming work."/>}</div></section>;
}

function SprintsPage({projects,projectId,onProjectChange,sprints,tasks,loading,onCreate,onAction,onAssign,onNavigate}) {
  const [showForm,setShowForm]=useState(false); const [saving,setSaving]=useState(false); const [formError,setFormError]=useState(''); const [name,setName]=useState(''); const [goal,setGoal]=useState(''); const [startDate,setStartDate]=useState(''); const [endDate,setEndDate]=useState(''); const [selectedTasks,setSelectedTasks]=useState([]);
  const projectTasks=tasks.filter(task=>task.project_id===projectId);
  async function submit(event){event.preventDefault();setSaving(true);setFormError('');try{await onCreate({name,goal,start_date:startDate,end_date:endDate,task_ids:selectedTasks});setName('');setGoal('');setStartDate('');setEndDate('');setSelectedTasks([]);setShowForm(false);}catch(error){setFormError(error.message);}finally{setSaving(false);}}
  return <section className="ot-module-page"><div className="ot-module-heading"><div><span className="ot-eyebrow">AGILE PLANNING</span><h1>Sprints</h1><p>Plan a time-boxed goal, assign backlog work, then track delivery.</p></div><div className="ot-sprint-controls"><select className="ot-project-select" aria-label="Select sprint project" value={projectId} onChange={event=>onProjectChange(event.target.value)}><option value="">Select a project</option>{projects.map(project=><option key={project.id} value={project.id}>{project.name}</option>)}</select>{projectId&&<button className="ot-create-button" onClick={()=>setShowForm(!showForm)}><Plus size={16}/> Plan sprint</button>}</div></div>{!projectId?<EmptyState label="Create a project first" detail="Sprints are planned inside a project." action="Go to projects" onClick={()=>onNavigate('Projects')}/>:<>
    {showForm&&<form className="ot-sprint-form" onSubmit={submit}><div className="ot-sprint-form-heading"><div><b>Plan a sprint</b><small>Pick its goal, dates, and starting backlog items.</small></div><button type="button" onClick={()=>setShowForm(false)} aria-label="Close sprint form"><X size={16}/></button></div><div className="ot-sprint-form-fields"><label>Sprint name<input required value={name} onChange={event=>setName(event.target.value)} placeholder="Sprint 1"/></label><label>Goal<input value={goal} onChange={event=>setGoal(event.target.value)} placeholder="What should the team deliver?"/></label><label>Start date<input type="date" value={startDate} onChange={event=>setStartDate(event.target.value)}/></label><label>End date<input type="date" value={endDate} onChange={event=>setEndDate(event.target.value)}/></label></div><fieldset><legend>Start with backlog items</legend>{projectTasks.filter(task=>!task.sprint_id&&task.status!=='Done').length?projectTasks.filter(task=>!task.sprint_id&&task.status!=='Done').map(task=><label key={task.id}><input type="checkbox" checked={selectedTasks.includes(task.id)} onChange={event=>setSelectedTasks(current=>event.target.checked?[...current,task.id]:current.filter(id=>id!==task.id))}/><span><b>{task.key}</b> {task.title}</span></label>):<small>No unassigned tasks in this project.</small>}</fieldset>{formError&&<div className="ot-auth-error">{formError}</div>}<button className="ot-create-button" disabled={saving}>{saving?'Planning…':'Create sprint'}</button></form>}
    <div className="ot-sprint-assignment"><h2>Unassigned work</h2><p>Move backlog items into a planned or active sprint.</p>{projectTasks.length?projectTasks.map(task=><div key={task.id}><span><b>{task.key}</b> {task.title}</span><select aria-label={`Assign ${task.key} to sprint`} value={task.sprint_id||''} onChange={event=>onAssign(task,event.target.value)}><option value="">Backlog / unassigned</option>{sprints.filter(sprint=>sprint.status!=='Completed').map(sprint=><option key={sprint.id} value={sprint.id}>{sprint.name} · {sprint.status}</option>)}</select></div>):<EmptyState label="No work items in this project" detail="Create tasks, then assign them to a sprint."/>}</div>
    <div className="ot-sprint-list">{loading?<div className="ot-table-state">Loading sprint plans…</div>:sprints.length?sprints.map(sprint=>{const sprintTasks=projectTasks.filter(task=>task.sprint_id===sprint.id);const completed=sprintTasks.filter(task=>task.status==='Done'||task.completed).length;return <article className="ot-sprint-card" key={sprint.id}><header><div><span className={`ot-sprint-status ${sprint.status?.toLowerCase()}`}>{sprint.status}</span><h2>{sprint.name}</h2></div><div>{sprint.status==='Planning'&&<button onClick={()=>onAction(sprint,'start')}>Start sprint</button>}{sprint.status==='Active'&&<button onClick={()=>onAction(sprint,'complete')}>Complete sprint</button>}</div></header><p>{sprint.goal||'No sprint goal added.'}</p><div className="ot-sprint-meta"><span><CalendarDays size={14}/>{sprint.start_date||'Start date not set'} – {sprint.end_date||'End date not set'}</span><span>{completed} of {sprintTasks.length} items done</span></div><div className="ot-sprint-progress"><i><b style={{width:`${sprintTasks.length?Math.round(completed/sprintTasks.length*100):0}%`}}/></i></div><div className="ot-sprint-work">{sprintTasks.map(task=><span key={task.id}>{task.key} · {task.title}</span>)}{!sprintTasks.length&&<small>No items in this sprint yet.</small>}</div></article>}):<EmptyState label="No sprints planned" detail="Create a sprint to organize this project’s work into delivery cycles." action="Plan sprint" onClick={()=>setShowForm(true)}/>}</div>
  </>}</section>;
}

function TimesheetPage({week,onWeekChange,summary,approvals,canReview,loading,onSubmit,onDecision,onLogTime}) {
  const entries=summary?.entries||[]; const status=summary?.status||'draft'; const [message,setMessage]=useState(''); const [busy,setBusy]=useState(false);
  async function submit(){setBusy(true);setMessage('');try{await onSubmit();setMessage('Timesheet submitted for review.');}catch(error){setMessage(error.message);}finally{setBusy(false);}}
  const canSubmit=entries.length>0&&!['submitted','approved'].includes(status);
  return <section className="ot-module-page"><div className="ot-module-heading"><div><span className="ot-eyebrow">TIME & APPROVALS</span><h1>Weekly timesheet</h1><p>Log work throughout the week and submit it for manager review.</p></div><button className="ot-create-button" onClick={onLogTime}><Plus size={16}/> Log time</button></div><div className="ot-timesheet-summary"><div className="ot-timesheet-week"><label>Week starting Monday<input aria-label="Timesheet week" type="date" value={week} onChange={event=>event.target.value&&onWeekChange(event.target.value)}/></label><span className={`ot-timesheet-status ${status}`}>{status}</span></div><div className="ot-timesheet-total"><b>{Number(summary?.hours||0).toFixed(1)}</b><span>hours logged</span><small>{entries.length} time {entries.length===1?'entry':'entries'}</small></div><div className="ot-timesheet-summary-actions"><button className="ot-create-button" disabled={!canSubmit||busy||loading} onClick={submit}>{busy?'Submitting…':status==='rejected'?'Resubmit week':'Submit week'}</button>{message&&<small role="status">{message}</small>}</div></div><section className="ot-section ot-timesheet-entries"><div className="ot-section-head"><div><h2>Time entries</h2><p>{summary?.week_start||week} through {summary?.week_end||'—'}</p></div><span>{loading?'Loading…':`${entries.length} entries`}</span></div><div className="ot-data-table"><table><thead><tr><th>DATE</th><th>PROJECT</th><th>TASK</th><th>DESCRIPTION</th><th>HOURS</th></tr></thead><tbody>{entries.map(entry=><tr key={entry.id}><td>{entry.work_date}</td><td>{entry.project||entry.project_id}</td><td>{entry.task_id||'—'}</td><td>{entry.description||'—'}</td><td>{Number(entry.hours||0).toFixed(2)}</td></tr>)}</tbody></table>{!loading&&!entries.length&&<EmptyState label="No time logged this week" detail="Log your first work entry, then submit the week for review." action="Log time" onClick={onLogTime}/>}</div></section>{canReview&&<section className="ot-section ot-timesheet-approvals"><div className="ot-section-head"><div><h2>Pending approvals</h2><p>Submitted timesheets from your workspace.</p></div><span>{approvals.length} waiting</span></div><div className="ot-data-table"><table><thead><tr><th>TEAM MEMBER</th><th>WEEK</th><th>HOURS</th><th>SUBMITTED</th><th>ACTIONS</th></tr></thead><tbody>{approvals.map(sheet=><tr key={sheet.id}><td>{sheet.username}</td><td>{sheet.week_start} – {sheet.week_end}</td><td>{Number(sheet.hours||0).toFixed(1)}</td><td>{sheet.submitted_at?.slice(0,10)||'—'}</td><td><button className="ot-row-action" onClick={()=>onDecision(sheet,'approve')}>Approve</button><button className="ot-row-action ot-return-action" onClick={()=>onDecision(sheet,'return')}>Return</button></td></tr>)}</tbody></table>{!loading&&!approvals.length&&<div className="ot-table-state">No timesheets are waiting for review.</div>}</div></section>}</section>;
}

function DocumentsPage({documents,projects,loading,onUpload,uploadBusy}) {
  return <section className="ot-module-page"><div className="ot-module-heading"><div><span className="ot-eyebrow">PROJECT FILES</span><h1>Documents</h1><p>Upload project files to MongoDB GridFS and keep them with your work.</p></div></div><form className="ot-upload-panel" onSubmit={onUpload}><label><span>Choose project</span><select name="project_id" required><option value="">Select a project</option>{projects.map(project=><option key={project.id} value={project.id}>{project.name}</option>)}</select></label><label className="ot-file-pick"><Upload size={17}/><span><b>Choose a file</b><small>Upload a project document or image</small></span><input name="file" type="file" required/></label><button className="ot-create-button" disabled={uploadBusy}><Upload size={15}/>{uploadBusy?'Uploading…':'Upload document'}</button></form><div className="ot-data-table"><table><thead><tr><th>DOCUMENT</th><th>PROJECT</th><th>TYPE</th><th>SIZE</th><th>UPLOADED</th><th/></tr></thead><tbody>{documents.map(doc=><tr key={doc.id}><td>{doc.name}</td><td>{projects.find(project=>project.id===doc.project_id)?.name||doc.project_id}</td><td>{doc.content_type}</td><td>{Math.max(1,Math.round((doc.size||0)/1024))} KB</td><td>{doc.created_at?.slice(0,10)||'—'}</td><td><a className="ot-row-action" href={`${API}/documents/${doc.id}/download/`} onClick={event=>{event.preventDefault();downloadAuthenticatedDocument(doc.id);}}>Download</a></td></tr>)}</tbody></table>{loading&&<div className="ot-table-state">Loading documents…</div>}{!loading&&!documents.length&&<EmptyState label="No files uploaded" detail="Upload the first document for one of your projects."/>}</div></section>;
}

function TaskDetailPanel({task,projectName,comments,history,loading,comment,setComment,commentBusy,onComment,onClose}) {
  const [replyTo,setReplyTo]=useState(null);
  const roots=comments.filter(item=>!item.parent_id);
  function Comment({item,depth=0}) {
    const replies=comments.filter(reply=>reply.parent_id===item.id);
    return <article className="ot-comment" style={{marginLeft:depth?18:0}}><span className="ot-comment-avatar">{(item.author||'?').slice(0,1).toUpperCase()}</span><div><header><b>{item.author||'OnTrack user'}</b><time>{item.created_at?.slice(0,16).replace('T',' ')}</time></header><p>{item.body}</p><button type="button" onClick={()=>setReplyTo(item)}>Reply</button>{replies.map(reply=><Comment key={reply.id} item={reply} depth={depth+1}/>)}</div></article>;
  }
  return <div className="ot-detail-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}><aside className="ot-task-detail" aria-label="Work item details"><header className="ot-detail-header"><div><span>{task.key||'WORK ITEM'} · {projectName}</span><h2>{task.title}</h2></div><button onClick={onClose} aria-label="Close work item details"><X size={18}/></button></header><div className="ot-detail-scroll"><section className="ot-detail-fields"><div><small>STATUS</small><b>{task.status||'To Do'}</b></div><div><small>PRIORITY</small><b>{task.priority||'Medium'}</b></div><div><small>ASSIGNEE</small><b>{task.assignee||'Unassigned'}</b></div><div><small>DUE DATE</small><b>{task.due_date||task.due||'—'}</b></div></section><section className="ot-detail-section"><h3>Description</h3><p>{task.description||'No description has been added.'}</p></section><section className="ot-detail-section"><h3>Activity</h3>{loading?<p>Loading item history…</p>:history.length?<div className="ot-history-list">{history.map(entry=><article key={entry.id}><i/><div><b>{entry.username||'OnTrack user'} {entry.action==='created'?'created this work item':'updated this work item'}</b><small>{entry.changes?.map(change=>`${change.field.replaceAll('_',' ')}: ${change.from??'—'} → ${change.to??'—'}`).join(' · ')}</small><time>{entry.created_at?.slice(0,16).replace('T',' ')}</time></div></article>)}</div>:<p>No changes recorded yet.</p>}</section><section className="ot-detail-section"><h3>Comments <span>{comments.length}</span></h3>{loading?<p>Loading comments…</p>:roots.length?<div className="ot-comment-list">{roots.map(item=><Comment key={item.id} item={item}/>)}</div>:<p className="ot-detail-muted">Start the conversation on this work item.</p>}<form className="ot-comment-form" onSubmit={event=>{onComment(event,replyTo?.id||null);setReplyTo(null);}}>{replyTo&&<div className="ot-reply-target">Replying to {replyTo.author}<button type="button" onClick={()=>setReplyTo(null)} aria-label="Cancel reply"><X size={13}/></button></div>}<textarea value={comment} onChange={event=>setComment(event.target.value)} placeholder="Write a comment… Use @username to mention a teammate" rows="3" maxLength={5000}/><footer><small>Comments support @mentions.</small><button disabled={commentBusy||!comment.trim()}>{commentBusy?'Posting…':'Comment'}</button></footer></form></section></div></aside></div>;
}

async function downloadAuthenticatedDocument(id) {
  const response=await fetch(`${API}/documents/${id}/download/`,{headers:{Authorization:`Bearer ${localStorage.getItem(ACCESS_KEY)}`}});
  if(!response.ok) return;
  const blob=await response.blob(); const href=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=href; a.download='ontrack-document'; a.click(); URL.revokeObjectURL(href);
}

function AnalyticsPage({projects,loading,analytics,onSelectProject,setPage}) {
  const portfolio=analytics.portfolio||{}; const heatmap=analytics.heatmap?.cells||[]; const [selected,setSelected]=useState('');
  useEffect(()=>{if(projects.length&&!selected){setSelected(projects[0].id);onSelectProject(projects[0].id);}},[projects,selected,onSelectProject]);
  const evm=analytics.evm||{}; const health=analytics.health||{};
  return <section className="ot-module-page"><div className="ot-module-heading"><div><span className="ot-eyebrow">PROJECT INTELLIGENCE</span><h1>Analytics</h1><p>Portfolio, risk, delivery health, and earned value from current project data.</p></div><select className="ot-project-select" value={selected} onChange={event=>{setSelected(event.target.value);onSelectProject(event.target.value);}}><option value="">Select a project</option>{projects.map(project=><option key={project.id} value={project.id}>{project.name}</option>)}</select></div>{loading?<div className="ot-table-state">Calculating workspace metrics…</div>:<><div className="ot-stat-grid">{[['Projects',portfolio.projects??projects.length,FolderKanban],['On track',portfolio.on_track??0,Check],['At risk',portfolio.at_risk??0,AlertTriangle],['Open risks',portfolio.open_risks??0,ShieldAlert]].map(([label,value,Icon])=><div className="ot-stat-card" key={label}><span>{label}<i><Icon size={17}/></i></span><b>{value}</b><small>Portfolio status</small></div>)}</div><div className="ot-analytics-grid"><section className="ot-analytic-panel"><h2>Project health</h2><p>Schedule and delivery indicators for the selected project.</p>{selected&&health.score!==undefined?<div className="ot-health-score"><strong>{health.score}</strong><span className={`ot-health-pill ${health.status}`}>{health.status}</span><small>{health.task_completion}% task completion · {health.open_risks} open risks</small></div>:<EmptyState label="Select a project" detail="Choose a project to see health details."/>}</section><section className="ot-analytic-panel"><h2>Earned value</h2><p>Planned value, earned value, and actual cost.</p>{selected&&evm.BAC!==undefined?<div className="ot-evm-grid">{[['PV',evm.PV],['EV',evm.EV],['AC',evm.AC],['SPI',evm.SPI],['CPI',evm.CPI],['BAC',evm.BAC]].map(([label,value])=><div key={label}><small>{label}</small><b>{['SPI','CPI'].includes(label)?Number(value).toFixed(2):new Intl.NumberFormat('en-IN',{maximumFractionDigits:0}).format(value||0)}</b></div>)}</div>:<EmptyState label="Earned value will show here" detail="Add budgets and delivery progress to calculate EVM."/>}</section></div><section className="ot-analytic-panel ot-heatmap-panel"><h2>Risk heat map</h2><p>Open risks by probability and impact.</p><div className="ot-heatmap"><div className="ot-heatmap-axis">IMPACT</div><div className="ot-heatmap-cells">{[5,4,3,2,1].map(probability=><div key={probability} className="ot-heatmap-row"><small>{probability}</small>{[1,2,3,4,5].map(impact=>{const count=heatmap.find(cell=>cell.probability===probability&&cell.impact===impact)?.count||0;return <span title={`Probability ${probability}, impact ${impact}: ${count} risks`} className={`heat-${Math.min(4,count?Math.max(1,Math.ceil((probability*impact)/7)):0)}`} key={impact}>{count||''}</span>;})}</div>)}</div></div><button className="ot-text-link" onClick={()=>setPage('Risks & issues')}>Open risk register <ArrowRight size={14}/></button></section></>}</section>;
}

function ReportsPage({onDownload}) {
  return <section className="ot-module-page"><div className="ot-module-heading"><div><span className="ot-eyebrow">SHARE PROJECT SIGNALS</span><h1>Reports</h1><p>Download a snapshot of your workspace as a standard report.</p></div></div><div className="ot-report-grid">{[['PDF report','A presentation-ready project summary','pdf'],['Excel workbook','Projects, work items, risks, and budgets','xlsx'],['CSV project list','A simple spreadsheet of project status','csv'],['Weekly summary','Current progress and open risks','json']].map(([title,body,type])=><article key={type}><span><FileText size={19}/></span><div><b>{title}</b><p>{body}</p></div><button onClick={()=>onDownload(type)}><ArrowDownToLine size={15}/> Download</button></article>)}</div><div className="ot-report-note"><Bell size={16}/><span><b>Weekly email reports</b><small>Scheduled reports are configured in the backend. Redis and SMTP settings are needed to send them automatically.</small></span></div></section>;
}

function RecycleBinPage({rows,loading,onRestore}) {
  return <section className="ot-module-page"><div className="ot-module-heading"><div><span className="ot-eyebrow">RECOVERABLE RECORDS</span><h1>Recycle bin</h1><p>Archived records stay in MongoDB and can be restored to their original module.</p></div></div><div className="ot-data-table"><table><thead><tr><th>RECORD</th><th>MODULE</th><th>ARCHIVED</th><th/></tr></thead><tbody>{rows.map(row=><tr key={`${row.resource}-${row.id}`}><td>{row.label}</td><td>{labelFor(row.resource)}</td><td>{row.archived_at?.slice(0,10)||'—'}</td><td><button className="ot-row-action" onClick={()=>onRestore(row)}>Restore</button></td></tr>)}</tbody></table>{loading&&<div className="ot-table-state">Loading archived records…</div>}{!loading&&!rows.length&&<EmptyState label="Recycle bin is empty" detail="When you archive a record, you can restore it here."/>}</div></section>;
}

function SettingsPage({org,setOrg,onError}) {
  const [saving,setSaving]=useState(false); const [message,setMessage]=useState('');
  useEffect(()=>{if(org?.name)return;request('/organizations/me/').then(setOrg).catch(err=>onError(err.message));},[org,onError,setOrg]);
  async function save(event){event.preventDefault();setSaving(true);setMessage('');try{const result=await request('/organizations/me/',{method:'PATCH',body:JSON.stringify({name:org.name,profile:org.profile,modules:org.modules||{}})});setOrg(result);setMessage('Workspace settings saved.');}catch(err){setMessage(err.message);}finally{setSaving(false);}}
  const toggleModule=(key,value)=>setOrg({...org,modules:{...(org?.modules||{}),[key]:value}});
  return <section className="ot-module-page"><div className="ot-module-heading"><div><span className="ot-eyebrow">ADMINISTRATION</span><h1>Workspace settings</h1><p>Choose a workspace profile and enable the modules used by its portals.</p></div></div><form className="ot-settings-form" onSubmit={save}><label><span>Workspace name</span><input required value={org?.name||''} onChange={event=>setOrg({...org,name:event.target.value})}/></label><label><span>Organization profile</span><select value={org?.profile||'Private company'} onChange={event=>setOrg({...org,profile:event.target.value})}><option>Education</option><option>Government</option><option>Private company</option></select></label><fieldset className="ot-module-toggles"><legend>Workspace modules</legend><label><input type="checkbox" checked={org?.modules?.budget??org?.profile!=='Education'} disabled={org?.profile==='Education'} onChange={event=>toggleModule('budget',event.target.checked)}/> Budget tracking {org?.profile==='Education'&&<small>(off for Education)</small>}</label><label><input type="checkbox" checked={org?.modules?.peer_review??(org?.profile==='Education')} onChange={event=>toggleModule('peer_review',event.target.checked)}/> Peer review</label><label><input type="checkbox" checked={org?.modules?.teacher_evaluation??(org?.profile==='Education')} onChange={event=>toggleModule('teacher_evaluation',event.target.checked)}/> Teacher evaluation</label></fieldset><button className="ot-create-button" disabled={saving}>{saving?'Saving…':'Save settings'}</button>{message&&<p className="ot-settings-message">{message}</p>}</form><div className="ot-settings-info"><b>Workspace roles</b><p>{(org?.roles||[]).join(' · ')||'Roles are managed from the admin workspace.'}</p></div></section>;
}

function Rows({tasks=[],projects=[],projectName,projectMode=false}) {
  const list=projectMode?projects:tasks; const columns=projectMode?['name','key','status','progress','owner','end_date']:['key','title','project','status','priority','due_date'];
  return <table className="ot-inline-table"><thead><tr>{columns.map(key=><th key={key}>{labelFor(key)}</th>)}</tr></thead><tbody>{list.map((row,index)=><tr key={row.id||index}>{columns.map(key=><td key={key}>{key==='project'?projectName(row.project_id):display(row[key],key)}</td>)}</tr>)}</tbody></table>;
}
function RecentRows({tasks,projectName}) { return <>{tasks.map((task,index)=><div className="ot-work-row" key={task.id||index}><span className="ot-task-title"><i className={task.completed||task.status==='Done'?'is-done':''}>{task.completed||task.status==='Done'?<Check size={12}/>:<ListTodo size={13}/>}</i><b>{task.title||'Untitled task'}<small>{task.key||'TASK'}</small></b></span><span className="ot-task-project">{task.project||projectName(task.project_id)}</span><span><i className={`ot-status ot-status-${(task.status||'to-do').toLowerCase().replaceAll(' ','-')}`}>{task.status||'To Do'}</i></span><span className="ot-task-updated"><Clock3 size={13}/>{task.due||task.due_date||'—'}</span></div>)}</>; }
function WorkTableHead(){return <div className="ot-work-table-head"><span>WORK ITEM</span><span>PROJECT</span><span>STATUS</span><span>UPDATED</span></div>}
function EmptyState({label,detail,action,onClick}){return <div className="ot-empty-state"><span><FolderKanban size={20}/></span><b>{label}</b><p>{detail}</p>{action&&<button onClick={onClick}><Plus size={15}/>{action}</button>}</div>}
