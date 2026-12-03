import React, { useState } from 'react';
import {
  ShieldCheck,
  Sparkles,
  Zap,
  Ticket,
  Lock,
  Mail,
  Crown,
  ChevronLeft,
  ChevronRight,
  Smartphone,
} from 'lucide-react';
import { PublicHeader } from './PublicHeader.jsx';
import { WandIcon } from './WizardIcons.jsx';

const RELEASES = [
  {
    version: 'v2.0',
    tag: 'Accounts & Auth',
    icon: ShieldCheck,
    color: '#60a5fa',
    title: 'Discord OAuth2 Sign-In & Account Limits',
    summary: 'Streamlined sign-in with Discord and clearer plan account limits.',
    items: [
      'Added Discord OAuth2 sign-in with your Discord profile avatar in the navbar.',
      'Added account limit enforcement (up to 2 accounts on Standard, 10 on Premium).',
      'Added login-first Ask Access flow for new users.',
    ],
  },
  {
    version: 'v1.9',
    tag: 'UI & Safety',
    icon: Smartphone,
    color: '#38bdf8',
    title: 'Mobile Dashboard, Preview & Rate-Limit Hardening',
    summary: 'Cleaner mobile cards, live Discord message preview, and smarter pacing.',
    items: [
      'Added 2-step Discord chat preview (#242429) with Spintax support before creating campaigns.',
      'Replaced long channel IDs and message previews with compact # and View Msg popups.',
      'Improved rate-limit protection with auto-learned channel slowmode and isolated pacing.',
      'Added 6-step spotlight onboarding, Circuit Board loader, and /token extension guide.',
    ],
  },
  {
    version: 'v1.8',
    tag: 'Fixes & UI',
    icon: ShieldCheck,
    color: '#4ade80',
    title: 'Reliability & Dashboard Polish',
    summary: 'Improved webhook reliability, confirmation prompts, and cleaner dashboard controls.',
    items: [
      'Improved DM webhook persistence across restarts.',
      'Added Pause All / Start All toggle button beside Create Campaign.',
      'Added custom dark confirmation modals and non-jumping floating toast notifications.',
    ],
  },
  {
    version: 'v1.7',
    tag: 'Premium',
    icon: Crown,
    color: '#fbbf24',
    title: 'Discord DM Auto-Responder ($4.99 / 2 Weeks)',
    summary: 'Standalone 1-on-1 DM auto-replies with human delays and per-user cooldowns.',
    items: [
      'Added per-account DM Auto-Responder for Premium users (replies to 1-on-1 DMs only).',
      'Added custom auto-reply message and configurable per-user cooldown.',
      'Added Premium badge and live animated preview on the landing page.',
    ],
  },
  {
    version: 'v1.6',
    tag: 'Security',
    icon: ShieldCheck,
    color: '#4ade80',
    title: 'Account Safety & Session Hardening',
    summary: 'Hardened Discord requests so continuous campaigns stay safe.',
    items: [
      'Added realistic typing simulation and unique message nonces.',
      'Added automatic 3-error circuit breaker that pauses failing campaigns.',
      'Added safe interval guidance for continuous sending.',
    ],
  },
  {
    version: 'v1.5',
    tag: 'Tickets',
    icon: Ticket,
    color: '#60a5fa',
    title: 'Dedicated /tickets Portal',
    summary: 'On-site Ask Access & Support ticket system with live updates.',
    items: [
      'Added /tickets page to track all your requests in one place.',
      'Added 1-click credential reveal and copy on approved access tickets.',
    ],
  },
  {
    version: 'v1.4',
    tag: 'Feature',
    icon: Mail,
    color: '#a5b4fc',
    title: 'Real-Time DM & Ping Logging',
    summary: 'Optional Discord webhook forwarding for incoming DMs and direct pings.',
    items: [
      'Added DM Logging Webhook field in campaign setup.',
      'Forwards DMs and direct @user pings with Jump links (ignores @everyone / @here).',
    ],
  },
  {
    version: 'v1.3',
    tag: 'Limits',
    icon: Lock,
    color: '#fbbf24',
    title: 'Flexible Access Plans & Daily Limits',
    summary: 'Added time-limited passes and live daily sending counters.',
    items: [
      'Added invite duration tracking and live daily message progress bars.',
      'Added midnight reset countdown on the dashboard.',
    ],
  },
  {
    version: 'v1.2',
    tag: 'Performance',
    icon: Zap,
    color: '#38bdf8',
    title: 'Fast Dashboard & Campaign Controls',
    summary: 'Smooth real-time updates and full campaign actions.',
    items: [
      'Added Edit Campaign, Run Now test sends, and Re-verify Account.',
      'Added live Activity Logs tab with clear-logs support.',
    ],
  },
  {
    version: 'v1.1',
    tag: 'Launch',
    icon: Sparkles,
    color: '#818cf8',
    title: 'Owlcast Core & Encrypted Vault',
    summary: 'Initial Owlcast release with encrypted token storage.',
    items: [
      'Encrypted Discord tokens at rest with AES-256-GCM.',
      'Launched multi-language dashboard, Docs, and FAQ pages.',
    ],
  },
];

