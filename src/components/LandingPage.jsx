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
              fontSize: 'clamp(32px, 4.6vw, 54px)',
              fontWeight: 700,
              letterSpacing: '-0.035em',
              maxWidth: 820,
              lineHeight: 1.09,
              color: 'var(--text-primary)',
              position: 'relative',
              zIndex: 1,
            }}
          >
            Send Discord Messages Automatically — Without Risking Your Account
          </h1>

          <p
            style={{
              margin: '4px auto 0',
              fontSize: '15.5px',
              color: 'var(--text-secondary)',
              maxWidth: 580,
              lineHeight: 1.65,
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
              marginTop: 10,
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
              style={{ padding: '12px 24px', fontSize: 14, minHeight: 44 }}
              onClick={() => openAskAccess('')}
            >
              {isAuthenticated ? 'Ask Access' : 'Login with Discord'}
              <ArrowRight size={16} />
            </button>
            {isAuthenticated && (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '12px 20px', fontSize: 14, minHeight: 44 }}
                onClick={() => onNavigate('dashboard')}
              >
                Open Dashboard
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '12px 20px', fontSize: 14, minHeight: 44 }}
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

            <div style={{ padding: 24, display: 'grid', gap: 16 }}>
              {/* Top Stats Strip */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                  padding: '16px 18px',
                  borderRadius: 12,
                  background: 'linear-gradient(180deg, rgba(76, 131, 245, 0.08), rgba(23, 27, 38, 0.92))',
                  border: '1px solid rgba(76, 131, 245, 0.24)',
                }}
              >
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-primary)' }}>Live Campaign Telemetry</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    Natural typing pause &amp; automatic cooldowns active
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <div className="stat-chip">
                    <Send size={13} color="var(--accent-blue)" />
                    <span>Total Sent:</span>
                    <span className="stat-value">{previewSent}</span>
                  </div>
                  <div className="stat-chip">
                    <Play size={13} color="var(--accent-green)" />
                    <span>Active:</span>
                    <span className="stat-value">2</span>
                  </div>
                </div>
              </div>

              {/* Sample Campaign Row */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))',
                  gap: 14,
                }}
              >
                <div className="campaign-item" style={{ margin: 0, background: '#171B26', borderColor: '#252B39' }}>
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
                  <ul
                    style={{
                      margin: 0,
                      padding: 0,
                      listStyle: 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7,
                      fontSize: 12.5,
                      color: 'var(--text-secondary)',
                      lineHeight: 1.45,
                    }}
                  >
                    {[
                      'Add your Discord account',
                      'Write your message & Spintax variations',
                      'Paste channel IDs and click Create Campaign',
                    ].map((pt, idx) => (
                      <li key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            background: '#3b82f6',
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
          <div style={{ textAlign: 'center', marginBottom: 28 }}>
            <div className="pill-tag" style={{ marginBottom: 10 }}>
              <WandIcon size={12} color="var(--accent-blue)" />
              Connect -&gt; Configure -&gt; Launch
            </div>
            <h2 style={{ fontSize: 'clamp(26px, 3.2vw, 34px)', fontWeight: 700, letterSpacing: '-0.025em', lineHeight: 1.2, margin: 0 }}>
              From Zero to Running in 60 Seconds
            </h2>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))',
              gap: 18,
              alignItems: 'stretch',
            }}
          >
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="pill-tag" style={{ marginBottom: 0 }}>
                  <KeyRound size={12} color="var(--accent-blue)" />
                  Step 1
                </span>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.015em' }}>Connect Token</h3>
              </div>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Paste your Discord token or follow our animated <span className="mono">/token</span> guide.
                Sealed immediately with AES-256-GCM encryption.
              </p>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="pill-tag" style={{ marginBottom: 0 }}>
                  <Sliders size={12} color="var(--accent-blue)" />
                  Step 2
                </span>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.015em' }}>Pick Channels &amp; Spintax</h3>
              </div>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Add Channel IDs, write <span className="mono">&#123;Hi|Hey|Yo&#125;</span> variations, and
                preview your exact post inside Discord&apos;s native chat UI before starting.
              </p>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="pill-tag" style={{ marginBottom: 0 }}>
                  <Send size={12} color="var(--accent-blue)" />
                  Step 3
                </span>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.015em' }}>Auto-Send &amp; Log DMs</h3>
              </div>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Owlcast auto-learns channel slowmodes, routes REST calls through isolated proxies, and
                forwards incoming DMs to your webhook.
              </p>
            </div>
          </div>
        </section>

        {/* Animated AES-256-GCM Token Security Showcase */}
        <section className="card anim-fade-up" style={{ borderColor: 'rgba(54, 201, 143, 0.25)' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))',
              gap: 28,
              alignItems: 'center',
            }}
          >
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
              <p className="card-subtitle" style={{ fontSize: 14.5, lineHeight: 1.65, marginBottom: 16 }}>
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
                padding: '18px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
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
                  padding: '12px 14px',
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
                  minHeight: 46,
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
              <ShieldCheck size={13} color="var(--accent-green)" />
              Built for Account Safety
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

            <div style={{ display: 'grid', gap: 12, marginTop: 4 }}>
              <div className="account-item" style={{ background: '#10131B', borderColor: '#252B39', padding: '14px 16px' }}>
                <div>
                  <div className="account-name" style={{ fontSize: 15 }}>Human-Like Timing &amp; Typing Pulse</div>
                  <div className="account-sub" style={{ whiteSpace: 'normal', fontSize: 13.5, marginTop: 3 }}>
                    Slightly varies every delay and shows a natural typing indicator before sending.
                  </div>
                </div>
              </div>
              <div className="account-item" style={{ background: '#10131B', borderColor: '#252B39', padding: '14px 16px' }}>
                <div>
                  <div className="account-name" style={{ fontSize: 15 }}>Automatic Slowmode &amp; Cooldown Protection</div>
                  <div className="account-sub" style={{ whiteSpace: 'normal', fontSize: 13.5, marginTop: 3 }}>
                    Waits out channel cooldowns automatically and pauses if your account is
                    challenged.
                  </div>
                </div>
              </div>
              <div className="account-item" style={{ background: '#10131B', borderColor: '#252B39', padding: '14px 16px' }}>
                <div>
                  <div className="account-name" style={{ fontSize: 15 }}>Edit, Pause &amp; Test-Send Anytime</div>
                  <div className="account-sub" style={{ whiteSpace: 'normal', fontSize: 13.5, marginTop: 3 }}>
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
          <div className="pill-tag" style={{ marginBottom: 12 }}>
            <Mail size={13} color="var(--accent-blue)" />
            DM Logging
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))',
              gap: 28,
              alignItems: 'center',
            }}
          >
            <div>
              <h2 className="card-title" style={{ fontSize: 'clamp(24px, 3vw, 32px)', letterSpacing: '-0.025em', lineHeight: 1.2, marginBottom: 12 }}>
                Never Miss a DM or Direct Ping
              </h2>
              <p className="card-subtitle" style={{ fontSize: 14.5, lineHeight: 1.65, marginBottom: 16 }}>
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

            <div
              style={{
                display: 'grid',
                gap: 12,
              }}
            >
              <div
                style={{
                  background: '#080A0F',
                  border: '1px solid #252B39',
                  borderRadius: 12,
                  padding: '14px 16px',
                  fontSize: 13,
                  lineHeight: 1.55,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 7 }}>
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
                    marginTop: 8,
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: '#171B26',
                    border: '1px solid #252B39',
                    color: 'var(--text-primary)',
                  }}
                >
                  &lt;@you&gt; check this out
                </div>
                <div style={{ marginTop: 8, fontSize: 12, color: 'var(--accent-blue)', fontWeight: 500 }}>
                  Jump: Click Here ↗
                </div>
              </div>

              <div
                style={{
                  background: '#080A0F',
                  border: '1px solid #252B39',
                  borderRadius: 12,
                  padding: '14px 16px',
                  fontSize: 13,
                  lineHeight: 1.55,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Mail size={14} color="var(--accent-blue)" />
                  New DM
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  <strong>Server:</strong> <span className="mono">Direct Message</span> ·{' '}
                  <strong>Author:</strong> <span style={{ color: '#93c5fd' }}>@19ag</span>
                </div>
                <div
                  className="mono"
                  style={{
                    marginTop: 8,
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: '#171B26',
                    border: '1px solid #252B39',
                    color: 'var(--text-primary)',
                  }}
                >
                  hi
                </div>
                <div style={{ marginTop: 8, fontSize: 12, color: 'var(--accent-blue)', fontWeight: 500 }}>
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
            borderColor: 'rgba(216, 172, 85, 0.32)',
            background: 'linear-gradient(165deg, rgba(216, 172, 85, 0.05) 0%, #10131B 55%)',
          }}
        >
          <div className="pill-tag" style={{ marginBottom: 12, color: 'var(--accent-amber)', borderColor: 'rgba(216, 172, 85, 0.35)', background: 'rgba(216, 172, 85, 0.1)' }}>
            <Crown size={13} />
            Premium Feature · Only $4.99 / 2 Weeks (~35¢/day)
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))',
              gap: 28,
              alignItems: 'center',
            }}
          >
            <div>
              <h2 className="card-title" style={{ fontSize: 'clamp(24px, 3vw, 32px)', letterSpacing: '-0.025em', lineHeight: 1.2, marginBottom: 12 }}>
                Discord DM Auto-Responder
              </h2>
              <p className="card-subtitle" style={{ fontSize: 14.5, lineHeight: 1.65, marginBottom: 16 }}>
                Separate from your campaigns—enable DM Auto-Responder per Discord account. Whenever
                someone sends you a Direct Message, Owlcast waits a natural delay, shows typing,
                and sends your custom reply with a per-user cooldown so it never loops.
              </p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 18 }}>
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
                style={{ padding: '10px 18px', fontSize: 14 }}
                onClick={() => openAskAccess('Buying Premium ($4.99 / 2 weeks)')}
              >
                Buy Premium — Only $4.99 / 2 weeks
                <ArrowRight size={14} />
              </button>
            </div>

            <div
              style={{
                background: '#080A0F',
                border: '1px solid #252B39',
                borderRadius: 12,
                padding: '16px 18px',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                minHeight: 182,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
                <span className="mono">Direct Message · @buyer_01</span>
                <span className="status-dot status-active">
                  <span className="live-dot" /> Live Preview
                </span>
              </div>

              <div
                style={{
                  alignSelf: 'flex-start',
                  background: '#171B26',
                  border: '1px solid #252B39',
                  borderRadius: '10px 10px 10px 2px',
                  padding: '9px 13px',
                  fontSize: 13.5,
                }}
              >
                <strong style={{ color: '#93c5fd', fontSize: 11.5 }}>@buyer_01</strong>
                <div style={{ marginTop: 2 }}>hey, still available? price?</div>
              </div>

              {dmStep === 1 && (
                <div style={{ alignSelf: 'flex-end', fontSize: 12.5, color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                  Alex is typing…
                </div>
              )}

              {dmStep === 2 && (
                <div
                  style={{
                    alignSelf: 'flex-end',
                    background: 'rgba(76, 131, 245, 0.14)',
                    border: '1px solid rgba(76, 131, 245, 0.32)',
                    borderRadius: '10px 10px 2px 10px',
                    padding: '9px 13px',
                    fontSize: 13.5,
                  }}
                >
                  <strong style={{ color: 'var(--accent-amber)', fontSize: 11.5 }}>You (Auto-Reply)</strong>
                  <div style={{ marginTop: 2 }}>check my bio / dm @main</div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 2-Card Plan Comparison */}
        <section className="anim-fade-up">
          <div style={{ textAlign: 'center', marginBottom: 28 }}>
            <div className="pill-tag" style={{ marginBottom: 10 }}>
              <Crown size={12} color="var(--accent-amber)" />
              Simple Access Plans
            </div>
            <h2 style={{ fontSize: 'clamp(26px, 3.2vw, 34px)', fontWeight: 700, letterSpacing: '-0.025em', lineHeight: 1.2, margin: 0 }}>
              Choose Standard or Unlock DM Auto-Responder
            </h2>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))',
              gap: 20,
              alignItems: 'stretch',
            }}
          >
            {/* Standard Card */}
            <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 22 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <h3 className="card-title" style={{ margin: 0, fontSize: 19 }}>Standard Access</h3>
                  <span className="pill-tag" style={{ marginBottom: 0 }}>Invite-Only</span>
                </div>
                <p className="card-subtitle" style={{ fontSize: 14, lineHeight: 1.6, marginBottom: 18 }}>
                  Everything needed for safe automated Discord channel campaigns.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 11, fontSize: 14, color: 'var(--text-secondary)' }}>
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
                style={{ width: '100%', minHeight: 42, fontSize: 14 }}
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
                gap: 22,
                borderColor: 'rgba(216, 172, 85, 0.38)',
                background: 'linear-gradient(165deg, rgba(216, 172, 85, 0.06) 0%, #10131B 60%)',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <h3 className="card-title" style={{ margin: 0, fontSize: 19, display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Crown size={17} color="var(--accent-amber)" />
                    Premium
                  </h3>
                  <span
                    className="pill-tag"
                    style={{
                      marginBottom: 0,
                      color: 'var(--accent-amber)',
                      borderColor: 'rgba(216, 172, 85, 0.38)',
                      background: 'rgba(216, 172, 85, 0.12)',
                    }}
                  >
                    $4.99 / 2 Weeks
                  </span>
                </div>
                <p className="card-subtitle" style={{ fontSize: 14, lineHeight: 1.6, marginBottom: 18 }}>
                  Only ~35¢/day — full automation plus 24/7 1-on-1 DM Auto-Responder.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 11, fontSize: 14, color: 'var(--text-secondary)' }}>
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
                style={{ width: '100%', minHeight: 42, fontSize: 14 }}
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
