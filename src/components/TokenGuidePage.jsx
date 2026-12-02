import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  KeyRound,
  Monitor,
  Smartphone,
  ShieldCheck,
  Globe,
  Terminal,
  CheckCircle2,
  ArrowRight,
  Play,
  Pause,
  ExternalLink,
  Puzzle,
  MousePointer2,
} from 'lucide-react';
import { api } from '../api.js';
import { OwlWizardLogo } from './WizardIcons.jsx';

const EXTENSION_URL =
  'https://chromewebstore.google.com/detail/discord-get-user-token/accgjfooejbpdchkfpngkjjdekkcbnfd';

const DESKTOP_STEPS = [
  {
    id: 1,
    title: 'Install the Chrome Extension',
    points: [
      'Open the Discord Get User Token extension in Chrome Web Store.',
      'Click "Add to Chrome" and pin the puzzle/extension icon to your toolbar.',
    ],
    badge: 'Step 1 · Install',
  },
  {
    id: 2,
    title: 'Open & Log In to discord.com',
    points: [
      'Make sure you are signed in to your account on discord.com.',
      'Keep the discord.com tab open, then click the Extension icon in your top-right toolbar.',
    ],
    badge: 'Step 2 · Open Discord',
  },
  {
    id: 3,
    title: 'Click "Get Token" & Copy',
    points: [
      'Inside the extension popup, click the blue "Get Token" button.',
      'Your token appears in the box — copy it and paste it below. (If it shows NULL, reload discord.com and click again.)',
    ],
    badge: 'Step 3 · Copy Token',
  },
];

const CONSOLE_SNIPPET = `(webpackChunkdiscord_app.push([[''],{},e=>{m=[];for(let c in e.c)m.push(e.c[c])}]),m).find(m=>m?.exports?.default?.getToken!==void 0).exports.default.getToken()`;

