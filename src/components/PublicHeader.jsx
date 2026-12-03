import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { OwlWizardLogo, WandIcon } from './WizardIcons.jsx';
import { TicketModal } from './TicketModal.jsx';

export function PublicHeader({ page, onNavigate, isAuthenticated, user = null }) {
  const [showTicket, setShowTicket] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleMobileNav = (target) => {
    setMobileMenuOpen(false);
    onNavigate(target);
  };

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
              <a
                href="https://discord.gg/pPADBjhCas"
                target="_blank"
                rel="noopener noreferrer"
                className="nav-pill"
                style={{ textDecoration: 'none' }}
              >
                Discord
              </a>
            </nav>
          </div>

          <div className="nav-right" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn btn-primary btn-sm hide-mobile"
              onClick={() => {
                if (isAuthenticated) {
                  setShowTicket(true);
                } else {
                  onNavigate('login');
                }
              }}
            >
              <WandIcon size={14} />
              {isAuthenticated ? 'Ask Access' : 'Login with Discord'}
            </button>
            {isAuthenticated && user && (
              <button
                type="button"
                className="user-pill"
                onClick={() => onNavigate('dashboard')}
                title={user.email || user.name}
              >
                {user.avatar && (
                  <img src={user.avatar} alt={user.name} className="user-avatar" />
                )}
                <span className="hide-mobile">{user.name}</span>
              </button>
            )}
            {isAuthenticated && !user && (
              <button
                type="button"
                className="btn btn-secondary btn-sm hide-mobile"
                onClick={() => onNavigate('dashboard')}
              >
                Dashboard
              </button>
            )}
            <button
              type="button"
              className="mobile-menu-toggle"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
        {mobileMenuOpen && (
          <div className="mobile-menu-drawer">
            <div className="mobile-menu-links">
              <button
                type="button"
                className={`nav-pill ${page === 'landing' ? 'active' : ''}`}
                onClick={() => handleMobileNav('landing')}
              >
                Home
              </button>
              <button
                type="button"
                className={`nav-pill ${page === 'docs' ? 'active' : ''}`}
                onClick={() => handleMobileNav('docs')}
              >
                Docs
              </button>
              <button
                type="button"
                className={`nav-pill ${page === 'faq' ? 'active' : ''}`}
                onClick={() => handleMobileNav('faq')}
              >
                FAQ
              </button>
              <button
                type="button"
                className={`nav-pill ${page === 'tickets' ? 'active' : ''}`}
                onClick={() => handleMobileNav('tickets')}
              >
                Tickets
              </button>
              <button
                type="button"
                className={`nav-pill ${page === 'changelog' ? 'active' : ''}`}
                onClick={() => handleMobileNav('changelog')}
              >
                Changelog
              </button>
              <a
                href="https://discord.gg/pPADBjhCas"
                target="_blank"
                rel="noopener noreferrer"
                className="nav-pill"
                style={{ textDecoration: 'none' }}
                onClick={() => setMobileMenuOpen(false)}
              >
                Discord Server
              </a>
            </div>
            <div className="mobile-menu-actions">
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%', minHeight: 44, fontSize: 14 }}
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (isAuthenticated) {
                    setShowTicket(true);
                  } else {
                    onNavigate('login');
                  }
                }}
              >
                <WandIcon size={14} />
                {isAuthenticated ? 'Ask Access' : 'Login with Discord'}
              </button>
              {isAuthenticated && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ width: '100%', minHeight: 44, fontSize: 14 }}
                  onClick={() => handleMobileNav('dashboard')}
                >
                  Open Dashboard
                </button>
              )}
            </div>
          </div>
        )}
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
