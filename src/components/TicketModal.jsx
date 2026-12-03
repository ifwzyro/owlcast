import React, { useState } from 'react';
import { X, Send, Search, Copy, Check, Ticket } from 'lucide-react';
import { api } from '../api.js';

export function TicketModal({
  defaultEmail = '',
  defaultCategory = 'access',
  defaultSubject = '',
  onCreated,
  onClose,
}) {
  const [tab, setTab] = useState('new'); // 'new' | 'status'
  const [category, setCategory] = useState(defaultCategory);
  const [email, setEmail] = useState(defaultEmail);
  const [subject, setSubject] = useState(
    defaultSubject || (defaultCategory === 'access' ? 'Requesting Owlcast Access' : '')
  );
  const [message, setMessage] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdTicket, setCreatedTicket] = useState(null);
  const [copied, setCopied] = useState(false);

  // Lookup state
  const [lookupId, setLookupId] = useState('');
  const [lookupEmail, setLookupEmail] = useState(defaultEmail);
  const [foundTicket, setFoundTicket] = useState(null);

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    if (!agreed) {
      setError('Please confirm the required notice line first.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.createTicket({ email, subject, category, message });
      try {
        localStorage.setItem('owlcast_ticket_email', res.ticket.email);
      } catch {
        // ignore storage errors
      }
      setCreatedTicket(res.ticket);
      setLookupId(res.ticket.id);
      setLookupEmail(res.ticket.email);
      onCreated?.(res.ticket);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleLookup(e) {
    e.preventDefault();
    setError('');
    setFoundTicket(null);
    setLoading(true);
    try {
      const res = await api.lookupTicket(lookupId, lookupEmail);
      setFoundTicket(res.ticket);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function copyTicketId() {
    if (!createdTicket) return;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(createdTicket.id).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel anim-fade-up" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="pill-tag" style={{ marginBottom: 6 }}>
              <Ticket size={12} />
              Access &amp; Support Desk
            </div>
            <h2 className="modal-title">Ask Access / Support Ticket</h2>
            <p className="modal-desc">
              Submit a ticket for invite access or help—no Discord DM spam needed.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="segmented" style={{ marginBottom: 16 }}>
          <button
            type="button"
            className={`segmented-btn ${tab === 'new' ? 'active' : ''}`}
            onClick={() => {
              setTab('new');
              setError('');
            }}
          >
            Create Ticket
          </button>
          <button
            type="button"
            className={`segmented-btn ${tab === 'status' ? 'active' : ''}`}
            onClick={() => {
              setTab('status');
              setError('');
            }}
          >
            Check Ticket Status
          </button>
        </div>

        {error && <div className="error-banner">{error}</div>}

        {tab === 'new' ? (
          createdTicket ? (
            <div
              style={{
                padding: '18px 16px',
                borderRadius: 10,
                background: 'rgba(34, 197, 94, 0.08)',
                border: '1px solid rgba(34, 197, 94, 0.3)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ fontWeight: 700, color: '#4ade80', fontSize: 15 }}>
                Ticket Submitted!
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Save your Ticket ID to check for replies or approval status anytime:
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: '#0e0e13',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid #24242d',
                }}
              >
                <span className="mono" style={{ fontWeight: 700, color: '#93c5fd', fontSize: 15 }}>
                  {createdTicket.id}
                </span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={copyTicketId}>
                  {copied ? <Check size={13} color="#4ade80" /> : <Copy size={13} />}
                  {copied ? 'Copied' : 'Copy ID'}
                </button>
              </div>
              <div className="modal-footer" style={{ marginTop: 8 }}>
                <a
                  href="/tickets"
                  className="btn btn-secondary btn-sm"
                  style={{ textDecoration: 'none' }}
                >
                  Open /tickets Page
                </a>
                <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleCreate}>
              {/* Required first notice line */}
              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 9,
                  background: '#0d0d12',
                  border: '1px solid #262632',
                  marginBottom: 14,
                  cursor: 'pointer',
                  fontSize: 12.5,
                  color: 'var(--text-secondary)',
                  lineHeight: 1.5,
                }}
              >
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  style={{ marginTop: 3 }}
                  required
                />
                <span>
                  <strong>Required:</strong> I understand Owlcast is invite-only and I will
                  provide a valid email and clear reason for access or support.
                </span>
              </label>

              <div className="form-group">
                <label className="form-label">Request Type</label>
                <div className="segmented">
                  <button
                    type="button"
                    className={`segmented-btn ${category === 'access' ? 'active' : ''}`}
                    onClick={() => {
                      setCategory('access');
                      if (!subject || subject.startsWith('Support:')) {
                        setSubject('Requesting Owlcast Access');
                      }
                    }}
                  >
                    Ask Access
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${category === 'support' ? 'active' : ''}`}
                    onClick={() => {
                      setCategory('support');
                      if (subject === 'Requesting Owlcast Access') {
                        setSubject('Support: ');
                      }
                    }}
                  >
                    Support
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Your Email</label>
                <input
                  type="email"
                  className="input"
                  placeholder="you@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Subject</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. Requesting access for my server"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Message</label>
                <textarea
                  className="textarea"
                  placeholder="Tell us how you plan to use Owlcast or describe your issue..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                />
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={onClose}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  <Send size={14} />
                  {loading ? 'Submitting…' : 'Submit Ticket'}
                </button>
              </div>
            </form>
          )
        ) : (
          <form onSubmit={handleLookup}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Ticket ID</label>
                <input
                  type="text"
                  className="input mono"
                  placeholder="TCK-XXXXXX"
                  value={lookupId}
                  onChange={(e) => setLookupId(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Email</label>
                <input
                  type="email"
                  className="input"
                  placeholder="you@gmail.com"
                  value={lookupEmail}
                  onChange={(e) => setLookupEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', marginBottom: 14 }}
              disabled={loading}
            >
              <Search size={14} />
              {loading ? 'Checking…' : 'Check Ticket'}
            </button>

            {foundTicket && (
              <div
                style={{
                  padding: '14px',
                  borderRadius: 10,
                  background: '#0e0e13',
                  border: '1px solid #262632',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  fontSize: 13,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{foundTicket.subject}</strong>
                  <span
                    className={`status-dot ${
                      foundTicket.status === 'approved'
                        ? 'status-active'
                        : foundTicket.status === 'replied'
                          ? 'status-paused'
                          : 'status-idle'
                    }`}
                  >
                    {foundTicket.status.toUpperCase()}
                  </span>
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>{foundTicket.message}</div>
                {foundTicket.adminReply ? (
                  <div
                    style={{
                      marginTop: 4,
                      padding: '10px 12px',
                      borderRadius: 8,
                      background: 'rgba(59, 130, 246, 0.1)',
                      border: '1px solid rgba(59, 130, 246, 0.25)',
                      color: '#bfdbfe',
                    }}
                  >
                    <strong>Admin Reply:</strong> {foundTicket.adminReply}
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Waiting for admin review…
                  </div>
                )}
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
