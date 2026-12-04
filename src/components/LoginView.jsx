import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, ArrowRight, ArrowLeft, ChevronDown } from 'lucide-react';
import { api, setStoredAuth } from '../api.js';
import { OwlWizardLogo } from './WizardIcons.jsx';
import { TurnstileWidget } from './TurnstileWidget.jsx';

function DiscordLogo({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

export function LoginView({ onSuccess, onNavigate }) {
  const [showLegacy, setShowLegacy] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [turnstileSiteKey, setTurnstileSiteKey] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [trialSent] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const val = Number.parseInt(params.get('trial_sent') || '0', 10);
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch {
      return 0;
    }
  });
  const [error, setError] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('oauth_error') || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    api
      .securityConfig()
      .then((res) => {
        setTurnstileSiteKey(res.turnstileSiteKey || '');
      })
      .catch(() => {});
  }, []);

  const handleVerify = useCallback((tok) => setTurnstileToken(tok), []);
  const handleExpire = useCallback(() => setTurnstileToken(''), []);

  async function handleLegacySubmit(e) {
    e.preventDefault();
    setError('');
    if (turnstileSiteKey && !turnstileToken) {
      setError('Please complete the security check.');
      return;
    }
    setLoading(true);
    try {
      const data = await api.login({ email, password, turnstileToken });
      setStoredAuth(data.token, data.user);
      onSuccess(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-card anim-fade-up">
        {onNavigate && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ marginBottom: 18 }}
            onClick={() => onNavigate('landing')}
          >
            <ArrowLeft size={13} />
            Back to Home
          </button>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
          <OwlWizardLogo size={40} />
          <div>
            <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>Owlcast</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Automated Discord Campaign Bench
            </div>
          </div>
        </div>

        <div className="pill-tag" style={{ marginBottom: 14 }}>
          <DiscordLogo size={12} />
          Discord OAuth2 Login
        </div>

        <h1 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 6px', letterSpacing: '-0.02em' }}>
          Sign In with Discord
        </h1>
        <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: '0 0 20px', lineHeight: 1.5 }}>
          Start your 7-day free trial instantly—no credit card or approval required.
        </p>

        {(error === 'trial_expired' || error === 'trial_revoked' || /free trial has ended/i.test(error)) ? (
          <div
            style={{
              padding: '16px',
              borderRadius: 12,
              background: 'var(--surface-secondary)',
              border: '1px solid var(--border)',
              marginBottom: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 14.5, color: 'var(--warning)' }}>
              7-Day Free Trial Ended
            </div>
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              {trialSent > 0
                ? `You sent ${trialSent.toLocaleString()} messages during your trial — keep your campaigns running by opening a ticket in our Discord server.`
                : 'If you liked Owlcast and enjoyed its free trial, buy a subscription by creating a ticket in our Discord server.'}
            </div>
            <a
              href="https://discord.gg/pPADBjhCas"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
              style={{ width: '100%', textDecoration: 'none', minHeight: 42 }}
            >
              <DiscordLogo size={16} />
              Buy Subscription in Discord
              <ArrowRight size={14} />
            </a>
          </div>
        ) : (
          error && <div className="error-banner">{error}</div>
        )}

        <a
          href="/api/auth/discord"
          className="btn"
          style={{
            width: '100%',
            padding: '12px 16px',
            background: '#5865F2',
            color: '#ffffff',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            boxShadow: '0 8px 24px rgba(88, 101, 242, 0.35)',
            fontSize: 14.5,
            fontWeight: 600,
            textDecoration: 'none',
            justifyContent: 'center',
          }}
        >
          <DiscordLogo size={18} />
          Continue with Discord
          <ArrowRight size={15} />
        </a>

        <div style={{ marginTop: 18, borderTop: '1px solid var(--border-subtle)', paddingTop: 14 }}>
          <button
            type="button"
            onClick={() => setShowLegacy((v) => !v)}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              color: 'var(--text-muted)',
              fontSize: 12,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <span>Legacy Password Sign-In</span>
            <ChevronDown
              size={13}
              style={{
                transform: showLegacy ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 0.2s ease',
              }}
            />
          </button>

          {showLegacy && (
            <form onSubmit={handleLegacySubmit} style={{ marginTop: 12 }}>
              <div className="form-group">
                <label className="form-label">Email Address</label>
                <input
                  type="email"
                  className="input"
                  placeholder="name@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Password</label>
                <input
                  type="password"
                  className="input"
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              <TurnstileWidget
                siteKey={turnstileSiteKey}
                onVerify={handleVerify}
                onExpire={handleExpire}
              />

              <button
                type="submit"
                className="btn btn-secondary"
                style={{ width: '100%', padding: '10px 16px' }}
                disabled={loading}
              >
                {loading ? 'Signing in…' : 'Sign In with Password'}
              </button>
            </form>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginTop: 16,
            paddingTop: 14,
            borderTop: '1px solid var(--border-subtle)',
            fontSize: 12,
            color: 'var(--text-muted)',
          }}
        >
          <ShieldCheck size={14} color="#4ade80" />
          <span>Invited Users &amp; Can Sign In with Legacy Password.</span>
        </div>
      </div>
    </div>
  );
}
