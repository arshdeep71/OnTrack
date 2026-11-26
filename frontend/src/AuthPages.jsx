import React, { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowRight, Bell, BriefcaseBusiness, Check, ChevronDown, CircleHelp, Clock3, FolderKanban, LayoutDashboard, ListTodo, LockKeyhole, LogOut, Mail, Plus, Search, ShieldCheck, Users } from 'lucide-react';
import './auth.css';

export const API = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
export const ACCESS_KEY = 'ontrack_access';
export const REFRESH_KEY = 'ontrack_refresh';
export const USER_KEY = 'ontrack_user';

export async function request(path, options = {}, retry = true) {
  const token = localStorage.getItem(ACCESS_KEY);
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  });
  if (response.status === 401 && retry && localStorage.getItem(REFRESH_KEY)) {
    const refreshed = await fetch(`${API}/auth/token/refresh/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh: localStorage.getItem(REFRESH_KEY) }) });
    const result = await refreshed.json().catch(() => ({}));
    if (refreshed.ok && result.access) {
      localStorage.setItem(ACCESS_KEY, result.access);
      return request(path, options, false);
    }
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || `Request failed (${response.status})`);
  return data;
}

function saveSession(result) {
  localStorage.setItem(ACCESS_KEY, result.tokens.access);
  localStorage.setItem(REFRESH_KEY, result.tokens.refresh);
  localStorage.setItem(USER_KEY, JSON.stringify(result.user));
}

export function LoginPage() {
  const query = new URLSearchParams(window.location.search);
  const inviteToken = query.get('invite') || '';
  const [registering, setRegistering] = useState(Boolean(inviteToken) || query.get('mode') === 'register');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [profile, setProfile] = useState('Private company');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { document.title = registering ? 'Create your OnTrack account' : 'Sign in to OnTrack'; }, [registering]);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload = inviteToken
        ? { token: inviteToken, username: username.trim(), password }
        : registering
        ? { username: username.trim(), email: email.trim(), password, organization: organization.trim(), profile }
        : { username: username.trim(), password };
      const result = await request(inviteToken ? '/auth/invitations/accept/' : `/auth/${registering ? 'register' : 'token'}/`, { method: 'POST', body: JSON.stringify(payload) }, false);
      saveSession(result);
      window.location.assign('/home');
    } catch (err) {
      setError(err.message || 'We could not sign you in. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="ot-auth-page">
    <header className="ot-auth-top"><a href="/" className="ot-auth-brand"><span className="ot-brand-mark"><Activity size={19}/></span><span>OnTrack</span></a><a className="ot-top-link" href="/">Back to OnTrack <ArrowRight size={15}/></a></header>
    <div className="ot-auth-layout">
      <section className="ot-auth-promo">
        <div className="ot-promo-copy"><span className="ot-eyebrow"><ShieldCheck size={15}/> PROJECT WORK, IN ONE PLACE</span><h1>Make progress<br/>visible to everyone.</h1><p>Bring your projects, plans, and people together in a workspace built to keep work moving.</p></div>
        <div className="ot-preview-card" aria-label="OnTrack project workspace preview">
          <div className="ot-preview-head"><span className="ot-preview-symbol"><FolderKanban size={15}/></span><span><b>Website redesign</b><small>Project workspace</small></span><i>On track</i></div>
          <div className="ot-preview-tabs"><span className="active">Overview</span><span>Board</span><span>Timeline</span><span>Files</span></div>
          <div className="ot-preview-progress"><div><span>Project progress</span><b>72%</b></div><i><b/></i></div>
          <div className="ot-preview-items"><span><i className="done"><Check size={11}/></i><b>Confirm project scope</b><small>Done</small></span><span><i className="in-progress"/><b>Review design concepts</b><small>In progress</small></span><span><i/><b>Prepare launch checklist</b><small>Up next</small></span></div>
        </div>
        <div className="ot-promo-foot"><span><i/> One workspace, every initiative</span><span>Built for teams that deliver</span></div>
      </section>
      <section className="ot-auth-card-wrap"><form className="ot-auth-card" onSubmit={submit}>
        <div className="ot-mobile-brand"><span className="ot-brand-mark"><Activity size={19}/></span><span>OnTrack</span></div>
        <span className="ot-form-eyebrow">{inviteToken ? 'UNIVERSITY WORKSPACE INVITATION' : registering ? 'GET YOUR WORKSPACE STARTED' : 'WELCOME BACK'}</span>
        <h2>{inviteToken ? 'Accept your invitation' : registering ? 'Create your account' : 'Log in to OnTrack'}</h2>
        <p className="ot-auth-intro">{inviteToken ? 'Choose your name and password to join your university workspace.' : registering ? 'Set up your workspace and invite your team when you’re ready.' : 'Enter your account details to continue to your workspace.'}</p>
        {registering && <label className="ot-field"><span>Your name</span><input required autoComplete="name" value={username} onChange={e=>setUsername(e.target.value)} placeholder="e.g. Aanya Sharma"/></label>}
        {registering && !inviteToken && <label className="ot-field"><span>Work email</span><input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com"/></label>}
        {!registering && <label className="ot-field"><span>Email or username</span><span className="ot-input-wrap"><Mail size={17}/><input required autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} placeholder="Enter your email or username"/></span></label>}
        {registering && !inviteToken && <label className="ot-field"><span>Workspace name <small>Optional</small></span><span className="ot-input-wrap"><BriefcaseBusiness size={17}/><input autoComplete="organization" value={organization} onChange={e=>setOrganization(e.target.value)} placeholder="Your organization"/></span></label>}
        {registering && !inviteToken && <label className="ot-field"><span>Workspace profile</span><select value={profile} onChange={e=>setProfile(e.target.value)}><option value="Private company">Company</option><option value="Education">University / Education</option><option value="Government">Government</option></select><small>{profile==='Education'?'Education roles, department structure, and review workflows.':'Company roles, project delivery, and portfolio tools.'}</small></label>}
        <label className="ot-field"><span>Password</span><span className="ot-input-wrap"><LockKeyhole size={17}/><input required minLength={registering ? 8 : undefined} type={showPassword ? 'text' : 'password'} autoComplete={registering ? 'new-password' : 'current-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder={registering ? 'At least 8 characters' : 'Enter your password'}/><button type="button" className="ot-show-password" onClick={()=>setShowPassword(!showPassword)}>{showPassword ? 'Hide' : 'Show'}</button></span></label>
        {error && <div className="ot-auth-error" role="alert">{error}</div>}
        <button className="ot-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : registering ? 'Create account' : 'Continue'} <ArrowRight size={16}/></button>
        <div className="ot-auth-divider"><span>SECURE WORKSPACE ACCESS</span></div>
        {!inviteToken && <p className="ot-auth-switch">{registering ? 'Already have an account?' : 'New to OnTrack?'} <button type="button" onClick={()=>{setRegistering(!registering);setError('');window.history.replaceState(null,'',!registering?'/login?mode=register':'/login');}}>{registering ? 'Log in' : 'Create an account'}</button></p>}
        <p className="ot-auth-terms">By continuing, you agree to use OnTrack in line with your organization’s access policies.</p>
      </form><div className="ot-auth-security"><ShieldCheck size={14}/> Your workspace is protected with secure sign-in.</div></section>
    </div>
  </main>;
}

const navItems = [
  { label: 'For you', icon: LayoutDashboard },
  { label: 'Projects', icon: FolderKanban },
  { label: 'My work', icon: ListTodo },
  { label: 'Teams', icon: Users },
];

export function WorkspaceHome() {
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; } });
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [organization, setOrganization] = useState(null);
  const [active, setActive] = useState('For you');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const initials = useMemo(() => (user?.username || 'OT').split(/[\s._-]+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join(''), [user]);

  useEffect(() => {
    if (!localStorage.getItem(ACCESS_KEY)) { window.location.replace('/login'); return; }
    document.title = 'For you | OnTrack';
    Promise.all([request('/auth/me/'), request('/projects/'), request('/tasks/'), request('/organizations/me/')])
      .then(([me, projectRows, taskRows, org]) => {
        setUser(me); localStorage.setItem(USER_KEY, JSON.stringify(me));
        setProjects(Array.isArray(projectRows) ? projectRows : []);
        setTasks(Array.isArray(taskRows) ? taskRows : []);
        setOrganization(org);
      })
      .catch(err => { setError(err.message); if (/token|sign in|expired/i.test(err.message)) signOut(); })
      .finally(() => setLoading(false));
  }, []);

  function signOut() {
    [ACCESS_KEY, REFRESH_KEY, USER_KEY].forEach(key => localStorage.removeItem(key));
    window.location.assign('/login');
  }

  const filteredProjects = projects.filter(project => `${project.name} ${project.key} ${project.status || ''}`.toLowerCase().includes(search.toLowerCase()));
  const filteredTasks = tasks.filter(task => `${task.title} ${task.key} ${task.project || ''}`.toLowerCase().includes(search.toLowerCase()));
  const recentTasks = [...filteredTasks].sort((a,b) => (b.updated_at || b.created_at || '').localeCompare(a.updated_at || a.created_at || '')).slice(0, 8);
  const greeting = user?.username ? `Welcome back, ${user.username}` : 'Your work, at a glance';

  return <div className="ot-workspace">
    <header className="ot-appbar"><a href="/home" className="ot-appbrand"><span className="ot-brand-mark"><Activity size={18}/></span><span>OnTrack</span></a><button className="ot-workspace-switch"><span className="ot-workspace-avatar">{(organization?.name || 'O')[0].toUpperCase()}</span><span>{organization?.name || 'My workspace'}</span><ChevronDown size={14}/></button><div className="ot-appbar-spacer"/><label className="ot-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search projects and work"/><kbd>⌘ K</kbd></label><button className="ot-create-button" onClick={()=>setActive('Projects')}><Plus size={16}/> Create</button><button className="ot-icon-button" aria-label="Notifications"><Bell size={18}/></button><button className="ot-icon-button" aria-label="Help"><CircleHelp size={18}/></button><button className="ot-profile" onClick={signOut} title="Sign out"><span>{initials}</span></button></header>
    <aside className="ot-sidebar"><div className="ot-side-caption">WORKSPACE</div><nav>{navItems.map(({label,icon:Icon})=><button key={label} className={active===label?'active':''} onClick={()=>setActive(label)}><Icon size={17}/>{label}{label==='Projects'&&<span className="ot-nav-count">{projects.length}</span>}</button>)}</nav><div className="ot-sidebar-divider"/><div className="ot-side-caption ot-space-caption">PROJECTS <button aria-label="Create project" onClick={()=>setActive('Projects')}><Plus size={15}/></button></div><div className="ot-project-nav">{projects.slice(0,6).map((project,index)=><button key={project.id || project.key || index} onClick={()=>setActive('Projects')}><i style={{background:project.color || ['#1868db','#22a06b','#a548a0','#cf9f02'][index%4]}}/>{project.name || 'Untitled project'}</button>)}{!projects.length&&!loading&&<span className="ot-side-empty">Your projects will appear here</span>}</div><div className="ot-sidebar-bottom"><button onClick={()=>{window.location.assign('/dashboard')}}><LayoutDashboard size={16}/> Project dashboard</button><div className="ot-side-user"><span>{initials}</span><div><b>{user?.username || 'OnTrack user'}</b><small>{user?.role || 'Team member'}</small></div><button aria-label="Sign out" onClick={signOut}><LogOut size={15}/></button></div></div></aside>
    <main className="ot-home-main"><div className="ot-home-inner"><div className="ot-breadcrumb"><span>Workspace</span><i>/</i><b>{active}</b></div><div className="ot-home-heading"><div><span className="ot-eyebrow">YOUR WORKSPACE</span><h1>{active==='For you'?greeting:active}</h1><p>{active==='For you'?'Pick up where you left off and see what’s moving across your projects.':`A clear view of ${active.toLowerCase()} across your workspace.`}</p></div><button className="ot-outline-action" onClick={()=>setActive('Projects')}><FolderKanban size={16}/> Browse projects</button></div>
      {error&&<div className="ot-home-error"><b>Couldn’t load workspace data.</b> {error} <button onClick={()=>window.location.reload()}>Try again</button></div>}
      {(active==='For you'||active==='Projects'||active==='Teams')&&<section className="ot-section"><div className="ot-section-head"><div><h2>{active==='Projects'?'Projects':active==='Teams'?'Team spaces':'Recommended projects'}</h2><p>{active==='Projects'?'Projects you can access in this workspace':'Jump back into a project and keep work moving.'}</p></div><button onClick={()=>window.location.assign('/dashboard')}>Open project dashboard <ArrowRight size={15}/></button></div>
        {loading?<div className="ot-loading-grid"><span/><span/><span/></div>:filteredProjects.length?<div className="ot-project-grid">{filteredProjects.slice(0,6).map((project,index)=><button className="ot-project-card" key={project.id || project.key || index} onClick={()=>setActive('My work')}><span className="ot-project-icon" style={{'--project-color':project.color || ['#1868db','#22a06b','#a548a0','#cf9f02'][index%4]}}><FolderKanban size={19}/></span><span className="ot-project-card-copy"><b>{project.name}</b><small>{project.key || 'PROJECT'} <i>·</i> {project.status || 'Active'}</small></span><ArrowRight className="ot-project-arrow" size={16}/><div className="ot-project-progress"><i><b style={{width:`${project.progress || 0}%`}}/></i><span>{project.progress || 0}% complete</span></div></button>)}</div>:<div className="ot-empty-state"><span><FolderKanban size={20}/></span><b>No projects yet</b><p>Create your first project to start planning work in OnTrack.</p><button onClick={()=>window.location.assign('/dashboard')}><Plus size={15}/> Go to project dashboard</button></div>}
      </section>}
      {(active==='For you'||active==='My work'||active==='Teams')&&<section className="ot-section ot-recent-section"><div className="ot-section-head"><div><h2>{active==='Teams'?'Recent team work':'Worked on'}</h2><p>Your latest tasks from across the workspace.</p></div><button onClick={()=>setActive('My work')}>View my work <ArrowRight size={15}/></button></div><div className="ot-work-table"><div className="ot-work-table-head"><span>WORK ITEM</span><span>PROJECT</span><span>STATUS</span><span>UPDATED</span></div>{loading?<div className="ot-work-loading"><span/><span/><span/></div>:recentTasks.length?recentTasks.map((task,index)=><div className="ot-work-row" key={task.id || task.key || index}><span className="ot-task-title"><i className={task.completed||task.status==='Done'?'is-done':''}>{task.completed||task.status==='Done'?<Check size={12}/>:<ListTodo size={13}/>}</i><b>{task.title || 'Untitled task'}<small>{task.key || 'TASK'}</small></b></span><span className="ot-task-project">{task.project || projects.find(p=>p.id===task.project_id)?.name || 'Project work'}</span><span><i className={`ot-status ot-status-${(task.status||'to-do').toLowerCase().replaceAll(' ','-')}`}>{task.status || 'To Do'}</i></span><span className="ot-task-updated"><Clock3 size={13}/>{task.due || task.due_date || 'In progress'}</span></div>):<div className="ot-no-work">{active==='My work'?'No tasks match your search.':'Your recent project work will appear here.'}</div>}</div></section>}
      {active==='Risks & issues'&&<section className="ot-section"><div className="ot-section-head"><div><h2>Risks & issues</h2><p>Items that may affect delivery.</p></div></div><p className="ot-inline-note">Use the project dashboard to open the full risk register.</p><button className="ot-outline-action" onClick={()=>window.location.assign('/dashboard')}>Open dashboard <ArrowRight size={15}/></button></section>}
      {active==='Timeline'&&<section className="ot-section"><div className="ot-section-head"><div><h2>Project timeline</h2><p>Milestones across your active projects.</p></div></div><p className="ot-inline-note">Your timelines are available in the project dashboard.</p><button className="ot-outline-action" onClick={()=>window.location.assign('/dashboard')}>Open dashboard <ArrowRight size={15}/></button></section>}
      <footer className="ot-home-footer"><span>OnTrack · Project monitoring, made clear.</span><span><i/> Workspace connected</span></footer>
    </div></main>
  </div>;
}
