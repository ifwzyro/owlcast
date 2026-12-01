/*
  From Uiverse.io by mrhyddenn - https://uiverse.io/mrhyddenn/massive-earwig-94
  MIT License, Copyright (c) mrhyddenn
*/
import React from 'react';
import { Check } from 'lucide-react';

export function PremiumRibbonCard({ onAction }) {
  return (
    <div className="uiverse-earwig-container" onClick={onAction} role="button" tabIndex={0}>
      <div className="uiverse-earwig-card">
        <span className="uiverse-earwig-ribbon" />
        <div style={{ fontSize: 16, fontWeight: 700, color: '#ffffff', marginBottom: 2 }}>
          Owlcast Pass
        </div>
        <div style={{ fontSize: 12.5, color: '#a1a1aa', lineHeight: 1.45, marginBottom: 6 }}>
          24/7 continuous channel casting with smart safety.
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, color: '#e4e4e7' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Check size={13} color="#ffb144" /> Unlimited campaigns
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Check size={13} color="#ffb144" /> Smart anti-ban timing
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Check size={13} color="#ffb144" /> Live message counter
          </span>
        </div>
      </div>
    </div>
  );
}
