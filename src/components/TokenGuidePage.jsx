import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  KeyRound,
  Monitor,
  Smartphone,
  ShieldCheck,
  Search,
  Globe,
  Terminal,
  CheckCircle2,
  ArrowRight,
  Play,
  Pause,
} from 'lucide-react';
import { api } from '../api.js';
import { OwlWizardLogo } from './WizardIcons.jsx';

const DESKTOP_STEPS = [
  {
    id: 1,
    title: 'Open Discord Web & Press F12',
    desc: 'Log into discord.com/app in Chrome, Edge, or Brave, then press F12 (or Ctrl + Shift + I on Windows / Cmd + Option + I on Mac) to open Developer Tools.',
    shortcut: 'F12 / Ctrl+Shift+I',
  },
  {
    id: 2,
    title: 'Open Network Tab & Filter "messages"',
    desc: 'Click the Network tab at the top of DevTools, type "messages" in the Filter box, then send any message or switch channels in Discord.',
    shortcut: 'Network -> Filter: messages',
  },
  {
    id: 3,
    title: 'Click Request -> Copy "authorization"',
    desc: 'Click any "messages" or "@me" entry, open the Headers tab, scroll down to Request Headers, and copy the entire "authorization" value.',
    shortcut: 'Headers -> authorization',
  },
];

const CONSOLE_SNIPPET = `(webpackChunkdiscord_app.push([[''],{},e=>{m=[];for(let c in e.c)m.push(e.c[c])}]),m).find(m=>m?.exports?.default?.getToken!==void 0).exports.default.getToken()`;

