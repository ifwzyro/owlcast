import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { PublicHeader } from './PublicHeader.jsx';

const FAQ_ITEMS = [
  {
    q: 'Is Owlcast safe for my Discord account?',
    a: 'Owlcast uses a Go-based per-account mutex, randomized interval jitter (±20% default), human typing indicators, proactive X-RateLimit-Reset-After pacing, automatic 429 Retry-After backoff, and an auto-pause circuit breaker on 401 or captcha responses.',
  },
  {
    q: 'Why is the backend written in Go instead of JavaScript?',
    a: 'Go gives Owlcast a single compiled binary with strict typing, native AES-256-GCM encryption, goroutine-safe per-account rate gates, and low-overhead HTTP timeouts without Node runtime or prototype-pollution risks.',
  },
  {
    q: 'How does DDoS and bot protection work?',
    a: 'The Go router enforces per-IP token-bucket rate limiting (strict on /api/auth/login and /api/auth/register), strict CSP and framing security headers, request body size caps, and Cloudflare Turnstile CAPTCHA verification when configured.',
  },
  {
    q: 'Can I host Owlcast on Vercel and run campaigns 24/7?',
    a: 'The frontend, authentication, Google OAuth, and Go API routes deploy directly to Vercel via api/index.go and vercel.json. However, Vercel serverless functions are stateless and time-limited per request—so 24/7 continuous background sending requires running owlcast.exe (or go run ./cmd/owlcast) on an always-on machine or VPS.',
  },
  {
    q: 'How are my Discord tokens stored?',
    a: 'Tokens are encrypted with AES-256-GCM using your server secret key before being written to disk, and only a masked preview (first 6 and last 6 characters) is ever returned to the dashboard UI.',
  },
  {
    q: 'How do I get an account or invite users?',
    a: 'Owlcast is strictly invite-only with no public registration. Only the bound admin (altzyroop@gmail.com) can invite users from the Admin Panel, which generates a random 14-character password and supports optional IP locking.',
  },
];

export function FaqPage({ onNavigate, isAuthenticated }) {
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <div className="app-shell">
      <PublicHeader page="faq" onNavigate={onNavigate} isAuthenticated={isAuthenticated} />

      <main className="main-container" style={{ maxWidth: 820 }}>
        <section className="card card-highlight">
          <h1 className="card-title" style={{ fontSize: 24, marginBottom: 6 }}>
            Frequently Asked Questions
          </h1>
          <p className="card-subtitle">
            Answers about account safety, Go architecture, DDoS protection, and hosting.
          </p>
        </section>

        <section className="card">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={idx} className="accordion">
                <button
                  type="button"
                  className="accordion-trigger"
                  onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                >
                  <span>{item.q}</span>
                  {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
                {isOpen && <div className="accordion-body">{item.a}</div>}
              </div>
            );
          })}
        </section>
      </main>

      <footer className="footer">© {new Date().getFullYear()} Owlcast. All rights reserved.</footer>
    </div>
  );
}
