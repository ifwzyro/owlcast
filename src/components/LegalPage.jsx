import React from 'react';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import { PublicHeader } from './PublicHeader.jsx';

export function LegalPage({ type = 'privacy', onNavigate, isAuthenticated, user = null }) {
  const isPrivacy = type === 'privacy';

  return (
    <div className="app-shell">
      <PublicHeader
        page={type}
        onNavigate={onNavigate}
        isAuthenticated={isAuthenticated}
        user={user}
      />

      <main className="main-container" style={{ maxWidth: 860, gap: 22 }}>
        <div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate('landing')}
          >
            <ArrowLeft size={14} />
            Back to Home
          </button>
        </div>

        <section className="card anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="pill-tag" style={{ alignSelf: 'flex-start', marginBottom: 0 }}>
            {isPrivacy ? <ShieldCheck size={12} color="var(--accent-green)" /> : <FileText size={12} color="var(--accent-blue)" />}
            {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
          </div>
          <h1 style={{ margin: 0, fontSize: 'clamp(24px, 4vw, 32px)', fontWeight: 700, letterSpacing: '-0.025em' }}>
            {isPrivacy ? 'Owlcast Privacy Policy' : 'Owlcast Terms of Service'}
          </h1>

          {isPrivacy ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontSize: 14.5, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
              <div>
                <h2 style={{ fontSize: 17, color: 'var(--text-primary)', margin: '0 0 6px' }}>1. Account &amp; Authentication Data</h2>
                <p style={{ margin: 0 }}>
                  When you sign in with Discord OAuth2, Owlcast stores your Discord user ID, username, display name, avatar URL, and email address (when provided by Discord) to identify your workspace and display your profile.
                </p>
              </div>
              <div>
                <h2 style={{ fontSize: 17, color: 'var(--text-primary)', margin: '0 0 6px' }}>2. Encrypted Token Storage</h2>
                <p style={{ margin: 0 }}>
                  Discord tokens submitted in your dashboard are encrypted using AES-256-GCM with a unique 96-bit random nonce prior to persistence. You can remove connected accounts and stop campaigns from your dashboard at any time.
                </p>
              </div>
              <div>
                <h2 style={{ fontSize: 17, color: 'var(--text-primary)', margin: '0 0 6px' }}>3. Campaign &amp; Ticket Logs</h2>
                <p style={{ margin: 0 }}>
                  Owlcast stores campaign configurations, delivery status logs, and support tickets you submit so you can monitor activity and communicate with support.
                </p>
              </div>
              <div>
                <h2 style={{ fontSize: 17, color: 'var(--text-primary)', margin: '0 0 6px' }}>4. Support &amp; Removal Requests</h2>
                <p style={{ margin: 0 }}>
                  If you need assistance or want your workspace data removed, open a support ticket via the{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('tickets')}
                    style={{ background: 'none', border: 'none', padding: 0, color: 'var(--accent-blue)', cursor: 'pointer', fontWeight: 600 }}
                  >
                    Tickets page
                  </button>
                  .
                </p>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18, fontSize: 14.5, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
              <div>
                <h2 style={{ fontSize: 17, color: 'var(--text-primary)', margin: '0 0 6px' }}>1. Workspace Access &amp; Eligibility</h2>
                <p style={{ margin: 0 }}>
                  Owlcast is an invite-only automation workspace. Access is granted per account plan (Standard or Premium) and may include configured duration, account count, and daily message limits.
                </p>
              </div>
              <div>
                <h2 style={{ fontSize: 17, color: 'var(--text-primary)', margin: '0 0 6px' }}>2. Acceptable Use &amp; Account Responsibility</h2>
                <p style={{ margin: 0 }}>
                  You are solely responsible for all messages, target channels, and campaign configurations run through your connected Discord accounts. Do not use Owlcast for unlawful activity, harassment, or unauthorized access.
                </p>
              </div>
              <div>
                <h2 style={{ fontSize: 17, color: 'var(--text-primary)', margin: '0 0 6px' }}>3. Independent Software Notice</h2>
                <p style={{ margin: 0 }}>
                  Owlcast is an independent tool and is not affiliated with, endorsed by, or officially supported by Discord Inc.
                </p>
              </div>
              <div>
                <h2 style={{ fontSize: 17, color: 'var(--text-primary)', margin: '0 0 6px' }}>4. Availability &amp; Updates</h2>
                <p style={{ margin: 0 }}>
                  Features, rate-limit handling, and UI updates are documented in the{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('changelog')}
                    style={{ background: 'none', border: 'none', padding: 0, color: 'var(--primary)', cursor: 'pointer', fontWeight: 600 }}
                  >
                    Changelog
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('docs')}
                    style={{ background: 'none', border: 'none', padding: 0, color: 'var(--primary)', cursor: 'pointer', fontWeight: 600 }}
                  >
                    Docs
                  </button>
                  . Access may be revoked if terms or plan limits are abused.
                </p>
              </div>
              <div>
                <h2 style={{ fontSize: 17, color: 'var(--text-primary)', margin: '0 0 6px' }}>5. Support &amp; Contact</h2>
                <p style={{ margin: 0 }}>
                  For billing, access extensions, or technical questions, please submit a request on the{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('tickets')}
                    style={{ background: 'none', border: 'none', padding: 0, color: 'var(--primary)', cursor: 'pointer', fontWeight: 600 }}
                  >
                    Tickets page
                  </button>
                  .
                </p>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
