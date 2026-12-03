import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Send,
  Clock,
  ShieldCheck,
  Sparkles,
  Hash,
  Play,
  Mail,
  BellRing,
  Ban,
  Crown,
  MessageCircle,
  PenLine,
  Lock,
  Check,
  KeyRound,
  Sliders,
} from 'lucide-react';
import { PublicHeader } from './PublicHeader.jsx';
import { WandIcon } from './WizardIcons.jsx';
import { ArcaneAccessCard } from './ArcaneAccessCard.jsx';
import { TicketModal } from './TicketModal.jsx';

export function LandingPage({ onNavigate, isAuthenticated, user = null }) {
  const [previewSent, setPreviewSent] = useState(142);
  const [showTicket, setShowTicket] = useState(false);
  const [ticketSubject, setTicketSubject] = useState('');
  const [dmStep, setDmStep] = useState(2); // 0 = incoming, 1 = typing, 2 = replied
  const [encPhase, setEncPhase] = useState(2); // 0 = plaintext, 1 = scrambling, 2 = sealed AES-256-GCM

  function openAskAccess(subject = '') {
    if (!isAuthenticated) {
      onNavigate('login');
      return;
    }
    setTicketSubject(subject);
    setShowTicket(true);
  }

  useEffect(() => {
    const id = setInterval(() => {
      setPreviewSent((n) => n + 1);
    }, 3500);
    const dmTimer = setInterval(() => {
      setDmStep((s) => (s + 1) % 3);
    }, 2600);
    const encTimer = setInterval(() => {
      setEncPhase((p) => (p + 1) % 3);
    }, 2400);
    return () => {
      clearInterval(id);
      clearInterval(dmTimer);
      clearInterval(encTimer);
    };
  }, []);

  return (
    <div className="app-shell">
      <PublicHeader page="landing" onNavigate={onNavigate} isAuthenticated={isAuthenticated} user={user} />

      <main className="landing-main">
        {/* Atmospheric Hero */}
        <section className="landing-hero anim-fade-up">
          <div className="landing-glow" />

          <div
            className="pill-tag"
            style={{
              position: 'relative',
              zIndex: 1,
              marginBottom: 4,
              padding: '5px 12px',
              fontSize: 12.5,
              borderColor: 'rgba(76, 131, 245, 0.28)',
              background: 'rgba(76, 131, 245, 0.08)',
            }}
          >
            <WandIcon size={13} color="var(--accent-blue)" />
            Invite-Only Discord Automation
          </div>

          <h1
            style={{
              margin: 0,
              fontSize: 'clamp(34px, 4.8vw, 56px)',
              fontWeight: 700,
              letterSpacing: '-0.035em',
              maxWidth: 780,
              lineHeight: 1.08,
              color: 'var(--text-primary)',
              position: 'relative',
              zIndex: 1,
            }}
          >
            Discord Channel Campaigns,{' '}
            <span style={{ color: 'var(--accent-blue)' }}>Automated 24/7</span>
          </h1>

          <p
            style={{
              margin: '2px auto 0',
              fontSize: 16,
              color: 'var(--text-secondary)',
              maxWidth: 560,
              lineHeight: 1.65,
              position: 'relative',
              zIndex: 1,
            }}
          >
            Connect your Discord account, paste your channel IDs, and set a delay. Owlcast sends
            scheduled messages with natural typing pauses and live progress tracking.
          </p>

          <div
            style={{
              display: 'flex',
              gap: 14,
              marginTop: 14,
              marginBottom: 4,
              flexWrap: 'wrap',
              justifyContent: 'center',
              alignItems: 'center',
              position: 'relative',
              zIndex: 1,
            }}
          >
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '12px 26px', fontSize: 14.5, minHeight: 46 }}
              onClick={() => openAskAccess('')}
            >
              {isAuthenticated ? 'Ask Access' : 'Login with Discord'}
              <ArrowRight size={16} />
            </button>
            {isAuthenticated && (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '12px 22px', fontSize: 14.5, minHeight: 46 }}
                onClick={() => onNavigate('dashboard')}
              >
                Open Dashboard
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '12px 22px', fontSize: 14.5, minHeight: 46 }}
              onClick={() => onNavigate('docs')}
            >
              <BookOpen size={15} />
              How It Works
            </button>
          </div>

          {/* Interactive Dashboard Preview */}
          <div className="preview-window anim-fade-up anim-delay-1">
            <div className="preview-topbar">
              <div className="preview-dots">
                <span style={{ background: '#ef4444' }} />
                <span style={{ background: '#f59e0b' }} />
                <span style={{ background: '#22c55e' }} />
              </div>
              <span className="preview-url-pill mono">owlcast.bond/dashboard</span>
              <span className="status-dot status-active" style={{ fontSize: 12 }}>
                <span className="live-dot" /> Live Preview
              </span>
            </div>

            <div className="preview-body">
              {/* Top Stats Strip */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 14,
                  padding: '18px 20px',
                  borderRadius: 12,
                  background: 'linear-gradient(180deg, rgba(76, 131, 245, 0.1) 0%, rgba(21, 25, 36, 0.96) 100%)',
                  border: '1px solid rgba(76, 131, 245, 0.28)',
                }}
              >
                <div>
                  <div style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                    Live Campaign Telemetry
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
                    Natural typing pause &amp; automatic cooldowns active
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <div className="stat-chip" style={{ fontSize: 13, padding: '6px 12px' }}>
                    <Send size={13} color="var(--accent-blue)" />
                    <span>Total Sent:</span>
                    <span className="stat-value" style={{ fontWeight: 700 }}>{previewSent}</span>
                  </div>
                  <div className="stat-chip" style={{ fontSize: 13, padding: '6px 12px' }}>
                    <Play size={13} color="var(--accent-green)" />
                    <span>Active:</span>
                    <span className="stat-value" style={{ fontWeight: 700 }}>2</span>
                  </div>
                </div>
              </div>

              {/* Sample Campaign Row */}
              <div className="preview-grid">
                <div
                  className="campaign-item"
                  style={{
                    margin: 0,
                    background: '#151924',
                    borderColor: '#283042',
                    padding: '18px 20px',
                    borderRadius: 12,
                  }}
                >
                  <div className="campaign-top" style={{ marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 15.5, color: 'var(--text-primary)' }}>Promo Channel Loop</strong>
                      <span className="status-dot status-active" style={{ fontSize: 12 }}>
                        <span className="live-dot" /> Running
                      </span>
                    </div>
                  </div>
                  <div className="campaign-stats" style={{ gap: 8, marginBottom: 12 }}>
                    <span className="stat-chip" style={{ fontSize: 12.5 }}>
                      <Send size={12} color="var(--accent-blue)" /> Sent: <strong className="stat-value">{previewSent}</strong>
                    </span>
                    <span className="stat-chip" style={{ fontSize: 12.5 }}>
                      <Clock size={12} /> Every 3 min
                    </span>
                    <span className="stat-chip mono" style={{ fontSize: 12.5 }}>
                      <Hash size={12} /> 1294810293
                    </span>
                    <span className="stat-chip mono" style={{ fontSize: 12.5 }}>
                      <Hash size={12} /> 1199266379
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    Spintax: &quot;&#123;Hey|Hi|Yo&#125; check my bio for stock&quot;
                  </div>
                </div>

                <div
                  className="campaign-item"
                  style={{
                    margin: 0,
                    background: '#151924',
                    borderColor: '#283042',
                    padding: '18px 20px',
                    borderRadius: 12,
                  }}
                >
                  <div className="campaign-top" style={{ marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 15.5, color: 'var(--text-primary)' }}>Easy 3-Step Setup</strong>
                      <span className="pill-tag" style={{ marginBottom: 0, fontSize: 11.5 }}>
                        <Sparkles size={11} color="var(--accent-blue)" /> 1 Min
                      </span>
                    </div>
                  </div>
                  <ul
                    style={{
                      margin: 0,
                      padding: 0,
                      listStyle: 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      fontSize: 13.5,
                      color: 'var(--text-secondary)',
                      lineHeight: 1.5,
                    }}
                  >
                    {[
                      'Add your Discord account',
                      'Write your message & Spintax variations',
                      'Paste channel IDs and click Create Campaign',
                    ].map((pt, idx) => (
                      <li key={idx} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            background: 'var(--accent-blue)',
                            flexShrink: 0,
                          }}
                        />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3-Step Quick Flow: Connect -> Configure -> Launch */}
        <section className="anim-fade-up">
          <div style={{ textAlign: 'center', marginBottom: 32 }}>
            <div className="pill-tag" style={{ marginBottom: 12 }}>
              <WandIcon size={12} color="var(--accent-blue)" />
              Connect -&gt; Configure -&gt; Launch
            </div>
            <h2 style={{ fontSize: 'clamp(26px, 3.2vw, 34px)', fontWeight: 700, letterSpacing: '-0.025em', lineHeight: 1.2, margin: 0 }}>
              From Zero to Running in 60 Seconds
            </h2>
          </div>

          <div className="three-step-grid">
            <div className="card step-card">
              <div>
                <span className="pill-tag" style={{ marginBottom: 0 }}>
                  <KeyRound size={12} color="var(--accent-blue)" />
                  Step 01
                </span>
              </div>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.015em', color: 'var(--text-primary)' }}>
                Connect Token
              </h3>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                Paste your Discord token or follow our animated <span className="mono">/token</span> guide.
                Sealed immediately with AES-256-GCM encryption.
              </p>
            </div>

            <div className="card step-card">
              <div>
                <span className="pill-tag" style={{ marginBottom: 0 }}>
                  <Sliders size={12} color="var(--accent-blue)" />
                  Step 02
                </span>
              </div>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.015em', color: 'var(--text-primary)' }}>
                Pick Channels &amp; Spintax
              </h3>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                Add Channel IDs, write <span className="mono">&#123;Hi|Hey|Yo&#125;</span> variations, and
                preview your exact post inside Discord&apos;s native chat UI before starting.
              </p>
            </div>

            <div className="card step-card">
              <div>
                <span className="pill-tag" style={{ marginBottom: 0 }}>
                  <Send size={12} color="var(--accent-blue)" />
                  Step 03
                </span>
              </div>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.015em', color: 'var(--text-primary)' }}>
                Auto-Send &amp; Log DMs
              </h3>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                Owlcast auto-learns channel slowmodes, routes REST calls through isolated proxies, and
                forwards incoming DMs to your webhook.
              </p>
            </div>
          </div>
        </section>

        {/* Animated AES-256-GCM Token Security Showcase */}
        <section className="card anim-fade-up" style={{ borderColor: 'rgba(54, 201, 143, 0.25)' }}>
          <div className="split-showcase-grid">
            <div>
              <div
                className="pill-tag"
                style={{
                  marginBottom: 12,
                  color: 'var(--accent-green)',
                  borderColor: 'rgba(54, 201, 143, 0.32)',
                  background: 'rgba(54, 201, 143, 0.1)',
                }}
              >
                <Lock size={12} />
                AES-256-GCM Vault Encryption
              </div>
              <h2 className="card-title" style={{ fontSize: 'clamp(24px, 3vw, 32px)', letterSpacing: '-0.025em', lineHeight: 1.2, marginBottom: 12 }}>
                Your Discord Token Never Sits in Plaintext
              </h2>
              <p className="card-subtitle" style={{ fontSize: 14.5, lineHeight: 1.65, marginBottom: 18 }}>
                Every token is encrypted with authenticated <strong>AES-256-GCM</strong> and a unique
                96-bit random nonce before touching storage. Even database snapshots contain only
                sealed ciphertext.
              </p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <span className="stat-chip">
                  <ShieldCheck size={13} color="var(--accent-green)" /> Zero Plaintext Storage
                </span>
                <span className="stat-chip">
                  <Lock size={13} color="var(--accent-blue)" /> 96-Bit Random IV
                </span>
              </div>
            </div>

            <div
              style={{
                background: '#080A0F',
                border: '1px solid #252B39',
                borderRadius: 12,
                padding: '20px 22px',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                <span className="mono" style={{ color: 'var(--text-secondary)' }}>
                  {encPhase === 0
                    ? '1. Input Token'
                    : encPhase === 1
                      ? '2. Generating 96-bit Nonce + AES-256-GCM…'
                      : '3. Sealed in Vault'}
                </span>
                <span
                  className={`status-dot ${encPhase === 2 ? 'status-active' : 'status-paused'}`}
                  style={{ fontSize: 11.5 }}
                >
                  {encPhase === 2 ? 'ENCRYPTED' : 'SEALING'}
                </span>
              </div>

              <div
                className="mono"
                style={{
                  padding: '14px 16px',
                  borderRadius: 10,
                  background: '#171B26',
                  border:
                    encPhase === 2
                      ? '1px solid rgba(54, 201, 143, 0.45)'
                      : '1px solid rgba(76, 131, 245, 0.4)',
                  fontSize: 12.5,
                  color: encPhase === 2 ? 'var(--accent-green)' : encPhase === 1 ? 'var(--accent-amber)' : 'var(--text-primary)',
                  wordBreak: 'break-all',
                  transition: 'all 0.3s ease',
                  minHeight: 48,
                }}
              >
                {encPhase === 0
                  ? '"Trading items — DM @main for prices"'
                  : encPhase === 1
                    ? 'iv:9f82a1d4 · key:sha256(vault) -> XOR + GHASH...'
                    : 'aes256gcm:v1:9f82a1d4e70b:4c91f8a27d3e9b01c88a71f4b2c9e03d'}
              </div>
            </div>
          </div>
        </section>

        {/* Feature Split with Uiverse Premium Card */}
        <section className="feature-split anim-fade-up anim-delay-2">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="pill-tag" style={{ alignSelf: 'flex-start', marginBottom: 0 }}>
              <ShieldCheck size={13} color="var(--accent-blue)" />
              Built for Reliability
            </div>
            <h2
              style={{
                margin: 0,
                fontSize: 'clamp(26px, 3.2vw, 34px)',
                fontWeight: 700,
                letterSpacing: '-0.025em',
                lineHeight: 1.2,
              }}
            >
              Everything You Need in One Clean Dashboard
            </h2>
            <p style={{ margin: 0, fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
              No complicated scripts or terminal windows. Manage multiple Discord accounts, rotate
              through message variations, pause or test-send anytime, and track every message sent
              from your browser.
            </p>

            <div className="feature-list-rows" style={{ marginTop: 4 }}>
              <div className="feature-list-row">
                <div className="account-name" style={{ fontSize: 15, fontWeight: 600 }}>Human-Like Timing &amp; Typing Pulse</div>
                <div className="account-sub" style={{ whiteSpace: 'normal', fontSize: 13.5, lineHeight: 1.55 }}>
                  Slightly varies every delay and shows a natural typing indicator before sending.
                </div>
              </div>
              <div className="feature-list-row">
                <div className="account-name" style={{ fontSize: 15, fontWeight: 600 }}>Automatic Slowmode &amp; Cooldown Pacing</div>
                <div className="account-sub" style={{ whiteSpace: 'normal', fontSize: 13.5, lineHeight: 1.55 }}>
                  Waits out channel cooldowns automatically and pauses if your account is
                  challenged.
                </div>
              </div>
              <div className="feature-list-row">
                <div className="account-name" style={{ fontSize: 15, fontWeight: 600 }}>Edit, Pause &amp; Test-Send Anytime</div>
                <div className="account-sub" style={{ whiteSpace: 'normal', fontSize: 13.5, lineHeight: 1.55 }}>
                  Update messages or channel IDs on the fly, or click Run Now to test instantly.
                </div>
              </div>
            </div>
          </div>

          <div className="anim-float">
            <ArcaneAccessCard
              isAuthenticated={isAuthenticated}
              onAskAccess={() => setShowTicket(true)}
              onAction={() => onNavigate(isAuthenticated ? 'dashboard' : 'login')}
            />
          </div>
        </section>

        {/* DM Logging Feature Showcase */}
        <section className="card card-highlight anim-fade-up">
          <div className="pill-tag" style={{ marginBottom: 12 }}>
            <Mail size={13} color="var(--accent-blue)" />
            DM Logging
          </div>
          <div className="split-showcase-grid">
            <div>
              <h2 className="card-title" style={{ fontSize: 'clamp(24px, 3vw, 32px)', letterSpacing: '-0.025em', lineHeight: 1.2, marginBottom: 12 }}>
                Never Miss a DM or Direct Ping
              </h2>
              <p className="card-subtitle" style={{ fontSize: 14.5, lineHeight: 1.65, marginBottom: 18 }}>
                Optionally paste a Discord Webhook URL when creating a campaign. Owlcast listens
                for incoming Direct Messages and direct <span className="mono">@user</span> pings in
                servers (automatically ignoring <span className="mono">@everyone</span> and{' '}
                <span className="mono">@here</span>) and forwards them straight to your private
                log channel with a one-click Jump link.
              </p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <span className="stat-chip">
                  <Mail size={12} color="var(--accent-blue)" />
                  New DMs
                </span>
                <span className="stat-chip">
                  <BellRing size={12} color="#93c5fd" />
                  Direct Server Pings
                </span>
                <span className="stat-chip">
                  <Ban size={12} color="#f87171" />
                  Ignores @everyone / @here
                </span>
              </div>
            </div>

            <div style={{ display: 'grid', gap: 14 }}>
              <div
                style={{
                  background: '#080A0F',
                  border: '1px solid #252B39',
                  borderRadius: 12,
                  padding: '18px 20px',
                  fontSize: 13.5,
                  lineHeight: 1.6,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <BellRing size={15} color="#93c5fd" />
                  You Were Pinged
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  <strong>Server:</strong> <span className="mono">Zero&apos;s Server</span> ·{' '}
                  <strong>Channel:</strong> <span style={{ color: '#93c5fd' }}>#general</span>
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  <strong>Author:</strong> <span style={{ color: '#93c5fd' }}>@19ag</span>
                </div>
                <div
                  className="mono"
                  style={{
                    marginTop: 10,
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: '#171B26',
                    border: '1px solid #252B39',
                    color: 'var(--text-primary)',
                    fontSize: 13,
                  }}
                >
                  &lt;@you&gt; check this out
                </div>
                <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--accent-blue)', fontWeight: 500 }}>
                  Jump: Click Here ↗
                </div>
              </div>

              <div
                style={{
                  background: '#080A0F',
                  border: '1px solid #252B39',
                  borderRadius: 12,
                  padding: '18px 20px',
                  fontSize: 13.5,
                  lineHeight: 1.6,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Mail size={15} color="var(--accent-blue)" />
                  New DM
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  <strong>Server:</strong> <span className="mono">Direct Message</span> ·{' '}
                  <strong>Author:</strong> <span style={{ color: '#93c5fd' }}>@19ag</span>
                </div>
                <div
                  className="mono"
                  style={{
                    marginTop: 10,
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: '#171B26',
                    border: '1px solid #252B39',
                    color: 'var(--text-primary)',
                    fontSize: 13,
                  }}
                >
                  hi
                </div>
                <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--accent-blue)', fontWeight: 500 }}>
                  Jump: Click Here ↗
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Premium DM Auto-Responder Live Preview */}
        <section
          className="card anim-fade-up"
          style={{
            borderColor: 'rgba(216, 172, 85, 0.24)',
            background: 'linear-gradient(165deg, rgba(216, 172, 85, 0.035) 0%, #10131B 55%)',
          }}
        >
          <div className="pill-tag" style={{ marginBottom: 12, color: 'var(--accent-amber)', borderColor: 'rgba(216, 172, 85, 0.28)', background: 'rgba(216, 172, 85, 0.08)' }}>
            <Crown size={13} />
            Premium Feature · $4.99 / 2 Weeks
          </div>
          <div className="split-showcase-grid">
            <div>
              <h2 className="card-title" style={{ fontSize: 'clamp(24px, 3vw, 32px)', letterSpacing: '-0.025em', lineHeight: 1.2, marginBottom: 12 }}>
                Discord DM Auto-Responder
              </h2>
              <p className="card-subtitle" style={{ fontSize: 14.5, lineHeight: 1.65, marginBottom: 18 }}>
                Separate from your campaigns—enable DM Auto-Responder per Discord account. Whenever
                someone sends you a Direct Message, Owlcast waits a natural delay, shows typing,
                and sends your custom reply with a per-user cooldown so it never loops.
              </p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
                <span className="stat-chip">
                  <MessageCircle size={12} color="var(--accent-amber)" />
                  DM-Only Replies
                </span>
                <span className="stat-chip">
                  <Clock size={12} color="var(--accent-blue)" />
                  Per-User Cooldown
                </span>
                <span className="stat-chip">
                  <PenLine size={12} color="var(--accent-green)" />
                  Custom Message
                </span>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '11px 20px', fontSize: 14 }}
                onClick={() => openAskAccess('Buying Premium ($4.99 / 2 weeks)')}
              >
                Get Premium — $4.99 / 2w
                <ArrowRight size={14} />
              </button>
            </div>

            <div
              style={{
                background: '#080A0F',
                border: '1px solid #252B39',
                borderRadius: 12,
                padding: '20px 22px',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                minHeight: 196,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                <span className="mono">Direct Message · @buyer_01</span>
                <span className="status-dot status-active" style={{ fontSize: 12 }}>
                  <span className="live-dot" /> Live Preview
                </span>
              </div>

              <div
                style={{
                  alignSelf: 'flex-start',
                  background: '#171B26',
                  border: '1px solid #252B39',
                  borderRadius: '12px 12px 12px 3px',
                  padding: '11px 15px',
                  fontSize: 14,
                }}
              >
                <strong style={{ color: '#93c5fd', fontSize: 12 }}>@buyer_01</strong>
                <div style={{ marginTop: 3 }}>hey, still available? price?</div>
              </div>

              {dmStep === 1 && (
                <div style={{ alignSelf: 'flex-end', fontSize: 13, color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                  Alex is typing…
                </div>
              )}

              {dmStep === 2 && (
                <div
                  style={{
                    alignSelf: 'flex-end',
                    background: 'rgba(76, 131, 245, 0.14)',
                    border: '1px solid rgba(76, 131, 245, 0.32)',
                    borderRadius: '12px 12px 3px 12px',
                    padding: '11px 15px',
                    fontSize: 14,
                  }}
                >
                  <strong style={{ color: 'var(--accent-amber)', fontSize: 12 }}>You (Auto-Reply)</strong>
                  <div style={{ marginTop: 3 }}>check my bio / dm @main</div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 2-Card Plan Comparison */}
        <section className="anim-fade-up">
          <div style={{ textAlign: 'center', marginBottom: 32 }}>
            <div className="pill-tag" style={{ marginBottom: 12 }}>
              <Crown size={12} color="var(--accent-amber)" />
              Simple Access Plans
            </div>
            <h2 style={{ fontSize: 'clamp(26px, 3.2vw, 34px)', fontWeight: 700, letterSpacing: '-0.025em', lineHeight: 1.2, margin: 0 }}>
              Choose Standard or Unlock DM Auto-Responder
            </h2>
          </div>

          <div className="pricing-grid">
            {/* Standard Card */}
            <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 24 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h3 className="card-title" style={{ margin: 0, fontSize: 19 }}>Standard Access</h3>
                  <span className="pill-tag" style={{ marginBottom: 0 }}>Invite-Only</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
                  <span style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-primary)' }}>
                    Free
                  </span>
                  <span style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                    with approved invite
                  </span>
                </div>
                <p className="card-subtitle" style={{ fontSize: 14, lineHeight: 1.6, marginBottom: 20 }}>
                  Core tools for scheduled Discord channel campaigns and webhook logging.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14, color: 'var(--text-secondary)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent-blue)" /> Up to 2 Discord Accounts
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent-blue)" /> Scheduled &amp; Spintax Campaigns
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent-blue)" /> Auto-Slowmode &amp; REST Proxy Isolation
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent-blue)" /> Real-Time DM &amp; Ping Webhook Logging
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent-blue)" /> Discord Native Preview + /token Guide
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ width: '100%', minHeight: 44, fontSize: 14, marginTop: 'auto' }}
                onClick={() => openAskAccess('Request Standard Access')}
              >
                Ask Standard Access
                <ArrowRight size={14} />
              </button>
            </div>

            {/* Premium Card */}
            <div
              className="card"
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 24,
                borderColor: 'rgba(216, 172, 85, 0.36)',
                background: 'linear-gradient(165deg, rgba(216, 172, 85, 0.06) 0%, #10131B 58%)',
                boxShadow: '0 24px 54px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(216, 172, 85, 0.14)',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h3 className="card-title" style={{ margin: 0, fontSize: 19, display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Crown size={17} color="var(--accent-amber)" />
                    Premium
                  </h3>
                  <span
                    className="pill-tag"
                    style={{
                      marginBottom: 0,
                      color: 'var(--accent-amber)',
                      borderColor: 'rgba(216, 172, 85, 0.35)',
                      background: 'rgba(216, 172, 85, 0.1)',
                    }}
                  >
                    Full Automation
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
                  <span style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-primary)' }}>
                    $4.99
                  </span>
                  <span style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                    / 2 weeks (~35¢/day)
                  </span>
                </div>
                <p className="card-subtitle" style={{ fontSize: 14, lineHeight: 1.6, marginBottom: 20 }}>
                  Full automation capacity plus 24/7 1-on-1 DM Auto-Responder.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14, color: 'var(--text-secondary)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent-amber)" /> Up to 10 Discord Accounts
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent-amber)" /> Everything in Standard Access
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent-amber)" /> 1-on-1 DM Auto-Responder (Skips Group DMs)
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent-amber)" /> Unlimited Daily Messages &amp; Premium Badge
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent-amber)" /> Priority Ticket Support
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%', minHeight: 44, fontSize: 14, marginTop: 'auto' }}
                onClick={() => openAskAccess('Buying Premium ($4.99 / 2 weeks)')}
              >
                Buy Premium — $4.99 / 2w
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </section>

        {/* Transparency & Architecture */}
        <section className="anim-fade-up">
          <div style={{ textAlign: 'center', marginBottom: 30 }}>
            <div className="pill-tag" style={{ marginBottom: 12 }}>
              <ShieldCheck size={12} color="var(--accent-blue)" />
              Transparency &amp; Architecture
            </div>
            <h2 style={{ fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 700, letterSpacing: '-0.025em', lineHeight: 1.2, margin: 0 }}>
              How Owlcast Handles Access &amp; Data
            </h2>
          </div>

          <div className="trust-grid">
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>
                Authorization &amp; Scope
              </h3>
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                Workspace sign-in uses Discord OAuth2. Campaign accounts are connected by you inside
                your dashboard; Owlcast is an independent tool and is not affiliated with or
                endorsed by Discord.
              </p>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>
                Encrypted Token Storage
              </h3>
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                Submitted tokens are encrypted with AES-256-GCM and a unique 96-bit nonce before
                persistence. You can remove any connected account or pause campaigns at any time.
              </p>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>
                Documentation &amp; Support
              </h3>
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                Review setup guides in Docs, answers in FAQ, and release notes in Changelog, or open
                a support ticket directly for access and billing help.
              </p>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section
          className="card anim-fade-up"
          style={{
            textAlign: 'center',
            padding: '40px 28px',
            background: 'linear-gradient(180deg, rgba(76, 131, 245, 0.08) 0%, #10131B 100%)',
            borderColor: 'rgba(76, 131, 245, 0.28)',
          }}
        >
          <h2
            style={{
              margin: '0 auto 10px',
              fontSize: 'clamp(24px, 3.2vw, 34px)',
              fontWeight: 700,
              letterSpacing: '-0.025em',
              maxWidth: 620,
            }}
          >
            Ready to Automate Your Discord Campaigns?
          </h2>
          <p
            style={{
              margin: '0 auto 24px',
              fontSize: 15,
              color: 'var(--text-secondary)',
              maxWidth: 520,
              lineHeight: 1.6,
            }}
          >
            Sign in with Discord to request workspace access or open your campaign dashboard.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '12px 26px', fontSize: 14.5, minHeight: 46 }}
              onClick={() => openAskAccess('')}
            >
              {isAuthenticated ? 'Ask Access' : 'Login with Discord'}
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '12px 22px', fontSize: 14.5, minHeight: 46 }}
              onClick={() => onNavigate('docs')}
            >
              Read Docs
            </button>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div style={{ display: 'flex', justifyContent: 'center', gap: 24, flexWrap: 'wrap', marginBottom: 12 }}>
          <button
            type="button"
            onClick={() => onNavigate('docs')}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 13 }}
          >
            Docs
          </button>
          <button
            type="button"
            onClick={() => onNavigate('faq')}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 13 }}
          >
            FAQ
          </button>
          <button
            type="button"
            onClick={() => onNavigate('tickets')}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 13 }}
          >
            Tickets
          </button>
          <button
            type="button"
            onClick={() => onNavigate('changelog')}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 13 }}
          >
            Changelog
          </button>
          <button
            type="button"
            onClick={() => onNavigate(isAuthenticated ? 'dashboard' : 'login')}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 13 }}
          >
            {isAuthenticated ? 'Dashboard' : 'Sign In'}
          </button>
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
          © {new Date().getFullYear()} Owlcast. All rights reserved.
        </div>
      </footer>
      {showTicket && (
        <TicketModal
          defaultEmail={user?.email || ''}
          defaultSubject={ticketSubject}
          onClose={() => {
            setShowTicket(false);
            setTicketSubject('');
          }}
        />
      )}
    </div>
  );
}
