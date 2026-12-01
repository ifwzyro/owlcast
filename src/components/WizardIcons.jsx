import React from 'react';

export function OwlWizardLogo({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect width="40" height="40" rx="10" fill="#14141d" stroke="#2d2b45" strokeWidth="1.2" />
      {/* Wizard Hat */}
      <path
        d="M11 16L20 5L29 16H11Z"
        fill="#4f46e5"
        stroke="#818cf8"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M8 16.5H32" stroke="#a5b4fc" strokeWidth="1.8" strokeLinecap="round" />
      {/* Owl Face */}
      <path
        d="M12 18.5C12 25 15.5 31 20 33C24.5 31 28 25 28 18.5"
        fill="#1e1b2e"
        stroke="#6366f1"
        strokeWidth="1.5"
      />
      {/* Glowing Owl Eyes */}
      <circle cx="16.2" cy="22.5" r="2.7" fill="#0f172a" stroke="#60a5fa" strokeWidth="1.3" />
      <circle cx="23.8" cy="22.5" r="2.7" fill="#0f172a" stroke="#60a5fa" strokeWidth="1.3" />
      <circle cx="16.2" cy="22.5" r="1.1" fill="#93c5fd" />
      <circle cx="23.8" cy="22.5" r="1.1" fill="#93c5fd" />
      {/* Beak */}
      <path d="M18.5 25.5L20 28L21.5 25.5H18.5Z" fill="#f59e0b" />
    </svg>
  );
}

export function WandIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 4V2" />
      <path d="M15 16v-2" />
      <path d="M8 9h2" />
      <path d="M20 9h2" />
      <path d="M17.8 11.8 19 13" />
      <path d="M15 9h0" />
      <path d="M17.8 6.2 19 5" />
      <path d="m3 21 9-9" />
      <path d="M12.2 6.2 11 5" />
    </svg>
  );
}