export function ChangelogPage({ onNavigate, isAuthenticated }) {
  const [activeIdx, setActiveIdx] = useState(0);

  function prevSlide() {
    setActiveIdx((i) => (i > 0 ? i - 1 : RELEASES.length - 1));
  }

  function nextSlide() {
    setActiveIdx((i) => (i < RELEASES.length - 1 ? i + 1 : 0));
  }

  return (
    <div className="app-shell">
      <PublicHeader page="changelog" onNavigate={onNavigate} isAuthenticated={isAuthenticated} />

      <main className="main-container" style={{ maxWidth: 880 }}>
        <section className="card card-highlight anim-fade-up">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div className="pill-tag">
                <WandIcon size={13} />
                Release Notes
              </div>
              <h1 className="card-title" style={{ fontSize: 26, marginBottom: 6 }}>
                Owlcast Changelog
              </h1>
              <p className="card-subtitle">
                Slide through recent improvements, safety upgrades, and new features.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={prevSlide}
                aria-label="Previous release"
              >
                <ChevronLeft size={15} />
                Prev
              </button>
              <span className="stat-chip mono" style={{ fontSize: 12 }}>
                {activeIdx + 1} / {RELEASES.length}
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={nextSlide}
                aria-label="Next release"
              >
                Next
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          {/* Clickable Version Selector Pills */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 14 }}>
            {RELEASES.map((rel, idx) => (
              <button
                key={rel.version}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`nav-pill ${activeIdx === idx ? 'active' : ''}`}
                style={{ padding: '5px 11px', fontSize: 12 }}
              >
                {rel.version}
              </button>
            ))}
          </div>
        </section>

        {/* Sliding Release Cards Track */}
        <section style={{ overflow: 'hidden', borderRadius: 14 }}>
          <div
            style={{
              display: 'flex',
              transform: `translateX(-${activeIdx * 100}%)`,
              transition: 'transform 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {RELEASES.map((rel) => {
              const Icon = rel.icon;
              return (
                <div key={rel.version} style={{ minWidth: '100%', flexShrink: 0 }}>
                  <div className="card" style={{ margin: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 10,
                        marginBottom: 10,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span
                          className="stat-chip mono"
                          style={{ fontWeight: 700, color: rel.color, borderColor: `${rel.color}55` }}
                        >
                          {rel.version}
                        </span>
                        <span className="pill-tag" style={{ marginBottom: 0 }}>
                          <Icon size={12} color={rel.color} />
                          {rel.tag}
                        </span>
                      </div>
                    </div>

                    <h2 className="card-title" style={{ fontSize: 19, marginBottom: 4 }}>
                      {rel.title}
                    </h2>
                    <p className="card-subtitle" style={{ marginBottom: 14 }}>
                      {rel.summary}
                    </p>

                    <ul
                      style={{
                        margin: 0,
                        padding: 0,
                        listStyle: 'none',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 9,
                      }}
                    >
                      {rel.items.map((item, idx) => (
                        <li
                          key={idx}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 10,
                            fontSize: 13.5,
                            color: 'var(--text-secondary)',
                            lineHeight: 1.5,
                          }}
                        >
                          <span
                            style={{
                              width: 7,
                              height: 7,
                              borderRadius: '50%',
                              background: '#3b82f6',
                              flexShrink: 0,
                              marginTop: 7,
                            }}
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="footer">© {new Date().getFullYear()} Owlcast. All rights reserved.</footer>
    </div>
  );
}
