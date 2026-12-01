import React, { useEffect, useState, useCallback } from 'react';
import { UserPlus, Copy, Check, RefreshCw, Ban, ShieldCheck, Trash2, Lock } from 'lucide-react';
import { api } from '../api.js';

export function AdminPanel() {
  const [users, setUsers] = useState([]);
  const [adminIp, setAdminIp] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [boundIp, setBoundIp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [issuedCreds, setIssuedCreds] = useState(null);
  const [copied, setCopied] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      const res = await api.adminListUsers();
      setUsers(res.users || []);
      setAdminIp(res.adminIp || '');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function handleInvite(e) {
    e.preventDefault();
    setError('');
    setIssuedCreds(null);
    setLoading(true);
    try {
      const res = await api.adminInviteUser({ email, name, boundIp });
      setIssuedCreds({
        email: res.user.email,
        password: res.generatedPassword,
        boundIp: res.user.boundIp || 'Any IP (session IP-bound)',
      });
      setEmail('');
      setName('');
      setBoundIp('');
      loadUsers();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(u) {
    setError('');
    try {
      const res = await api.adminUpdateUser(u.id, { action: 'reset_password' });
      setIssuedCreds({
        email: res.user.email,
        password: res.generatedPassword,
        boundIp: res.user.boundIp || 'Any IP (session IP-bound)',
      });
      loadUsers();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleRevoke(u) {
    setError('');
    try {
      await api.adminUpdateUser(u.id, { action: 'toggle_revoke' });
      loadUsers();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(u) {
    setError('');
    try {
      await api.adminDeleteUser(u.id);
      loadUsers();
    } catch (err) {
      setError(err.message);
    }
  }

  function copyCreds() {
    if (!issuedCreds) return;
    const text = `Owlcast Invite\nEmail: ${issuedCreds.email}\nPassword: ${issuedCreds.password}\nIP Lock: ${issuedCreds.boundIp}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <section className="card card-highlight">
        <div className="pill-tag">
          <Lock size={12} />
          Email &amp; IP Bound Admin Console
        </div>
        <h2 className="card-title">Admin Invite Vault</h2>
        <p className="card-subtitle">
          Locked to <span className="mono">altzyroop@gmail.com</span> · Current verified IP:{' '}
          <span className="mono" style={{ color: '#93c5fd' }}>{adminIp || '—'}</span>
        </p>
      </section>

      <section className="card">
        <h3 className="card-title" style={{ marginBottom: 14 }}>
          Invite User (Generates Random Password)
        </h3>

        {error && <div className="error-banner">{error}</div>}

        {issuedCreds && (
          <div
            style={{
              padding: '14px 16px',
              borderRadius: 10,
              background: 'rgba(34, 197, 94, 0.08)',
              border: '1px solid rgba(34, 197, 94, 0.3)',
              marginBottom: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ fontSize: 13 }}>
              <div style={{ fontWeight: 700, color: '#4ade80', marginBottom: 4 }}>
                Credentials Generated (shown once)
              </div>
              <div className="mono">Email: {issuedCreds.email}</div>
              <div className="mono">Password: {issuedCreds.password}</div>
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                IP Lock: {issuedCreds.boundIp}
              </div>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={copyCreds}>
              {copied ? <Check size={14} color="#4ade80" /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy Invite'}
            </button>
          </div>
        )}

        <form onSubmit={handleInvite}>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">User Email</label>
              <input
                type="email"
                className="input"
                placeholder="friend@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Display Name (optional)</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. Member"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Bind to IP Address (optional)</label>
            <input
              type="text"
              className="input mono"
              placeholder="Leave blank to allow any IP (sessions are still IP-bound)"
              value={boundIp}
              onChange={(e) => setBoundIp(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            <UserPlus size={15} />
            {loading ? 'Generating…' : 'Invite & Generate Random Password'}
          </button>
        </form>
      </section>

      <section className="card">
        <h3 className="card-title" style={{ marginBottom: 14 }}>
          Authorized Users ({users.length})
        </h3>
        <div className="campaign-list">
          {users.map((u) => {
            const isAdmin = u.role === 'admin';
            return (
              <div key={u.id} className="campaign-item">
                <div className="campaign-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <img src={u.avatar} alt={u.name} className="user-avatar" />
                    <strong>{u.name}</strong>
                    <span className="mono" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {u.email}
                    </span>
                    <span className={`status-dot ${isAdmin ? 'status-active' : 'status-idle'}`}>
                      {isAdmin ? 'ADMIN' : 'INVITED'}
                    </span>
                    {u.revoked && <span className="status-dot status-error">Revoked</span>}
                    {u.boundIp && (
                      <span className="stat-chip mono" style={{ fontSize: 11.5 }}>
                        IP: {u.boundIp}
                      </span>
                    )}
                  </div>

                  {!isAdmin && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleResetPassword(u)}
                        title="Generate new random password"
                      >
                        <RefreshCw size={13} />
                        Reset Password
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleToggleRevoke(u)}
                        title={u.revoked ? 'Restore access' : 'Revoke access'}
                      >
                        {u.revoked ? <ShieldCheck size={13} /> : <Ban size={13} />}
                        {u.revoked ? 'Restore' : 'Revoke'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDelete(u)}
                        title="Delete user"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
