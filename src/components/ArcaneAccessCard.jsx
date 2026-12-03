import React from 'react';
import { ArrowRight, Check, Send, ShieldCheck } from 'lucide-react';
import { OwlWizardLogo } from './WizardIcons.jsx';

export function ArcaneAccessCard({ onAction, onAskAccess, isAuthenticated }) {
  return (
    <div
      style={{
        background: 'linear-gradient(165deg, rgba(76, 131, 245, 0.1) 0%, #10131B 58%)',
        border: '1px solid #2A3244',
        borderRadius: 16,
        padding: '26px 24px',
        boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.04)',
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
        width: '100%',
        maxWidth: 420,
        margin: '0 auto',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <OwlWizardLogo size={36} />
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>Owlcast Workspace</div>
            <div style={{ fontSize: 12.5, color: 'var(--accent-amber)', fontWeight: 600, marginTop: 2 }}>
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
          background: '#080A0F',
          border: '1px solid #252B39',
          borderRadius: 12,
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          fontSize: 13,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="mono" style={{ color: '#93c5fd', display: 'flex', alignItems: 'center', gap: 7 }}>
            <Send size={12} /> #promo-chat
          </span>
          <span style={{ color: 'var(--accent-green)', fontWeight: 600 }}>Sent</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="mono" style={{ color: '#93c5fd', display: 'flex', alignItems: 'center', gap: 7 }}>
            <ShieldCheck size={12} color="var(--accent-green)" /> #marketplace
          </span>
          <span style={{ color: 'var(--text-secondary)' }}>Typing…</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5, color: 'var(--text-secondary)' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <Check size={15} color="var(--accent-amber)" /> DM-only Auto-Responder (custom reply)
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <Check size={15} color="var(--accent-blue)" /> Up to 10 rotating message variations
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <Check size={15} color="var(--accent-blue)" /> Automatic cooldown &amp; slowmode pacing
        </span>
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 2 }}>
        <button
          type="button"
          className="btn btn-primary"
          style={{ flex: 1, minHeight: 42, fontSize: 13.5 }}
          onClick={onAskAccess}
        >
          Ask Access
          <ArrowRight size={15} />
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ minHeight: 42, padding: '0 16px', fontSize: 13.5 }}
          onClick={onAction}
        >
          {isAuthenticated ? 'Dashboard' : 'Login'}
        </button>
      </div>
    </div>
  );
}
