import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Send,
  Clock,
  ShieldCheck,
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
  ChevronDown,
  Zap,
} from 'lucide-react';
import { PublicHeader } from './PublicHeader.jsx';
import { WandIcon } from './WizardIcons.jsx';

const LANDING_FAQS = [
  {
    q: 'How does the 7-day free trial work?',
    a: 'Sign in with Discord and your 7-day free trial starts immediately—no credit card, no watermark, and no admin approval required. You get 1 Discord account and up to 5 campaigns.',
  },
  {
    q: 'How are my Discord tokens stored?',
    a: 'Every submitted token is encrypted with authenticated AES-256-GCM using a unique 96-bit random nonce before touching storage. Plaintext tokens are never written to disk or database.',
  },
  {
    q: 'What happens if a channel has slowmode enabled?',
    a: 'Owlcast automatically detects Discord channel slowmode headers and cooldown responses, pacing each channel independently so your campaigns stay smooth without hitting rate-limit errors.',
  },
  {
    q: 'Can I upgrade or buy Premium after my trial?',
    a: 'Yes! You can upgrade to Premium ($4.99 / 2 weeks) anytime by opening a ticket in our Discord server to unlock up to 10 Discord accounts, unlimited campaigns, and the 1-on-1 DM Auto-Responder.',
  },
];

