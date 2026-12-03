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

      <main className="main-container" style={{ gap: 40 }}>
        {/* Atmospheric Hero */}
        <section className="landing-hero anim-fade-up">
          <div className="landing-glow" />

          <div className="pill-tag" style={{ position: 'relative', zIndex: 1, marginBottom: 0 }}>
            <WandIcon size={13} />
            Invite-Only Discord Automation
          </div>

          <h1
            style={{
              margin: 0,
              fontSize: 'clamp(30px, 5vw, 50px)',
              fontWeight: 700,
              letterSpacing: '-0.035em',
              maxWidth: 760,
              lineHeight: 1.12,
              position: 'relative',
              zIndex: 1,
            }}
          >
            Send Discord Messages Automatically — Without Risking Your Account
          </h1>

          <p
            style={{
              margin: 0,
              fontSize: 16,
              color: 'var(--text-secondary)',
              maxWidth: 590,
              lineHeight: 1.6,
              position: 'relative',
              zIndex: 1,
            }}
          >
            Connect your Discord account, paste your channel IDs, and set a delay. Owlcast sends
            messages around the clock with natural timing and live progress tracking.
          </p>

          <div
            style={{
              display: 'flex',
              gap: 12,
              marginTop: 6,
              flexWrap: 'wrap',
              justifyContent: 'center',
              position: 'relative',
              zIndex: 1,
            }}
          >
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '12px 24px', fontSize: 14.5 }}
              onClick={() => openAskAccess('')}
            >
              {isAuthenticated ? 'Ask Access' : 'Login with Discord'}
              <ArrowRight size={16} />
            </button>
            {isAuthenticated && (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '12px 22px', fontSize: 14.5 }}
                onClick={() => onNavigate('dashboard')}
              >
                Open Dashboard
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '12px 22px', fontSize: 14.5 }}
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
              <span className="mono">owlcast.bond/dashboard</span>
              <span className="status-dot status-active">
                <span className="live-dot" /> Live Preview
              </span>
            </div>

            <div style={{ padding: 20, display: 'grid', gap: 14 }}>
              {/* Top Stats Strip */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                  padding: '14px 16px',
                  borderRadius: 10,
                  background: 'linear-gradient(180deg, rgba(59,130,246,0.08), rgba(20,20,26,0.9))',
                  border: '1px solid rgba(59, 130, 246, 0.28)',
                }}
              >
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>Live Campaign Telemetry</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Natural typing pause &amp; automatic cooldowns active
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <div className="stat-chip">
                    <Send size={13} color="#818cf8" />
                    <span>Total Sent:</span>
                    <span className="stat-value">{previewSent}</span>
                  </div>
                  <div className="stat-chip">
                    <Play size={13} color="#4ade80" />
                    <span>Active:</span>
                    <span className="stat-value">2</span>
                  </div>
                </div>
              </div>

              {/* Sample Campaign Row */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                  gap: 12,
                }}
              >
                <div className="campaign-item" style={{ margin: 0 }}>
                  <div className="campaign-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 14 }}>Promo Channel Loop</strong>
                      <span className="status-dot status-active">
                        <span className="live-dot" /> Running
                      </span>
                    </div>
                  </div>
                  <div className="campaign-stats">
                    <span className="stat-chip">
                      <Send size={12} color="#818cf8" /> Sent: <strong className="stat-value">{previewSent}</strong>
                    </span>
                    <span className="stat-chip">
                      <Clock size={12} /> Every 3 min
                    </span>
                    <span className="stat-chip mono">
                      <Hash size={12} /> 1294810293
                    </span>
                    <span className="stat-chip mono">
                      <Hash size={12} /> 1199266379
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    Spintax: &quot;&#123;Hey|Hi|Yo&#125; check my bio for stock&quot;
                  </div>
                </div>

                <div className="campaign-item" style={{ margin: 0 }}>
                  <div className="campaign-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 14 }}>Easy 3-Step Setup</strong>
                      <span className="pill-tag" style={{ marginBottom: 0 }}>
                        <Sparkles size={11} /> 1 Min
                      </span>
                    </div>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                    1. Add your Discord account · 2. Write your message &amp; variations · 3.
                    Paste channel IDs and click <strong>Create Campaign</strong>.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3-Step Quick Flow: Connect -> Configure -> Launch */}
        <section className="anim-fade-up">
          <div style={{ textAlign: 'center', marginBottom: 18 }}>
            <div className="pill-tag" style={{ marginBottom: 8 }}>
              <WandIcon size={12} />
              Connect -&gt; Configure -&gt; Launch
            </div>
            <h2 style={{ fontSize: 'clamp(22px, 3vw, 28px)', fontWeight: 700, margin: 0 }}>
              From Zero to Running in 60 Seconds
            </h2>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))',
              gap: 14,
            }}
          >
            <div className="card" style={{ padding: '18px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span className="pill-tag" style={{ marginBottom: 0 }}>
                  <KeyRound size={12} />
                  Step 1
                </span>
                <strong style={{ fontSize: 15 }}>Connect Token</strong>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Paste your Discord token or follow our animated <span className="mono">/token</span> guide.
                Sealed immediately with AES-256-GCM encryption.
              </p>
            </div>

            <div className="card" style={{ padding: '18px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span className="pill-tag" style={{ marginBottom: 0 }}>
                  <Sliders size={12} />
                  Step 2
                </span>
                <strong style={{ fontSize: 15 }}>Pick Channels &amp; Spintax</strong>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Add Channel IDs, write <span className="mono">&#123;Hi|Hey|Yo&#125;</span> variations, and
                preview your exact post inside Discord&apos;s native chat UI before starting.
              </p>
            </div>

            <div className="card" style={{ padding: '18px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span className="pill-tag" style={{ marginBottom: 0 }}>
                  <Send size={12} />
                  Step 3
                </span>
                <strong style={{ fontSize: 15 }}>Auto-Send &amp; Log DMs</strong>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Owlcast auto-learns channel slowmodes, routes REST calls through isolated proxies, and
                forwards incoming DMs to your webhook.
              </p>
            </div>
          </div>
        </section>

        {/* Animated AES-256-GCM Token Security Showcase */}
        <section className="card anim-fade-up" style={{ borderColor: 'rgba(34, 197, 94, 0.28)' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))',
              gap: 20,
              alignItems: 'center',
            }}
          >
            <div>
              <div
                className="pill-tag"
                style={{
                  marginBottom: 10,
                  color: '#4ade80',
                  borderColor: 'rgba(34, 197, 94, 0.35)',
                  background: 'rgba(34, 197, 94, 0.1)',
                }}
              >
                <Lock size={12} />
                AES-256-GCM Vault Encryption
              </div>
              <h2 className="card-title" style={{ fontSize: 22, marginBottom: 8 }}>
                Your Discord Token Never Sits in Plaintext
              </h2>
              <p className="card-subtitle" style={{ marginBottom: 12 }}>
                Every token is encrypted with authenticated <strong>AES-256-GCM</strong> and a unique
                96-bit random nonce before touching storage. Even database snapshots contain only
                sealed ciphertext.
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span className="stat-chip">
                  <ShieldCheck size={12} color="#4ade80" /> Zero Plaintext Storage
                </span>
                <span className="stat-chip">
                  <Lock size={12} color="#60a5fa" /> 96-Bit Random IV
                </span>
              </div>
            </div>

            <div
              style={{
                background: '#0b0d14',
                border: '1px solid #222638',
                borderRadius: 12,
                padding: '14px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5 }}>
                <span className="mono" style={{ color: 'var(--text-muted)' }}>
                  {encPhase === 0
                    ? '1. Input Token'
                    : encPhase === 1
                      ? '2. Generating 96-bit Nonce + AES-256-GCM…'
                      : '3. Sealed in Vault'}
                </span>
                <span
                  className={`status-dot ${encPhase === 2 ? 'status-active' : 'status-paused'}`}
                  style={{ fontSize: 11 }}
                >
                  {encPhase === 2 ? 'ENCRYPTED' : 'SEALING'}
                </span>
              </div>

              <div
                className="mono"
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: '#111420',
                  border:
                    encPhase === 2
                      ? '1px solid rgba(34, 197, 94, 0.45)'
                      : '1px solid rgba(96, 165, 250, 0.4)',
                  fontSize: 12,
                  color: encPhase === 2 ? '#4ade80' : encPhase === 1 ? '#fbbf24' : '#e4e4e7',
                  wordBreak: 'break-all',
                  transition: 'all 0.3s ease',
                  minHeight: 44,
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="pill-tag" style={{ alignSelf: 'flex-start', marginBottom: 0 }}>
              <ShieldCheck size={13} />
              Built for Account Safety
            </div>
            <h2
              style={{
                margin: 0,
                fontSize: 'clamp(24px, 3.2vw, 32px)',
                fontWeight: 700,
                letterSpacing: '-0.02em',
                lineHeight: 1.2,
              }}
            >
              Everything You Need in One Clean Dashboard
            </h2>
            <p style={{ margin: 0, fontSize: 14.5, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
              No complicated scripts or terminal windows. Manage multiple Discord accounts, rotate
              through message variations, pause or test-send anytime, and track every message sent
              from your browser.
            </p>

            <div style={{ display: 'grid', gap: 10, marginTop: 4 }}>
              <div className="account-item">
                <div>
                  <div className="account-name">Human-Like Timing &amp; Typing Pulse</div>
                  <div className="account-sub" style={{ whiteSpace: 'normal' }}>
                    Slightly varies every delay and shows a natural typing indicator before sending.
                  </div>
                </div>
              </div>
              <div className="account-item">
                <div>
                  <div className="account-name">Automatic Slowmode &amp; Cooldown Protection</div>
                  <div className="account-sub" style={{ whiteSpace: 'normal' }}>
                    Waits out channel cooldowns automatically and pauses if your account is
                    challenged.
                  </div>
                </div>
              </div>
              <div className="account-item">
                <div>
                  <div className="account-name">Edit, Pause &amp; Test-Send Anytime</div>
                  <div className="account-sub" style={{ whiteSpace: 'normal' }}>
                    Update messages or channel IDs on the fly, or click Run Now to test instantly.
                  </div>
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
          <div className="pill-tag" style={{ marginBottom: 10 }}>
            <Mail size={13} />
            DM Logging
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))',
              gap: 20,
              alignItems: 'center',
            }}
          >
            <div>
              <h2 className="card-title" style={{ fontSize: 22, marginBottom: 8 }}>
                Never Miss a DM or Direct Ping
              </h2>
              <p className="card-subtitle" style={{ marginBottom: 14 }}>
                Optionally paste a Discord Webhook URL when creating a campaign. Owlcast listens
                for incoming Direct Messages and direct <span className="mono">@user</span> pings in
                servers (automatically ignoring <span className="mono">@everyone</span> and{' '}
                <span className="mono">@here</span>) and forwards them straight to your private
                log channel with a one-click Jump link.
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span className="stat-chip">
                  <Mail size={12} color="#60a5fa" />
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

            <div
              style={{
                display: 'grid',
                gap: 10,
              }}
            >
              <div
                style={{
                  background: '#0d0d12',
                  border: '1px solid #23232e',
                  borderRadius: 10,
                  padding: '12px 14px',
                  fontSize: 12.5,
                  lineHeight: 1.55,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <BellRing size={14} color="#93c5fd" />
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
                    marginTop: 6,
                    padding: '6px 8px',
                    borderRadius: 6,
                    background: '#14141b',
                    color: '#e4e4e7',
                  }}
                >
                  &lt;@you&gt; check this out
                </div>
                <div style={{ marginTop: 6, fontSize: 11.5, color: '#60a5fa' }}>
                  Jump: Click Here ↗
                </div>
              </div>

              <div
                style={{
                  background: '#0d0d12',
                  border: '1px solid #23232e',
                  borderRadius: 10,
                  padding: '12px 14px',
                  fontSize: 12.5,
                  lineHeight: 1.55,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Mail size={14} color="#60a5fa" />
                  New DM
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  <strong>Server:</strong> <span className="mono">Direct Message</span> ·{' '}
                  <strong>Author:</strong> <span style={{ color: '#93c5fd' }}>@19ag</span>
                </div>
                <div
                  className="mono"
                  style={{
                    marginTop: 6,
                    padding: '6px 8px',
                    borderRadius: 6,
                    background: '#14141b',
                    color: '#e4e4e7',
                  }}
                >
                  hi
                </div>
                <div style={{ marginTop: 6, fontSize: 11.5, color: '#60a5fa' }}>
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
            borderColor: 'rgba(245, 158, 11, 0.35)',
            background: 'linear-gradient(165deg, rgba(245, 158, 11, 0.06) 0%, rgba(17, 17, 20, 1) 55%)',
          }}
        >
          <div className="pill-tag" style={{ marginBottom: 10, color: '#fbbf24', borderColor: 'rgba(245, 158, 11, 0.35)', background: 'rgba(245, 158, 11, 0.12)' }}>
            <Crown size={13} />
            Premium Feature · Only $4.99 / 2 Weeks (~35¢/day)
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))',
              gap: 20,
              alignItems: 'center',
            }}
          >
            <div>
              <h2 className="card-title" style={{ fontSize: 22, marginBottom: 8 }}>
                Discord DM Auto-Responder
              </h2>
              <p className="card-subtitle" style={{ marginBottom: 14 }}>
                Separate from your campaigns—enable DM Auto-Responder per Discord account. Whenever
                someone sends you a Direct Message, Owlcast waits a natural delay, shows typing,
                and sends your custom reply with a per-user cooldown so it never loops.
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                <span className="stat-chip">
                  <MessageCircle size={12} color="#fbbf24" />
                  DM-Only Replies
                </span>
                <span className="stat-chip">
                  <Clock size={12} color="#60a5fa" />
                  Per-User Cooldown
                </span>
                <span className="stat-chip">
                  <PenLine size={12} color="#4ade80" />
                  Custom Message
                </span>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => openAskAccess('Buying Premium ($4.99 / 2 weeks)')}
              >
                Buy Premium — Only $4.99 / 2 weeks
                <ArrowRight size={14} />
              </button>
            </div>

            <div
              style={{
                background: '#0d0d12',
                border: '1px solid #24242f',
                borderRadius: 12,
                padding: '14px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                minHeight: 168,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-muted)' }}>
                <span className="mono">Direct Message · @buyer_01</span>
                <span className="status-dot status-active">
                  <span className="live-dot" /> Live Preview
                </span>
              </div>

              <div
                style={{
                  alignSelf: 'flex-start',
                  background: '#171720',
                  border: '1px solid #272733',
                  borderRadius: '10px 10px 10px 2px',
                  padding: '8px 12px',
                  fontSize: 13,
                }}
              >
                <strong style={{ color: '#93c5fd', fontSize: 11.5 }}>@buyer_01</strong>
                <div>hey, still available? price?</div>
              </div>

              {dmStep === 1 && (
                <div style={{ alignSelf: 'flex-end', fontSize: 12, color: '#a1a1aa', fontStyle: 'italic' }}>
                  Alex is typing…
                </div>
              )}

              {dmStep === 2 && (
                <div
                  style={{
                    alignSelf: 'flex-end',
                    background: 'rgba(59, 130, 246, 0.16)',
                    border: '1px solid rgba(59, 130, 246, 0.35)',
                    borderRadius: '10px 10px 2px 10px',
                    padding: '8px 12px',
                    fontSize: 13,
                  }}
                >
                  <strong style={{ color: '#fbbf24', fontSize: 11.5 }}>You (Auto-Reply)</strong>
                  <div>check my bio / dm @main</div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 2-Card Plan Comparison */}
        <section className="anim-fade-up">
          <div style={{ textAlign: 'center', marginBottom: 18 }}>
            <div className="pill-tag" style={{ marginBottom: 8 }}>
              <Crown size={12} />
              Simple Access Plans
            </div>
            <h2 style={{ fontSize: 'clamp(22px, 3vw, 28px)', fontWeight: 700, margin: 0 }}>
              Choose Standard or Unlock DM Auto-Responder
            </h2>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))',
              gap: 16,
            }}
          >
            {/* Standard Card */}
            <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h3 className="card-title" style={{ margin: 0 }}>Standard Access</h3>
                  <span className="pill-tag" style={{ marginBottom: 0 }}>Invite-Only</span>
                </div>
                <p className="card-subtitle" style={{ marginBottom: 14 }}>
                  Everything needed for safe automated Discord channel campaigns.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Check size={14} color="#60a5fa" /> Up to 2 Discord Accounts
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Check size={14} color="#60a5fa" /> Scheduled &amp; Spintax Campaigns
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Check size={14} color="#60a5fa" /> Auto-Slowmode &amp; REST Proxy Isolation
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Check size={14} color="#60a5fa" /> Real-Time DM &amp; Ping Webhook Logging
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Check size={14} color="#60a5fa" /> Discord Native Preview + /token Guide
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ width: '100%' }}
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
                gap: 16,
                borderColor: 'rgba(245, 158, 11, 0.45)',
                background: 'linear-gradient(165deg, rgba(245, 158, 11, 0.08) 0%, rgba(17, 17, 20, 1) 60%)',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h3 className="card-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Crown size={17} color="#fbbf24" />
                    Premium
                  </h3>
                  <span
                    className="pill-tag"
                    style={{
                      marginBottom: 0,
                      color: '#fbbf24',
                      borderColor: 'rgba(245, 158, 11, 0.4)',
                      background: 'rgba(245, 158, 11, 0.14)',
                    }}
                  >
                    $4.99 / 2 Weeks
                  </span>
                </div>
                <p className="card-subtitle" style={{ marginBottom: 14 }}>
                  Only ~35¢/day — full automation plus 24/7 1-on-1 DM Auto-Responder.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Check size={14} color="#fbbf24" /> Up to 10 Discord Accounts
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Check size={14} color="#fbbf24" /> Everything in Standard Access
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Check size={14} color="#fbbf24" /> 1-on-1 DM Auto-Responder (Skips Group DMs)
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Check size={14} color="#fbbf24" /> Unlimited Daily Messages &amp; Premium Badge
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Check size={14} color="#fbbf24" /> Priority Ticket Support
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%' }}
                onClick={() => openAskAccess('Buying Premium ($4.99 / 2 weeks)')}
              >
                Buy Premium — $4.99 / 2w
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div style={{ display: 'flex', justifyContent: 'center', gap: 18, flexWrap: 'wrap', marginBottom: 8 }}>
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
            onClick={() => onNavigate('tickets')}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
          >
            Tickets
          </button>
          <button
            type="button"
            onClick={() => onNavigate('changelog')}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
          >
            Changelog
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
