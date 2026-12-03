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
  CheckCircle2,
  Circle,
  HelpCircle,
  RefreshCw,
  Pencil,
  Zap,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  Lock,
  Crown,
  Mail,
  Sparkles,
  MessageSquare,
  X,
} from 'lucide-react';
import { api, clearStoredAuth, setStoredAuth, getStoredAuth } from '../api.js';
import { LANGUAGES, t } from '../i18n.js';
import { OwlWizardLogo, WandIcon } from './WizardIcons.jsx';
import { AddAccountModal } from './AddAccountModal.jsx';
import { CreateCampaignModal } from './CreateCampaignModal.jsx';
import { TicketModal } from './TicketModal.jsx';
import { OnboardingTour } from './OnboardingTour.jsx';
import { CircuitLoader } from './CircuitLoader.jsx';
import { ConfirmModal } from './ConfirmModal.jsx';

function safeStorageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch {
    // ignore storage errors in restricted mobile browsers
  }
}

function safeStorageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore storage errors in restricted mobile browsers
  }
}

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
  const [lang, setLang] = useState(user.language || safeStorageGet('owlcast_lang') || 'en');
  const [menuOpen, setMenuOpen] = useState(false);
  const [langSubOpen, setLangSubOpen] = useState(false);
  const menuRef = useRef(null);

  const [accounts, setAccounts] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [totalSent, setTotalSent] = useState(0);
  const [dailySent, setDailySent] = useState(0);
  const [dailyLimit, setDailyLimit] = useState(user.dailyLimit || 0);
  const [logs, setLogs] = useState([]);
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [showCreateCampaign, setShowCreateCampaign] = useState(false);
  const [showSupportTicket, setShowSupportTicket] = useState(false);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState('support');
  const [showTutorial, setShowTutorial] = useState(
    () => safeStorageGet('owlcast_hide_tutorial') !== '1'
  );
  const [openTip, setOpenTip] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [dashError, setDashError] = useState('');
  const [initialLoading, setInitialLoading] = useState(true);
  const [confirmAction, setConfirmAction] = useState(null);
  const [channelsModal, setChannelsModal] = useState(null);
  const [messagesModal, setMessagesModal] = useState(null);

  // Standalone DM Auto-Responder state
  const [arOpen, setArOpen] = useState(false);
  const [arAccountId, setArAccountId] = useState('');
  const [arEnabled, setArEnabled] = useState(false);
  const [arMessage, setArMessage] = useState('');
  const [arCooldown, setArCooldown] = useState(60);
  const [arSaving, setArSaving] = useState(false);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3000);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const res = await api.getDashboard();
      const accs = res.accounts || [];
      setAccounts(accs);
      setCampaigns(res.campaigns || []);
      setTotalSent(res.totalSent || 0);
      setDailySent(res.dailySent || 0);
      setDailyLimit(res.dailyLimit || 0);
      setLogs(res.logs || []);
      setDashError('');
      setArAccountId((cur) => {
        if (cur && accs.some((a) => a.id === cur)) return cur;
        if (accs.length > 0) {
          setArEnabled(Boolean(accs[0].autoReplyEnabled));
          setArMessage(accs[0].autoReplyMessage || '');
          setArCooldown(accs[0].autoReplyCooldownMin || 60);
          return accs[0].id;
        }
        return '';
      });
    } catch (err) {
      if (err.message.includes('Unauthorized')) {
        clearStoredAuth();
        onLogout();
      } else {
        setDashError(err.message || 'Failed to load dashboard data.');
      }
    } finally {
      setInitialLoading(false);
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
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  function toggleTutorial(visible) {
    setShowTutorial(visible);
    if (visible) {
      safeStorageRemove('owlcast_hide_tutorial');
    } else {
      safeStorageSet('owlcast_hide_tutorial', '1');
    }
  }

  async function handleSelectLanguage(code) {
    setLang(code);
    safeStorageSet('owlcast_lang', code);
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

  async function openChannelsModal(camp) {
    setChannelsModal({
      campaignName: camp.name,
      loading: true,
      error: '',
      channels: (camp.targetChannels || []).map((id) => ({ id, name: '' })),
    });
    try {
      const res = await api.getCampaignChannels(camp.id);
      setChannelsModal({
        campaignName: camp.name,
        loading: false,
        error: '',
        channels: res.channels || [],
      });
    } catch (err) {
      setChannelsModal((prev) =>
        prev ? { ...prev, loading: false, error: err.message || 'Failed to fetch channels' } : null
      );
    }
  }

  async function handleBulkToggle() {
    if (bulkBusy || campaigns.length === 0) return;
    const anyRunning = campaigns.some((c) => c.status === 'running');
    const nextStatus = anyRunning ? 'paused' : 'running';
    setBulkBusy(true);
    setCampaigns((prev) => prev.map((c) => ({ ...c, status: nextStatus })));
    try {
      const res = await api.bulkCampaignStatus(nextStatus);
      await loadAll();
      showToast(
        nextStatus === 'paused'
          ? `Paused ${res.updated ?? campaigns.length} campaign(s)`
          : `Started ${res.updated ?? campaigns.length} campaign(s)`
      );
    } catch (err) {
      await loadAll();
      showToast(err.message);
    } finally {
      setBulkBusy(false);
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

  function handleSelectArAccount(accId) {
    setArAccountId(accId);
    const acc = accounts.find((a) => a.id === accId);
    if (acc) {
      setArEnabled(Boolean(acc.autoReplyEnabled));
      setArMessage(acc.autoReplyMessage || '');
      setArCooldown(acc.autoReplyCooldownMin || 60);
    }
  }

  async function handleSaveAutoReply(e) {
    e.preventDefault();
    if (!arAccountId) return;
    setArSaving(true);
    try {
      await api.updateAccountAutoReply(arAccountId, {
        enabled: arEnabled,
        message: arMessage,
        cooldownMin: Math.max(5, Number(arCooldown) || 60),
      });
      await loadAll();
      showToast(arEnabled ? 'DM Auto-Responder saved & active' : 'DM Auto-Responder disabled');
    } catch (err) {
      showToast(err.message);
    } finally {
      setArSaving(false);
    }
  }

  function handleSignOut() {
    clearStoredAuth();
    onLogout();
  }

  const isAdmin = user.role === 'admin' || user.email === 'altzyroop@gmail.com';
  const isPremium =
    isAdmin ||
    String(user.plan || '').toUpperCase() === 'PREMIUM' ||
    String(user.plan || '').toUpperCase() === 'ADMIN';
  const maxAccounts = isAdmin ? Infinity : isPremium ? 10 : 2;
  const atAccountLimit = !isAdmin && accounts.length >= maxAccounts;
  const hasLimit = dailyLimit > 0;
  const dailyPct = hasLimit ? Math.min(100, Math.round((dailySent / dailyLimit) * 100)) : 100;
  const step1Done = accounts.length > 0;
  const step2Done = campaigns.length > 0;
  const step3Done = totalSent > 0;
  const stepsDoneCount = [step1Done, step2Done, step3Done].filter(Boolean).length;
  const activeCount = campaigns.filter((c) => c.status === 'running').length;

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

            <nav className="nav-links" data-tour="nav-tabs">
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
            {!showTutorial && activeTab === 'dashboard' && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => toggleTutorial(true)}
                title="Open Quick-Start Tutorial"
              >
                <HelpCircle size={13} />
                <span className="hide-mobile">Tutorial</span>
              </button>
            )}
            {!isPremium && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setTicketCategory('access');
                  setTicketSubject('Upgrade to Premium ($4.99 / 2 weeks)');
                  setShowSupportTicket(true);
                }}
              >
                <Sparkles size={13} />
                Premium ($4.99 / 2w)
              </button>
            )}
            <span
              className="plan-badge"
              style={
                isPremium
                  ? {
                      background: 'rgba(245, 158, 11, 0.16)',
                      color: '#fbbf24',
                      borderColor: 'rgba(245, 158, 11, 0.4)',
                    }
                  : undefined
              }
            >
              {isPremium ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Crown size={12} />
                  PREMIUM
                </span>
              ) : (
                user.plan || 'FREE'
              )}
            </span>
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
        <div className="mobile-nav" data-tour="nav-tabs">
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
        </div>
      </header>

      <main className="main-container">
        {dashError && (
          <div className="error-banner" style={{ marginBottom: 14 }}>
            {dashError}
          </div>
        )}
        {toast && <div className="floating-toast">{toast}</div>}

        {activeTab === 'dashboard' && initialLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card" style={{ padding: '14px 20px' }}>
              <CircuitLoader label="Loading" maxWidth={340} />
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 14,
              }}
            >
              {[1, 2].map((k) => (
                <div key={k} className="card" style={{ padding: '18px 20px' }}>
                  <div className="skeleton-line" style={{ width: '42%', height: 14, marginBottom: 14 }} />
                  <div className="skeleton-line" style={{ width: '28%', height: 28, marginBottom: 12 }} />
                  <div className="skeleton-line" style={{ width: '68%', height: 12 }} />
                </div>
              ))}
            </div>
            {[1, 2].map((k) => (
              <div key={k} className="card" style={{ padding: '20px' }}>
                <div className="skeleton-line" style={{ width: '32%', height: 18, marginBottom: 10 }} />
                <div className="skeleton-line" style={{ width: '58%', height: 13, marginBottom: 16 }} />
                <div className="skeleton-line" style={{ width: '100%', height: 54 }} />
              </div>
            ))}
          </div>
        ) : activeTab === 'dashboard' && (
          <>
            {/* Clean KPI Summary Strip */}
            <section
              data-tour="stats"
              className="anim-fade-up kpi-grid"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 14,
              }}
            >
              <div className="card" style={{ padding: '18px 20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
                    {t(lang, 'totalSent')}
                  </span>
                  <Send size={15} color="#818cf8" />
                </div>
                <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em' }}>{totalSent}</div>
                <div className="hide-mobile" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                  Across {campaigns.length} campaign(s)
                </div>
              </div>

              <div className="card" style={{ padding: '18px 20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
                    {t(lang, 'activeCampaigns')}
                  </span>
                  <Activity size={15} color="#4ade80" />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em' }}>{activeCount}</span>
                  {activeCount > 0 && (
                    <span className="status-dot status-active">
                      <span className="live-dot" /> Live
                    </span>
                  )}
                </div>
                <div className="hide-mobile" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                  {accounts.length} Discord account(s) connected
                </div>
              </div>

              <div className="card" style={{ padding: '18px 20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
                    {t(lang, 'messagesSentToday')}
                  </span>
                  <ResetCountdown label={t(lang, 'resetsIn')} />
                </div>
                <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em' }}>
                  {dailySent}{' '}
                  <span style={{ fontSize: 14, color: 'var(--text-muted)', fontWeight: 500 }}>
                    / {hasLimit ? dailyLimit : '∞ Unlimited'}
                  </span>
                </div>
                <div className="progress-track" style={{ marginTop: 10, marginBottom: 6 }}>
                  <div className="progress-fill" style={{ width: `${dailyPct}%` }} />
                </div>
                <div className="hide-mobile" style={{ fontSize: 12, color: hasLimit && dailySent >= dailyLimit ? '#fbbf24' : 'var(--text-muted)' }}>
                  {hasLimit
                    ? dailySent >= dailyLimit
                      ? 'Daily limit reached — resets at midnight'
                      : `${Math.max(0, dailyLimit - dailySent)} messages left today`
                    : 'You have unlimited messages today'}
                </div>
              </div>
            </section>

            {/* Your Discord Accounts */}
            <section className="card anim-fade-up">
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    {t(lang, 'yourAccounts')}{' '}
                    <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-muted)' }}>
                      ({accounts.length}/{isAdmin ? '∞' : maxAccounts})
                    </span>
                  </h2>
                  <p className="card-subtitle hide-mobile">{t(lang, 'yourAccountsDesc')}</p>
                </div>
                <button
                  type="button"
                  data-tour="add-account"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    if (atAccountLimit) {
                      if (!isPremium) {
                        setTicketCategory('access');
                        setTicketSubject('Upgrade to Premium ($4.99 / 2 weeks)');
                        setShowSupportTicket(true);
                      } else {
                        showToast('Premium plan limit reached (10 accounts max)');
                      }
                      return;
                    }
                    setShowAddAccount(true);
                  }}
                >
                  <Plus size={15} />
                  {atAccountLimit && !isPremium ? 'Upgrade (2/2)' : t(lang, 'addAccount')}
                </button>
              </div>

              {accounts.length === 0 ? (
                <div className="empty-box">
                  {t(lang, 'noAccounts')} Click <strong>{t(lang, 'addAccount')}</strong> to connect one in 10 seconds.
                </div>
              ) : (
                <div className="accounts-grid">
                  {accounts.map((acc) => (
                    <div key={acc.id} className="account-item">
                      <div className="account-meta">
                        <img src={acc.avatarUrl} alt={acc.username} className="account-avatar" />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="account-name">{acc.globalName || acc.username}</div>
                          <div className="account-sub mono">
                            @{acc.username}
                            <span className="hide-mobile"> · {acc.token}</span>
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
                          onClick={() =>
                            setConfirmAction({
                              title: 'Remove Discord Account?',
                              message: `Disconnect @${acc.username} from Owlcast? Linked campaigns will pause.`,
                              confirmLabel: 'Remove Account',
                              onConfirm: () => {
                                setConfirmAction(null);
                                handleDeleteAccount(acc.id);
                              },
                            })
                          }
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
            <section className="card anim-fade-up" data-tour="campaigns-section">
              <div className="card-header">
                <div>
                  <h2 className="card-title">{t(lang, 'campaignsTitle')}</h2>
                  <p className="card-subtitle hide-mobile">{t(lang, 'campaignsDesc')}</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  {campaigns.length > 0 && (() => {
                    const anyRunning = campaigns.some((c) => c.status === 'running');
                    return (
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={handleBulkToggle}
                        className={`bulk-toggle-btn ${anyRunning ? 'is-running' : 'is-paused'} ${bulkBusy ? 'is-busy' : ''}`}
                        title={anyRunning ? 'Pause all running campaigns' : 'Start all campaigns'}
                      >
                        <span className="bulk-toggle-shine" />
                        <span className="bulk-toggle-icon">
                          {anyRunning ? <Pause size={14} /> : <Play size={14} />}
                        </span>
                        <span>{anyRunning ? 'Pause All' : 'Start All'}</span>
                        <span className="bulk-toggle-dot" />
                      </button>
                    );
                  })()}
                  <button
                    type="button"
                    data-tour="create-campaign"
                    className="btn btn-primary"
                    onClick={() => setShowCreateCampaign(true)}
                  >
                    <WandIcon size={15} />
                    {t(lang, 'createCampaign')}
                  </button>
                </div>
              </div>

              {campaigns.length === 0 ? (
                <div className="empty-box">
                  {t(lang, 'noCampaigns')} Click <strong>{t(lang, 'createCampaign')}</strong> to target your first channel.
                </div>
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
                              {isRunning && <span className="live-dot" />}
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
                              <span>
                                Run<span className="hide-mobile"> Now</span>
                              </span>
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
                              onClick={() =>
                                setConfirmAction({
                                  title: 'Delete Campaign?',
                                  message: `Permanently delete "${camp.name}"? This cannot be undone.`,
                                  confirmLabel: 'Delete Campaign',
                                  onConfirm: () => {
                                    setConfirmAction(null);
                                    handleDeleteCampaign(camp.id);
                                  },
                                })
                              }
                              title="Delete campaign"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        <div className="campaign-stats">
                          <div className="stat-chip" title={`${camp.sentCount || 0} sent`}>
                            <Send size={13} color="#818cf8" />
                            <span className="stat-value">{camp.sentCount || 0}</span>
                          </div>

                          {camp.failedCount > 0 && (
                            <div className="stat-chip" title={`${camp.failedCount} failed`} style={{ color: '#f87171' }}>
                              <span>! {camp.failedCount}</span>
                            </div>
                          )}

                          <div
                            className="stat-chip"
                            title={`Every ${camp.delayValue} ${camp.delayUnit} (±${camp.jitterPercent ?? 20}%)`}
                          >
                            <Clock size={13} color="#a1a1aa" />
                            <span>
                              {camp.delayValue}
                              {camp.delayUnit === 'seconds'
                                ? 's'
                                : camp.delayUnit === 'minutes'
                                  ? 'm'
                                  : 'h'}
                            </span>
                          </div>

                          <button
                            type="button"
                            className="stat-chip stat-chip-btn"
                            onClick={() => openChannelsModal(camp)}
                            title="Click to view Discord channel names"
                          >
                            <Hash size={13} color="#60a5fa" />
                            <span>{(camp.targetChannels || []).length}</span>
                          </button>

                          {camp.messages?.length > 0 && (
                            <button
                              type="button"
                              className="stat-chip stat-chip-btn"
                              onClick={() =>
                                setMessagesModal({
                                  campaignName: camp.name,
                                  contentMode: camp.contentMode,
                                  messages: camp.messages || [],
                                })
                              }
                              title="Click to view campaign messages"
                            >
                              <MessageSquare size={12} color="#a5b4fc" />
                              <span>View Msg</span>
                            </button>
                          )}

                          {camp.dmWebhookUrl && (
                            <div
                              className="stat-chip"
                              title="DM Logging active"
                              style={{ borderColor: 'rgba(99, 102, 241, 0.35)', color: '#a5b4fc' }}
                            >
                              <Mail size={12} />
                              <span>DM Log</span>
                            </div>
                          )}

                          {camp.autoReplyEnabled && (
                            <div
                              className="stat-chip"
                              title="DM Auto-Reply"
                              style={{ borderColor: 'rgba(245, 158, 11, 0.4)', color: '#fbbf24' }}
                            >
                              <Crown size={12} />
                            </div>
                          )}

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
                              wordBreak: 'break-word',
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

            {/* Standalone DM Auto-Responder (Premium, Collapsible Dropdown) */}
            <section className="card anim-fade-up" data-tour="auto-responder" style={{ padding: 0, overflow: 'hidden' }}>
              <button
                type="button"
                className="accordion-trigger"
                onClick={() => setArOpen((prev) => !prev)}
                aria-expanded={arOpen}
                style={{ padding: '18px 20px', width: '100%', textAlign: 'left' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, width: '100%' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <MessageCircle size={18} color="#fbbf24" />
                      <h2 className="card-title" style={{ margin: 0 }}>DM Auto-Responder</h2>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 10.5,
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: 'rgba(245, 158, 11, 0.16)',
                          color: '#fbbf24',
                          border: '1px solid rgba(245, 158, 11, 0.35)',
                        }}
                      >
                        <Crown size={11} />
                        PREMIUM
                      </span>
                      {isPremium && arEnabled && (
                        <span className="status-dot status-active" style={{ fontSize: 11 }}>
                          <span className="live-dot" />
                          Active
                        </span>
                      )}
                    </div>
                    <p className="card-subtitle hide-mobile" style={{ margin: '4px 0 0', fontWeight: 400 }}>
                      Automatically reply to incoming Direct Messages after a human delay with a per-user cooldown.
                    </p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                    <ChevronDown
                      size={18}
                      className={`accordion-chevron ${arOpen ? 'open' : ''}`}
                      style={{ color: 'var(--text-secondary)' }}
                    />
                  </div>
                </div>
              </button>

              <div className={`accordion-collapse ${arOpen ? 'open' : ''}`}>
                <div className="accordion-collapse-inner">
                  <div
                    style={{
                      padding: '0 20px 20px',
                      borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                      paddingTop: 16,
                    }}
                  >
                    {!isPremium ? (
                      <div
                        className="empty-box"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          flexWrap: 'wrap',
                          textAlign: 'left',
                        }}
                      >
                        <span>
                          DM Auto-Responder is a Premium feature (<strong>$4.99 / 2 weeks</strong>). Open a
                          ticket to upgrade your account and unlock custom automatic DM replies.
                        </span>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            setTicketCategory('access');
                            setTicketSubject('Upgrade to Premium ($4.99 / 2 weeks)');
                            setShowSupportTicket(true);
                          }}
                        >
                          <Lock size={13} />
                          Upgrade ($4.99 / 2w)
                        </button>
                      </div>
                    ) : accounts.length === 0 ? (
                      <div className="empty-box">
                        Connect a Discord account above first to enable DM Auto-Responder.
                      </div>
                    ) : (
                      <form onSubmit={handleSaveAutoReply} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div className="form-row">
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label">Discord Account</label>
                            <select
                              className="select"
                              value={arAccountId}
                              onChange={(e) => handleSelectArAccount(e.target.value)}
                            >
                              {accounts.map((acc) => (
                                <option key={acc.id} value={acc.id}>
                                  {acc.globalName || acc.username} (@{acc.username})
                                  {acc.autoReplyEnabled ? ' — Active' : ''}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label">Per-User Cooldown (minutes, min 5)</label>
                            <input
                              type="number"
                              min={5}
                              className="input"
                              value={arCooldown}
                              onChange={(e) => setArCooldown(e.target.value)}
                            />
                          </div>
                        </div>

                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label className="form-label">Custom DM Auto-Reply Message</label>
                          <textarea
                            className="textarea"
                            style={{ minHeight: 72 }}
                            placeholder="e.g. check my bio / dm @main"
                            value={arMessage}
                            onChange={(e) => setArMessage(e.target.value)}
                            required={arEnabled}
                          />
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, cursor: 'pointer' }}>
                            <label className="switch">
                              <input
                                type="checkbox"
                                checked={arEnabled}
                                onChange={(e) => setArEnabled(e.target.checked)}
                              />
                              <span className="slider" />
                            </label>
                            <span>{arEnabled ? 'DM Auto-Responder Enabled' : 'DM Auto-Responder Paused'}</span>
                          </label>

                          <button type="submit" className="btn btn-primary btn-sm" disabled={arSaving}>
                            {arSaving ? 'Saving…' : 'Save Auto-Responder'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === 'logs' && (
          <section className="card anim-fade-up">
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
          <section className="card anim-fade-up">
            <h2 className="card-title" style={{ marginBottom: 8 }}>
              Account Protection Status
            </h2>
            <p className="card-subtitle" style={{ marginBottom: 18 }}>
              Live safeguards protecting your {accounts.length} connected account(s) and{' '}
              {campaigns.length} campaign(s).
            </p>
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="account-item">
                <div>
                  <div className="account-name">Encrypted Token Storage</div>
                  <div className="account-sub" style={{ whiteSpace: 'normal' }}>
                    Discord tokens are encrypted before storage and never exposed in full.
                  </div>
                </div>
                <span className="status-dot status-active">Active</span>
              </div>
              <div className="account-item">
                <div>
                  <div className="account-name">Per-Account Spacing Gate</div>
                  <div className="account-sub" style={{ whiteSpace: 'normal' }}>
                    Prevents overlapping campaigns on the same account from colliding.
                  </div>
                </div>
                <span className="status-dot status-active">Active</span>
              </div>
              <div className="account-item">
                <div>
                  <div className="account-name">Automatic Cooldown &amp; Rate-Limit Backoff</div>
                  <div className="account-sub" style={{ whiteSpace: 'normal' }}>
                    Pauses cleanly when Discord requests a cooldown and resumes automatically.
                  </div>
                </div>
                <span className="status-dot status-active">Active</span>
              </div>
              <div className="account-item">
                <div>
                  <div className="account-name">Challenge &amp; Error Circuit Breaker</div>
                  <div className="account-sub" style={{ whiteSpace: 'normal' }}>
                    Automatically pauses a campaign if your account receives a captcha or 401.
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
              <button
                type="button"
                onClick={() => onNavigate('changelog')}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 12.5 }}
              >
                Changelog
              </button>
              <button
                type="button"
                onClick={() => onNavigate('tickets')}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 12.5, whiteSpace: 'nowrap' }}
              >
                My Tickets
              </button>
              <button
                type="button"
                onClick={() => setShowSupportTicket(true)}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 12.5 }}
              >
                Support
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
          onNavigate={onNavigate}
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

      {showSupportTicket && (
        <TicketModal
          defaultEmail={user.email}
          defaultCategory={ticketCategory}
          defaultSubject={ticketSubject}
          onClose={() => {
            setShowSupportTicket(false);
            setTicketSubject('');
            setTicketCategory('support');
          }}
        />
      )}

      {channelsModal && (
        <div className="modal-backdrop" onClick={() => setChannelsModal(null)}>
          <div className="modal-panel anim-fade-up" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header" style={{ marginBottom: 12 }}>
              <div>
                <div className="pill-tag" style={{ marginBottom: 6 }}>
                  <Hash size={12} />
                  Target Channels
                </div>
                <h3 className="modal-title">{channelsModal.campaignName}</h3>
                <p className="modal-desc">Live channel names resolved from Discord.</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setChannelsModal(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            {channelsModal.error && <div className="error-banner" style={{ marginBottom: 10 }}>{channelsModal.error}</div>}

            {channelsModal.loading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {channelsModal.channels.map((c) => (
                  <div key={c.id} className="skeleton-line" style={{ width: '100%', height: 46 }} />
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 340, overflowY: 'auto' }}>
                {channelsModal.channels.map((ch) => (
                  <div
                    key={ch.id}
                    className="account-item"
                    style={{ padding: '10px 12px', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13.5 }}>
                        <Hash size={14} color="#60a5fa" />
                        <span>{ch.name || 'Unknown channel'}</span>
                        {ch.guildName && (
                          <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 400 }}>
                            · {ch.guildName}
                          </span>
                        )}
                      </div>
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                        {ch.id}
                      </div>
                    </div>
                    {ch.error ? (
                      <span className="status-dot status-error">{ch.error}</span>
                    ) : ch.slowmode > 0 ? (
                      <span className="stat-chip mono" style={{ fontSize: 11 }}>
                        <Clock size={11} color="#fbbf24" />
                        {ch.slowmode}s
                      </span>
                    ) : (
                      <span className="status-dot status-active">Ready</span>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="modal-footer" style={{ marginTop: 14 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setChannelsModal(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {messagesModal && (
        <div className="modal-backdrop" onClick={() => setMessagesModal(null)}>
          <div className="modal-panel anim-fade-up" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header" style={{ marginBottom: 12 }}>
              <div>
                <div className="pill-tag" style={{ marginBottom: 6 }}>
                  <MessageSquare size={12} />
                  {messagesModal.messages.length} {messagesModal.contentMode || 'rotation'} message(s)
                </div>
                <h3 className="modal-title">{messagesModal.campaignName}</h3>
              </div>
              <button type="button" className="icon-btn" onClick={() => setMessagesModal(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 360, overflowY: 'auto' }}>
              {messagesModal.messages.map((msg, i) => (
                <div
                  key={i}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: '#242429',
                    border: '1px solid #32333b',
                    fontSize: 13.5,
                    color: '#dbdee1',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    lineHeight: 1.5,
                  }}
                >
                  <div style={{ fontSize: 11, color: '#949ba4', marginBottom: 4, fontWeight: 600 }}>
                    Variation #{i + 1}
                  </div>
                  {msg}
                </div>
              ))}
            </div>

            <div className="modal-footer" style={{ marginTop: 14 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setMessagesModal(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={confirmAction?.title}
        message={confirmAction?.message}
        confirmLabel={confirmAction?.confirmLabel}
        onConfirm={confirmAction?.onConfirm}
        onCancel={() => setConfirmAction(null)}
      />

      <OnboardingTour
        open={showTutorial && activeTab === 'dashboard' && !initialLoading}
        onClose={() => toggleTutorial(false)}
      />
    </div>
  );
}
