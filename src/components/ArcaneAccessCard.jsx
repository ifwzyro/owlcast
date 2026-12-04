import React from 'react';
import { ArrowRight, Check, Send, ShieldCheck } from 'lucide-react';
import { OwlWizardLogo } from './WizardIcons.jsx';

export function ArcaneAccessCard({ onAction, onAskAccess, isAuthenticated }) {
  return (
    <div
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 16,
        padding: '26px 24px',
        boxShadow: '0 20px 48px rgba(0, 0, 0, 0.45)',
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
        width: '100%',
        maxWidth: 440,
        margin: '0 auto',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <OwlWizardLogo size={36} />
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>Owlcast Workspace</div>
            <div style={{ fontSize: 12.5, color: 'var(--warning)', fontWeight: 600, marginTop: 2 }}>
              Premium: $4.99 / 2 weeks
            </div>
          </div>
        </div>
        <span className="status-dot status-active">
          <span className="live-dot" /> 24/7
        </span>
      </div>

      <div
        style={{
          background: 'var(--input-bg)',
          border: '1px solid var(--border)',
          borderRadius: 12,
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          fontSize: 13,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="mono" style={{ color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 7 }}>
            <Send size={12} color="var(--text-secondary)" /> #promo-chat
          </span>
          <span style={{ color: 'var(--success)', fontWeight: 600 }}>Sent</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="mono" style={{ color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 7 }}>
            <ShieldCheck size={12} color="var(--success)" /> #marketplace
          </span>
          <span style={{ color: 'var(--text-secondary)' }}>Typing…</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5, color: 'var(--text-secondary)' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <Check size={15} color="var(--warning)" /> DM-only Auto-Responder (custom reply)
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <Check size={15} color="var(--primary)" /> Up to 10 rotating message variations
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <Check size={15} color="var(--primary)" /> Automatic cooldown &amp; slowmode pacing
        </span>
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 2 }}>
        <button
          type="button"
          className="btn btn-primary"
          style={{ flex: 1, minHeight: 42, fontSize: 13.5 }}
          onClick={onAskAccess}
        >
          Buy in Discord
          <ArrowRight size={15} />
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ minHeight: 42, padding: '0 16px', fontSize: 13.5 }}
          onClick={onAction}
        >
          {isAuthenticated ? 'Dashboard' : 'Free Trial'}
        </button>
      </div>
    </div>
  );
}