export function TokenGuidePage({ onNavigate }) {
  const [platform, setPlatform] = useState('desktop');
  const [activeStep, setActiveStep] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [copiedMockToken, setCopiedMockToken] = useState(false);

  const [token, setToken] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState('');
  const [connectedAccount, setConnectedAccount] = useState(null);

  useEffect(() => {
    if (!autoPlay || platform !== 'desktop') return;
    const id = setInterval(() => {
      setActiveStep((s) => (s + 1) % DESKTOP_STEPS.length);
    }, 3400);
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

  function triggerMockCopy() {
    setCopiedMockToken(true);
    setTimeout(() => setCopiedMockToken(false), 1800);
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
                How to Get Your Discord Token in 15 Seconds
              </h1>
              <p className="card-subtitle">
                Follow the animated visual walkthrough below, then paste your token at the bottom to
                connect your account directly.
              </p>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn-sm ${platform === 'desktop' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setPlatform('desktop')}
              >
                <Monitor size={14} />
                Desktop Browser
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
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: 22,
              alignItems: 'center',
            }}
          >
            {/* Left: Clickable 3 Steps */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Step-by-Step Guide
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setAutoPlay((p) => !p)}
                >
                  {autoPlay ? <Pause size={12} /> : <Play size={12} />}
                  {autoPlay ? 'Pause Preview' : 'Auto-Play'}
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
                      padding: '14px 15px',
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
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 5 }}>
                      <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>
                        {st.id}. {st.title}
                      </span>
                      <span className="stat-chip mono" style={{ fontSize: 10.5, padding: '2px 7px' }}>
                        {st.shortcut}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      {st.desc}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right: Animated Live Visual Preview */}
            <div
              style={{
                background: '#0b0c12',
                border: '1px solid #242636',
                borderRadius: 14,
                overflow: 'hidden',
                boxShadow: '0 18px 40px rgba(0, 0, 0, 0.45)',
              }}
            >
              {/* Mock Browser Top Bar */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '9px 12px',
                  background: '#131520',
                  borderBottom: '1px solid #232535',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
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
                    color: '#a1a1aa',
                    background: '#0b0c12',
                    padding: '3px 10px',
                    borderRadius: 6,
                    border: activeStep === 0 ? '1px solid #60a5fa' : '1px solid #232535',
                    boxShadow: activeStep === 0 ? '0 0 14px rgba(59,130,246,0.45)' : 'none',
                    transition: 'all 0.3s ease',
                  }}
                >
                  <Globe size={11} color="#60a5fa" />
                  discord.com/channels/@me
                </div>
                <span className="mono" style={{ fontSize: 10.5, color: activeStep === 0 ? '#60a5fa' : '#71717a' }}>
                  {activeStep === 0 ? 'Press F12' : 'DevTools'}
                </span>
              </div>

              {/* Split View: Discord App + DevTools */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.35fr', minHeight: 255 }}>
                {/* Mock Discord Left Side */}
                <div
                  style={{
                    padding: 12,
                    borderRight: '1px solid #202230',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    background: '#0e1018',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#a1a1aa', marginBottom: 8 }}>
                      # general
                    </div>
                    <div
                      style={{
                        background: '#171926',
                        padding: '7px 9px',
                        borderRadius: 7,
                        fontSize: 11.5,
                        color: '#d4d4d8',
                        marginBottom: 6,
                      }}
                    >
                      Send any message to trigger a request
                    </div>
                  </div>

                  <div
                    style={{
                      padding: '7px 9px',
                      borderRadius: 7,
                      background: '#171926',
                      border: activeStep === 1 ? '1px solid rgba(96, 165, 250, 0.6)' : '1px solid #232535',
                      fontSize: 11,
                      color: '#9ca3af',
                    }}
                  >
                    Message #general…
                  </div>
                </div>

                {/* Mock DevTools Right Side */}
                <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8, background: '#0b0c12' }}>
                  {/* DevTools Tabs */}
                  <div style={{ display: 'flex', gap: 8, fontSize: 10.5, borderBottom: '1px solid #202230', paddingBottom: 6 }}>
                    <span style={{ color: '#71717a' }}>Elements</span>
                    <span style={{ color: '#71717a' }}>Console</span>
                    <span
                      style={{
                        color: activeStep >= 1 ? '#60a5fa' : '#a1a1aa',
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: 4,
                        background: activeStep === 1 ? 'rgba(59,130,246,0.2)' : 'transparent',
                        border: activeStep === 1 ? '1px solid rgba(96,165,250,0.6)' : '1px solid transparent',
                      }}
                    >
                      Network
                    </span>
                  </div>

                  {/* Filter Bar */}
                  <div
                    className="mono"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 10.5,
                      padding: '4px 8px',
                      borderRadius: 5,
                      background: '#131520',
                      border: activeStep === 1 ? '1px solid #60a5fa' : '1px solid #232535',
                      color: '#e4e4e7',
                    }}
                  >
                    <Search size={11} color="#60a5fa" />
                    <span>messages</span>
                  </div>

                  {/* Matched Request Row */}
                  <div
                    className="mono"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: 10.5,
                      padding: '5px 8px',
                      borderRadius: 5,
                      background: activeStep >= 1 ? 'rgba(59, 130, 246, 0.14)' : '#131520',
                      border: '1px solid rgba(96, 165, 250, 0.35)',
                      color: '#93c5fd',
                    }}
                  >
                    <span>POST messages</span>
                    <span style={{ color: '#4ade80' }}>200</span>
                  </div>

                  {/* Headers Panel */}
                  <div
                    style={{
                      flex: 1,
                      padding: 8,
                      borderRadius: 6,
                      background: '#11131d',
                      border: activeStep === 2 ? '1px solid #fbbf24' : '1px solid #202230',
                      boxShadow: activeStep === 2 ? '0 0 18px rgba(251, 191, 36, 0.25)' : 'none',
                      transition: 'all 0.3s ease',
                    }}
                  >
                    <div style={{ fontSize: 10, color: '#71717a', marginBottom: 6, fontWeight: 700 }}>
                      Request Headers
                    </div>
                    <div className="mono" style={{ fontSize: 10, color: '#71717a', marginBottom: 4 }}>
                      accept: */*
                    </div>
                    <div
                      className="mono"
                      onClick={triggerMockCopy}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                        fontSize: 10.5,
                        padding: '5px 7px',
                        borderRadius: 5,
                        cursor: 'pointer',
                        background: activeStep === 2 ? 'rgba(251, 191, 36, 0.14)' : 'rgba(255,255,255,0.03)',
                        border: activeStep === 2 ? '1px solid rgba(251, 191, 36, 0.6)' : '1px solid transparent',
                        color: '#fbbf24',
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        authorization: MTIzNDU2Nzg5...
                      </span>
                      {copiedMockToken ? <Check size={12} color="#4ade80" /> : <Copy size={12} />}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section className="card anim-fade-up">
            <div className="card-header" style={{ marginBottom: 12 }}>
              <div>
                <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Terminal size={17} color="#60a5fa" />
                  1-Line Console Snippet (Desktop or Kiwi/Mobile DevTools)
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
