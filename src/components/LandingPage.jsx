import React from 'react';
import { ShieldCheck, Lock, Zap, Activity, ArrowRight, BookOpen, HelpCircle, CheckCircle2, Send } from 'lucide-react';
import { PublicHeader } from './PublicHeader.jsx';
import { WandIcon } from './WizardIcons.jsx';

export function LandingPage({ onNavigate, isAuthenticated }) {
  return (
    <div className="app-shell">
      <PublicHeader page="landing" onNavigate={onNavigate} isAuthenticated={isAuthenticated} />

      <main className="main-container" style={{ gap: 28 }}>
        {/* Hero */}
        <section
          className="card card-highlight"
          style={{
            padding: '52px 28px 40px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 16,
          }}
        >
          <div className="pill-tag" style={{ marginBottom: 0 }}>
            <WandIcon size={13} />
            Invite-Only · Go Engine · AES-256-GCM · Turnstile
          </div>

          <h1
            style={{
              margin: 0,
              fontSize: 'clamp(28px, 4.8vw, 46px)',
              fontWeight: 700,
              letterSpacing: '-0.03em',
              maxWidth: 740,
              lineHeight: 1.14,
            }}
          >
            Continuous Discord Channel Casting Without Risking Your Account
          </h1>

          <p
            style={{
              margin: 0,
              fontSize: 15.5,
              color: 'var(--text-secondary)',
              maxWidth: 620,
              lineHeight: 1.6,
            }}
          >
            Owlcast runs your channel campaigns on a hardened Go engine with per-account rate
            gates, randomized interval jitter, typing simulation, and live sent-message telemetry.
          </p>

          <div
            style={{
              display: 'flex',
              gap: 12,
              marginTop: 8,
              flexWrap: 'wrap',
              justifyContent: 'center',
            }}
          >
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '11px 22px', fontSize: 14.5 }}
              onClick={() => onNavigate(isAuthenticated ? 'dashboard' : 'login')}
            >
              {isAuthenticated ? 'Open Dashboard' : 'Sign In'}
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '11px 20px', fontSize: 14.5 }}
              onClick={() => onNavigate('docs')}
            >
              <BookOpen size={15} />
              Documentation
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '11px 20px', fontSize: 14.5 }}
              onClick={() => onNavigate('faq')}
            >
              <HelpCircle size={15} />
              FAQ
            </button>
          </div>

          {/* Live Telemetry Preview Strip */}
          <div
            style={{
              marginTop: 28,
              width: '100%',
              maxWidth: 780,
              background: '#0d0d11',
              border: '1px solid #24242d',
              borderRadius: 12,
              padding: '18px 20px',
              textAlign: 'left',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 12,
            }}
          >
            <div className="stat-chip" style={{ justifyContent: 'space-between', padding: '10px 12px' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--text-secondary)' }}>
                <Send size={14} color="#818cf8" />
                Live Counter
              </span>
              <span className="stat-value">Real-time</span>
            </div>
            <div className="stat-chip" style={{ justifyContent: 'space-between', padding: '10px 12px' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--text-secondary)' }}>
                <CheckCircle2 size={14} color="#4ade80" />
                429 Backoff
              </span>
              <span className="stat-value">Automatic</span>
            </div>
            <div className="stat-chip" style={{ justifyContent: 'space-between', padding: '10px 12px' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--text-secondary)' }}>
                <Lock size={14} color="#60a5fa" />
                Token Vault
              </span>
              <span className="stat-value">AES-256-GCM</span>
            </div>
          </div>
        </section>

        {/* Feature Grid */}
        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: 16,
          }}
        >
          <div className="card">
            <Lock size={20} color="#818cf8" style={{ marginBottom: 10 }} />
            <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>AES-256-GCM Token Vault</h3>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              Discord tokens are encrypted at rest with a 256-bit key and never returned unmasked
              to the browser.
            </p>
          </div>

          <div className="card">
            <ShieldCheck size={20} color="#4ade80" style={{ marginBottom: 10 }} />
            <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>DDoS &amp; Turnstile Shield</h3>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              Per-IP token-bucket rate limiting, IP-bound sessions, strict CSP headers, and
              Cloudflare Turnstile CAPTCHA.
            </p>
          </div>

          <div className="card">
            <Zap size={20} color="#60a5fa" style={{ marginBottom: 10 }} />
            <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>429 Backoff &amp; Jitter</h3>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              Respects Discord&apos;s <span className="mono">X-RateLimit-Reset-After</span> and
              <span className="mono"> Retry-After</span> headers automatically without stopping
              campaigns.
            </p>
          </div>

          <div className="card">
            <Activity size={20} color="#fbbf24" style={{ marginBottom: 10 }} />
            <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>Live Sent Telemetry</h3>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              Track exact messages sent per campaign, daily usage countdowns, and real-time delivery
              logs from one bench.
            </p>
          </div>
        </section>

        {/* How it works */}
        <section className="card">
          <h2 className="card-title" style={{ marginBottom: 14 }}>
            How Owlcast Works
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 14,
            }}
          >
            <div className="account-item" style={{ alignItems: 'flex-start', flexDirection: 'column' }}>
              <span className="pill-tag" style={{ marginBottom: 4 }}>1. Sign In</span>
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Invite-only login with generated credentials, IP-bound sessions, and Turnstile.
              </div>
            </div>
            <div className="account-item" style={{ alignItems: 'flex-start', flexDirection: 'column' }}>
              <span className="pill-tag" style={{ marginBottom: 4 }}>2. Connect Account</span>
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Add your Discord token—Owlcast verifies it via <span className="mono">/users/@me</span>{' '}
                and encrypts it.
              </div>
            </div>
            <div className="account-item" style={{ alignItems: 'flex-start', flexDirection: 'column' }}>
              <span className="pill-tag" style={{ marginBottom: 4 }}>3. Cast Campaign</span>
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Paste target channel IDs, set your delay &amp; message variations, and watch live
                sent counts climb.
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div style={{ display: 'flex', justifyContent: 'center', gap: 18, marginBottom: 8 }}>
          <button
            type="button"
            onClick={() => onNavigate('docs')}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
          >
            Docs
          </button>
          <button
            type="button"
            onClick={() => onNavigate('faq')}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
          >
            FAQ
          </button>
          <button
            type="button"
            onClick={() => onNavigate(isAuthenticated ? 'dashboard' : 'login')}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
          >
            {isAuthenticated ? 'Dashboard' : 'Sign In'}
          </button>
        </div>
        © {new Date().getFullYear()} Owlcast. All rights reserved.
      </footer>
    </div>
  );
}
