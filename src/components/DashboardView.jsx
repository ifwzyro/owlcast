import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Plus,
  Play,
  Pause,
  Trash2,
  LogOut,
  Activity,
  Send,
  Clock,
  Hash,
  Globe,
  ChevronRight,
  Check,
  Sparkles,
  RefreshCw,
  Pencil,
  Zap,
} from 'lucide-react';
import { api, clearStoredAuth, setStoredAuth, getStoredAuth } from '../api.js';
import { LANGUAGES, t } from '../i18n.js';
import { OwlWizardLogo, WandIcon } from './WizardIcons.jsx';
import { AddAccountModal } from './AddAccountModal.jsx';
import { CreateCampaignModal } from './CreateCampaignModal.jsx';

function formatRelativeNext(iso) {
  if (!iso) return '—';
  const diffSec = Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 1000));
  if (diffSec <= 1) return 'Casting…';
  if (diffSec < 60) return `${diffSec}s`;
  const min = Math.floor(diffSec / 60);
  const rem = diffSec % 60;
  return `${min}m ${rem}s`;
}

function NextRunBadge({ iso }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <span style={{ color: '#818cf8', fontWeight: 500 }}>
      Next: {formatRelativeNext(iso)}
    </span>
  );
}

function ResetCountdown({ label }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diff = Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000));
  const h = String(Math.floor(diff / 3600)).padStart(2, '0');
  const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
  const s = String(diff % 60).padStart(2, '0');
  return (
    <span className="plan-badge mono">
      {label} {h}:{m}:{s}
    </span>
  );
}

