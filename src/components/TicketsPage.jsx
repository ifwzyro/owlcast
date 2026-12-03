import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Ticket,
  Plus,
  RefreshCw,
  ArrowRight,
  Send,
  CheckCircle2,
  Lock,
  MessageSquare,
  LogIn,
} from 'lucide-react';
import { api } from '../api.js';
import { PublicHeader } from './PublicHeader.jsx';
import { TicketModal } from './TicketModal.jsx';

export function TicketsPage({ onNavigate, isAuthenticated, user = null, userEmail = '' }) {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showNewModal, setShowNewModal] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [sendingId, setSendingId] = useState('');

  const fetchMyTickets = useCallback(async (silent = false) => {
    if (!isAuthenticated) return;
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await api.getMyTickets();
      setTickets(res.tickets || []);
    } catch (err) {
      setError(err.message || 'Unable to load your tickets.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchMyTickets(false);
    const poll = setInterval(() => fetchMyTickets(true), 5000);
    return () => clearInterval(poll);
  }, [isAuthenticated, fetchMyTickets]);

  async function handleClientReply(ticket) {
    const text = (replyDrafts[ticket.id] || '').trim();
    if (!text || sendingId) return;
    setSendingId(ticket.id);
    setError('');
    try {
      const res = await api.replyMyTicket(ticket.id, text);
      if (res?.ticket) {
        setTickets((prev) => prev.map((item) => (item.id === ticket.id ? res.ticket : item)));
      } else {
        await fetchMyTickets(true);
      }
      setReplyDrafts((prev) => ({ ...prev, [ticket.id]: '' }));
    } catch (err) {
      setError(err.message || 'Failed to send reply.');
    } finally {
      setSendingId('');
    }
  }

  const counts = useMemo(() => {
    const map = { all: tickets.length, open: 0, replied: 0, approved: 0, closed: 0 };
    for (const t of tickets) {
      if (t.status === 'open') map.open += 1;
      else if (t.status === 'replied') map.replied += 1;
      else if (t.status === 'approved') map.approved += 1;
      else if (t.status === 'closed') map.closed += 1;
    }
    return map;
  }, [tickets]);

  const visibleTickets = useMemo(() => {
    if (statusFilter === 'all') return tickets;
    return tickets.filter((t) => t.status === statusFilter);
  }, [tickets, statusFilter]);

  return (
    <div className="app-shell">
      <PublicHeader
        page="tickets"
        onNavigate={onNavigate}
        isAuthenticated={isAuthenticated}
        user={user}
      />

      <main className="main-container" style={{ maxWidth: 920 }}>
        <section className="card card-highlight anim-fade-up">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
            <div>
              <div className="pill-tag" style={{ marginBottom: 8 }}>
                <Ticket size={12} color="var(--accent-blue)" />
                My Tickets
              </div>
              <h1 className="card-title" style={{ fontSize: 24, marginBottom: 4 }}>
                Access &amp; Support Tickets
              </h1>
              <p className="card-subtitle">
                Track your access requests, chat directly with support, and view approved plan details.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {isAuthenticated && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={loading}
                  onClick={() => fetchMyTickets(false)}
                  title="Refresh tickets"
                >
                  <RefreshCw size={14} />
                  Refresh
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setShowNewModal(true)}
              >
                <Plus size={15} />
                New Ticket
              </button>
            </div>
          </div>
        </section>

        {!isAuthenticated ? (
          <section className="card anim-fade-up" style={{ textAlign: 'center', padding: '32px 24px' }}>
            <div className="pill-tag" style={{ marginBottom: 10 }}>
              <Lock size={12} color="var(--accent-blue)" />
              Discord Sign-In Required
            </div>
            <h2 className="card-title" style={{ fontSize: 20, marginBottom: 8 }}>
              Sign In to View Your Tickets
            </h2>
            <p className="card-subtitle" style={{ maxWidth: 480, margin: '0 auto 20px' }}>
              Tickets are tied securely to your Discord account so only you can read your conversations and access approvals.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onNavigate('login')}
              >
                <LogIn size={15} />
                Login with Discord
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowNewModal(true)}
              >
                <Plus size={15} />
                Submit New Ticket
              </button>
            </div>
          </section>
        ) : (
          <section className="card anim-fade-up">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
              <div className="segmented" style={{ width: 'auto' }}>
                {[
                  { key: 'all', label: `All (${counts.all})` },
                  { key: 'open', label: `Open (${counts.open})` },
                  { key: 'replied', label: `Replied (${counts.replied})` },
                  { key: 'approved', label: `Approved (${counts.approved})` },
                  { key: 'closed', label: `Closed (${counts.closed})` },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    className={`segmented-btn ${statusFilter === f.key ? 'active' : ''}`}
                    style={{ padding: '6px 11px', fontSize: 12 }}
                    onClick={() => setStatusFilter(f.key)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Signed in as {user?.discordUsername ? `@${user.discordUsername}` : userEmail || user?.email}
              </span>
            </div>

            {error && <div className="error-banner" style={{ marginBottom: 14 }}>{error}</div>}

            {loading && tickets.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="skeleton-line" style={{ width: '100%', height: 96 }} />
                <div className="skeleton-line" style={{ width: '100%', height: 96 }} />
              </div>
            ) : visibleTickets.length === 0 ? (
              <div className="empty-box">
                {tickets.length === 0
                  ? 'You have not submitted any tickets yet. Click New Ticket to request access or contact support.'
                  : `No ${statusFilter} tickets found.`}
              </div>
            ) : (
              <div className="campaign-list" style={{ gap: 16 }}>
                {visibleTickets.map((t) => {
                  const userLabel = user?.discordUsername
                    ? `@${user.discordUsername}`
                    : user?.name || t.email;
                  const thread =
                    Array.isArray(t.messages) && t.messages.length > 0
                      ? t.messages
                      : [
                          {
                            id: `${t.id}-init`,
                            author: userLabel,
                            avatar: user?.avatar || '',
                            role: 'user',
                            content: t.message,
                            timestamp: t.createdAt,
                          },
                          ...(t.adminReply
                            ? [
                                {
                                  id: `${t.id}-reply`,
                                  author: 'Owlcast Admin',
                                  avatar: '',
                                  role: 'admin',
                                  content: t.adminReply,
                                  timestamp: t.updatedAt || t.createdAt,
                                },
                              ]
                            : []),
                        ];
                  const isClosed = t.status === 'closed';
                  const draft = replyDrafts[t.id] || '';
                  const isSending = sendingId === t.id;

                  return (
                    <div
                      key={t.id}
                      style={{
                        borderRadius: 14,
                        background: '#11141c',
                        border: '1px solid #252b39',
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                      }}
                    >
                      {/* Ticket Header */}
                      <div
                        style={{
                          padding: '14px 18px',
                          background: '#171b26',
                          borderBottom: '1px solid #252b39',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 10,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span className="stat-chip mono" style={{ fontSize: 11.5 }}>
                            {t.id}
                          </span>
                          <span className="pill-tag" style={{ marginBottom: 0, fontSize: 11 }}>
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
                          <strong style={{ fontSize: 15, color: 'var(--text-primary)' }}>{t.subject}</strong>
                        </div>
                        <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {new Date(t.createdAt).toLocaleString()}
                        </span>
                      </div>

                      {/* Approved Access Banner */}
                      {t.status === 'approved' && (
                        <div
                          style={{
                            margin: '14px 18px 0',
                            padding: '14px 16px',
                            borderRadius: 10,
                            background: 'rgba(54, 201, 143, 0.08)',
                            border: '1px solid rgba(54, 201, 143, 0.3)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 12,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ fontSize: 13.5 }}>
                            <div style={{ fontWeight: 700, color: 'var(--accent-green)', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                              <CheckCircle2 size={15} />
                              Access Approved — Ready to Use
                            </div>
                            <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                              Plan:{' '}
                              <strong style={{ color: 'var(--text-primary)' }}>
                                {t.approvedPlan === 'PREMIUM' ? 'Premium' : 'Standard'}
                              </strong>
                              {' · '}Duration:{' '}
                              <strong style={{ color: 'var(--text-primary)' }}>
                                {t.approvedDays > 0 ? `${t.approvedDays} days` : 'Lifetime'}
                              </strong>
                              {' · '}Daily Limit:{' '}
                              <strong style={{ color: 'var(--text-primary)' }}>
                                {t.approvedLimit > 0 ? `${t.approvedLimit}/day` : 'Unlimited'}
                              </strong>
                            </div>
                            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>
                              Your Discord account is unlocked—no password needed. Open your Dashboard directly.
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => onNavigate('dashboard')}
                          >
                            Open Dashboard
                            <ArrowRight size={13} />
                          </button>
                        </div>
                      )}

                      {/* Conversation Thread */}
                      <div
                        style={{
                          padding: '16px 18px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 14,
                          maxHeight: 320,
                          overflowY: 'auto',
                        }}
                      >
                        {thread.map((msg) => {
                          const isAdminMsg = msg.role === 'admin';
                          const avatarSrc = msg.avatar || (!isAdminMsg ? user?.avatar : '');
                          const initials = (msg.author || '?').replace(/^@/, '').slice(0, 2).toUpperCase();
                          return (
                            <div key={msg.id} style={{ display: 'flex', gap: 11, alignItems: 'flex-start' }}>
                              {avatarSrc ? (
                                <img
                                  src={avatarSrc}
                                  alt={msg.author}
                                  style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: '50%',
                                    objectFit: 'cover',
                                    flexShrink: 0,
                                    border: isAdminMsg ? '1.5px solid #5865F2' : '1px solid #2b3140',
                                  }}
                                />
                              ) : (
                                <div
                                  style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: '50%',
                                    background: isAdminMsg ? '#5865F2' : '#252b39',
                                    color: '#ffffff',
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                  }}
                                >
                                  {initials}
                                </div>
                              )}
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                  <span style={{ fontWeight: 600, fontSize: 13.5, color: isAdminMsg ? '#93c5fd' : 'var(--text-primary)' }}>
                                    {msg.author}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: 10,
                                      fontWeight: 700,
                                      padding: '1px 6px',
                                      borderRadius: 4,
                                      background: isAdminMsg ? '#5865F2' : '#252b39',
                                      color: isAdminMsg ? '#ffffff' : '#a0a8b8',
                                    }}
                                  >
                                    {isAdminMsg ? 'ADMIN' : 'YOU'}
                                  </span>
                                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                                    {new Date(msg.timestamp).toLocaleString()}
                                  </span>
                                </div>
                                <div
                                  style={{
                                    marginTop: 4,
                                    fontSize: 13.5,
                                    color: '#dcdfe6',
                                    lineHeight: 1.55,
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-word',
                                  }}
                                >
                                  {msg.content}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Reply Input or Closed Notice */}
                      {isClosed ? (
                        <div
                          style={{
                            padding: '11px 18px',
                            background: '#0d1017',
                            borderTop: '1px solid #202534',
                            fontSize: 12.5,
                            color: 'var(--text-muted)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <Lock size={13} />
                          This ticket is closed and cannot receive new replies. Open a new ticket if you need further help.
                        </div>
                      ) : (
                        <div
                          style={{
                            padding: '12px 16px',
                            background: '#0d1017',
                            borderTop: '1px solid #202534',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <MessageSquare size={15} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                          <input
                            type="text"
                            className="input"
                            placeholder="Write a reply to support…"
                            value={draft}
                            disabled={isSending}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleClientReply(t);
                              }
                            }}
                            style={{ flex: 1, padding: '8px 12px', fontSize: 13.5 }}
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={isSending || !draft.trim()}
                            onClick={() => handleClientReply(t)}
                          >
                            <Send size={13} />
                            {isSending ? 'Sending…' : 'Send'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {showNewModal && (
        <TicketModal
          defaultEmail={user?.email || userEmail}
          onCreated={(newTicket) => {
            if (newTicket) {
              setTickets((prev) => [newTicket, ...prev.filter((x) => x.id !== newTicket.id)]);
            }
            if (isAuthenticated) {
              fetchMyTickets(true);
            }
          }}
          onClose={() => setShowNewModal(false)}
        />
      )}
    </div>
  );
}
