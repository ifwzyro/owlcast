import React from 'react';
import { PublicHeader } from './PublicHeader.jsx';

export function DocsPage({ onNavigate, isAuthenticated }) {
  return (
    <div className="app-shell">
      <PublicHeader page="docs" onNavigate={onNavigate} isAuthenticated={isAuthenticated} />

      <main className="main-container" style={{ maxWidth: 860 }}>
        <section className="card card-highlight">
          <h1 className="card-title" style={{ fontSize: 24, marginBottom: 6 }}>
            Owlcast Documentation
          </h1>
          <p className="card-subtitle">
            Setup, Discord token &amp; channel IDs, account safety mechanics, Cloudflare Turnstile,
            and deployment.
          </p>
        </section>

        <section className="card">
          <h2 className="card-title" style={{ marginBottom: 8 }}>1. Getting Your Discord Token</h2>
          <p className="card-subtitle" style={{ marginBottom: 0 }}>
            Open Discord in your browser → press <span className="mono">F12</span> (DevTools) →
            open the <strong>Network</strong> tab → switch channels or send a message → click any
            request to <span className="mono">messages</span> or <span className="mono">@me</span> →
            copy the <span className="mono">authorization</span> request header.
          </p>
        </section>

        <section className="card">
          <h2 className="card-title" style={{ marginBottom: 8 }}>2. Finding Channel IDs</h2>
          <p className="card-subtitle" style={{ marginBottom: 0 }}>
            In Discord: <strong>User Settings → Advanced → Developer Mode</strong> (enable it).
            Right-click any target channel and click <strong>Copy Channel ID</strong>. Paste one
            channel ID per line in <strong>Create Campaign → Target Channels</strong>.
          </p>
        </section>

        <section className="card">
          <h2 className="card-title" style={{ marginBottom: 8 }}>
            3. Safe Intervals &amp; Account Protection
          </h2>
          <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-secondary)', fontSize: 13.5, lineHeight: 1.7 }}>
            <li>
              <strong>Per-Account Rate Gate:</strong> Multiple campaigns on the same account share a
              Go mutex with minimum spacing so sends never overlap.
            </li>
            <li>
              <strong>Interval Jitter:</strong> Default <span className="mono">±20%</span> random
              variance keeps timing natural.
            </li>
            <li>
              <strong>Typing Simulation:</strong> Sends a <span className="mono">/typing</span>{' '}
              pulse and waits 0.8–1.8s before posting.
            </li>
            <li>
              <strong>429 &amp; Captcha Handling:</strong> Automatically backs off on{' '}
              <span className="mono">Retry-After</span> without stopping the campaign, and pauses
              immediately on <span className="mono">401</span> or captcha challenges.
            </li>
          </ul>
        </section>

        <section className="card">
          <h2 className="card-title" style={{ marginBottom: 8 }}>
            4. Environment Variables (Vercel &amp; Local)
          </h2>
          <div className="account-item" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
            <div className="mono" style={{ fontSize: 12.5, color: '#93c5fd' }}>
              OWLCAST_SECRET_KEY=&lt;64-char-hex-key&gt;
            </div>
            <div className="mono" style={{ fontSize: 12.5, color: '#93c5fd' }}>
              GOOGLE_CLIENT_ID=&lt;google-oauth-client-id&gt;
            </div>
            <div className="mono" style={{ fontSize: 12.5, color: '#93c5fd' }}>
              GOOGLE_CLIENT_SECRET=&lt;google-oauth-client-secret&gt;
            </div>
            <div className="mono" style={{ fontSize: 12.5, color: '#93c5fd' }}>
              TURNSTILE_SITE_KEY=&lt;cloudflare-turnstile-site-key&gt;
            </div>
            <div className="mono" style={{ fontSize: 12.5, color: '#93c5fd' }}>
              TURNSTILE_SECRET_KEY=&lt;cloudflare-turnstile-secret-key&gt;
            </div>
          </div>
          <p className="card-subtitle" style={{ marginTop: 12 }}>
            See <span className="mono">connectgmail.md</span> in the repository for full Google
            Cloud Console callback URLs (<span className="mono">/api/auth/google/callback</span>).
          </p>
        </section>
      </main>

      <footer className="footer">© {new Date().getFullYear()} Owlcast. All rights reserved.</footer>
    </div>
  );
}
