import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Lock, ArrowRight, ArrowLeft, KeyRound } from 'lucide-react';
import { api, setStoredAuth } from '../api.js';
import { OwlWizardLogo } from './WizardIcons.jsx';
import { TurnstileWidget } from './TurnstileWidget.jsx';

export function LoginView({ onSuccess, onNavigate }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [turnstileSiteKey, setTurnstileSiteKey] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (turnstileSiteKey && !turnstileToken) {
      setError('Please complete the Cloudflare security check.');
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
      <div className="login-card">
        {onNavigate && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ marginBottom: 16 }}
            onClick={() => onNavigate('landing')}
          >
            <ArrowLeft size={13} />
            Back to Home
          </button>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
          <OwlWizardLogo size={38} />
          <div>
            <div style={{ fontSize: 19, fontWeight: 700, letterSpacing: '-0.02em' }}>Owlcast</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Invite-Only Arcane Bench (Go Engine)
            </div>
          </div>
        </div>

        <div className="pill-tag" style={{ marginBottom: 14 }}>
          <KeyRound size={12} />
          Invite-Only Access · No Public Registration
        </div>

        <h1 style={{ fontSize: 21, fontWeight: 700, margin: '0 0 6px', letterSpacing: '-0.02em' }}>
          Sign In
        </h1>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 18px', lineHeight: 1.5 }}>
          Enter the invited email and generated password provided by the administrator.
        </p>

        {error && <div className="error-banner">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Invited Email</label>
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
            className="btn btn-primary"
            style={{ width: '100%', padding: '11px 16px' }}
            disabled={loading}
          >
            {loading ? 'Verifying…' : 'Sign In to Owlcast'}
            <ArrowRight size={16} />
          </button>
        </form>

        <div
          style={{
            marginTop: 20,
            paddingTop: 16,
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            fontSize: 12,
            color: 'var(--text-muted)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Lock size={14} color="#818cf8" />
            <span>IP-bound HMAC-SHA256 sessions &amp; AES-256-GCM encrypted tokens.</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={14} color="#4ade80" />
            <span>DDoS rate-limiter &amp; Cloudflare Turnstile protection.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
