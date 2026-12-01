import React from 'react';
import { ArrowRight, Check, Send, ShieldCheck } from 'lucide-react';
import { OwlWizardLogo } from './WizardIcons.jsx';

export function ArcaneAccessCard({ onAction, isAuthenticated }) {
  return (
    <div
      style={{
        background: 'linear-gradient(165deg, rgba(79, 70, 229, 0.14) 0%, rgba(17, 17, 22, 0.96) 55%)',
        border: '1px solid rgba(99, 102, 241, 0.32)',
        borderRadius: 16,
        padding: '24px 22px',
        boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        maxWidth: 360,
        margin: '0 auto',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <OwlWizardLogo size={34} />
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#fff' }}>Owlcast Bench</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Invite-Only Access</div>
          </div>
        </div>
        <span className="status-dot status-active">
          <span className="live-dot" /> 24/7
        </span>
      </div>

      <div
        style={{
          background: '#0d0d12',
          border: '1px solid #22222c',
          borderRadius: 10,
          padding: '10px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          fontSize: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="mono" style={{ color: '#93c5fd', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Send size={11} /> #promo-chat
          </span>
          <span style={{ color: '#4ade80', fontWeight: 600 }}>Sent</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="mono" style={{ color: '#93c5fd', display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={11} color="#4ade80" /> #marketplace
          </span>
          <span style={{ color: '#a1a1aa' }}>Typing…</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 13, color: '#e4e4e7' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Check size={14} color="#818cf8" /> Unlimited &amp; custom daily limits
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Check size={14} color="#818cf8" /> Up to 10 rotating message variations
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Check size={14} color="#818cf8" /> Automatic cooldown &amp; slowmode safety
        </span>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <a
          href="https://discord.com/users/1431160313071271972"
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-primary"
          style={{ flex: 1, padding: '10px 14px', textDecoration: 'none' }}
        >
          Get Access
          <ArrowRight size={15} />
        </a>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ padding: '10px 14px' }}
          onClick={onAction}
        >
          {isAuthenticated ? 'Dashboard' : 'Login'}
        </button>
      </div>
    </div>
  );
}
