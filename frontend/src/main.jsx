import React from 'react';
import { createRoot } from 'react-dom/client';
import JiraCapture from './JiraCapture.jsx';
import { LoginPage } from './AuthPages.jsx';
import WorkspaceApp from './WorkspaceApp.jsx';
const isDashboard = window.location.pathname === '/dashboard';
const isSignedInApp = window.location.pathname === '/home' || isDashboard;
const page = isSignedInApp ? <WorkspaceApp /> : window.location.pathname === '/login' || window.location.pathname === '/register' ? <LoginPage /> : <JiraCapture />;
createRoot(document.getElementById('root')).render(<React.StrictMode>{page}</React.StrictMode>);
