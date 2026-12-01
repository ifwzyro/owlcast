import React, { useEffect, useState, useCallback } from 'react';
import { ArrowLeft } from 'lucide-react';
import { api, clearStoredAuth, getStoredAuth, setStoredAuth } from './api.js';
import { LandingPage } from './components/LandingPage.jsx';
import { DocsPage } from './components/DocsPage.jsx';
import { FaqPage } from './components/FaqPage.jsx';
import { TicketsPage } from './components/TicketsPage.jsx';
import { ChangelogPage } from './components/ChangelogPage.jsx';
import { LoginView } from './components/LoginView.jsx';
import { DashboardView } from './components/DashboardView.jsx';
import { AdminPanel } from './components/AdminPanel.jsx';
import { OwlWizardLogo } from './components/WizardIcons.jsx';

const PATH_TO_PAGE = {
  '/': 'landing',
  '/docs': 'docs',
  '/faq': 'faq',
  '/tickets': 'tickets',
  '/changelog': 'changelog',
  '/login': 'login',
  '/dashboard': 'dashboard',
  '/banana': 'banana',
};

const PAGE_TO_PATH = {
  landing: '/',
  docs: '/docs',
  faq: '/faq',
  tickets: '/tickets',
  changelog: '/changelog',
  login: '/login',
  dashboard: '/dashboard',
  banana: '/banana',
};

function getPageFromPath() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_PAGE[path] || 'landing';
}

export function App() {
  const [user, setUser] = useState(() => getStoredAuth().user);
  const [checking, setChecking] = useState(true);
  const [page, setPage] = useState(() => getPageFromPath());
  const [adminTab, setAdminTab] = useState('tickets');

  const navigate = useCallback((targetPage) => {
    const nextPath = PAGE_TO_PATH[targetPage] || '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPage(targetPage);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPop = () => setPage(getPageFromPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const { token } = getStoredAuth();
    if (!token) {
      setChecking(false);
      return;
    }

    api
      .getMe()
      .then((res) => {
        setStoredAuth(token, res.user);
        setUser(res.user);
        const current = getPageFromPath();
        if (current === 'login') {
          navigate('dashboard');
        }
      })
      .catch(() => {
        clearStoredAuth();
        setUser(null);
      })
      .finally(() => setChecking(false));
  }, [navigate]);

  if (checking) {
    return (
      <div className="login-page">
        <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Loading Owlcast…</div>
      </div>
    );
  }

  if (page === 'docs') {
    return <DocsPage onNavigate={navigate} isAuthenticated={Boolean(user)} />;
  }

  if (page === 'faq') {
    return <FaqPage onNavigate={navigate} isAuthenticated={Boolean(user)} />;
  }

  if (page === 'changelog') {
    return <ChangelogPage onNavigate={navigate} isAuthenticated={Boolean(user)} />;
  }

  if (page === 'tickets') {
    return (
      <TicketsPage
        onNavigate={navigate}
        isAuthenticated={Boolean(user)}
        userEmail={user?.email || ''}
      />
    );
  }

  // Hidden /banana admin route
  if (page === 'banana') {
    if (!user) {
      return (
        <LoginView
          onNavigate={navigate}
          onSuccess={(u) => {
            setUser(u);
            navigate(u.role === 'admin' && u.email === 'altzyroop@gmail.com' ? 'banana' : 'dashboard');
          }}
        />
      );
    }

    if (user.role !== 'admin' || user.email !== 'altzyroop@gmail.com') {
      // Non-admins do not see an admin panel — render normal landing/dashboard
      return <LandingPage onNavigate={navigate} isAuthenticated={Boolean(user)} />;
    }

    return (
      <div className="app-shell">
        <header className="navbar">
          <div className="navbar-inner">
            <div className="nav-left">
              <a
                href="/dashboard"
                className="brand"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('dashboard');
                }}
              >
                <OwlWizardLogo size={30} />
                <span>Owlcast</span>
              </a>
              <nav className="nav-links">
                <button
                  type="button"
                  className={`nav-pill ${adminTab === 'tickets' ? 'active' : ''}`}
                  onClick={() => setAdminTab('tickets')}
                >
                  Tickets
                </button>
                <button
                  type="button"
                  className={`nav-pill ${adminTab === 'users' ? 'active' : ''}`}
                  onClick={() => setAdminTab('users')}
                >
                  Users &amp; Invites
                </button>
              </nav>
            </div>
            <div className="nav-right">
              <span className="plan-badge mono" style={{ color: '#93c5fd' }}>
                ADMIN VAULT
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => navigate('dashboard')}
              >
                <ArrowLeft size={14} />
                Dashboard
              </button>
            </div>
          </div>
          <div className="mobile-nav">
            <button
              type="button"
              className={`nav-pill ${adminTab === 'tickets' ? 'active' : ''}`}
              onClick={() => setAdminTab('tickets')}
            >
              Tickets
            </button>
            <button
              type="button"
              className={`nav-pill ${adminTab === 'users' ? 'active' : ''}`}
              onClick={() => setAdminTab('users')}
            >
              Users &amp; Invites
            </button>
          </div>
        </header>
        <main className="main-container" style={{ maxWidth: 1120 }}>
          <AdminPanel activeTab={adminTab} onTabChange={setAdminTab} />
        </main>
      </div>
    );
  }

  if (!user && page === 'login') {
    return (
      <LoginView
        onNavigate={navigate}
        onSuccess={(u) => {
          setUser(u);
          navigate('dashboard');
        }}
      />
    );
  }

  if (user && page === 'dashboard') {
    return (
      <DashboardView
        user={user}
        onNavigate={navigate}
        onUserUpdate={(u) => setUser(u)}
        onLogout={() => {
          setUser(null);
          navigate('landing');
        }}
      />
    );
  }

  return <LandingPage onNavigate={navigate} isAuthenticated={Boolean(user)} />;
}

export default App;
