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
  MoreVertical,
  AlertTriangle,
  ShieldCheck,
  Sliders,
  Gift,
  Copy,
} from 'lucide-react';
import { api, clearStoredAuth, setStoredAuth, getStoredAuth } from '../api.js';
import { LANGUAGES, t } from '../i18n.js';
import { OwlWizardLogo, WandIcon } from './WizardIcons.jsx';
import { AddAccountModal } from './AddAccountModal.jsx';
import { CreateCampaignModal } from './CreateCampaignModal.jsx';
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
  const [arMode, setArMode] = useState('static');
  const [arMessage, setArMessage] = useState('');
  const [arAiPrompt, setArAiPrompt] = useState('');
  const [arCooldown, setArCooldown] = useState(60);
  const [arMaxTurns, setArMaxTurns] = useState(8);
  const [arStopOnOwner, setArStopOnOwner] = useState(true);
  const [arSaving, setArSaving] = useState(false);
  const [openCampMenuId, setOpenCampMenuId] = useState(null);
  const [openAccountMenuId, setOpenAccountMenuId] = useState(null);
  const [safetyReviewed, setSafetyReviewed] = useState(() => safeStorageGet('owlcast_safety_reviewed') === '1');
  const [onboardingDismissed, setOnboardingDismissed] = useState(() => safeStorageGet('owlcast_onboarding_done') === '1');
  const [refCodeInput, setRefCodeInput] = useState(() => safeStorageGet('owlcast_ref_code') || '');
  const [refBusy, setRefBusy] = useState(false);
  const [refError, setRefError] = useState('');
  const [refCopied, setRefCopied] = useState(false);
  const [showReferralModal, setShowReferralModal] = useState(false);
  const [rewardDays, setRewardDays] = useState(2);
  const loadEpochRef = React.useRef(0);
  const lastMutationAtRef = React.useRef(0);
  const isPollingRef = React.useRef(false);
  const toggleTimersRef = React.useRef({});
  const pendingStatusRef = React.useRef({});

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3000);
  }, []);

  const loadAll = useCallback(async (isBackgroundPoll = false) => {
    if (isBackgroundPoll) {
      if (isPollingRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (Date.now() - lastMutationAtRef.current < 3500) return;
      if (Object.keys(toggleTimersRef.current).length > 0) return;
    }
    const reqEpoch = loadEpochRef.current;
    isPollingRef.current = true;
    try {
      const res = await api.getDashboard();
      if (reqEpoch !== loadEpochRef.current) return;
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
          setArMode(accs[0].autoReplyMode === 'ai' ? 'ai' : 'static');
          setArMessage(accs[0].autoReplyMessage || '');
          setArAiPrompt(accs[0].autoReplyAiPrompt || '');
          setArCooldown(accs[0].autoReplyCooldownMin || 60);
          setArMaxTurns(accs[0].autoReplyMaxTurns || 8);
          setArStopOnOwner(accs[0].autoReplyStopOnOwner !== false);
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
      isPollingRef.current = false;
      setInitialLoading(false);
    }
  }, [onLogout]);

  useEffect(() => {
    loadAll(false);
    api.getMe().then((res) => {
      if (res?.referralRewardDays > 0) setRewardDays(res.referralRewardDays);
    }).catch(() => {});
    const poll = setInterval(() => loadAll(true), 8000);
    return () => {
      clearInterval(poll);
      Object.values(toggleTimersRef.current).forEach(clearTimeout);
    };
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

  async function flushCampaignToggle(campaignId, campaignName) {
    if (toggleTimersRef.current[campaignId]) return;
    toggleTimersRef.current[campaignId] = true;
    try {
      while (pendingStatusRef.current[campaignId]) {
        const desiredStatus = pendingStatusRef.current[campaignId];
        delete pendingStatusRef.current[campaignId];
        const targetEpoch = loadEpochRef.current;
        const res = await api.updateCampaign(campaignId, { status: desiredStatus });
        lastMutationAtRef.current = Date.now();
        if (!pendingStatusRef.current[campaignId]) {
          if (res?.campaign && loadEpochRef.current === targetEpoch) {
            setCampaigns((prev) =>
              prev.map((c) => (c.id === campaignId ? res.campaign : c))
            );
          }
          showToast(desiredStatus === 'running' ? `Started "${campaignName}"` : `Paused "${campaignName}"`);
        }
      }
    } catch (err) {
      delete pendingStatusRef.current[campaignId];
      loadAll(false);
      showToast(err.message);
    } finally {
      delete toggleTimersRef.current[campaignId];
    }
  }

  function handleToggleCampaign(campaign) {
    if (bulkBusy) return;
    const nextStatus = campaign.status === 'running' ? 'paused' : 'running';
    loadEpochRef.current += 1;
    lastMutationAtRef.current = Date.now();
    pendingStatusRef.current[campaign.id] = nextStatus;

    // Instant zero-latency UI update + immediate leading-edge API call
    setCampaigns((prev) =>
      prev.map((c) => (c.id === campaign.id ? { ...c, status: nextStatus } : c))
    );
    flushCampaignToggle(campaign.id, campaign.name);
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
    loadEpochRef.current += 1;
    lastMutationAtRef.current = Date.now();
    // Clear any pending per-campaign toggle timers so bulk wins cleanly
    Object.values(toggleTimersRef.current).forEach(clearTimeout);
    toggleTimersRef.current = {};
    setBulkBusy(true);
    setCampaigns((prev) => prev.map((c) => ({ ...c, status: nextStatus })));
    try {
      const res = await api.bulkCampaignStatus(nextStatus);
      lastMutationAtRef.current = Date.now();
      showToast(
        nextStatus === 'paused'
          ? `Paused ${res.updated ?? campaigns.length} campaign(s)`
          : `Started ${res.updated ?? campaigns.length} campaign(s)`
      );
    } catch (err) {
      loadAll(false);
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
      setArMode(acc.autoReplyMode === 'ai' ? 'ai' : 'static');
      setArMessage(acc.autoReplyMessage || '');
      setArAiPrompt(acc.autoReplyAiPrompt || '');
      setArCooldown(acc.autoReplyCooldownMin || 60);
      setArMaxTurns(acc.autoReplyMaxTurns || 8);
      setArStopOnOwner(acc.autoReplyStopOnOwner !== false);
    }
  }

  async function handleSaveAutoReply(e) {
    e.preventDefault();
    if (!arAccountId) return;
    setArSaving(true);
    try {
      await api.updateAccountAutoReply(arAccountId, {
        enabled: arEnabled,
        mode: arMode,
        message: arMessage,
        aiPrompt: arAiPrompt,
        cooldownMin: Math.max(5, Number(arCooldown) || 60),
        maxTurns: Math.min(30, Math.max(1, Number(arMaxTurns) || 8)),
        stopOnOwner: arStopOnOwner,
      });
      await loadAll();
      showToast(
        arEnabled
          ? arMode === 'ai'
            ? 'AI DM Mode saved & active'
            : 'DM Auto-Responder saved & active'
          : 'DM Auto-Responder disabled'
      );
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

  async function handleClaimReferral(e) {
    e.preventDefault();
    if (!refCodeInput.trim() || refBusy) return;
    setRefBusy(true);
    setRefError('');
    try {
      const res = await api.claimReferral(refCodeInput.trim());
      if (res?.user) {
        setStoredAuth(getStoredAuth().token, res.user);
        onUserUpdate(res.user);
      }
      safeStorageRemove('owlcast_ref_code');
      showToast(res?.message || '+2 days access added!');
    } catch (err) {
      setRefError(err.message || 'Unable to apply referral code.');
    } finally {
      setRefBusy(false);
    }
  }

  async function handleSkipReferral() {
    if (refBusy) return;
    setRefBusy(true);
    setRefError('');
    try {
      const res = await api.skipReferral();
      if (res?.user) {
        setStoredAuth(getStoredAuth().token, res.user);
        onUserUpdate(res.user);
      }
      safeStorageRemove('owlcast_ref_code');
    } catch (err) {
      setRefError(err.message || 'Unable to skip.');
    } finally {
      setRefBusy(false);
    }
  }

  const isAdmin = user.role === 'admin' || user.email === 'altzyroop@gmail.com';
  const isPremium =
    isAdmin ||
    String(user.plan || '').toUpperCase() === 'PREMIUM' ||
    String(user.plan || '').toUpperCase() === 'ADMIN';
  const isTrial =
    !isAdmin &&
    !isPremium &&
    (String(user.plan || '').toUpperCase() === 'TRIAL' ||
      String(user.plan || '').toUpperCase() === 'FREE');
  const maxAccounts = isAdmin ? Infinity : isPremium ? 10 : isTrial ? 1 : 2;
  const maxCampaigns = isAdmin || isPremium || !isTrial ? Infinity : 5;
  const atAccountLimit = !isAdmin && accounts.length >= maxAccounts;
  const atCampaignLimit = !isAdmin && campaigns.length >= maxCampaigns;
  const DISCORD_INVITE_URL = 'https://discord.gg/pPADBjhCas';
  const trialMsLeft =
    isTrial && user.expiresAt
      ? Math.max(0, new Date(user.expiresAt).getTime() - Date.now())
      : 0;
  const trialDaysLeft = Math.floor(trialMsLeft / 86_400_000);
  const trialHoursLeft = Math.floor((trialMsLeft % 86_400_000) / 3_600_000);
  const trialTotalHoursLeft = Math.floor(trialMsLeft / 3_600_000);
  const trialMinsLeft = Math.floor((trialMsLeft % 3_600_000) / 60_000);
  const isTrialFinal48h = isTrial && Boolean(user.expiresAt) && trialMsLeft > 0 && trialMsLeft <= 48 * 3_600_000;
  const isTrialExpiredNow = isTrial && (Boolean(user.revoked) || (Boolean(user.expiresAt) && trialMsLeft === 0));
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
                onClick={() => {
                  setActiveTab('safety');
                  if (!safetyReviewed) {
                    setSafetyReviewed(true);
                    safeStorageSet('owlcast_safety_reviewed', '1');
                  }
                }}
              >
                {t(lang, 'accountSafety')}
              </button>
              <a
                href="https://discord.gg/pPADBjhCas"
                target="_blank"
                rel="noopener noreferrer"
                className="nav-pill"
                style={{ textDecoration: 'none' }}
              >
                Discord
              </a>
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
              <a
                href={DISCORD_INVITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <Sparkles size={13} />
                Premium ($4.99 / 2w)
              </a>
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
            {isTrialExpiredNow ? (
              <section
                className="card anim-fade-up"
                style={{
                  padding: '18px 20px',
                  borderColor: 'rgba(245, 158, 11, 0.35)',
                  background: 'rgba(245, 158, 11, 0.06)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 14,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14.5, color: '#fbbf24' }}>
                    Your 7-Day Free Trial Has Ended
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                    {totalSent > 0
                      ? `You sent ${totalSent.toLocaleString()} messages during your trial — keep your campaigns running by opening a ticket in Discord.`
                      : 'If you liked Owlcast and enjoyed its free trial, buy a subscription by creating a ticket in our Discord server.'}
                  </div>
                </div>
                <a
                  href={DISCORD_INVITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary btn-sm"
                  style={{ textDecoration: 'none' }}
                >
                  <Crown size={13} />
                  Open Ticket in Discord
                </a>
              </section>
            ) : isTrialFinal48h ? (
              <section
                className="card anim-fade-up"
                style={{
                  padding: '14px 18px',
                  borderColor: 'rgba(245, 158, 11, 0.28)',
                  background: 'linear-gradient(90deg, rgba(245, 158, 11, 0.08), rgba(74, 131, 255, 0.05))',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span
                      className="pill-tag"
                      style={{
                        marginBottom: 0,
                        background: 'rgba(245, 158, 11, 0.14)',
                        borderColor: 'rgba(245, 158, 11, 0.35)',
                        color: '#fbbf24',
                      }}
                    >
                      Trial Ending Soon · {trialTotalHoursLeft}h {trialMinsLeft}m left
                    </span>
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      {totalSent > 0
                        ? `You've sent ${totalSent.toLocaleString()} messages during your trial — keep your campaigns running seamlessly.`
                        : 'Enjoying your free trial? Upgrade anytime to keep your campaigns running without interruption.'}
                    </span>
                  </div>
                  <a
                    href={DISCORD_INVITE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary btn-sm"
                    style={{ textDecoration: 'none', flexShrink: 0 }}
                  >
                    <Crown size={13} />
                    Buy Subscription in Discord
                  </a>
                </div>
                <div
                  style={{
                    height: 4,
                    borderRadius: 999,
                    background: 'rgba(255, 255, 255, 0.08)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.max(4, Math.min(100, Math.round((trialMsLeft / (48 * 3_600_000)) * 100)))}%`,
                      background: 'linear-gradient(90deg, #f59e0b, #4A83FF)',
                      borderRadius: 999,
                      transition: 'width 0.4s ease',
                    }}
                  />
                </div>
              </section>
            ) : isTrial && (
              <section
                className="card anim-fade-up"
                style={{
                  padding: '16px 20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 14,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="pill-tag" style={{ marginBottom: 0 }}>
                      <Sparkles size={12} color="var(--primary)" />
                      7-Day Free Trial
                    </span>
                    {user.expiresAt && (
                      <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
                        {trialDaysLeft > 0
                          ? `${trialDaysLeft}d ${trialHoursLeft}h remaining`
                          : `${trialHoursLeft}h remaining`}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6 }}>
                    1 Discord account · 5 campaigns max · No watermark · No credit card required
                  </div>
                </div>
                <a
                  href={DISCORD_INVITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary btn-sm"
                  style={{ textDecoration: 'none' }}
                >
                  <Crown size={13} />
                  Buy Subscription in Discord
                </a>
              </section>
            )}

            {/* First-Time User Setup Checklist (hidden automatically once setup is complete) */}
            {!onboardingDismissed && (accounts.length === 0 || campaigns.length === 0) && (() => {
              const step1Done = accounts.length > 0;
              const step2Done = campaigns.length > 0;
              const step3Done = safetyReviewed;
              const doneCount = [step1Done, step2Done, step3Done].filter(Boolean).length;
              return (
                <section className="card anim-fade-up" style={{ padding: '18px 20px' }}>
                  <div className="card-header" style={{ marginBottom: 12 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <h2 className="card-title" style={{ margin: 0 }}>Getting Started</h2>
                        <span className="pill-tag" style={{ marginBottom: 0 }}>
                          {doneCount}/3 completed
                        </span>
                      </div>
                      <p className="card-subtitle" style={{ margin: '3px 0 0' }}>
                        Complete these steps to launch your first automated Discord campaign.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Dismiss checklist"
                      aria-label="Dismiss getting started checklist"
                      onClick={() => {
                        setOnboardingDismissed(true);
                        safeStorageSet('owlcast_onboarding_done', '1');
                      }}
                    >
                      <X size={14} />
                    </button>
                  </div>

                  <div style={{ display: 'grid', gap: 8 }}>
                    <div className="setup-step-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {step1Done ? (
                          <CheckCircle2 size={17} color="var(--accent-green)" />
                        ) : (
                          <Circle size={17} color="var(--accent-blue)" />
                        )}
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 600, color: step1Done ? 'var(--text-secondary)' : 'var(--text-primary)' }}>
                            1. Connect a Discord account
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            Link your account token to enable channel campaigns.
                          </div>
                        </div>
                      </div>
                      {!step1Done && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => setShowAddAccount(true)}
                        >
                          <Plus size={13} /> Connect Account
                        </button>
                      )}
                    </div>

                    <div className="setup-step-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {step2Done ? (
                          <CheckCircle2 size={17} color="var(--accent-green)" />
                        ) : (
                          <Circle size={17} color="var(--text-muted)" />
                        )}
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 600, color: step2Done ? 'var(--text-secondary)' : 'var(--text-primary)' }}>
                            2. Create your first campaign
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            Pick target channels, message variations, and send interval.
                          </div>
                        </div>
                      </div>
                      {!step2Done && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={!step1Done}
                          onClick={() => setShowCreateCampaign(true)}
                        >
                          <Plus size={13} /> Create Campaign
                        </button>
                      )}
                    </div>

                    <div className="setup-step-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {step3Done ? (
                          <CheckCircle2 size={17} color="var(--accent-green)" />
                        ) : (
                          <Circle size={17} color="var(--text-muted)" />
                        )}
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 600, color: step3Done ? 'var(--text-secondary)' : 'var(--text-primary)' }}>
                            3. Review campaign settings and safeguards
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            Check slowmode pacing, jitter, and token protection settings.
                          </div>
                        </div>
                      </div>
                      {!step3Done && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setSafetyReviewed(true);
                            safeStorageSet('owlcast_safety_reviewed', '1');
                            setActiveTab('safety');
                          }}
                        >
                          <ShieldCheck size={13} /> Review Safety
                        </button>
                      )}
                    </div>
                  </div>
                </section>
              );
            })()}

            {/* Your Discord Accounts */}
            <section
              className="card anim-fade-up"
              style={{
                padding: '20px 22px',
                position: 'relative',
                zIndex: openAccountMenuId ? 30 : 2,
              }}
            >
              <div className="card-header" style={{ marginBottom: 14 }}>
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
                        showToast(
                          isTrial
                            ? '7-day Free Trial includes 1 Discord account. Buy a subscription in our Discord server.'
                            : 'Standard plan includes 2 Discord accounts. Buy Premium in our Discord server.'
                        );
                      } else {
                        showToast('Premium plan limit reached (10 accounts max)');
                      }
                      return;
                    }
                    setShowAddAccount(true);
                  }}
                >
                  <Plus size={14} />
                  {atAccountLimit && !isPremium ? `Limit Reached (${accounts.length}/${maxAccounts})` : t(lang, 'addAccount')}
                </button>
              </div>

              {accounts.length === 0 ? (
                <div className="empty-box">
                  {t(lang, 'noAccounts')} Click <strong>{t(lang, 'addAccount')}</strong> to connect one in 10 seconds.
                </div>
              ) : (
                <div className="accounts-grid">
                  {accounts.map((acc) => {
                    const accMenuOpen = openAccountMenuId === acc.id;
                    const dotColor =
                      acc.status === 'active'
                        ? 'var(--success)'
                        : acc.status === 'rate_limited'
                          ? 'var(--warning)'
                          : 'var(--danger)';
                    return (
                      <div
                        key={acc.id}
                        className="account-item"
                        style={{
                          padding: '12px 14px',
                          borderRadius: 12,
                          background: 'var(--surface-secondary)',
                          borderColor: 'var(--border)',
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <div className="account-meta">
                          <img
                            src={acc.avatarUrl}
                            alt={acc.username}
                            className="account-avatar"
                            style={{ width: 38, height: 38 }}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                              <span className="account-name" style={{ fontSize: 14 }}>{acc.globalName || acc.username}</span>
                              <span
                                style={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: '50%',
                                  background: dotColor,
                                  display: 'inline-block',
                                  flexShrink: 0,
                                }}
                                title={
                                  acc.status === 'active'
                                    ? 'Connection healthy'
                                    : acc.status === 'rate_limited'
                                      ? 'Rate limited — cooling down'
                                      : 'Token invalid — re-verify'
                                }
                              />
                            </div>
                            <div className="account-sub mono" style={{ fontSize: 12 }}>
                              @{acc.username}
                              <span className="hide-mobile"> · {acc.id}</span>
                            </div>
                          </div>
                        </div>

                        <div className="camp-menu-wrap">
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 32, height: 32, border: 'none', background: 'transparent' }}
                            aria-label={`Account options for @${acc.username}`}
                            aria-expanded={accMenuOpen}
                            onClick={() => setOpenAccountMenuId((cur) => (cur === acc.id ? null : acc.id))}
                          >
                            <MoreVertical size={15} />
                          </button>
                          {accMenuOpen && (
                            <div className="camp-dropdown">
                              <button
                                type="button"
                                className="camp-dropdown-item"
                                disabled={busyId === acc.id}
                                onClick={() => {
                                  setOpenAccountMenuId(null);
                                  handleVerifyAccount(acc.id);
                                }}
                              >
                                <RefreshCw size={14} color="var(--text-secondary)" />
                                Re-verify Connection
                              </button>
                              <button
                                type="button"
                                className="camp-dropdown-item danger"
                                disabled={busyId === acc.id}
                                onClick={() => {
                                  setOpenAccountMenuId(null);
                                  setConfirmAction({
                                    title: 'Remove Discord Account?',
                                    message: `Disconnect @${acc.username} from Owlcast? Linked campaigns will pause.`,
                                    confirmLabel: 'Remove Account',
                                    onConfirm: () => {
                                      setConfirmAction(null);
                                      handleDeleteAccount(acc.id);
                                    },
                                  });
                                }}
                              >
                                <Trash2 size={14} />
                                Remove Account
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Owlcast Campaigns */}
            <section
              className="card anim-fade-up"
              data-tour="campaigns-section"
              style={{
                padding: '22px',
                position: 'relative',
                zIndex: openCampMenuId ? 30 : 1,
              }}
            >
              <div className="card-header" style={{ marginBottom: 16 }}>
                <div>
                  <h2 className="card-title" style={{ fontSize: 18 }}>{t(lang, 'campaignsTitle')}</h2>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {campaigns.length > 0 && (() => {
                    const anyRunning = campaigns.some((c) => c.status === 'running');
                    return (
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={handleBulkToggle}
                        className="btn btn-secondary btn-sm"
                        title={anyRunning ? 'Pause all running campaigns' : 'Start all campaigns'}
                      >
                        {anyRunning ? <Pause size={13} /> : <Play size={13} />}
                        <span>{anyRunning ? 'Pause All' : 'Start All'}</span>
                      </button>
                    );
                  })()}
                  <button
                    type="button"
                    data-tour="create-campaign"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      if (atCampaignLimit) {
                        showToast('7-day Free Trial includes up to 5 campaigns max. Buy a subscription in our Discord server.');
                        return;
                      }
                      setShowCreateCampaign(true);
                    }}
                  >
                    {atCampaignLimit ? `Campaign Limit (${campaigns.length}/${maxCampaigns})` : t(lang, 'createCampaign')}
                  </button>
                </div>
              </div>

              {/* Minimal 4-Column Summary Strip */}
              <div className="autosender-summary-bar" data-tour="stats">
                <div>
                  <div className="autosender-summary-label">Total</div>
                  <div className="autosender-summary-val">{campaigns.length}</div>
                </div>
                <div>
                  <div className="autosender-summary-label">Running</div>
                  <div className="autosender-summary-val" style={{ color: 'var(--success)' }}>{activeCount}</div>
                </div>
                <div>
                  <div className="autosender-summary-label">Failed</div>
                  <div className="autosender-summary-val" style={{ color: 'var(--danger)' }}>
                    {campaigns.reduce((sum, c) => sum + (c.failedCount || 0), 0)}
                  </div>
                </div>
                <div>
                  <div className="autosender-summary-label">Sent</div>
                  <div className="autosender-summary-val">{totalSent}</div>
                </div>
              </div>

              {campaigns.length === 0 ? (
                <div className="empty-box">
                  {t(lang, 'noCampaigns')} Click <strong>{t(lang, 'createCampaign')}</strong> to target your first channel.
                </div>
              ) : (
                <div className="autosender-campaigns-grid">
                  {campaigns.map((camp) => {
                    const acc = accounts.find((a) => a.id === camp.accountId);
                    const isRunning = camp.status === 'running';
                    const isFailed = !acc || acc.status === 'invalid' || camp.status === 'error';
                    const menuIsOpen = openCampMenuId === camp.id;
                    const intervalStr = `${camp.delayValue}${
                      camp.delayUnit === 'seconds' ? 's' : camp.delayUnit === 'minutes' ? 'm' : 'h'
                    }`;
                    const createdStr = camp.createdAt
                      ? new Date(camp.createdAt).toLocaleDateString()
                      : '—';

                    return (
                      <div key={camp.id} className="camp-card-v2">
                        {/* Header */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: 15.5, color: 'var(--text-primary)' }}>{camp.name}</strong>
                              <span
                                className={`status-dot ${
                                  isRunning
                                    ? 'status-active'
                                    : isFailed
                                      ? 'status-error'
                                      : 'status-paused'
                                }`}
                                style={{ fontSize: 11, padding: '2px 8px' }}
                              >
                                {isRunning
                                  ? t(lang, 'running')
                                  : isFailed
                                    ? 'Error'
                                    : camp.status === 'paused'
                                      ? 'Paused'
                                      : 'Stopped'}
                              </span>
                            </div>
                            <div style={{ fontSize: 12.5, color: acc ? 'var(--text-muted)' : 'var(--danger)', marginTop: 4 }}>
                              Account:{' '}
                              <span style={{ color: acc ? 'var(--text-secondary)' : 'var(--danger)' }}>
                                {acc ? acc.username : 'Missing'}
                              </span>
                            </div>
                          </div>

                          <div className="camp-menu-wrap">
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ width: 30, height: 30, border: 'none', background: 'transparent' }}
                              aria-label={`More actions for ${camp.name}`}
                              aria-expanded={menuIsOpen}
                              title="More actions"
                              onClick={() => setOpenCampMenuId((cur) => (cur === camp.id ? null : camp.id))}
                            >
                              <MoreVertical size={15} />
                            </button>
                            {menuIsOpen && (
                              <div className="camp-dropdown">
                                <button
                                  type="button"
                                  className="camp-dropdown-item"
                                  onClick={() => {
                                    setOpenCampMenuId(null);
                                    setEditingCampaign(camp);
                                  }}
                                >
                                  <Pencil size={14} color="var(--text-secondary)" />
                                  Edit Campaign
                                </button>
                                <button
                                  type="button"
                                  className="camp-dropdown-item"
                                  disabled={busyId === camp.id}
                                  onClick={() => {
                                    setOpenCampMenuId(null);
                                    handleRunNow(camp);
                                  }}
                                >
                                  <Zap size={14} color="var(--warning)" />
                                  Run Now
                                </button>
                                {camp.messages?.length > 0 && (
                                  <button
                                    type="button"
                                    className="camp-dropdown-item"
                                    onClick={() => {
                                      setOpenCampMenuId(null);
                                      setMessagesModal({
                                        campaignName: camp.name,
                                        contentMode: camp.contentMode,
                                        messages: camp.messages || [],
                                      });
                                    }}
                                  >
                                    <MessageSquare size={14} color="var(--text-secondary)" />
                                    View Messages
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="camp-dropdown-item"
                                  onClick={() => {
                                    setOpenCampMenuId(null);
                                    openChannelsModal(camp);
                                  }}
                                >
                                  <Hash size={14} color="var(--text-secondary)" />
                                  Channels ({(camp.targetChannels || []).length})
                                </button>
                                <button
                                  type="button"
                                  className="camp-dropdown-item danger"
                                  disabled={busyId === camp.id}
                                  onClick={() => {
                                    setOpenCampMenuId(null);
                                    setConfirmAction({
                                      title: 'Delete Campaign?',
                                      message: `Permanently delete "${camp.name}"? This cannot be undone.`,
                                      confirmLabel: 'Delete Campaign',
                                      onConfirm: () => {
                                        setConfirmAction(null);
                                        handleDeleteCampaign(camp.id);
                                      },
                                    });
                                  }}
                                >
                                  <Trash2 size={14} />
                                  Delete Campaign
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Minimal Metrics Grid */}
                        <div className="autosender-meta-grid">
                          <div>
                            <div className="autosender-meta-label">Messages Sent</div>
                            <div className="autosender-meta-val">{camp.sentCount || 0}</div>
                          </div>
                          <div>
                            <div className="autosender-meta-label">Failed</div>
                            <div className="autosender-meta-val" style={{ color: (camp.failedCount || 0) > 0 ? 'var(--danger)' : 'var(--text-primary)' }}>
                              {camp.failedCount || 0}
                            </div>
                          </div>
                          <div>
                            <div className="autosender-meta-label">Interval</div>
                            <div className="autosender-meta-val">{intervalStr}</div>
                          </div>
                          <div>
                            <div className="autosender-meta-label">Channels</div>
                            <button
                              type="button"
                              onClick={() => openChannelsModal(camp)}
                              style={{
                                background: 'none',
                                border: 'none',
                                padding: 0,
                                color: 'var(--text-primary)',
                                fontSize: 14,
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                              }}
                              title="Click to view Discord channel names"
                            >
                              #{(camp.targetChannels || []).length}
                            </button>
                          </div>
                          <div>
                            <div className="autosender-meta-label">{isRunning && camp.nextRunAt ? 'Next Run' : 'Created'}</div>
                            <div className="autosender-meta-val" style={{ fontSize: 13 }}>
                              {isRunning && camp.nextRunAt ? formatRelativeNext(camp.nextRunAt) : createdStr}
                            </div>
                          </div>
                        </div>

                        {(camp.lastError || isFailed) && (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              flexWrap: 'wrap',
                              fontSize: 12,
                              color: isFailed ? 'var(--danger)' : 'var(--warning)',
                              background: isFailed ? 'var(--danger-bg)' : 'var(--warning-bg)',
                              border: isFailed ? '1px solid rgba(245, 34, 45, 0.3)' : '1px solid rgba(234, 179, 8, 0.3)',
                              padding: '8px 10px',
                              borderRadius: 8,
                              wordBreak: 'break-word',
                            }}
                          >
                            <span>
                              {camp.lastError ||
                                (!acc
                                  ? 'Connected account removed. Edit campaign to re-assign.'
                                  : 'Account token invalid. Re-verify to resume.')}
                            </span>
                            {acc && acc.status === 'invalid' ? (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleVerifyAccount(acc.id)}
                              >
                                Re-verify
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setEditingCampaign(camp)}
                              >
                                Edit
                              </button>
                            )}
                          </div>
                        )}

                        {/* Full-width Bottom Toggle Button */}
                        <button
                          type="button"
                          className={`btn ${isRunning ? 'btn-secondary' : 'btn-primary'}`}
                          style={{ width: '100%', minHeight: 38, fontSize: 13.5, marginTop: 'auto', position: 'relative', zIndex: 2, cursor: 'pointer' }}
                          onClick={() => handleToggleCampaign(camp)}
                        >
                          {isRunning ? (
                            <>
                              <Pause size={14} /> Pause Campaign
                            </>
                          ) : (
                            <>
                              <Play size={14} /> Start Campaign
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Daily Usage Card */}
            <section className="card anim-fade-up" style={{ padding: '20px 22px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
                <h2 className="card-title" style={{ margin: 0, fontSize: 18 }}>Daily Usage</h2>
                <ResetCountdown label={t(lang, 'resetsIn')} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13.5, marginBottom: 8 }}>
                <span style={{ color: 'var(--text-secondary)' }}>{t(lang, 'messagesSentToday')}</span>
                <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                  {dailySent} / {hasLimit ? dailyLimit : '∞ Unlimited'}
                </span>
              </div>
              <div className="progress-track" style={{ margin: '0 0 10px' }}>
                <div className="progress-fill" style={{ width: `${dailyPct}%` }} />
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Plan: {isPremium ? 'Premium' : isTrial ? 'Free Trial (7 Days)' : (user.plan || 'Standard')}
              </div>
            </section>

            {/* Standalone DM Auto-Responder (Premium, Collapsible Dropdown) */}
            <section className="card anim-fade-up" data-tour="auto-responder" style={{ padding: 0, overflow: 'hidden' }}>
              <button
                type="button"
                className="accordion-trigger"
                onClick={() => setArOpen((prev) => !prev)}
                aria-expanded={arOpen}
                style={{ padding: '20px 22px', width: '100%', textAlign: 'left' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, width: '100%' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <MessageCircle size={18} color="var(--accent-amber)" />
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
                          background: 'rgba(216, 172, 85, 0.14)',
                          color: 'var(--accent-amber)',
                          border: '1px solid rgba(216, 172, 85, 0.32)',
                        }}
                      >
                        <Crown size={11} />
                        PREMIUM
                      </span>
                      {isPremium && (
                        <span
                          className={`status-dot ${arEnabled ? 'status-active' : 'status-idle'}`}
                          style={{ fontSize: 11 }}
                        >
                          {arEnabled && <span className="live-dot" />}
                          {arEnabled ? 'Enabled' : 'Disabled'}
                        </span>
                      )}
                    </div>
                    <p className="card-subtitle hide-mobile" style={{ margin: '5px 0 0', fontWeight: 400 }}>
                      Auto-reply to incoming 1-on-1 Direct Messages with a natural delay and per-user cooldown.
                    </p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                    <span
                      className="stat-chip hide-mobile"
                      style={{ fontSize: 12, padding: '5px 10px', color: 'var(--text-primary)' }}
                    >
                      <Sliders size={12} color="var(--accent-blue)" />
                      {arOpen ? 'Hide' : 'Configure'}
                    </span>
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
                          DM Auto-Responder is a Premium feature (<strong>$4.99 / 2 weeks</strong>). Create a
                          ticket in our Discord server to buy a subscription and unlock automatic DM replies.
                        </span>
                        <a
                          href={DISCORD_INVITE_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-primary btn-sm"
                          style={{ textDecoration: 'none' }}
                        >
                          <Lock size={13} />
                          Buy in Discord ($4.99 / 2w)
                        </a>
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

                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className={`btn btn-sm ${arMode === 'static' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setArMode('static')}
                          >
                            Static Reply
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm ${arMode === 'ai' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setArMode('ai')}
                          >
                            <Sparkles size={13} />
                            AI Conversation Mode
                          </button>
                        </div>

                        {arMode === 'ai' ? (
                          <>
                            <div className="form-group" style={{ marginBottom: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                                <label className="form-label" style={{ margin: 0 }}>
                                  AI Persona &amp; Instructions
                                </label>
                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                  {[
                                    {
                                      label: 'Chill Trader',
                                      text: 'Be chill and friendly like a normal Discord trader. Keep replies short, take jokes casually, ask what they are offering, and keep the chat moving until I reply.',
                                    },
                                    {
                                      label: 'Playful / Jokes',
                                      text: 'Sound like a laid-back friend on Discord. Laugh along with jokes or memes, keep the banter natural, and casually remind them I will check the offer in a bit.',
                                    },
                                    {
                                      label: 'Shop / Promo',
                                      text: 'Be helpful and casual. Answer basic questions about stock/prices, keep them interested without sounding like a bot, and let them know I will hop in shortly.',
                                    },
                                  ].map((preset) => (
                                    <button
                                      key={preset.label}
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      style={{ fontSize: 11.5, padding: '3px 9px' }}
                                      onClick={() => setArAiPrompt(preset.text)}
                                    >
                                      {preset.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <textarea
                                className="textarea"
                                style={{ minHeight: 82 }}
                                placeholder="e.g. Sound like a normal chill Discord trader, take jokes playfully, keep the chat moving using recent DM history until I step in."
                                value={arAiPrompt}
                                onChange={(e) => setArAiPrompt(e.target.value)}
                                required={arEnabled && arMode === 'ai' && !arMessage.trim()}
                              />
                              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
                                Reads the last 10 DM messages for context and automatically pauses for that user as soon as you reply manually.
                              </div>
                            </div>

                            <div className="form-row">
                              <div className="form-group" style={{ marginBottom: 0 }}>
                                <label className="form-label">Max AI Replies per Chat (1–30)</label>
                                <input
                                  type="number"
                                  min={1}
                                  max={30}
                                  className="input"
                                  value={arMaxTurns}
                                  onChange={(e) => setArMaxTurns(e.target.value)}
                                />
                              </div>
                              <div className="form-group" style={{ marginBottom: 0 }}>
                                <label className="form-label">Fallback Static Reply (Optional)</label>
                                <input
                                  type="text"
                                  className="input"
                                  placeholder="Used if AI is unavailable"
                                  value={arMessage}
                                  onChange={(e) => setArMessage(e.target.value)}
                                />
                              </div>
                            </div>

                            <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={arStopOnOwner}
                                onChange={(e) => setArStopOnOwner(e.target.checked)}
                              />
                              <span>Stop AI automatically in a DM as soon as I send a manual reply</span>
                            </label>
                          </>
                        ) : (
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label">Custom DM Auto-Reply Message</label>
                            <textarea
                              className="textarea"
                              style={{ minHeight: 72 }}
                              placeholder="e.g. check my bio / dm @main"
                              value={arMessage}
                              onChange={(e) => setArMessage(e.target.value)}
                              required={arEnabled && arMode === 'static'}
                            />
                          </div>
                        )}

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
                className="footer-link"
              >
                Docs
              </button>
              <button
                type="button"
                onClick={() => onNavigate('faq')}
                className="footer-link"
              >
                FAQ
              </button>
              <button
                type="button"
                onClick={() => onNavigate('changelog')}
                className="footer-link"
              >
                Changelog
              </button>
              <a
                href={DISCORD_INVITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="footer-link"
                style={{ textDecoration: 'none' }}
              >
                Discord Support
              </a>
              <a
                href="https://discord.gg/pPADBjhCas"
                target="_blank"
                rel="noopener noreferrer"
                className="footer-link"
                style={{ textDecoration: 'none' }}
              >
                Discord
              </a>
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
          onCreated={(saved) => {
            const wasEdit = Boolean(editingCampaign);
            loadEpochRef.current += 1;
            lastMutationAtRef.current = Date.now();
            if (saved?.id) {
              setCampaigns((prev) => {
                const exists = prev.some((c) => c.id === saved.id);
                return exists
                  ? prev.map((c) => (c.id === saved.id ? saved : c))
                  : [saved, ...prev];
              });
            }
            loadAll(false);
            showToast(wasEdit ? 'Campaign updated' : 'Campaign created & started');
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

      {user.referralCode && (
        <button
          type="button"
          className="floating-gift-btn"
          onClick={() => setShowReferralModal(true)}
          title={`Refer & Earn (+${rewardDays} Days / Invite)`}
          aria-label="Open Refer & Earn rewards"
        >
          <Gift size={22} />
        </button>
      )}

      {showReferralModal && user.referralCode && (
        <div className="modal-backdrop" onClick={() => setShowReferralModal(false)}>
          <div className="modal-panel anim-fade-up" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header" style={{ marginBottom: 12 }}>
              <div>
                <div className="pill-tag" style={{ marginBottom: 6 }}>
                  <Gift size={12} color="var(--primary)" />
                  {user.referralCount || 0} invited · {(user.referralCount || 0) * rewardDays} bonus days
                </div>
                <h3 className="modal-title">Refer &amp; Earn (+{rewardDays} Days / Invite)</h3>
                <p className="modal-desc">
                  Share your code or invite link. When a friend enters it after joining, both of you receive +{rewardDays} days of access.
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowReferralModal(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div
                className="mono"
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: 'var(--input-bg)',
                  border: '1px solid var(--border)',
                  fontSize: 12.5,
                  color: 'var(--text-primary)',
                  wordBreak: 'break-all',
                }}
              >
                {`${window.location.origin}/?ref=${user.referralCode}`}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => {
                    const link = `${window.location.origin}/?ref=${user.referralCode}`;
                    if (navigator.clipboard?.writeText) {
                      navigator.clipboard.writeText(link).catch(() => {});
                    }
                    setRefCopied(true);
                    showToast(`Copied invite link (${user.referralCode})`);
                    setTimeout(() => setRefCopied(false), 2000);
                  }}
                >
                  {refCopied ? <Check size={14} /> : <Copy size={14} />}
                  {refCopied ? 'Copied!' : `Copy Link (${user.referralCode})`}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowReferralModal(false)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {!isAdmin && !user.referralPrompted && !user.referredBy && (
        <div className="modal-backdrop">
          <div className="modal-panel anim-fade-up" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header" style={{ marginBottom: 12 }}>
              <div>
                <div className="pill-tag" style={{ marginBottom: 6 }}>
                  <Gift size={12} color="var(--primary)" />
                  Referral Bonus
                </div>
                <h3 className="modal-title">Were you invited by someone?</h3>
                <p className="modal-desc">
                  Enter their referral code to get +{rewardDays} bonus days for both of you, or skip to continue.
                </p>
              </div>
            </div>

            {refError && <div className="error-banner" style={{ marginBottom: 12 }}>{refError}</div>}

            <form onSubmit={handleClaimReferral} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input
                type="text"
                className="input mono"
                placeholder="e.g. OWL-A1B2C3"
                value={refCodeInput}
                onChange={(e) => setRefCodeInput(e.target.value.toUpperCase())}
                disabled={refBusy}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ flex: 1 }}
                  disabled={refBusy}
                  onClick={handleSkipReferral}
                >
                  Skip
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  disabled={refBusy || !refCodeInput.trim()}
                >
                  {refBusy ? 'Applying…' : `Apply (+${rewardDays} Days)`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
