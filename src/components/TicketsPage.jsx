import React, { useEffect, useState, useCallback } from 'react';
import { Ticket, Plus, RefreshCw, Copy, Check, ArrowRight, Search, KeyRound } from 'lucide-react';
import { api } from '../api.js';
import { PublicHeader } from './PublicHeader.jsx';
import { TicketModal } from './TicketModal.jsx';

function safeGet(key) {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function safeSet(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch {
    // ignore storage errors on restricted mobile browsers
  }
}

export function TicketsPage({ onNavigate, isAuthenticated, userEmail = '' }) {
  const [email, setEmail] = useState(
    () => userEmail || safeGet('owlcast_ticket_email')
  );
  const [inputEmail, setInputEmail] = useState(
    () => userEmail || safeGet('owlcast_ticket_email')
  );
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [revealedCreds, setRevealedCreds] = useState({});
  const [revealingId, setRevealingId] = useState('');

  const fetchTickets = useCallback(async (targetEmail) => {
    const clean = (targetEmail || '').trim().toLowerCase();
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.listTicketsByEmail(clean);
      setTickets(res.tickets || []);
      safeSet('owlcast_ticket_email', clean);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  async function handleRevealCreds(ticket) {
    if (revealingId) return;
    setRevealingId(ticket.id);
    setError('');
    try {
      const res = await api.lookupTicket(ticket.id, ticket.email);
      if (res?.ticket) {
        setRevealedCreds((prev) => ({ ...prev, [ticket.id]: res.ticket }));
      }
    } catch (err) {
      setError(err.message || 'Unable to reveal credentials.');
    } finally {
      setRevealingId('');
    }
  }

  useEffect(() => {
    if (email) {
      fetchTickets(email);
      const poll = setInterval(() => fetchTickets(email), 6000);
      return () => clearInterval(poll);
    }
  }, [email, fetchTickets]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    const clean = inputEmail.trim().toLowerCase();
    if (!clean) return;
    setEmail(clean);
  }

  function copyCreds(t) {
    const text = `Owlcast Login\nEmail: ${t.email}\nPassword: ${t.grantedPassword}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedId(t.id);
    setTimeout(() => setCopiedId(''), 2000);
  }

  return (
    <div className="app-shell">
      <PublicHeader page="tickets" onNavigate={onNavigate} isAuthenticated={isAuthenticated} />

      <main className="main-container" style={{ maxWidth: 880 }}>
        <section className="card card-highlight anim-fade-up">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
            <div>
              <div className="pill-tag" style={{ marginBottom: 8 }}>
                <Ticket size={12} />
                My Tickets
              </div>
              <h1 className="card-title" style={{ fontSize: 24, marginBottom: 4 }}>
                Access &amp; Support Tickets
              </h1>
              <p className="card-subtitle">
                View all your tickets, admin replies, and approved login credentials in one place.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowNewModal(true)}
            >
              <Plus size={15} />
              New Ticket
            </button>
          </div>
        </section>

        <section className="card anim-fade-up">
          <form
            onSubmit={handleSearchSubmit}
            style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}
          >
            <div style={{ position: 'relative', flex: '1 1 260px' }}>
              <Search
                size={14}
                color="#71717a"
                style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                type="email"
                className="input"
                placeholder="Enter your email to load all your tickets…"
                value={inputEmail}
                onChange={(e) => setInputEmail(e.target.value)}
                style={{ paddingLeft: 32 }}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Loading…' : 'Load My Tickets'}
            </button>
            {email && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => fetchTickets(email)}
                title="Refresh"
              >
                <RefreshCw size={14} />
              </button>
            )}
          </form>

          {error && <div className="error-banner">{error}</div>}

          {!email ? (
            <div className="empty-box">
              Enter your email above or click <strong>New Ticket</strong> to submit an access or
              support request.
            </div>
          ) : tickets.length === 0 ? (
            <div className="empty-box">
              No tickets found for <span className="mono">{email}</span>.
            </div>
          ) : (
            <div className="campaign-list">
              {tickets.map((t) => (
                <div key={t.id} className="campaign-item">
                  <div className="campaign-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="stat-chip mono" style={{ fontSize: 11.5 }}>
                        {t.id}
                      </span>
                      <span className="pill-tag" style={{ marginBottom: 0 }}>
                        {t.category === 'support' ? 'Support' : 'Ask Access'}
                      </span>
                      <span
                        className={`status-dot ${
                          t.status === 'approved'
                            ? 'status-active'
                            : t.status === 'open' || t.status === 'replied'
                              ? 'status-paused'
                              : 'status-idle'
                        }`}
                      >
                        {t.status.toUpperCase()}
                      </span>
                      <strong style={{ fontSize: 15 }}>{t.subject}</strong>
                    </div>
                    <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {new Date(t.createdAt).toLocaleString()}
                    </span>
                  </div>

                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 8,
                      background: '#0e0e13',
                      border: '1px solid #202029',
                      fontSize: 13,
                      color: 'var(--text-secondary)',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                    }}
                  >
                    {t.message}
                  </div>

                  {t.status === 'approved' && (
                    revealedCreds[t.id]?.grantedPassword ? (
                      <div
                        style={{
                          padding: '14px 16px',
                          borderRadius: 10,
                          background: 'rgba(34, 197, 94, 0.09)',
                          border: '1px solid rgba(34, 197, 94, 0.35)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ fontSize: 13 }}>
                          <div style={{ fontWeight: 700, color: '#4ade80', marginBottom: 4 }}>
                            Access Approved — Your Login Credentials
                          </div>
                          <div className="mono">Email: {t.email}</div>
                          <div className="mono">Password: {revealedCreds[t.id].grantedPassword}</div>
                        </div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => copyCreds(revealedCreds[t.id])}
                          >
                            {copiedId === t.id ? <Check size={13} color="#4ade80" /> : <Copy size={13} />}
                            {copiedId === t.id ? 'Copied' : 'Copy'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => onNavigate('login')}
                          >
                            Go to Login
                            <ArrowRight size={13} />
                          </button>
                        </div>
                      </div>
                    ) : t.adminReply?.includes('[Lookup with Ticket ID to reveal]') ? (
                      <div
                        style={{
                          padding: '12px 14px',
                          borderRadius: 10,
                          background: 'rgba(34, 197, 94, 0.08)',
                          border: '1px solid rgba(34, 197, 94, 0.3)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          flexWrap: 'wrap',
                        }}
                      >
                        <span style={{ fontSize: 13, color: '#86efac', fontWeight: 600 }}>
                          Access approved! Reveal your generated login password or go to Login.
                        </span>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={revealingId === t.id}
                          onClick={() => handleRevealCreds(t)}
                        >
                          <KeyRound size={13} />
                          {revealingId === t.id ? 'Revealing…' : 'Reveal Credentials'}
                        </button>
                      </div>
                    ) : null
                  )}

                  {t.adminReply ? (
                    <div
                      style={{
                        padding: '10px 12px',
                        borderRadius: 8,
                        background: 'rgba(59, 130, 246, 0.08)',
                        border: '1px solid rgba(59, 130, 246, 0.25)',
                        fontSize: 13,
                        color: '#bfdbfe',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                      }}
                    >
                      <strong>Admin Reply:</strong>
                      <div style={{ marginTop: 4 }}>{t.adminReply}</div>
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Waiting for admin review…
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="footer">© {new Date().getFullYear()} Owlcast. All rights reserved.</footer>

      {showNewModal && (
        <TicketModal
          defaultEmail={email}
          onClose={() => {
            setShowNewModal(false);
            const saved = safeGet('owlcast_ticket_email');
            if (saved) {
              setInputEmail(saved);
              setEmail(saved);
              fetchTickets(saved);
            }
          }}
        />
      )}
    </div>
  );
}