export function DashboardView({ user, onNavigate, onUserUpdate, onLogout }) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [lang, setLang] = useState(user.language || localStorage.getItem('owlcast_lang') || 'en');
  const [menuOpen, setMenuOpen] = useState(false);
  const [langSubOpen, setLangSubOpen] = useState(false);
  const menuRef = useRef(null);

  const [accounts, setAccounts] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [totalSent, setTotalSent] = useState(0);
  const [dailySent, setDailySent] = useState(0);
  const [logs, setLogs] = useState([]);
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [showCreateCampaign, setShowCreateCampaign] = useState(false);
  const [dismissOnboarding, setDismissOnboarding] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3000);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const res = await api.getDashboard();
      setAccounts(res.accounts || []);
      setCampaigns(res.campaigns || []);
      setTotalSent(res.totalSent || 0);
      setDailySent(res.dailySent || 0);
      setLogs(res.logs || []);
    } catch (err) {
      if (err.message.includes('Unauthorized')) {
        clearStoredAuth();
        onLogout();
      }
    }
  }, [onLogout]);

  useEffect(() => {
    loadAll();
    const poll = setInterval(loadAll, 4000);
    return () => clearInterval(poll);
  }, [loadAll]);

  useEffect(() => {
    function handleOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
        setLangSubOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  async function handleSelectLanguage(code) {
    setLang(code);
    localStorage.setItem('owlcast_lang', code);
    setLangSubOpen(false);
    setMenuOpen(false);
    try {
      const res = await api.updatePreferences({ language: code });
      const { token } = getStoredAuth();
      if (token && res.user) {
        setStoredAuth(token, res.user);
        onUserUpdate(res.user);
      }
    } catch {
      // keep local language selection
    }
  }

  async function handleToggleCampaign(campaign) {
    if (busyId) return;
    const nextStatus = campaign.status === 'running' ? 'paused' : 'running';
    setBusyId(campaign.id);
    setCampaigns((prev) =>
      prev.map((c) => (c.id === campaign.id ? { ...c, status: nextStatus } : c))
    );
    try {
      await api.updateCampaign(campaign.id, { status: nextStatus });
      await loadAll();
      showToast(nextStatus === 'running' ? `Started "${campaign.name}"` : `Paused "${campaign.name}"`);
    } catch (err) {
      await loadAll();
      showToast(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleRunNow(campaign) {
    if (busyId) return;
    setBusyId(campaign.id);
    try {
      await api.runCampaignNow(campaign.id);
      showToast(`Triggered immediate send for "${campaign.name}"`);
      setTimeout(loadAll, 1500);
    } catch (err) {
      showToast(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteCampaign(id) {
    if (busyId) return;
    setBusyId(id);
    setCampaigns((prev) => prev.filter((c) => c.id !== id));
    try {
      await api.deleteCampaign(id);
      await loadAll();
      showToast('Campaign deleted');
    } catch (err) {
      await loadAll();
      showToast(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleVerifyAccount(id) {
    if (busyId) return;
    setBusyId(id);
    try {
      const res = await api.verifyAccount(id);
      await loadAll();
      showToast(res.error ? `Token check: ${res.error}` : 'Discord account verified');
    } catch (err) {
      showToast(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteAccount(id) {
    if (busyId) return;
    setBusyId(id);
    setAccounts((prev) => prev.filter((a) => a.id !== id));
    try {
      await api.deleteAccount(id);
      await loadAll();
      showToast('Discord account removed');
    } catch (err) {
      await loadAll();
      showToast(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleClearLogs() {
    if (busyId) return;
    setBusyId('clear-logs');
    setLogs([]);
    try {
      await api.clearLogs();
      await loadAll();
      showToast('Activity logs cleared');
    } catch (err) {
      await loadAll();
      showToast(err.message);
    } finally {
      setBusyId(null);
    }
  }

  function handleSignOut() {
    clearStoredAuth();
    onLogout();
  }

  const dailyLimit = 500;
  const dailyPct = Math.min(100, Math.round((dailySent / dailyLimit) * 100));
  const setupComplete = accounts.length > 0 && campaigns.length > 0;

  return (
    <div className="app-shell" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <header className="navbar">
        <div className="navbar-inner">
          <div className="nav-left">
            <a
              href="/dashboard"
              className="brand"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('dashboard');
              }}
            >
              <OwlWizardLogo size={30} />
              <span>Owlcast</span>
            </a>

            <nav className="nav-links">
              <button
                type="button"
                className={`nav-pill ${activeTab === 'dashboard' ? 'active' : ''}`}
                onClick={() => setActiveTab('dashboard')}
              >
                {t(lang, 'dashboard')}
              </button>
              <button
                type="button"
                className={`nav-pill ${activeTab === 'logs' ? 'active' : ''}`}
                onClick={() => setActiveTab('logs')}
              >
                {t(lang, 'activityLogs')}
              </button>
              <button
                type="button"
                className={`nav-pill ${activeTab === 'safety' ? 'active' : ''}`}
                onClick={() => setActiveTab('safety')}
              >
                {t(lang, 'accountSafety')}
              </button>
            </nav>
          </div>

          <div className="nav-right" ref={menuRef} style={{ position: 'relative' }}>
            <span className="plan-badge">{user.plan || 'FREE'}</span>
            <button
              type="button"
              className="user-pill"
              onClick={() => {
                setMenuOpen((o) => !o);
                setLangSubOpen(false);
              }}
              title={user.email}
            >
              <img src={user.avatar} alt={user.name} className="user-avatar" />
              <span>{user.name}</span>
            </button>

            {menuOpen && (
              <div className="user-dropdown">
                <div className="dropdown-header">
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{user.name}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{user.email}</div>
                </div>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => setLangSubOpen((s) => !s)}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Globe size={14} />
                    {t(lang, 'language')}
                  </span>
                  <ChevronRight size={14} />
                </button>
                <button type="button" className="dropdown-item danger" onClick={handleSignOut}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <LogOut size={14} />
                    {t(lang, 'signOut')}
                  </span>
                </button>

                {langSubOpen && (
                  <div className="lang-submenu">
                    <div className="dropdown-header" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {t(lang, 'language')}
                    </div>
                    {LANGUAGES.map((l) => (
                      <button
                        key={l.code}
                        type="button"
                        className={`dropdown-item ${lang === l.code ? 'selected' : ''}`}
                        onClick={() => handleSelectLanguage(l.code)}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', minWidth: 36 }}>
                            {l.short}
                          </span>
                          <span>{l.label}</span>
                        </span>
                        {lang === l.code && <Check size={13} color="#60a5fa" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="main-container">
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

        {activeTab === 'dashboard' && (
          <>
            {!dismissOnboarding && !setupComplete && (
              <section className="card">
                <div className="pill-tag">
                  <Sparkles size={12} />
                  {accounts.length === 0 ? 'Step 1 of 2' : 'Step 2 of 2'}
                </div>
                <div className="card-header" style={{ marginBottom: 0 }}>
                  <div>
                    <h2 className="card-title">{t(lang, 'setupTitle')}</h2>
                    <p className="card-subtitle">{t(lang, 'setupDesc')}</p>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() =>
                        accounts.length === 0
                          ? setShowAddAccount(true)
                          : setShowCreateCampaign(true)
                      }
                    >
                      <WandIcon size={14} />
                      {accounts.length === 0 ? t(lang, 'addAccount') : t(lang, 'createCampaign')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setDismissOnboarding(true)}
                    >
                      ×
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* Live Owlcast Telemetry */}
            <div className="card card-highlight">
              <div className="pill-tag">
                <WandIcon size={13} />
                {t(lang, 'safeMode')}
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <h2 className="card-title">{t(lang, 'telemetryTitle')}</h2>
                  <p className="card-subtitle">{t(lang, 'telemetryDesc')}</p>
                </div>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <div className="stat-chip">
                    <Send size={14} color="#818cf8" />
                    <span>{t(lang, 'totalSent')}:</span>
                    <span className="stat-value">{totalSent}</span>
                  </div>
                  <div className="stat-chip">
                    <Activity size={14} color="#4ade80" />
                    <span>{t(lang, 'activeCampaigns')}:</span>
                    <span className="stat-value">
                      {campaigns.filter((c) => c.status === 'running').length}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Your Discord Accounts */}
            <section className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">{t(lang, 'yourAccounts')}</h2>
                  <p className="card-subtitle">{t(lang, 'yourAccountsDesc')}</p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setShowAddAccount(true)}
                >
                  <Plus size={16} />
                  {t(lang, 'addAccount')}
                </button>
              </div>

              {accounts.length === 0 ? (
                <div className="empty-box">{t(lang, 'noAccounts')}</div>
              ) : (
                <div className="accounts-grid">
                  {accounts.map((acc) => (
                    <div key={acc.id} className="account-item">
                      <div className="account-meta">
                        <img src={acc.avatarUrl} alt={acc.username} className="account-avatar" />
                        <div style={{ minWidth: 0 }}>
                          <div className="account-name">{acc.globalName || acc.username}</div>
                          <div className="account-sub mono">
                            @{acc.username} · {acc.token}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          className={`status-dot ${
                            acc.status === 'active'
                              ? 'status-active'
                              : acc.status === 'rate_limited'
                                ? 'status-paused'
                                : 'status-error'
                          }`}
                        >
                          {acc.status === 'active'
                            ? t(lang, 'active')
                            : acc.status === 'rate_limited'
                              ? t(lang, 'cooldown')
                              : t(lang, 'invalid')}
                        </span>
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={busyId === acc.id}
                          onClick={() => handleVerifyAccount(acc.id)}
                          title="Re-verify Discord token"
                        >
                          <RefreshCw size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={busyId === acc.id}
                          onClick={() => handleDeleteAccount(acc.id)}
                          title="Remove account"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Owlcast Campaigns */}
            <section className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">{t(lang, 'campaignsTitle')}</h2>
                  <p className="card-subtitle">{t(lang, 'campaignsDesc')}</p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setShowCreateCampaign(true)}
                >
                  <WandIcon size={15} />
                  {t(lang, 'createCampaign')}
                </button>
              </div>

              {campaigns.length === 0 ? (
                <div className="empty-box">{t(lang, 'noCampaigns')}</div>
              ) : (
                <div className="campaign-list">
                  {campaigns.map((camp) => {
                    const acc = accounts.find((a) => a.id === camp.accountId);
                    const isRunning = camp.status === 'running';
                    return (
                      <div key={camp.id} className="campaign-item">
                        <div className="campaign-top">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 15 }}>{camp.name}</strong>
                            <span
                              className={`status-dot ${
                                isRunning
                                  ? 'status-active'
                                  : camp.status === 'paused'
                                    ? 'status-paused'
                                    : 'status-idle'
                              }`}
                            >
                              {isRunning
                                ? t(lang, 'running')
                                : camp.status === 'paused'
                                  ? t(lang, 'paused')
                                  : t(lang, 'idle')}
                            </span>
                            {acc && (
                              <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                                via @{acc.username}
                              </span>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className={`btn btn-sm ${isRunning ? 'btn-secondary' : 'btn-primary'}`}
                              disabled={busyId === camp.id}
                              onClick={() => handleToggleCampaign(camp)}
                            >
                              {isRunning ? (
                                <>
                                  <Pause size={13} /> {t(lang, 'pause')}
                                </>
                              ) : (
                                <>
                                  <Play size={13} /> {t(lang, 'start')}
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={busyId === camp.id}
                              onClick={() => handleRunNow(camp)}
                              title="Send 1 run immediately"
                            >
                              <Zap size={13} color="#fbbf24" />
                              Run Now
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setEditingCampaign(camp)}
                              title="Edit campaign"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              disabled={busyId === camp.id}
                              onClick={() => handleDeleteCampaign(camp.id)}
                              title="Delete campaign"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        <div className="campaign-stats">
                          <div className="stat-chip">
                            <Send size={13} color="#818cf8" />
                            <span>{t(lang, 'sent')}:</span>
                            <span className="stat-value">{camp.sentCount || 0}</span>
                          </div>

                          <div className="stat-chip">
                            <Clock size={13} color="#a1a1aa" />
                            <span>
                              Every {camp.delayValue} {camp.delayUnit} (±{camp.jitterPercent ?? 20}%)
                            </span>
                          </div>

                          <div className="stat-chip">
                            <Hash size={13} color="#a1a1aa" />
                            <span className="mono">{camp.targetChannels.join(', ')}</span>
                          </div>

                          {isRunning && camp.nextRunAt && <NextRunBadge iso={camp.nextRunAt} />}
                        </div>

                        {camp.lastError && (
                          <div
                            style={{
                              fontSize: 12.5,
                              color: '#fbbf24',
                              background: 'rgba(245, 158, 11, 0.08)',
                              border: '1px solid rgba(245, 158, 11, 0.2)',
                              padding: '7px 11px',
                              borderRadius: 7,
                            }}
                          >
                            {camp.lastError}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Daily Usage */}
            <section className="card">
              <div className="card-header" style={{ marginBottom: 4 }}>
                <h2 className="card-title">{t(lang, 'dailyUsage')}</h2>
                <ResetCountdown label={t(lang, 'resetsIn')} />
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 13,
                  color: 'var(--text-secondary)',
                }}
              >
                <span>{t(lang, 'messagesSentToday')}</span>
                <span>
                  {dailySent} / {dailyLimit}
                </span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${dailyPct}%` }} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {t(lang, 'allTimeSent')}: <strong>{totalSent}</strong>
              </div>
            </section>
          </>
        )}

        {activeTab === 'logs' && (
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">{t(lang, 'activityLogs')}</h2>
                <p className="card-subtitle">
                  Real-time delivery history, rate-limit backoffs, and channel statuses.
                </p>
              </div>
              {logs.length > 0 && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={busyId === 'clear-logs'}
                  onClick={handleClearLogs}
                >
                  <Trash2 size={13} />
                  Clear Logs
                </button>
              )}
            </div>

            {logs.length === 0 ? (
              <div className="empty-box">{t(lang, 'noLogs')}</div>
            ) : (
              <div className="log-list" style={{ maxHeight: 520 }}>
                {logs.map((log) => (
                  <div key={log.id} className="log-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <span
                        className={`status-dot ${
                          log.status === 'sent'
                            ? 'status-active'
                            : log.status === 'rate_limited'
                              ? 'status-paused'
                              : 'status-error'
                        }`}
                      >
                        {log.status}
                      </span>
                      <span style={{ fontWeight: 600 }}>{log.campaignName}</span>
                      <span className="mono" style={{ color: 'var(--text-muted)' }}>
                        #{log.channelId}
                      </span>
                      <span
                        style={{
                          color: 'var(--text-secondary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {log.detail}
                      </span>
                    </div>
                    <span className="mono" style={{ color: 'var(--text-muted)', flexShrink: 0 }}>
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'safety' && (
          <section className="card">
            <h2 className="card-title" style={{ marginBottom: 8 }}>
              Go Arcane Account Protection Engine
            </h2>
            <p className="card-subtitle" style={{ marginBottom: 18 }}>
              Live status of all Go safety guards protecting your {accounts.length} connected
              account(s) and {campaigns.length} campaign(s).
            </p>
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="account-item">
                <div>
                  <div className="account-name">AES-256-GCM Token Encryption at Rest</div>
                  <div className="account-sub">
                    Discord tokens are encrypted with a 256-bit key before Neon / disk storage.
                  </div>
                </div>
                <span className="status-dot status-active">Active</span>
              </div>
              <div className="account-item">
                <div>
                  <div className="account-name">Per-Account Concurrency Gate</div>
                  <div className="account-sub">
                    Mutex-enforced spacing per Discord account prevents overlapping campaigns from
                    colliding.
                  </div>
                </div>
                <span className="status-dot status-active">Active</span>
              </div>
              <div className="account-item">
                <div>
                  <div className="account-name">
                    X-RateLimit-Reset-After &amp; 429 Retry-After Backoff
                  </div>
                  <div className="account-sub">
                    Reads Discord bucket reset headers proactively and pauses until cooldown clears.
                  </div>
                </div>
                <span className="status-dot status-active">Active</span>
              </div>
              <div className="account-item">
                <div>
                  <div className="account-name">Captcha / 401 Circuit Breaker</div>
                  <div className="account-sub">
                    Immediately pauses the campaign if Discord challenges the session.
                  </div>
                </div>
                <span className="status-dot status-active">Active</span>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="footer">
        <div style={{ display: 'flex', justifyContent: 'center', gap: 18, marginBottom: 8 }}>
          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('landing')}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 12.5 }}
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => onNavigate('docs')}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 12.5 }}
              >
                Docs
              </button>
              <button
                type="button"
                onClick={() => onNavigate('faq')}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 12.5 }}
              >
                FAQ
              </button>
            </>
          )}
        </div>
        <div style={{ marginBottom: 10 }}>
          © {new Date().getFullYear()} Owlcast. All rights reserved.
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 14, flexWrap: 'wrap' }}>
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => handleSelectLanguage(l.code)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontSize: 12,
                color: lang === l.code ? '#818cf8' : 'var(--text-muted)',
                fontWeight: lang === l.code ? 600 : 400,
              }}
            >
              {l.label}
            </button>
          ))}
        </div>
      </footer>

      {showAddAccount && (
        <AddAccountModal
          onClose={() => setShowAddAccount(false)}
          onAdded={() => {
            loadAll();
            showToast('Discord account connected');
          }}
        />
      )}

      {(showCreateCampaign || editingCampaign) && (
        <CreateCampaignModal
          accounts={accounts}
          initialCampaign={editingCampaign}
          onClose={() => {
            setShowCreateCampaign(false);
            setEditingCampaign(null);
          }}
          onCreated={() => {
            loadAll();
            showToast(editingCampaign ? 'Campaign updated' : 'Campaign created & started');
          }}
        />
      )}
    </div>
  );
}
