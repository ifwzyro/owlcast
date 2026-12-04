import React, { useEffect, useState, useCallback } from 'react';
import { ArrowLeft } from 'lucide-react';
import { api, clearStoredAuth, getStoredAuth, setStoredAuth } from './api.js';
import { LandingPage } from './components/LandingPage.jsx';
import { DocsPage } from './components/DocsPage.jsx';
import { FaqPage } from './components/FaqPage.jsx';
import { TicketsPage } from './components/TicketsPage.jsx';
import { ChangelogPage } from './components/ChangelogPage.jsx';
import { LegalPage } from './components/LegalPage.jsx';
import { LoginView } from './components/LoginView.jsx';
import { DashboardView } from './components/DashboardView.jsx';
import { AdminPanel } from './components/AdminPanel.jsx';
import { TokenGuidePage } from './components/TokenGuidePage.jsx';
import { CircuitLoader } from './components/CircuitLoader.jsx';
import { PublicHeader } from './components/PublicHeader.jsx';
import { TicketModal } from './components/TicketModal.jsx';
import { OwlWizardLogo } from './components/WizardIcons.jsx';

const PATH_TO_PAGE = {
  '/': 'landing',
  '/docs': 'docs',
  '/faq': 'faq',
  '/tickets': 'tickets',
  '/changelog': 'changelog',
  '/privacy': 'privacy',
  '/terms': 'terms',
  '/tos': 'terms',
  '/login': 'login',
  '/dashboard': 'dashboard',
  '/token': 'token',
  '/banana': 'banana',
};

const PAGE_TO_PATH = {
  landing: '/',
  docs: '/docs',
  faq: '/faq',
  tickets: '/tickets',
  changelog: '/changelog',
  privacy: '/privacy',
  terms: '/terms',
  login: '/login',
  dashboard: '/dashboard',
  token: '/token',
  banana: '/banana',
};

function getPageFromPath() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_PAGE[path] || 'landing';
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="login-page" style={{ padding: 24, textAlign: 'center' }}>
          <div className="card" style={{ maxWidth: 420, width: '100%' }}>
            <h2 className="card-title" style={{ marginBottom: 8 }}>Something went wrong</h2>
            <p className="card-subtitle" style={{ marginBottom: 14 }}>
              {this.state.message}
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => window.location.reload()}
              >
                Reload Page
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  clearStoredAuth();
                  window.location.href = '/login';
                }}
              >
                Reset Session
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const [user, setUser] = useState(() => getStoredAuth().user);
  const [checking, setChecking] = useState(true);
  const [page, setPage] = useState(() => getPageFromPath());
  const [adminTab, setAdminTab] = useState('tickets');
  const [showPendingTicket, setShowPendingTicket] = useState(false);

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
    let token = getStoredAuth().token;
    if (window.location.hash && window.location.hash.includes('auth_token=')) {
      const hashParams = new URLSearchParams(window.location.hash.slice(1));
      const oauthToken = hashParams.get('auth_token');
      if (oauthToken) {
        token = oauthToken;
        setStoredAuth(oauthToken, null);
        window.history.replaceState({}, '', '/dashboard');
        setPage('dashboard');
      }
    }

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

  useEffect(() => {
    if (!checking && !user && page === 'token') {
      if (window.location.pathname !== '/') {
        window.history.replaceState({}, '', '/');
      }
      setPage('landing');
    }
  }, [checking, user, page]);

  if (checking) {
    return (
      <div className="login-page" style={{ flexDirection: 'column', gap: 8 }}>
        <CircuitLoader label="Loading" maxWidth={440} />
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

  if (page === 'privacy' || page === 'terms') {
    return (
      <LegalPage
        type={page}
        onNavigate={navigate}
        isAuthenticated={Boolean(user)}
        user={user}
      />
    );
  }

  if (page === 'tickets') {
    return (
      <TicketsPage
        onNavigate={navigate}
        isAuthenticated={Boolean(user)}
        user={user}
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
                <button
                  type="button"
                  className={`nav-pill ${adminTab === 'monitor' ? 'active' : ''}`}
                  onClick={() => setAdminTab('monitor')}
                >
                  Live Monitor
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
            <button
              type="button"
              className={`nav-pill ${adminTab === 'monitor' ? 'active' : ''}`}
              onClick={() => setAdminTab('monitor')}
            >
              Live Monitor
            </button>
          </div>
        </header>
        <main className="main-container" style={{ maxWidth: 1120 }}>
          <ErrorBoundary>
            <AdminPanel activeTab={adminTab} onTabChange={setAdminTab} />
          </ErrorBoundary>
        </main>
      </div>
    );
  }

  if (!user && (page === 'login' || page === 'dashboard')) {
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

  if (page === 'token') {
    if (!user) {
      return <LandingPage onNavigate={navigate} isAuthenticated={false} />;
    }
    return (
      <ErrorBoundary>
        <TokenGuidePage onNavigate={navigate} />
      </ErrorBoundary>
    );
  }

  if (user && page === 'dashboard') {
    if (String(user.plan || '').toUpperCase() === 'PENDING' && user.role !== 'admin') {
      return (
        <div className="app-shell">
          <PublicHeader
            page="dashboard"
            onNavigate={navigate}
            isAuthenticated={true}
            user={user}
          />
          <main className="main-container" style={{ maxWidth: 640 }}>
            <section className="card card-highlight anim-fade-up" style={{ textAlign: 'center', padding: '28px 24px' }}>
              {user.avatar && (
                <img
                  src={user.avatar}
                  alt={user.name}
                  style={{ width: 64, height: 64, borderRadius: '50%', margin: '0 auto 12px', border: '2px solid rgba(96,165,250,0.45)' }}
                />
              )}
              <div className="pill-tag" style={{ marginBottom: 10 }}>
                Signed in as {user.name}
              </div>
              <h1 className="card-title" style={{ fontSize: 22, marginBottom: 8 }}>
                Ask Access to Unlock Dashboard
              </h1>
              <p className="card-subtitle" style={{ marginBottom: 18 }}>
                Your Discord account is connected. Submit an Ask Access ticket so an admin can
                approve Standard or Premium access for your account.
              </p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setShowPendingTicket(true)}
                >
                  Ask Access Now
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => navigate('tickets')}
                >
                  My Tickets
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => window.location.reload()}
                >
                  Check Approval
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    clearStoredAuth();
                    setUser(null);
                    navigate('landing');
                  }}
                >
                  Sign Out
                </button>
              </div>
            </section>
          </main>
          {showPendingTicket && (
            <TicketModal
              defaultEmail={user.email || ''}
              defaultSubject={`Ask Access — ${user.discordUsername ? `@${user.discordUsername}` : user.name}`}
              onClose={() => setShowPendingTicket(false)}
            />
          )}
        </div>
      );
    }

    return (
      <ErrorBoundary>
        <DashboardView
          user={user}
          onNavigate={navigate}
          onUserUpdate={(u) => setUser(u)}
          onLogout={() => {
            setUser(null);
            navigate('landing');
          }}
        />
      </ErrorBoundary>
    );
  }

  return <LandingPage onNavigate={navigate} isAuthenticated={Boolean(user)} user={user} />;
}

export default App;
