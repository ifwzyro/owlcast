import React, { useEffect, useState, useCallback } from 'react';
import {
  UserPlus,
  Copy,
  Check,
  RefreshCw,
  Ban,
  ShieldCheck,
  Trash2,
  Lock,
  Clock,
  Users,
  Infinity as InfinityIcon,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { api } from '../api.js';

function formatExpiry(expiresAt) {
  if (!expiresAt) return 'Lifetime';
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const totalHours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `Expires in ${days}d ${hours}h`;
  const mins = Math.max(1, Math.floor(diffMs / 60_000));
  return hours > 0 ? `Expires in ${hours}h` : `Expires in ${mins}m`;
}

export function AdminPanel() {
  const [users, setUsers] = useState([]);
  const [adminIp, setAdminIp] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [boundIp, setBoundIp] = useState('');
  const [durationPreset, setDurationPreset] = useState('7');
  const [customDays, setCustomDays] = useState('14');
  const [dailyLimit, setDailyLimit] = useState('0');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // all | active | revoked | expired
  const [editingLimitId, setEditingLimitId] = useState(null);
  const [editingLimitVal, setEditingLimitVal] = useState('0');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [issuedCreds, setIssuedCreds] = useState(null);
  const [copied, setCopied] = useState(false);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3000);
  }, []);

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
    const durationDays =
      durationPreset === 'custom' ? Math.max(1, Number(customDays) || 1) : Number(durationPreset) || 0;
    const limitNum = Math.max(0, Number(dailyLimit) || 0);
    try {
      const res = await api.adminInviteUser({
        email,
        name,
        boundIp,
        durationDays,
        dailyLimit: limitNum,
      });
      setIssuedCreds({
        email: res.user.email,
        password: res.generatedPassword,
        boundIp: res.user.boundIp || 'Any IP (session IP-bound)',
        expires: res.user.expiresAt
          ? `${durationDays} day(s) (${new Date(res.user.expiresAt).toLocaleString()})`
          : 'Lifetime (Never expires)',
        limit: limitNum > 0 ? `${limitNum} / day` : 'Unlimited (∞)',
      });
      setEmail('');
      setName('');
      setBoundIp('');
      setDailyLimit('0');
      loadUsers();
      showToast(`Invited ${res.user.email}`);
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
        expires: res.user.expiresAt
          ? new Date(res.user.expiresAt).toLocaleString()
          : 'Lifetime (Never expires)',
        limit: res.user.dailyLimit > 0 ? `${res.user.dailyLimit} / day` : 'Unlimited (∞)',
      });
      loadUsers();
      showToast(`Generated new password for ${u.email}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSetDuration(u, days) {
    setError('');
    try {
      await api.adminUpdateUser(u.id, { action: 'set_duration', durationDays: days });
      loadUsers();
      showToast(days === 0 ? `${u.email} set to Lifetime` : `${u.email} extended to ${days}d`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSetDailyLimit(u, limitVal) {
    setError('');
    const clean = Math.max(0, Number(limitVal) || 0);
    try {
      await api.adminUpdateUser(u.id, { action: 'set_daily_limit', dailyLimit: clean });
      setEditingLimitId(null);
      loadUsers();
      showToast(clean === 0 ? `${u.email} limit set to Unlimited` : `${u.email} limit set to ${clean}/day`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleRevoke(u) {
    setError('');
    try {
      await api.adminUpdateUser(u.id, { action: 'toggle_revoke' });
      loadUsers();
      showToast(u.revoked ? `Restored ${u.email}` : `Revoked ${u.email}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(u) {
    setError('');
    try {
      await api.adminDeleteUser(u.id);
      loadUsers();
      showToast(`Removed ${u.email}`);
    } catch (err) {
      setError(err.message);
    }
  }

  function copyCreds() {
    if (!issuedCreds) return;
    const text = `Owlcast Invite\nEmail: ${issuedCreds.email}\nPassword: ${issuedCreds.password}\nIP Lock: ${issuedCreds.boundIp}\nDuration: ${issuedCreds.expires}\nDaily Limit: ${issuedCreds.limit}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const invitedUsers = users.filter((u) => u.role !== 'admin');
  const activeUsersCount = invitedUsers.filter(
    (u) => !u.revoked && formatExpiry(u.expiresAt) !== 'Expired'
  ).length;
  const unlimitedCount = invitedUsers.filter((u) => !u.dailyLimit || u.dailyLimit <= 0).length;

  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (q && !u.email.toLowerCase().includes(q) && !u.name.toLowerCase().includes(q)) {
      return false;
    }
    const exp = formatExpiry(u.expiresAt);
    if (filter === 'active') return !u.revoked && exp !== 'Expired';
    if (filter === 'revoked') return u.revoked;
    if (filter === 'expired') return exp === 'Expired';
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {toast && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 9,
            background: 'rgba(59, 130, 246, 0.14)',
            border: '1px solid rgba(59, 130, 246, 0.35)',
            color: '#93c5fd',
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          {toast}
        </div>
      )}

      {/* Admin Header + KPIs */}
      <section className="card card-highlight anim-fade-up">
        <div className="pill-tag">
          <Lock size={12} />
          Email &amp; IP Bound Admin Console
        </div>
        <h2 className="card-title" style={{ fontSize: 22 }}>
          Admin Invite Vault
        </h2>
        <p className="card-subtitle">
          Locked to <span className="mono">altzyroop@gmail.com</span> · Verified IP:{' '}
          <span className="mono" style={{ color: '#93c5fd' }}>
            {adminIp || '—'}
          </span>
        </p>
      </section>

      <section
        className="anim-fade-up"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 14,
        }}
      >
        <div className="card" style={{ padding: '16px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
              Invited Users
            </span>
            <Users size={15} color="#818cf8" />
          </div>
          <div style={{ fontSize: 26, fontWeight: 700 }}>{invitedUsers.length}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
            {activeUsersCount} currently active
          </div>
        </div>

        <div className="card" style={{ padding: '16px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
              Unlimited Plans
            </span>
            <InfinityIcon size={15} color="#4ade80" />
          </div>
          <div style={{ fontSize: 26, fontWeight: 700 }}>{unlimitedCount}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
            {invitedUsers.length - unlimitedCount} with daily cap
          </div>
        </div>

        <div className="card" style={{ padding: '16px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
              Vault Protection
            </span>
            <ShieldCheck size={15} color="#60a5fa" />
          </div>
          <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>Invite-Only</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            Auto-expiry &amp; IP lock enabled
          </div>
        </div>
      </section>

      {/* Invite Form */}
      <section className="card anim-fade-up">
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
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Duration: {issuedCreds.expires} · Limit: {issuedCreds.limit}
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

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Invite Duration (Auto-Revoke)</label>
              <select
                className="select"
                value={durationPreset}
                onChange={(e) => setDurationPreset(e.target.value)}
              >
                <option value="1">1 Day</option>
                <option value="7">7 Days</option>
                <option value="30">30 Days</option>
                <option value="0">Lifetime (Never expires)</option>
                <option value="custom">Custom Days…</option>
              </select>
            </div>

            {durationPreset === 'custom' ? (
              <div className="form-group">
                <label className="form-label">Custom Days</label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  className="input"
                  value={customDays}
                  onChange={(e) => setCustomDays(e.target.value)}
                  required
                />
              </div>
            ) : (
              <div className="form-group">
                <label className="form-label">Daily Message Limit (0 = Unlimited)</label>
                <input
                  type="number"
                  min={0}
                  className="input"
                  placeholder="0 for Unlimited"
                  value={dailyLimit}
                  onChange={(e) => setDailyLimit(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="form-row">
            {durationPreset === 'custom' && (
              <div className="form-group">
                <label className="form-label">Daily Message Limit (0 = Unlimited)</label>
                <input
                  type="number"
                  min={0}
                  className="input"
                  placeholder="0 for Unlimited"
                  value={dailyLimit}
                  onChange={(e) => setDailyLimit(e.target.value)}
                />
              </div>
            )}
            <div className="form-group">
              <label className="form-label">Bind to IP Address (optional)</label>
              <input
                type="text"
                className="input mono"
                placeholder="Leave blank for any IP"
                value={boundIp}
                onChange={(e) => setBoundIp(e.target.value)}
              />
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            <UserPlus size={15} />
            {loading ? 'Generating…' : 'Invite & Generate Random Password'}
          </button>
        </form>
      </section>

      {/* Authorized Users List with Search & Filters */}
      <section className="card anim-fade-up">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <div>
            <h3 className="card-title">Authorized Users ({filteredUsers.length})</h3>
            <p className="card-subtitle">Manage invite durations, daily limits, and access.</p>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <Search
                size={14}
                color="#71717a"
                style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                type="text"
                className="input"
                placeholder="Search email or name…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingLeft: 30, paddingTop: 7, paddingBottom: 7, width: 200 }}
              />
            </div>

            <div className="segmented" style={{ width: 'auto' }}>
              {['all', 'active', 'revoked', 'expired'].map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`segmented-btn ${filter === f ? 'active' : ''}`}
                  style={{ padding: '5px 10px', fontSize: 12 }}
                  onClick={() => setFilter(f)}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="campaign-list">
          {filteredUsers.length === 0 ? (
            <div className="empty-box">No matching users found.</div>
          ) : (
            filteredUsers.map((u) => {
              const isAdmin = u.role === 'admin';
              const expiryText = formatExpiry(u.expiresAt);
              const isExpired = expiryText === 'Expired';
              const isEditingLimit = editingLimitId === u.id;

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
                      {!isAdmin && (
                        <span
                          className={`stat-chip mono ${isExpired ? 'status-error' : ''}`}
                          style={{ fontSize: 11.5 }}
                        >
                          <Clock size={12} />
                          {expiryText}
                        </span>
                      )}
                      <span className="stat-chip mono" style={{ fontSize: 11.5 }}>
                        Limit: {u.dailyLimit > 0 ? `${u.dailyLimit}/d` : '∞'}
                      </span>
                      {u.boundIp && (
                        <span className="stat-chip mono" style={{ fontSize: 11.5 }}>
                          IP: {u.boundIp}
                        </span>
                      )}
                    </div>

                    {!isAdmin && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleSetDuration(u, 7)}
                          title="Set expiry to 7 days"
                        >
                          7d
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleSetDuration(u, 30)}
                          title="Set expiry to 30 days"
                        >
                          30d
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleSetDuration(u, 0)}
                          title="Set Lifetime"
                        >
                          ∞
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            if (isEditingLimit) {
                              setEditingLimitId(null);
                            } else {
                              setEditingLimitId(u.id);
                              setEditingLimitVal(String(u.dailyLimit || 0));
                            }
                          }}
                          title="Set custom daily limit"
                        >
                          <SlidersHorizontal size={12} />
                          Limit
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleResetPassword(u)}
                          title="Generate new random password"
                        >
                          <RefreshCw size={13} />
                          Reset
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

                  {isEditingLimit && !isAdmin && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                        paddingTop: 8,
                        borderTop: '1px solid var(--border-subtle)',
                      }}
                    >
                      <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        Daily limit (0 = Unlimited):
                      </span>
                      <input
                        type="number"
                        min={0}
                        className="input"
                        style={{ width: 110, padding: '6px 10px' }}
                        value={editingLimitVal}
                        onChange={(e) => setEditingLimitVal(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleSetDailyLimit(u, editingLimitVal)}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleSetDailyLimit(u, 0)}
                      >
                        Unlimited (∞)
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setEditingLimitId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
