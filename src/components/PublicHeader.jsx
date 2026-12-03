import React, { useState } from 'react';
import { OwlWizardLogo, WandIcon } from './WizardIcons.jsx';
import { TicketModal } from './TicketModal.jsx';

export function PublicHeader({ page, onNavigate, isAuthenticated, user = null }) {
  const [showTicket, setShowTicket] = useState(false);

  return (
    <>
      <header className="navbar">
        <div className="navbar-inner">
          <div className="nav-left">
            <a
              href="#home"
              className="brand"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('landing');
              }}
            >
              <OwlWizardLogo size={30} />
              <span>Owlcast</span>
            </a>

            <nav className="nav-links">
              <button
                type="button"
                className={`nav-pill ${page === 'landing' ? 'active' : ''}`}
                onClick={() => onNavigate('landing')}
              >
                Home
              </button>
              <button
                type="button"
                className={`nav-pill ${page === 'docs' ? 'active' : ''}`}
                onClick={() => onNavigate('docs')}
              >
                Docs
              </button>
              <button
                type="button"
                className={`nav-pill ${page === 'faq' ? 'active' : ''}`}
                onClick={() => onNavigate('faq')}
              >
                FAQ
              </button>
              <button
                type="button"
                className={`nav-pill ${page === 'tickets' ? 'active' : ''}`}
                onClick={() => onNavigate('tickets')}
              >
                Tickets
              </button>
              <button
                type="button"
                className={`nav-pill ${page === 'changelog' ? 'active' : ''}`}
                onClick={() => onNavigate('changelog')}
              >
                Changelog
              </button>
            </nav>
          </div>

          <div className="nav-right" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                if (isAuthenticated) {
                  setShowTicket(true);
                } else {
                  onNavigate('login');
                }
              }}
            >
              <WandIcon size={14} />
              {isAuthenticated ? 'Ask Access' : 'Login to Ask Access'}
            </button>
            {isAuthenticated && user ? (
              <button
                type="button"
                className="user-pill"
                onClick={() => onNavigate('dashboard')}
                title={user.email || user.name}
              >
                {user.avatar && (
                  <img src={user.avatar} alt={user.name} className="user-avatar" />
                )}
                <span>{user.name}</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate(isAuthenticated ? 'dashboard' : 'login')}
              >
                {isAuthenticated ? 'Dashboard' : 'Login'}
              </button>
            )}
          </div>
        </div>
        <div className="mobile-nav">
          <button
            type="button"
            className={`nav-pill ${page === 'landing' ? 'active' : ''}`}
            onClick={() => onNavigate('landing')}
          >
            Home
          </button>
          <button
            type="button"
            className={`nav-pill ${page === 'docs' ? 'active' : ''}`}
            onClick={() => onNavigate('docs')}
          >
            Docs
          </button>
          <button
            type="button"
            className={`nav-pill ${page === 'faq' ? 'active' : ''}`}
            onClick={() => onNavigate('faq')}
          >
            FAQ
          </button>
          <button
            type="button"
            className={`nav-pill ${page === 'tickets' ? 'active' : ''}`}
            onClick={() => onNavigate('tickets')}
          >
            Tickets
          </button>
          <button
            type="button"
            className={`nav-pill ${page === 'changelog' ? 'active' : ''}`}
            onClick={() => onNavigate('changelog')}
          >
            Changelog
          </button>
        </div>
      </header>
      {showTicket && (
        <TicketModal
          defaultEmail={user?.email || ''}
          onClose={() => setShowTicket(false)}
        />
      )}
    </>
  );
}
