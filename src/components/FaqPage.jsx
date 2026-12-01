import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { PublicHeader } from './PublicHeader.jsx';
import { WandIcon } from './WizardIcons.jsx';

const FAQ_ITEMS = [
  {
    q: 'How do I get access to Owlcast?',
    a: 'Owlcast is invite-only. Once you receive your invite email and generated password, go to the Sign In page to access your dashboard.',
  },
  {
    q: 'Is Owlcast safe for my Discord account?',
    a: 'Yes. Owlcast adds natural random timing around your delay, simulates a short typing indicator before posting, automatically waits out channel slowmodes and cooldowns, and pauses immediately if Discord ever asks for verification.',
  },
  {
    q: 'Do my campaigns keep running if I close my browser?',
    a: 'Yes. Once you start a campaign, it runs continuously on the server 24/7 even if you close the tab or turn off your PC, until you click Pause or Delete.',
  },
  {
    q: 'How do I find my Discord token and target Channel IDs?',
    a: 'Open the Docs page or click Tutorial on your dashboard for a quick step-by-step guide. In short: copy your authorization token from browser DevTools (Network tab) and enable Developer Mode in Discord to right-click any channel and Copy Channel ID.',
  },
  {
    q: 'Can I rotate different messages and send to multiple channels?',
    a: 'Yes. You can add up to 10 message variations in Rotation (random order) or Sequence (in order) mode, and paste multiple Channel IDs (one per line) in a single campaign.',
  },
  {
    q: 'What is the difference between Unlimited and a daily message limit?',
    a: 'Accounts with Unlimited access (∞) have no daily sending cap. If your invite has a custom daily limit (for example 500 messages/day), your dashboard shows exactly how many messages you have left today and resets automatically at midnight.',
  },
  {
    q: 'What happens when my invite duration expires?',
    a: 'When a time-limited invite expires, your running campaigns are automatically paused so nothing unexpected happens. Reach out to renew or extend your invite anytime.',
  },
];

export function FaqPage({ onNavigate, isAuthenticated }) {
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <div className="app-shell">
      <PublicHeader page="faq" onNavigate={onNavigate} isAuthenticated={isAuthenticated} />

      <main className="main-container" style={{ maxWidth: 820 }}>
        <section className="card card-highlight">
          <div className="pill-tag">
            <WandIcon size={13} />
            Help Center
          </div>
          <h1 className="card-title" style={{ fontSize: 24, marginBottom: 6 }}>
            Frequently Asked Questions
          </h1>
          <p className="card-subtitle">
            Quick answers about getting started, account safety, campaigns, and daily limits.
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
