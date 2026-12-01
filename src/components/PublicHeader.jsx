import React from 'react';
import { OwlWizardLogo, WandIcon } from './WizardIcons.jsx';

export function PublicHeader({ page, onNavigate, isAuthenticated }) {
  return (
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
          </nav>
        </div>

        <div className="nav-right">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onNavigate(isAuthenticated ? 'dashboard' : 'login')}
          >
            <WandIcon size={14} />
            {isAuthenticated ? 'Open Dashboard' : 'Sign In'}
          </button>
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
      </div>
    </header>
  );
}