export function TokenGuidePage({ onNavigate }) {
  const [platform, setPlatform] = useState('desktop');
  const [activeStep, setActiveStep] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const [token, setToken] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState('');
  const [connectedAccount, setConnectedAccount] = useState(null);

  useEffect(() => {
    if (!autoPlay || platform !== 'desktop') return;
    const id = setInterval(() => {
      setActiveStep((s) => (s + 1) % DESKTOP_STEPS.length);
    }, 3200);
    return () => clearInterval(id);
  }, [autoPlay, platform]);

  async function handleCopySnippet() {
    try {
      await navigator.clipboard.writeText(CONSOLE_SNIPPET);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleConnectToken(e) {
    e.preventDefault();
    setConnectError('');
    setConnecting(true);
    try {
      const res = await api.addAccount(token.trim());
      setConnectedAccount(res.account);
      setToken('');
    } catch (err) {
      setConnectError(err.message || 'Failed to verify Discord token.');
    } finally {
      setConnecting(false);
    }
  }

  // Animated cursor coordinates inside the desktop browser mockup
  const cursorPos =
    activeStep === 0
      ? { top: '14%', left: '78%' }
      : activeStep === 1
        ? { top: '12%', left: '89%' }
        : { top: '63%', left: '68%' };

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
                onNavigate('dashboard');
              }}
            >
              <OwlWizardLogo size={30} />
              <span>Owlcast</span>
            </a>
            <span className="pill-tag" style={{ marginBottom: 0 }}>
              <KeyRound size={12} />
              Token Guide
            </span>
          </div>

          <div className="nav-right">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onNavigate('dashboard')}
            >
              <ArrowLeft size={14} />
              Back to Dashboard
            </button>
          </div>
        </div>
      </header>

      <main className="main-container" style={{ maxWidth: 1020 }}>
        {/* Header Banner */}
        <section className="card card-highlight anim-fade-up">
          <div className="card-header" style={{ marginBottom: 10 }}>
            <div>
              <div className="pill-tag" style={{ marginBottom: 8 }}>
                <ShieldCheck size={12} />
                Encrypted with AES-256-GCM · Member-Only Guide
              </div>
              <h1 className="card-title" style={{ fontSize: 22 }}>
                How to Get Your Discord Token in 10 Seconds
              </h1>
              <p className="card-subtitle">
                Use the 1-click Chrome extension on PC, or the Console snippet on mobile/Kiwi
                Browser, then paste your token below.
              </p>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn-sm ${platform === 'desktop' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setPlatform('desktop')}
              >
                <Monitor size={14} />
                PC (Extension)
              </button>
              <button
                type="button"
                className={`btn btn-sm ${platform === 'mobile' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setPlatform('mobile')}
              >
                <Smartphone size={14} />
                Phone / Console
              </button>
            </div>
          </div>
        </section>

        {platform === 'desktop' ? (
          <section
            className="card anim-fade-up"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))',
              gap: 22,
              alignItems: 'center',
            }}
          >
            {/* Left: Pointed Steps + Extension Install CTA */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 2 }}>
                <a
                  href={EXTENSION_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary btn-sm"
                >
                  <Puzzle size={13} />
                  Install Discord Get User Token
                  <ExternalLink size={12} />
                </a>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setAutoPlay((p) => !p)}
                >
                  {autoPlay ? <Pause size={12} /> : <Play size={12} />}
                  {autoPlay ? 'Pause' : 'Auto-Play'}
                </button>
              </div>

              {DESKTOP_STEPS.map((st, idx) => {
                const isActive = activeStep === idx;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setAutoPlay(false);
                      setActiveStep(idx);
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '13px 15px',
                      borderRadius: 11,
                      cursor: 'pointer',
                      border: isActive
                        ? '1px solid rgba(96, 165, 250, 0.7)'
                        : '1px solid var(--border)',
                      background: isActive
                        ? 'rgba(59, 130, 246, 0.1)'
                        : 'rgba(255, 255, 255, 0.02)',
                      transition: 'all 0.25s ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                      <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>
                        {st.id}. {st.title}
                      </span>
                      <span className="pill-tag" style={{ marginBottom: 0, fontSize: 10.5 }}>
                        {st.badge}
                      </span>
                    </div>
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                      {st.points.map((pt, pIdx) => (
                        <li key={pIdx}>{pt}</li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>

            {/* Right: Animated Browser + Extension Popup Preview with Cursor */}
            <div
              style={{
                position: 'relative',
                background: '#0b0c12',
                border: '1px solid #242636',
                borderRadius: 14,
                overflow: 'hidden',
                boxShadow: '0 18px 40px rgba(0, 0, 0, 0.45)',
                minHeight: 300,
              }}
            >
              {/* Mock Browser Top Bar */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '9px 12px',
                  background: '#131520',
                  borderBottom: '1px solid #232535',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#ef4444' }} />
                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#f59e0b' }} />
                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#22c55e' }} />
                </div>

                <div
                  className="mono"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 11,
                    color: '#d4d4d8',
                    background: '#0b0c12',
                    padding: '3px 10px',
                    borderRadius: 6,
                    border: activeStep === 0 ? '1px solid #60a5fa' : '1px solid #232535',
                  }}
                >
                  <Globe size={11} color="#60a5fa" />
                  {activeStep === 0 ? 'chromewebstore.google.com' : 'discord.com/channels/@me'}
                </div>

                {/* Toolbar Extension Icon */}
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '4px 7px',
                    borderRadius: 6,
                    background: activeStep >= 1 ? 'rgba(88, 101, 242, 0.24)' : 'rgba(255,255,255,0.04)',
                    border: activeStep === 1 ? '1px solid #818cf8' : '1px solid #2a2d3d',
                    boxShadow: activeStep === 1 ? '0 0 14px rgba(88, 101, 242, 0.55)' : 'none',
                    transition: 'all 0.3s ease',
                  }}
                >
                  <Puzzle size={13} color="#a5b4fc" />
                </div>
              </div>

              {/* Browser Canvas */}
              <div style={{ position: 'relative', padding: 16, minHeight: 256, background: '#0e1018' }}>
                {/* Background Discord / Store hint */}
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10 }}>
                  {activeStep === 0
                    ? 'Chrome Web Store -> Add "Discord Get User Token"'
                    : 'Logged in as @your_account on discord.com'}
                </div>

                {activeStep === 0 && (
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      background: '#141724',
                      border: '1px solid #262a3d',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>Discord Get User Token</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Chrome Web Store Extension</div>
                    </div>
                    <span
                      style={{
                        padding: '6px 12px',
                        borderRadius: 8,
                        background: '#2563eb',
                        color: '#fff',
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      Add to Chrome
                    </span>
                  </div>
                )}

                {/* Extension Popup Card (appears on Step 2 & 3) */}
                {activeStep >= 1 && (
                  <div
                    className="anim-fade-up"
                    style={{
                      marginLeft: 'auto',
                      maxWidth: 250,
                      background: '#2b2d31',
                      border: '2px solid #5865F2',
                      borderRadius: 10,
                      padding: 14,
                      boxShadow: '0 16px 36px rgba(0, 0, 0, 0.6)',
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#dbdee1', marginBottom: 6, letterSpacing: '0.03em' }}>
                      DISCORD TOKEN
                    </div>
                    <div
                      className="mono"
                      style={{
                        height: 34,
                        borderRadius: 6,
                        background: '#1e1f22',
                        border: activeStep === 2 ? '1px solid #4ade80' : '1px solid #141518',
                        display: 'flex',
                        alignItems: 'center',
                        padding: '0 10px',
                        fontSize: 11.5,
                        color: activeStep === 2 ? '#4ade80' : '#71717a',
                        transition: 'all 0.3s ease',
                        marginBottom: 10,
                      }}
                    >
                      {activeStep === 2 ? 'MTIzNDU2Nzg5MDEyMzQ1...' : 'Click Get Token below'}
                    </div>
                    <div
                      style={{
                        width: '100%',
                        textAlign: 'center',
                        padding: '8px 12px',
                        borderRadius: 6,
                        background: '#5865F2',
                        color: '#ffffff',
                        fontSize: 12.5,
                        fontWeight: 600,
                        boxShadow: activeStep === 2 ? '0 0 18px rgba(88, 101, 242, 0.7)' : 'none',
                        transform: activeStep === 2 ? 'scale(0.97)' : 'scale(1)',
                        transition: 'all 0.25s ease',
                      }}
                    >
                      Get Token
                    </div>
                    <div style={{ fontSize: 10, color: '#949ba4', marginTop: 8, lineHeight: 1.35 }}>
                      If it shows NULL, reload discord.com or open your Profile page.
                    </div>
                  </div>
                )}
              </div>

              {/* Smooth Animated Mouse Cursor */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: cursorPos.top,
                  left: cursorPos.left,
                  transition: 'top 0.55s cubic-bezier(0.22, 1, 0.36, 1), left 0.55s cubic-bezier(0.22, 1, 0.36, 1)',
                  pointerEvents: 'none',
                  zIndex: 10,
                  filter: 'drop-shadow(0 4px 10px rgba(0, 0, 0, 0.75))',
                }}
              >
                <MousePointer2 size={22} color="#ffffff" fill="#3b82f6" />
              </div>
            </div>
          </section>
        ) : (
          <section className="card anim-fade-up">
            <div className="card-header" style={{ marginBottom: 12 }}>
              <div>
                <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Terminal size={17} color="#60a5fa" />
                  1-Line Console Snippet (Phone / Kiwi Browser)
                </h2>
                <p className="card-subtitle">
                  On a phone, open Discord in <strong>Kiwi Browser</strong> (Android) or desktop Chrome
                  Console, paste this snippet, and press Enter to print your token immediately.
                </p>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleCopySnippet}>
                {copiedSnippet ? <Check size={13} /> : <Copy size={13} />}
                {copiedSnippet ? 'Copied!' : 'Copy Snippet'}
              </button>
            </div>

            <pre
              className="mono"
              style={{
                background: '#0b0c12',
                border: '1px solid #242636',
                borderRadius: 10,
                padding: '12px 14px',
                fontSize: 11.5,
                color: '#93c5fd',
                overflowX: 'auto',
                margin: 0,
              }}
            >
              {CONSOLE_SNIPPET}
            </pre>
          </section>
        )}

        {/* Instant Verify & Connect Box */}
        <section className="card anim-fade-up">
          <div className="card-header" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="card-title">Paste &amp; Connect Your Token</h2>
              <p className="card-subtitle">
                Once copied, paste your token below to verify it and connect directly to your Owlcast
                dashboard.
              </p>
            </div>
          </div>

          {connectError && <div className="error-banner" style={{ marginBottom: 12 }}>{connectError}</div>}

          {connectedAccount ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
                padding: '14px 16px',
                borderRadius: 12,
                background: 'rgba(34, 197, 94, 0.1)',
                border: '1px solid rgba(34, 197, 94, 0.35)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <CheckCircle2 size={20} color="#4ade80" />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    Connected {connectedAccount.globalName || connectedAccount.username} (@
                    {connectedAccount.username})
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    Your Discord account is encrypted and ready for campaigns.
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onNavigate('dashboard')}
              >
                Go to Dashboard
                <ArrowRight size={14} />
              </button>
            </div>
          ) : (
            <form onSubmit={handleConnectToken} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <textarea
                className="textarea mono"
                rows={3}
                placeholder="Paste your copied Discord authorization token here..."
                value={token}
                onChange={(e) => setToken(e.target.value)}
                required
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={connecting || !token.trim()}
                >
                  {connecting ? 'Verifying…' : 'Verify & Connect Account'}
                </button>
              </div>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
