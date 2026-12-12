import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import AdminPanel from './AdminPanel';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element was not found');

const route = window.location.pathname.replace(/\\/+$/, '') || '/';
const isAdminRoute = route === '/admin' || route === '/admin-preview';

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    {isAdminRoute
      ? <AdminPanel onExit={() => window.location.assign('/')} previewMode={route === '/admin-preview'} />
      : <App />}
  </React.StrictMode>,
);
