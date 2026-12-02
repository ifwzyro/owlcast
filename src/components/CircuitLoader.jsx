/*
 * From Uiverse.io by Vosoone - https://uiverse.io/Vosoone/smooth-penguin-53
 * MIT License, Copyright (c) Vosoone (Vosoone)
 */
import React from 'react';

export function CircuitLoader({ label = 'Loading', maxWidth = 460 }) {
  return (
    <div className="cb-loader-wrap">
      <div className="cb-loader" style={{ maxWidth }}>
        <svg viewBox="0 0 800 500" xmlns="http://www.w3.org/2000/svg" role="img" aria-label={label}>
          <defs>
            <linearGradient id="cbChipGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2d2d2d" />
              <stop offset="100%" stopColor="#0f0f0f" />
            </linearGradient>

            <linearGradient id="cbTextGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#eeeeee" />
              <stop offset="100%" stopColor="#888888" />
            </linearGradient>

            <linearGradient id="cbPinGradient" x1="1" y1="0" x2="0" y2="0">
              <stop offset="0%" stopColor="#bbbbbb" />
              <stop offset="50%" stopColor="#888888" />
              <stop offset="100%" stopColor="#555555" />
            </linearGradient>
          </defs>

          <g>
            <path d="M100 100 H200 V210 H326" className="cb-trace-bg" />
            <path d="M100 100 H200 V210 H326" className="cb-trace-flow cb-purple" />

            <path d="M80 180 H180 V230 H326" className="cb-trace-bg" />
            <path d="M80 180 H180 V230 H326" className="cb-trace-flow cb-blue" />

            <path d="M60 260 H150 V250 H326" className="cb-trace-bg" />
            <path d="M60 260 H150 V250 H326" className="cb-trace-flow cb-yellow" />

            <path d="M100 350 H200 V270 H326" className="cb-trace-bg" />
            <path d="M100 350 H200 V270 H326" className="cb-trace-flow cb-green" />

            <path d="M700 90 H560 V210 H474" className="cb-trace-bg" />
            <path d="M700 90 H560 V210 H474" className="cb-trace-flow cb-blue" />

            <path d="M740 160 H580 V230 H474" className="cb-trace-bg" />
            <path d="M740 160 H580 V230 H474" className="cb-trace-flow cb-green" />

            <path d="M720 250 H590 V250 H474" className="cb-trace-bg" />
            <path d="M720 250 H590 V250 H474" className="cb-trace-flow cb-red" />

            <path d="M680 340 H570 V270 H474" className="cb-trace-bg" />
            <path d="M680 340 H570 V270 H474" className="cb-trace-flow cb-yellow" />
          </g>

          <rect
            x="330"
            y="190"
            width="140"
            height="100"
            rx="20"
            ry="20"
            fill="url(#cbChipGradient)"
            stroke="#222"
            strokeWidth="3"
            className="cb-chip-body"
          />

          <g>
            <rect x="322" y="205" width="8" height="10" fill="url(#cbPinGradient)" rx="2" className="cb-chip-pin" />
            <rect x="322" y="225" width="8" height="10" fill="url(#cbPinGradient)" rx="2" className="cb-chip-pin" />
            <rect x="322" y="245" width="8" height="10" fill="url(#cbPinGradient)" rx="2" className="cb-chip-pin" />
            <rect x="322" y="265" width="8" height="10" fill="url(#cbPinGradient)" rx="2" className="cb-chip-pin" />
          </g>

          <g>
            <rect x="470" y="205" width="8" height="10" fill="url(#cbPinGradient)" rx="2" className="cb-chip-pin" />
            <rect x="470" y="225" width="8" height="10" fill="url(#cbPinGradient)" rx="2" className="cb-chip-pin" />
            <rect x="470" y="245" width="8" height="10" fill="url(#cbPinGradient)" rx="2" className="cb-chip-pin" />
            <rect x="470" y="265" width="8" height="10" fill="url(#cbPinGradient)" rx="2" className="cb-chip-pin" />
          </g>

          <text
            x="400"
            y="240"
            fontFamily="Arial, sans-serif"
            fontSize="22"
            fill="url(#cbTextGradient)"
            textAnchor="middle"
            dominantBaseline="middle"
            className="cb-chip-text"
          >
            {label}
          </text>

          <circle cx="100" cy="100" r="5" fill="black" />
          <circle cx="80" cy="180" r="5" fill="black" />
          <circle cx="60" cy="260" r="5" fill="black" />
          <circle cx="100" cy="350" r="5" fill="black" />

          <circle cx="700" cy="90" r="5" fill="black" />
          <circle cx="740" cy="160" r="5" fill="black" />
          <circle cx="720" cy="250" r="5" fill="black" />
          <circle cx="680" cy="340" r="5" fill="black" />
        </svg>
      </div>
    </div>
  );
}