export function LandingPage({ onNavigate, isAuthenticated, user = null }) {
  const [encPhase, setEncPhase] = useState(2); // 0 = plaintext, 1 = scrambling, 2 = sealed AES-256-GCM
  const [openFaq, setOpenFaq] = useState(0);
  const DISCORD_INVITE_URL = 'https://discord.gg/pPADBjhCas';

  useEffect(() => {
    const encTimer = setInterval(() => {
      setEncPhase((p) => (p + 1) % 3);
    }, 2400);
    return () => clearInterval(encTimer);
  }, []);

  return (
    <div className="app-shell">
      <PublicHeader page="landing" onNavigate={onNavigate} isAuthenticated={isAuthenticated} user={user} />

      <main className="landing-main">
        {/* Hero Section with Real Dashboard Screenshot */}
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
              borderColor: 'var(--border-primary)',
              background: 'var(--bg-card)',
            }}
          >
            <WandIcon size={13} color="var(--accent)" />
            7-Day Free Trial · No Credit Card Required
          </div>

          <h1 className="landing-hero-title">
            Send Discord Messages{' '}
            <span style={{ color: 'var(--accent)' }}>Around the Clock</span>
          </h1>

          <p
            style={{
              margin: '2px auto 0',
              fontSize: 15.5,
              color: 'var(--text-secondary)',
              maxWidth: 580,
              lineHeight: 1.65,
              position: 'relative',
              zIndex: 1,
            }}
          >
            Built for Discord buyers, sellers, and traders. Schedule 24/7 channel campaigns with
            rotating message variations, automatic slowmode pacing, and instant DM auto-replies.
          </p>

          <div
            className="hero-cta-group"
            style={{
              marginTop: 12,
              marginBottom: 4,
              position: 'relative',
              zIndex: 1,
            }}
          >
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '12px 26px', fontSize: 14.5, minHeight: 46 }}
              onClick={() => onNavigate(isAuthenticated ? 'dashboard' : 'login')}
            >
              {isAuthenticated ? 'Open Dashboard' : 'Start 7-Day Free Trial'}
              <ArrowRight size={16} />
            </button>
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

          {/* Real Dashboard Screenshot Showcase */}
          <div className="preview-window anim-fade-up anim-delay-1" style={{ borderColor: 'var(--border-primary)', background: 'var(--bg-card)' }}>
            <div className="preview-topbar" style={{ borderBottomColor: 'var(--border-primary)', background: 'var(--bg-secondary)' }}>
              <div className="preview-dots">
                <span style={{ background: '#F4434F' }} />
                <span style={{ background: '#E6A500' }} />
                <span style={{ background: '#00C853' }} />
              </div>
              <span className="preview-url-pill mono">owlcast.bond/dashboard</span>
              <span className="status-dot status-active" style={{ fontSize: 12 }}>
                <span className="live-dot" /> Live Dashboard
              </span>
            </div>

            <div style={{ padding: 14, background: 'var(--bg-primary)' }}>
              <img
                src="/img/dash.png"
                alt="Owlcast Dashboard showing connected Discord account and running Trade Ad campaign"
                style={{
                  width: '100%',
                  height: 'auto',
                  display: 'block',
                  borderRadius: 10,
                  border: '1px solid var(--border-primary)',
                }}
              />
            </div>
          </div>
        </section>

        {/* Built for Discord Buyers, Sellers, and Traders */}
        <section className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div style={{ textAlign: 'center', marginBottom: 8 }}>
            <div className="pill-tag" style={{ marginBottom: 12 }}>
              <Zap size={12} color="var(--accent)" />
              Real Results in Trading Servers
            </div>
            <h2 className="landing-section-title">
              Built for Discord Buyers, Sellers, and Traders
            </h2>
            <p style={{ margin: '8px auto 0', fontSize: 14.5, color: 'var(--text-secondary)', maxWidth: 560, lineHeight: 1.6 }}>
              Keep your trade offers visible 24/7 and reply to interested buyers instantly—even while you sleep.
            </p>
          </div>

          {/* Showcase 1: Trade Channel Spamming (/img/trades.png) */}
          <div className="card" style={{ padding: '26px 28px', borderColor: 'var(--border-primary)', background: 'var(--bg-card)' }}>
            <div className="split-showcase-grid">
              <div>
                <div className="pill-tag" style={{ marginBottom: 12 }}>
                  <Send size={12} color="var(--accent)" />
                  Automated Trade Campaigns
                </div>
                <h3 className="card-title" style={{ fontSize: 'clamp(22px, 2.8vw, 28px)', letterSpacing: '-0.02em', lineHeight: 1.22, marginBottom: 12 }}>
                  Stay at the Top of Every Trading Channel
                </h3>
                <p className="card-subtitle" style={{ fontSize: 14.5, lineHeight: 1.65, marginBottom: 18 }}>
                  Post your trade offers, stock lists, and custom server emojis automatically on your
                  exact schedule. Owlcast rotates variations and adapts to slowmode automatically.
                </p>
                <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14, color: 'var(--text-secondary)' }}>
                  <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent)" />
                    <span>Supports custom Discord server emojis &amp; multi-line trade layouts</span>
                  </li>
                  <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent)" />
                    <span>Rotate up to 10 Spintax or sequential message variations</span>
                  </li>
                  <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent)" />
                    <span>Isolated REST proxy pool &amp; natural typing simulation</span>
                  </li>
                </ul>
              </div>

              <div
                style={{
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-primary)',
                  borderRadius: 12,
                  padding: 16,
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <img
                  src="/img/trades.png"
                  alt="Automated Discord trading channel post sent by Owlcast"
                  style={{
                    maxWidth: 270,
                    width: '100%',
                    height: 'auto',
                    display: 'block',
                    borderRadius: 10,
                    border: '1px solid var(--border-primary)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Showcase 2: Auto DM Reply (/img/promotional.png) */}
          <div className="card" style={{ padding: '26px 28px', borderColor: 'var(--border-primary)', background: 'var(--bg-card)' }}>
            <div className="split-showcase-grid">
              <div>
                <div
                  className="pill-tag"
                  style={{
                    marginBottom: 12,
                    color: 'var(--warning)',
                    borderColor: 'rgba(230, 165, 0, 0.3)',
                    background: 'rgba(230, 165, 0, 0.08)',
                  }}
                >
                  <Crown size={12} />
                  DM Auto-Responder · Premium
                </div>
                <h3 className="card-title" style={{ fontSize: 'clamp(22px, 2.8vw, 28px)', letterSpacing: '-0.02em', lineHeight: 1.22, marginBottom: 12 }}>
                  Auto-Reply &amp; Promote When Buyers Message You
                </h3>
                <p className="card-subtitle" style={{ fontSize: 14.5, lineHeight: 1.65, marginBottom: 18 }}>
                  Whenever someone DMs your connected account from a trade post, Owlcast waits a
                  natural delay, shows typing, and sends your custom invite, shop link, or reply.
                </p>
                <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14, color: 'var(--text-secondary)', marginBottom: 20 }}>
                  <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--success)" />
                    <span>Replies to 1-on-1 Direct Messages (automatically skips group DMs)</span>
                  </li>
                  <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--success)" />
                    <span>Per-user cooldown timer prevents duplicate replies or loops</span>
                  </li>
                  <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--success)" />
                    <span>Great for sending Discord server invites, giveaways &amp; shop links</span>
                  </li>
                </ul>
                <a
                  href={DISCORD_INVITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary"
                  style={{ padding: '11px 20px', fontSize: 14, textDecoration: 'none' }}
                >
                  Unlock in Discord — $4.99 / 2w
                  <ArrowRight size={14} />
                </a>
              </div>

              <div
                style={{
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-primary)',
                  borderRadius: 12,
                  padding: 16,
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <img
                  src="/img/promotional.png"
                  alt="Owlcast DM Auto-Responder replying automatically with a Discord server invite"
                  style={{
                    maxWidth: 340,
                    width: '100%',
                    height: 'auto',
                    display: 'block',
                    borderRadius: 10,
                    border: '1px solid var(--border-primary)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Showcase 3: AES-256-GCM Token Security */}
          <div className="card" style={{ padding: '26px 28px', borderColor: 'rgba(0, 200, 83, 0.28)', background: 'var(--bg-card)' }}>
            <div className="split-showcase-grid">
              <div>
                <div
                  className="pill-tag"
                  style={{
                    marginBottom: 12,
                    color: 'var(--success)',
                    borderColor: 'rgba(0, 200, 83, 0.32)',
                    background: 'rgba(0, 200, 83, 0.1)',
                  }}
                >
                  <Lock size={12} />
                  AES-256-GCM Vault Encryption
                </div>
                <h3 className="card-title" style={{ fontSize: 'clamp(22px, 2.8vw, 28px)', letterSpacing: '-0.02em', lineHeight: 1.22, marginBottom: 12 }}>
                  Your Discord Token Never Sits in Plaintext
                </h3>
                <p className="card-subtitle" style={{ fontSize: 14.5, lineHeight: 1.65, marginBottom: 18 }}>
                  Every token is encrypted with authenticated <strong>AES-256-GCM</strong> and a unique
                  96-bit random nonce before touching storage. Even database snapshots contain only
                  sealed ciphertext.
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <span className="stat-chip">
                    <ShieldCheck size={13} color="var(--success)" /> Zero Plaintext Storage
                  </span>
                  <span className="stat-chip">
                    <Lock size={13} color="var(--accent)" /> 96-Bit Random IV
                  </span>
                </div>
              </div>

              <div
                style={{
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-primary)',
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
                    background: 'var(--bg-secondary)',
                    border:
                      encPhase === 2
                        ? '1px solid rgba(0, 200, 83, 0.45)'
                        : '1px solid var(--accent)',
                    fontSize: 12.5,
                    color: encPhase === 2 ? 'var(--success)' : encPhase === 1 ? 'var(--warning)' : 'var(--text-primary)',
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
          </div>
        </section>

        {/* 3-Step Quick Flow: Connect -> Configure -> Launch */}
        <section className="anim-fade-up">
          <div style={{ textAlign: 'center', marginBottom: 28 }}>
            <div className="pill-tag" style={{ marginBottom: 12 }}>
              <WandIcon size={12} color="var(--accent)" />
              Connect -&gt; Configure -&gt; Launch
            </div>
            <h2 className="landing-section-title">
              From Zero to Running in 60 Seconds
            </h2>
          </div>

          <div className="three-step-grid">
            <div className="card step-card">
              <div>
                <span className="pill-tag" style={{ marginBottom: 0 }}>
                  <KeyRound size={12} color="var(--accent)" />
                  Step 01
                </span>
              </div>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.015em', color: 'var(--text-primary)' }}>
                Connect Account
              </h3>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                Paste your Discord token or follow our <span className="mono">/token</span> guide.
                Sealed immediately with AES-256-GCM encryption.
              </p>
            </div>

            <div className="card step-card">
              <div>
                <span className="pill-tag" style={{ marginBottom: 0 }}>
                  <Sliders size={12} color="var(--accent)" />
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
                  <Send size={12} color="var(--accent)" />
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

        {/* DM Logging Feature Showcase */}
        <section className="card card-highlight anim-fade-up">
          <div className="pill-tag" style={{ marginBottom: 12 }}>
            <Mail size={13} color="var(--accent)" />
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
                  <Mail size={12} color="var(--accent)" />
                  New DMs
                </span>
                <span className="stat-chip">
                  <BellRing size={12} color="#93c5fd" />
                  Direct Server Pings
                </span>
                <span className="stat-chip">
                  <Ban size={12} color="var(--error)" />
                  Ignores @everyone / @here
                </span>
              </div>
            </div>

            <div style={{ display: 'grid', gap: 14 }}>
              <div
                style={{
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-primary)',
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
                  <strong>Server:</strong> <span className="mono">Trading Hub</span> ·{' '}
                  <strong>Channel:</strong> <span style={{ color: '#93c5fd' }}>#trades</span>
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  <strong>Author:</strong> <span style={{ color: '#93c5fd' }}>@buyer_99</span>
                </div>
                <div
                  className="mono"
                  style={{
                    marginTop: 10,
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-primary)',
                    color: 'var(--text-primary)',
                    fontSize: 13,
                  }}
                >
                  &lt;@you&gt; still trading?
                </div>
                <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--accent)', fontWeight: 500 }}>
                  Jump: Click Here ↗
                </div>
              </div>

              <div
                style={{
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-primary)',
                  borderRadius: 12,
                  padding: '18px 20px',
                  fontSize: 13.5,
                  lineHeight: 1.6,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Mail size={15} color="var(--accent)" />
                  New DM
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  <strong>Server:</strong> <span className="mono">Direct Message</span> ·{' '}
                  <strong>Author:</strong> <span style={{ color: '#93c5fd' }}>@zyro</span>
                </div>
                <div
                  className="mono"
                  style={{
                    marginTop: 10,
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-primary)',
                    color: 'var(--text-primary)',
                    fontSize: 13,
                  }}
                >
                  Yo Dragon Gw??? Fr?
                </div>
                <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--accent)', fontWeight: 500 }}>
                  Jump: Click Here ↗
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Simple, Transparent Pricing */}
        <section className="anim-fade-up section-ambient-wrap">
          <div className="section-ambient-glow" aria-hidden="true" />
          <div style={{ textAlign: 'center', marginBottom: 32, position: 'relative', zIndex: 1 }}>
            <div className="pill-tag" style={{ marginBottom: 12 }}>
              <Crown size={12} color="var(--warning)" />
              Simple, Transparent Pricing
            </div>
            <h2 className="landing-section-title">
              Start Free, Upgrade When You Scale
            </h2>
          </div>

          <div className="pricing-grid">
            {/* Free Trial Card */}
            <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 24 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h3 className="card-title" style={{ margin: 0, fontSize: 19 }}>7-Day Free Trial</h3>
                  <span className="pill-tag" style={{ marginBottom: 0 }}>No Card Required</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
                  <span style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-primary)' }}>
                    $0
                  </span>
                  <span style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                    / 7 days · instant Discord login
                  </span>
                </div>
                <p className="card-subtitle" style={{ fontSize: 14, lineHeight: 1.6, marginBottom: 20 }}>
                  Try Owlcast immediately with no watermark, no credit card, and no admin approval.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14, color: 'var(--text-secondary)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent)" /> 1 Discord Account
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent)" /> Up to 5 Campaigns Max
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent)" /> No Watermark &amp; No Credit Card Required
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent)" /> Auto-Slowmode &amp; REST Proxy Isolation
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent)" /> Real-Time DM &amp; Ping Webhook Logging
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ width: '100%', minHeight: 44, fontSize: 14, marginTop: 'auto' }}
                onClick={() => onNavigate(isAuthenticated ? 'dashboard' : 'login')}
              >
                {isAuthenticated ? 'Open Dashboard' : 'Start 7-Day Free Trial'}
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
                borderColor: 'rgba(77, 131, 247, 0.45)',
                background: 'linear-gradient(165deg, rgba(77, 131, 247, 0.08) 0%, var(--bg-card) 58%)',
                boxShadow: '0 24px 54px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(77, 131, 247, 0.16)',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h3 className="card-title" style={{ margin: 0, fontSize: 19, display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Crown size={17} color="var(--warning)" />
                    Premium
                  </h3>
                  <span
                    className="pill-tag"
                    style={{
                      marginBottom: 0,
                      color: 'var(--accent)',
                      borderColor: 'rgba(77, 131, 247, 0.35)',
                      background: 'rgba(77, 131, 247, 0.12)',
                    }}
                  >
                    Most Popular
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
                    <Check size={15} color="var(--accent)" /> Up to 10 Discord Accounts
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent)" /> Unlimited Campaigns
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent)" /> 1-on-1 DM Auto-Responder (Skips Group DMs)
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent)" /> Unlimited Daily Messages &amp; Premium Badge
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Check size={15} color="var(--accent)" /> Priority Discord Support
                  </span>
                </div>
              </div>
              <a
                href={DISCORD_INVITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
                style={{ width: '100%', minHeight: 44, fontSize: 14, marginTop: 'auto', textDecoration: 'none' }}
              >
                Buy in Discord — $4.99 / 2w
                <ArrowRight size={14} />
              </a>
            </div>
          </div>
        </section>

        {/* Frequently Asked Questions */}
        <section className="anim-fade-up">
          <div style={{ textAlign: 'center', marginBottom: 28 }}>
            <h2 className="landing-section-title">
              Frequently Asked Questions
            </h2>
            <p style={{ margin: '8px auto 0', fontSize: 14.5, color: 'var(--text-secondary)', maxWidth: 520 }}>
              Everything you need to know about getting started with Owlcast.
            </p>
          </div>

          <div className="card" style={{ padding: '10px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {LANDING_FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  style={{
                    borderRadius: 10,
                    background: isOpen ? 'var(--bg-secondary)' : 'transparent',
                    border: `1px solid ${isOpen ? 'var(--border-primary)' : 'transparent'}`,
                    transition: 'all 0.15s ease',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '14px 16px',
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-primary)',
                      fontSize: 14.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      size={16}
                      color="var(--text-secondary)"
                      style={{
                        flexShrink: 0,
                        transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.2s ease',
                      }}
                    />
                  </button>
                  {isOpen && (
                    <div style={{ padding: '0 16px 14px', fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Final CTA */}
        <section
          className="card anim-fade-up"
          style={{
            textAlign: 'center',
            padding: '40px 28px',
            background: 'var(--bg-card)',
            borderColor: 'var(--border-primary)',
          }}
        >
          <h2
            className="landing-section-title"
            style={{
              margin: '0 auto 10px',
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
            Sign in with Discord to start your 7-day free trial—no watermark, no credit card, and no approval wait.
          </p>
          <div className="final-cta-group">
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '12px 26px', fontSize: 14.5, minHeight: 46 }}
              onClick={() => onNavigate(isAuthenticated ? 'dashboard' : 'login')}
            >
              {isAuthenticated ? 'Open Dashboard' : 'Start 7-Day Free Trial'}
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
        <nav aria-label="Footer navigation" style={{ display: 'flex', justifyContent: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 14 }}>
          <button type="button" className="footer-link" onClick={() => onNavigate('docs')}>
            Documentation
          </button>
          <button type="button" className="footer-link" onClick={() => onNavigate('faq')}>
            FAQ
          </button>
          <a
            href={DISCORD_INVITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link"
            style={{ textDecoration: 'none' }}
          >
            Support
          </a>
          <button type="button" className="footer-link" onClick={() => onNavigate('changelog')}>
            Changelog
          </button>
          <button type="button" className="footer-link" onClick={() => onNavigate('privacy')}>
            Privacy Policy
          </button>
          <button type="button" className="footer-link" onClick={() => onNavigate('terms')}>
            Terms of Service
          </button>
          <a
            href="https://discord.gg/pPADBjhCas"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link"
            style={{ textDecoration: 'none' }}
          >
            Discord
          </a>
          <button
            type="button"
            className="footer-link"
            onClick={() => onNavigate(isAuthenticated ? 'dashboard' : 'login')}
          >
            {isAuthenticated ? 'Dashboard' : 'Login with Discord'}
          </button>
        </nav>
        <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
          © {new Date().getFullYear()} Owlcast. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
