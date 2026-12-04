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
  Ticket,
  MessageSquare,
  CheckCircle2,
  XCircle,
  Crown,
  Activity,
  Download,
  Globe,
  Play,
  Pause,
  Send,
  Hash,
  Plus,
  TrendingUp,
  Server,
  Award,
  Zap,
} from 'lucide-react';
import { api } from '../api.js';
import { ConfirmModal } from './ConfirmModal.jsx';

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

const QUICK_REPLIES = [
  'Access approved! Refresh or open your Dashboard with Discord.',
  'Please share your Discord server use-case so we can review your request.',
  'Your invite duration has been extended. Refresh and sign in again.',
];

export function AdminPanel({ activeTab = 'overview', onTabChange }) {
  const [users, setUsers] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [adminIp, setAdminIp] = useState('');
  const [adminStats, setAdminStats] = useState({});
  const [funnel, setFunnel] = useState({
    dailyActiveTrials: 0,
    activeTrials: 0,
    expiredTrials: 0,
    totalTrials: 0,
    paidUsers: 0,
    conversionRate: 0,
  });
  const [topReferrers, setTopReferrers] = useState([]);
  const [adminCampaigns, setAdminCampaigns] = useState([]);
  const [recentLogs, setRecentLogs] = useState([]);

  // Proxy Pool state
  const [proxyList, setProxyList] = useState([]);
  const [proxyTotal, setProxyTotal] = useState(0);
  const [proxyHealth, setProxyHealth] = useState(null);
  const [proxyAddInput, setProxyAddInput] = useState('');
  const [proxySearch, setProxySearch] = useState('');
  const [proxyBusy, setProxyBusy] = useState(false);

  // Invite form
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [boundIp, setBoundIp] = useState('');
  const [durationPreset, setDurationPreset] = useState('7');
  const [customDays, setCustomDays] = useState('14');
  const [dailyLimit, setDailyLimit] = useState('0');

  // User filters & inline editor
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [editingLimitId, setEditingLimitId] = useState(null);
  const [editingLimitVal, setEditingLimitVal] = useState('0');
  const [editingIpId, setEditingIpId] = useState(null);
  const [editingIpVal, setEditingIpVal] = useState('');

  // Live Monitor state
  const [monitorSearch, setMonitorSearch] = useState('');

  // Referrals state
  const [referralConfig, setReferralConfig] = useState({ rewardDays: 2, maxReferrals: 10 });
  const [rewardDaysInput, setRewardDaysInput] = useState('2');
  const [maxReferralsInput, setMaxReferralsInput] = useState('10');
  const [referralConfigDirty, setReferralConfigDirty] = useState(false);
  const [referralEdges, setReferralEdges] = useState([]);
  const [referralSearch, setReferralSearch] = useState('');
  const [editingCodeUserId, setEditingCodeUserId] = useState(null);
  const [editingCodeVal, setEditingCodeVal] = useState('');
  const [savingReferral, setSavingReferral] = useState(false);

  // Ticket workspace state
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketCategory, setTicketCategory] = useState('all'); // all | access | support
  const [ticketFilter, setTicketFilter] = useState('all'); // all | open | replied | approved | closed
  const [ticketSort, setTicketSort] = useState('newest'); // newest | oldest | updated
  const [ticketPage, setTicketPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [focusedTicketId, setFocusedTicketId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  const [grantDays, setGrantDays] = useState('14');
  const [grantLimit, setGrantLimit] = useState('0');
  const [grantPlan, setGrantPlan] = useState('INVITED');

  const [loading, setLoading] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [confirmAction, setConfirmAction] = useState(null);
  const [issuedCreds, setIssuedCreds] = useState(null);
  const [copied, setCopied] = useState(false);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3000);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [uRes, tRes, rRes, pRes] = await Promise.all([
        api.adminListUsers(),
        api.adminListTickets(),
        api.adminGetReferrals().catch(() => null),
        api.adminGetProxies().catch(() => null),
      ]);
      const tList = tRes.tickets || [];
      setUsers(uRes.users || []);
      setAdminIp(uRes.adminIp || '');
      setAdminStats(uRes.stats || {});
      if (uRes.funnel) setFunnel(uRes.funnel);
      if (uRes.topReferrers) setTopReferrers(uRes.topReferrers);
      setAdminCampaigns(uRes.campaigns || []);
      setRecentLogs(uRes.recentLogs || []);
      setTickets(tList);
      setFocusedTicketId((cur) => {
        if (cur && tList.some((x) => x.id === cur)) return cur;
        return tList[0]?.id || null;
      });
      if (rRes) {
        const rd = rRes.rewardDays || 2;
        const mc = rRes.maxReferrals || 10;
        setReferralConfig({ rewardDays: rd, maxReferrals: mc });
        if (!referralConfigDirty) {
          setRewardDaysInput(String(rd));
          setMaxReferralsInput(String(mc));
        }
        setReferralEdges(rRes.referrals || []);
      }
      if (pRes) {
        setProxyList(pRes.proxies || []);
        setProxyTotal(pRes.total || 0);
        if (pRes.lastHealth) setProxyHealth(pRes.lastHealth);
      }
    } catch (err) {
      setError(err.message);
    }
  }, [referralConfigDirty]);

  useEffect(() => {
    loadAll();
    const poll = setInterval(loadAll, 8000);
    return () => clearInterval(poll);
  }, [loadAll]);

  async function handleSaveReferralConfig(e) {
    e.preventDefault();
    const rd = Number.parseInt(rewardDaysInput, 10);
    const mc = Number.parseInt(maxReferralsInput, 10);
    if (!Number.isFinite(rd) || rd < 1 || rd > 365) {
      setError('Days per invite must be between 1 and 365.');
      return;
    }
    if (!Number.isFinite(mc) || mc < 1 || mc > 1000) {
      setError('Max referrals must be between 1 and 1000.');
      return;
    }
    setSavingReferral(true);
    setError('');
    try {
      const res = await api.adminUpdateReferrals({
        action: 'set_config',
        rewardDays: rd,
        maxReferrals: mc,
      });
      setReferralConfig({ rewardDays: res.rewardDays || rd, maxReferrals: res.maxReferrals || mc });
      setRewardDaysInput(String(res.rewardDays || rd));
      setMaxReferralsInput(String(res.maxReferrals || mc));
      setReferralConfigDirty(false);
      showToast(`Referral reward updated to +${res.rewardDays || rd} days / invite`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingReferral(false);
    }
  }

  async function handleSaveUserReferralCode(userId) {
    const code = editingCodeVal.trim();
    if (!code) {
      setError('Referral code cannot be empty.');
      return;
    }
    setSavingReferral(true);
    setError('');
    try {
      const res = await api.adminUpdateReferrals({
        action: 'set_user_code',
        userId,
        code,
      });
      setEditingCodeUserId(null);
      setEditingCodeVal('');
      showToast(`Updated referral code to ${res.code || code.toUpperCase()}`);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingReferral(false);
    }
  }

  async function handleCheckProxies() {
    setProxyBusy(true);
    setError('');
    try {
      const res = await api.adminUpdateProxies({ action: 'check' });
      setProxyList(res.proxies || []);
      setProxyTotal(res.total || 0);
      if (res.lastHealth) {
        setProxyHealth(res.lastHealth);
        showToast(`Proxy check complete: ${res.lastHealth.healthy}/${res.lastHealth.total} healthy`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setProxyBusy(false);
    }
  }

  async function handleAddProxies(e) {
    e.preventDefault();
    if (!proxyAddInput.trim()) return;
    setProxyBusy(true);
    setError('');
    try {
      const res = await api.adminUpdateProxies({ action: 'add', proxies: proxyAddInput });
      setProxyList(res.proxies || []);
      setProxyTotal(res.total || 0);
      setProxyHealth(res.lastHealth || null);
      setProxyAddInput('');
      showToast(`Added ${res.added || 0} proxy(s) to pool (${res.total} total)`);
    } catch (err) {
      setError(err.message);
    } finally {
      setProxyBusy(false);
    }
  }

  async function handleRemoveProxy(entry) {
    setProxyBusy(true);
    setError('');
    try {
      const res = await api.adminUpdateProxies({ action: 'remove', entry });
      setProxyList(res.proxies || []);
      setProxyTotal(res.total || 0);
      setProxyHealth(res.lastHealth || null);
      showToast(`Removed proxy (${res.total} remaining)`);
    } catch (err) {
      setError(err.message);
    } finally {
      setProxyBusy(false);
    }
  }

  async function handleResetProxies() {
    setProxyBusy(true);
    setError('');
    try {
      const res = await api.adminUpdateProxies({ action: 'reset' });
      setProxyList(res.proxies || []);
      setProxyTotal(res.total || 0);
      setProxyHealth(res.lastHealth || null);
      showToast(`Reset proxy pool to default (${res.total} proxies)`);
    } catch (err) {
      setError(err.message);
    } finally {
      setProxyBusy(false);
    }
  }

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
      loadAll();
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
      loadAll();
      showToast(`Generated new password for ${u.email}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSetDuration(u, days) {
    setError('');
    try {
      await api.adminUpdateUser(u.id, { action: 'set_duration', durationDays: days });
      loadAll();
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
      loadAll();
      showToast(clean === 0 ? `${u.email} limit set to Unlimited` : `${u.email} limit set to ${clean}/day`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSetPlan(u, nextPlan) {
    setError('');
    try {
      await api.adminUpdateUser(u.id, { action: 'set_plan', plan: nextPlan });
      loadAll();
      showToast(`${u.email} plan set to ${nextPlan}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleRevoke(u) {
    setError('');
    try {
      await api.adminUpdateUser(u.id, { action: 'toggle_revoke' });
      loadAll();
      showToast(u.revoked ? `Restored ${u.email}` : `Revoked ${u.email}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteUser(u) {
    setError('');
    try {
      await api.adminDeleteUser(u.id);
      loadAll();
      showToast(`Removed ${u.email}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleTicketReply(ticket) {
    setError('');
    try {
      await api.adminUpdateTicket(ticket.id, { action: 'reply', reply: replyText });
      setReplyText('');
      loadAll();
      showToast(`Replied to ${ticket.id}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleGrantFromTicket(ticket) {
    setError('');
    const days = Math.max(0, Number(grantDays) || 0);
    const lim = Math.max(0, Number(grantLimit) || 0);
    try {
      const res = await api.adminUpdateTicket(ticket.id, {
        action: 'grant_access',
        durationDays: days,
        dailyLimit: lim,
        plan: grantPlan,
        reply: replyText,
      });
      setIssuedCreds(null);
      const label = res.user?.discordUsername
        ? `@${res.user.discordUsername}`
        : res.user?.name || ticket.email;
      showToast(`Approved ${label} (${grantPlan === 'PREMIUM' ? 'Premium' : 'Standard'}) — Dashboard access granted!`);
      setReplyText('');
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCloseTicket(ticket) {
    setError('');
    try {
      await api.adminUpdateTicket(ticket.id, { action: 'close' });
      loadAll();
      showToast(`Closed ${ticket.id}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleReopenTicket(ticket) {
    setError('');
    try {
      await api.adminUpdateTicket(ticket.id, { action: 'reopen' });
      loadAll();
      showToast(`Reopened ${ticket.id}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleBulkReopen() {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setError('');
    try {
      await Promise.all(selectedIds.map((id) => api.adminUpdateTicket(id, { action: 'reopen' })));
      setSelectedIds([]);
      loadAll();
      showToast(`Reopened ${selectedIds.length} ticket(s)`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleDeleteTicket(ticket) {
    setError('');
    try {
      await api.adminDeleteTicket(ticket.id);
      setSelectedIds((prev) => prev.filter((id) => id !== ticket.id));
      loadAll();
      showToast(`Deleted ${ticket.id}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleBulkClose() {
    if (selectedIds.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    try {
      await Promise.all(
        selectedIds.map((id) => api.adminUpdateTicket(id, { action: 'close' }).catch(() => {}))
      );
      showToast(`Closed ${selectedIds.length} ticket(s)`);
      setSelectedIds([]);
      loadAll();
    } finally {
      setBulkBusy(false);
    }
  }

  function requestBulkDelete() {
    if (selectedIds.length === 0 || bulkBusy) return;
    setConfirmAction({
      title: `Delete ${selectedIds.length} Ticket(s)?`,
      message: 'Selected tickets will be permanently removed.',
      confirmLabel: 'Delete Selected',
      onConfirm: () => {
        setConfirmAction(null);
        handleBulkDelete();
      },
    });
  }

  async function handleBulkDelete() {
    if (selectedIds.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    try {
      await Promise.all(selectedIds.map((id) => api.adminDeleteTicket(id).catch(() => {})));
      showToast(`Deleted ${selectedIds.length} ticket(s)`);
      setSelectedIds([]);
      loadAll();
    } finally {
      setBulkBusy(false);
    }
  }

  function toggleSelect(id) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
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
  const openTicketsCount = tickets.filter((t) => t.status === 'open').length;

  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (q && !u.email.toLowerCase().includes(q) && !u.name.toLowerCase().includes(q)) {
      return false;
    }
    const exp = formatExpiry(u.expiresAt);
    if (filter === 'active') return !u.revoked && exp !== 'Expired';
    if (filter === 'premium') return u.plan === 'PREMIUM';
    if (filter === 'revoked') return u.revoked;
    if (filter === 'expired') return exp === 'Expired';
    return true;
  });

  async function handleSetBoundIp(user, ipVal) {
    setError('');
    try {
      await api.adminUpdateUser(user.id, { action: 'set_ip', boundIp: String(ipVal || '').trim() });
      setEditingIpId(null);
      loadAll();
      showToast(ipVal.trim() ? `Bound ${user.email} to ${ipVal.trim()}` : `Cleared IP lock for ${user.email}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleAdminCampaign(camp) {
    setError('');
    const nextStatus = camp.status === 'running' ? 'paused' : 'running';
    try {
      await api.adminUpdateCampaign(camp.id, { status: nextStatus });
      loadAll();
      showToast(`${nextStatus === 'paused' ? 'Paused' : 'Started'} "${camp.name}"`);
    } catch (err) {
      setError(err.message);
    }
  }

  function handleExportUsersCsv() {
    const header = ['Email', 'Name', 'Plan', 'Status', 'ExpiresAt', 'DailyLimit', 'BoundIP'];
    const rows = users.map((u) => {
      const exp = formatExpiry(u.expiresAt);
      const status = u.revoked ? 'Revoked' : exp === 'Expired' ? 'Expired' : 'Active';
      return [
        u.email,
        u.name,
        u.plan || 'INVITED',
        status,
        u.expiresAt || 'Lifetime',
        u.dailyLimit > 0 ? String(u.dailyLimit) : 'Unlimited',
        u.boundIp || '',
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',');
    });
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `owlcast-users-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported users CSV');
  }

  const ticketCounts = {
    all: tickets.length,
    open: tickets.filter((t) => t.status === 'open').length,
    replied: tickets.filter((t) => t.status === 'replied').length,
    approved: tickets.filter((t) => t.status === 'approved').length,
    closed: tickets.filter((t) => t.status === 'closed').length,
    unread: tickets.filter((t) => t.unreadByAdmin).length,
  };

  const filteredTickets = tickets
    .filter((t) => {
      if (ticketFilter !== 'all' && t.status !== ticketFilter) return false;
      if (ticketCategory !== 'all' && t.category !== ticketCategory) return false;
      const q = ticketSearch.trim().toLowerCase();
      if (!q) return true;
      const matched = users.find(
        (u) =>
          (t.userId && u.id === t.userId) ||
          (t.discordId && u.discordId === t.discordId) ||
          u.email?.toLowerCase() === t.email?.toLowerCase()
      );
      return (
        t.id.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        (matched?.discordUsername && matched.discordUsername.toLowerCase().includes(q)) ||
        (matched?.name && matched.name.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => {
      if (ticketSort === 'oldest') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (ticketSort === 'updated') {
        return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime();
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const TICKETS_PER_PAGE = 12;
  const totalTicketPages = Math.max(1, Math.ceil(filteredTickets.length / TICKETS_PER_PAGE));
  const safeTicketPage = Math.min(ticketPage, totalTicketPages);
  const pagedTickets = filteredTickets.slice(
    (safeTicketPage - 1) * TICKETS_PER_PAGE,
    safeTicketPage * TICKETS_PER_PAGE
  );

  const activeTicket =
    filteredTickets.find((t) => t.id === focusedTicketId) || pagedTickets[0] || null;

  const allVisibleSelected =
    filteredTickets.length > 0 && filteredTickets.every((t) => selectedIds.includes(t.id));

  function toggleSelectAll() {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredTickets.map((t) => t.id));
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {toast && <div className="floating-toast">{toast}</div>}

      {/* KPI Strip */}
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
              Open Tickets
            </span>
            <Ticket size={15} color="#60a5fa" />
          </div>
          <div style={{ fontSize: 26, fontWeight: 700 }}>{ticketCounts.open}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
            {ticketCounts.all} total · {ticketCounts.unread} unread
          </div>
        </div>

        <div className="card" style={{ padding: '16px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
              Active Users
            </span>
            <Users size={15} color="#4ade80" />
          </div>
          <div style={{ fontSize: 26, fontWeight: 700 }}>{activeUsersCount}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
            of {invitedUsers.length} invited · {adminStats.premiumUsers || 0} Premium
          </div>
        </div>

        <div className="card" style={{ padding: '16px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
              Running Campaigns
            </span>
            <Activity size={15} color="#fbbf24" />
          </div>
          <div style={{ fontSize: 26, fontWeight: 700 }}>{adminStats.activeCampaigns || 0}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
            {adminStats.totalCampaigns || 0} total · {adminStats.totalMessagesSent || 0} sent
          </div>
        </div>

        <div className="card" style={{ padding: '16px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
              Ticket Statuses
            </span>
            <CheckCircle2 size={15} color="#36C98F" />
          </div>
          <div style={{ fontSize: 26, fontWeight: 700 }}>{ticketCounts.approved}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
            Approved · {ticketCounts.replied} Replied · {ticketCounts.closed} Closed
          </div>
        </div>
      </section>

      {error && <div className="error-banner">{error}</div>}

      {activeTab === 'overview' && (
        <>
          {/* Admin Command Center Header */}
          <section
            className="card anim-fade-up"
            style={{
              padding: '20px 22px',
              background: 'linear-gradient(135deg, rgba(74, 131, 255, 0.08), rgba(23, 23, 23, 0.95))',
              borderColor: 'rgba(74, 131, 255, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="pill-tag" style={{ marginBottom: 0 }}>
                  <Zap size={12} color="#4A83FF" />
                  Owlcast Command Center
                </span>
                <span className="pill mono" style={{ fontSize: 11.5 }}>
                  Admin IP: {adminIp || '—'}
                </span>
              </div>
              <h1 style={{ fontSize: 21, fontWeight: 700, margin: '8px 0 4px' }}>
                Platform Revenue, Funnel &amp; Infrastructure
              </h1>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                Real-time trial conversions, referral growth, proxy pool health, and platform message volume.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onTabChange?.('users')}
              >
                <Users size={13} /> Manage Users
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onTabChange?.('referrals')}
              >
                <Award size={13} /> Referrals
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onTabChange?.('proxies')}
              >
                <Server size={13} /> Proxy Pool ({proxyTotal})
              </button>
            </div>
          </section>

          {/* Revenue & Conversion Funnel + Proxy Pool Health */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: 16,
            }}
          >
            {/* Conversion Funnel Card */}
            <section className="card" style={{ padding: '20px' }}>
              <div className="section-header" style={{ marginBottom: 14 }}>
                <div>
                  <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <TrendingUp size={16} color="#4A83FF" />
                    Revenue &amp; Conversion Funnel
                  </h2>
                  <p className="section-subtitle">
                    Trial-to-paid conversion performance &amp; 24h active trial velocity.
                  </p>
                </div>
                <span
                  className="pill"
                  style={{
                    background: 'rgba(54, 201, 143, 0.14)',
                    borderColor: 'rgba(54, 201, 143, 0.35)',
                    color: '#36C98F',
                    fontWeight: 700,
                  }}
                >
                  {funnel.conversionRate || 0}% Conv.
                </span>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 10,
                  marginBottom: 16,
                }}
              >
                <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--surface-secondary)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>Daily Active Trials (24h)</div>
                  <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2, color: '#60a5fa' }}>
                    {funnel.dailyActiveTrials || 0}
                  </div>
                </div>
                <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--surface-secondary)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>Paid / Invited Users</div>
                  <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2, color: '#fbbf24' }}>
                    {funnel.paidUsers || 0}
                  </div>
                </div>
                <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--surface-secondary)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>Active vs Expired Trials</div>
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
                    <span style={{ color: '#4ade80' }}>{funnel.activeTrials || 0} active</span>
                    <span style={{ color: 'var(--text-muted)', margin: '0 6px' }}>·</span>
                    <span style={{ color: '#f87171' }}>{funnel.expiredTrials || 0} expired</span>
                  </div>
                </div>
                <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--surface-secondary)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>Messages Sent Platform-Wide</div>
                  <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2 }}>
                    {(adminStats.totalMessagesSent || 0).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Funnel Progress Bar */}
              {(() => {
                const total = Math.max(1, (funnel.totalTrials || 0) + (funnel.paidUsers || 0));
                const paidPct = Math.round(((funnel.paidUsers || 0) / total) * 100);
                const activePct = Math.round(((funnel.activeTrials || 0) / total) * 100);
                const expPct = Math.max(0, 100 - paidPct - activePct);
                return (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 6 }}>
                      <span>Paid ({paidPct}%)</span>
                      <span>Active Trial ({activePct}%)</span>
                      <span>Expired ({expPct}%)</span>
                    </div>
                    <div style={{ display: 'flex', height: 8, borderRadius: 999, overflow: 'hidden', background: 'rgba(255,255,255,0.06)' }}>
                      <div style={{ width: `${paidPct}%`, background: '#fbbf24' }} />
                      <div style={{ width: `${activePct}%`, background: '#4A83FF' }} />
                      <div style={{ width: `${expPct}%`, background: 'rgba(248, 113, 113, 0.55)' }} />
                    </div>
                  </div>
                );
              })()}
            </section>

            {/* Proxy Pool Health Monitor Widget */}
            <section className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
              <div>
                <div className="section-header" style={{ marginBottom: 14 }}>
                  <div>
                    <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Server size={16} color="#36C98F" />
                      Proxy Pool Health Monitor
                    </h2>
                    <p className="section-subtitle">
                      Live REST proxy pool status, latency, and Discord reachability.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={proxyBusy}
                    onClick={handleCheckProxies}
                  >
                    <RefreshCw size={13} className={proxyBusy ? 'spin' : ''} />
                    {proxyBusy ? 'Checking...' : 'Check Now'}
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                    gap: 10,
                  }}
                >
                  <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--surface-secondary)', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>Pooled Proxies</div>
                    <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2 }}>{proxyTotal}</div>
                  </div>
                  <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--surface-secondary)', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>Healthy</div>
                    <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2, color: '#36C98F' }}>
                      {proxyHealth ? `${proxyHealth.healthy}/${proxyHealth.total}` : '—'}
                    </div>
                  </div>
                  <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--surface-secondary)', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>Avg Latency</div>
                    <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2, color: '#60a5fa' }}>
                      {proxyHealth ? `${proxyHealth.avgLatencyMs}ms` : '—'}
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {proxyHealth?.checkedAt
                    ? `Last checked: ${new Date(proxyHealth.checkedAt).toLocaleTimeString()}`
                    : 'Run a health check to test all proxies against Discord API.'}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onTabChange?.('proxies')}
                >
                  Add / Remove Proxies →
                </button>
              </div>
            </section>
          </div>

          {/* Top Referrers Leaderboard + Recent Activity */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: 16,
            }}
          >
            <section className="card" style={{ padding: '20px' }}>
              <div className="section-header" style={{ marginBottom: 12 }}>
                <div>
                  <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Award size={16} color="#fbbf24" />
                    Top Referrers Leaderboard
                  </h2>
                  <p className="section-subtitle">
                    Users driving the most verified trial invites.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onTabChange?.('referrals')}
                >
                  View All →
                </button>
              </div>

              {topReferrers.length === 0 ? (
                <p className="empty-state">No referral invites recorded yet.</p>
              ) : (
                <div className="account-list">
                  {topReferrers.slice(0, 6).map((ref, idx) => (
                    <div key={ref.id} className="account-item" style={{ padding: '10px 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <span
                          className="pill mono"
                          style={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            color: idx === 0 ? '#fbbf24' : 'var(--text-secondary)',
                          }}
                        >
                          #{idx + 1}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                            {ref.name || ref.email}
                            {ref.discordUsername && (
                              <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginLeft: 6 }}>
                                @{ref.discordUsername}
                              </span>
                            )}
                          </div>
                          <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {ref.referralCode}
                          </div>
                        </div>
                      </div>
                      <span className="pill" style={{ fontSize: 12, flexShrink: 0 }}>
                        {ref.referralCount} invited · +{ref.bonusDays}d
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card" style={{ padding: '20px' }}>
              <div className="section-header" style={{ marginBottom: 12 }}>
                <div>
                  <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Activity size={16} color="#4A83FF" />
                    Recent Platform Activity
                  </h2>
                  <p className="section-subtitle">
                    Latest campaign dispatches across all users.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onTabChange?.('monitor')}
                >
                  Live Monitor →
                </button>
              </div>

              {recentLogs.length === 0 ? (
                <p className="empty-state">No recent campaign logs yet.</p>
              ) : (
                <div className="account-list" style={{ maxHeight: 300, overflowY: 'auto' }}>
                  {recentLogs.slice(0, 8).map((l) => (
                    <div key={l.id} className="account-item" style={{ padding: '9px 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
                        <span
                          className={`status-dot ${
                            l.status === 'sent'
                              ? 'status-active'
                              : l.status === 'rate_limited'
                                ? 'status-paused'
                                : 'status-error'
                          }`}
                        >
                          {l.status}
                        </span>
                        <strong style={{ fontSize: 13 }}>{l.campaignName}</strong>
                        <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          @{l.accountUsername}
                        </span>
                      </div>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0 }}>
                        {new Date(l.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {activeTab === 'proxies' && (
        <>
          <section className="card">
            <div className="section-header" style={{ marginBottom: 14 }}>
              <div>
                <h2 className="section-title">Proxy Pool Health &amp; Management</h2>
                <p className="section-subtitle">
                  Test, add, or remove REST proxies without editing code or restarting the server.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={proxyBusy}
                  onClick={handleCheckProxies}
                >
                  <RefreshCw size={13} className={proxyBusy ? 'spin' : ''} />
                  {proxyBusy ? 'Testing All...' : 'Run Health Check'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={proxyBusy}
                  onClick={handleResetProxies}
                >
                  Reset Default Pool
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: 10,
                marginBottom: 16,
              }}
            >
              <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--surface-secondary)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>Active Pool Size</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2 }}>{proxyTotal}</div>
              </div>
              <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--surface-secondary)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>Healthy Proxies</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2, color: '#36C98F' }}>
                  {proxyHealth ? proxyHealth.healthy : '—'}
                </div>
              </div>
              <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--surface-secondary)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>Failed / Timeout</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2, color: '#f87171' }}>
                  {proxyHealth ? proxyHealth.failed : '—'}
                </div>
              </div>
              <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--surface-secondary)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>Avg Latency</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2, color: '#60a5fa' }}>
                  {proxyHealth ? `${proxyHealth.avgLatencyMs}ms` : '—'}
                </div>
              </div>
            </div>

            <form onSubmit={handleAddProxies} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label className="label" htmlFor="add-proxies-input">
                Add Proxies (one per line or comma-separated: <span className="mono">ip:port:user:pass</span>, <span className="mono">ip:port</span>, or <span className="mono">http://user:pass@ip:port</span>)
              </label>
              <textarea
                id="add-proxies-input"
                className="input mono"
                rows={3}
                placeholder="45.38.107.97:6014:user:pass&#10;198.23.243.226:6361:user:pass"
                value={proxyAddInput}
                onChange={(e) => setProxyAddInput(e.target.value)}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary btn-sm" disabled={proxyBusy || !proxyAddInput.trim()}>
                  <Plus size={13} /> Add to Pool
                </button>
              </div>
            </form>
          </section>

          <section className="card">
            <div className="section-header" style={{ marginBottom: 14 }}>
              <div>
                <h2 className="section-title">Pooled Proxies ({proxyList.length})</h2>
                <p className="section-subtitle">
                  Each connected Discord account deterministically hashes to a proxy in this pool.
                </p>
              </div>
              <input
                className="input"
                style={{ maxWidth: 240 }}
                placeholder="Filter by IP or port..."
                value={proxySearch}
                onChange={(e) => setProxySearch(e.target.value)}
              />
            </div>

            {(() => {
              const healthMap = new Map((proxyHealth?.results || []).map((r) => [r.entry, r]));
              const q = proxySearch.trim().toLowerCase();
              const filtered = proxyList.filter((p) => !q || p.host.toLowerCase().includes(q));
              if (filtered.length === 0) {
                return <p className="empty-state">No proxies in pool match your filter.</p>;
              }
              return (
                <div className="account-list" style={{ maxHeight: 460, overflowY: 'auto' }}>
                  {filtered.map((p, idx) => {
                    const hr = healthMap.get(p.entry);
                    return (
                      <div key={`${p.entry}-${idx}`} className="account-item" style={{ padding: '10px 14px', gap: 10, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                          <span className="mono" style={{ fontSize: 13, fontWeight: 600 }}>{p.host}</span>
                          <span className="pill" style={{ fontSize: 11 }}>
                            {p.hasAuth ? 'Auth' : 'No Auth'}
                          </span>
                          {hr ? (
                            hr.ok ? (
                              <span className="status-dot status-active" style={{ fontSize: 12 }}>
                                Healthy · {hr.latencyMs}ms
                              </span>
                            ) : (
                              <span className="status-dot status-error" style={{ fontSize: 12 }} title={hr.error}>
                                Failed ({hr.error || `HTTP ${hr.status}`})
                              </span>
                            )
                          ) : (
                            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Untested</span>
                          )}
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: '#f87171' }}
                          disabled={proxyBusy}
                          onClick={() => handleRemoveProxy(p.entry)}
                        >
                          <Trash2 size={13} /> Remove
                        </button>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </section>
        </>
      )}

      {issuedCreds && (
        <div
          style={{
            padding: '16px 18px',
            borderRadius: 12,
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

      {activeTab === 'tickets' && (
        <section className="card anim-fade-up" style={{ padding: '20px' }}>
          {/* Toolbar */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              marginBottom: 14,
            }}
          >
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
                  placeholder="Search ID, email, @user, subject…"
                  value={ticketSearch}
                  onChange={(e) => {
                    setTicketSearch(e.target.value);
                    setTicketPage(1);
                  }}
                  style={{ paddingLeft: 30, paddingTop: 7, paddingBottom: 7, width: 220 }}
                />
              </div>

              <select
                className="select"
                style={{ width: 'auto', padding: '7px 10px', fontSize: 12.5 }}
                value={ticketCategory}
                onChange={(e) => {
                  setTicketCategory(e.target.value);
                  setTicketPage(1);
                }}
              >
                <option value="all">All Types</option>
                <option value="access">Ask Access</option>
                <option value="support">Support</option>
              </select>

              <select
                className="select"
                style={{ width: 'auto', padding: '7px 10px', fontSize: 12.5 }}
                value={ticketSort}
                onChange={(e) => {
                  setTicketSort(e.target.value);
                  setTicketPage(1);
                }}
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="updated">Recently Updated</option>
              </select>
            </div>

            <div className="segmented" style={{ width: 'auto' }}>
              {[
                { k: 'all', label: `All (${ticketCounts.all})` },
                { k: 'open', label: `Open (${ticketCounts.open})` },
                { k: 'replied', label: `Replied (${ticketCounts.replied})` },
                { k: 'approved', label: `Approved (${ticketCounts.approved})` },
                { k: 'closed', label: `Closed (${ticketCounts.closed})` },
              ].map((f) => (
                <button
                  key={f.k}
                  type="button"
                  className={`segmented-btn ${ticketFilter === f.k ? 'active' : ''}`}
                  style={{ padding: '5px 10px', fontSize: 12 }}
                  onClick={() => {
                    setTicketFilter(f.k);
                    setTicketPage(1);
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Multi-Ticket Bulk Action Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '8px 12px',
              borderRadius: 8,
              background: selectedIds.length > 0 ? '#1C2D4D' : '#111111',
              border: selectedIds.length > 0 ? '1px solid #4A83FF' : '1px solid #262626',
              marginBottom: 14,
              fontSize: 12.5,
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAll}
              />
              <span>
                {selectedIds.length > 0
                  ? `${selectedIds.length} ticket(s) selected`
                  : 'Select all visible tickets'}
              </span>
            </label>

            {selectedIds.length > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={bulkBusy}
                  onClick={handleBulkReopen}
                >
                  <RefreshCw size={13} /> Reopen Selected
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={bulkBusy}
                  onClick={handleBulkClose}
                >
                  <XCircle size={13} /> Close Selected
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={bulkBusy}
                  onClick={requestBulkDelete}
                >
                  <Trash2 size={13} /> Delete Selected
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSelectedIds([])}
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          {/* Split-Pane Ticket Workspace */}
          {filteredTickets.length === 0 ? (
            <div className="empty-box">No tickets match your current filters.</div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: 16,
                alignItems: 'start',
              }}
            >
              {/* Left Queue */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    maxHeight: 540,
                    overflowY: 'auto',
                    paddingRight: 2,
                  }}
                >
                  {pagedTickets.map((t) => {
                    const isFocused = activeTicket?.id === t.id;
                    const isChecked = selectedIds.includes(t.id);
                    const qUser = users.find(
                      (u) =>
                        (t.userId && u.id === t.userId) ||
                        (t.discordId && u.discordId === t.discordId) ||
                        u.email?.toLowerCase() === t.email?.toLowerCase()
                    );
                    return (
                      <div
                        key={t.id}
                        onClick={() => {
                          setFocusedTicketId(t.id);
                          setReplyText('');
                          setShowQuickReplies(false);
                          if (t.unreadByAdmin) {
                            api.adminUpdateTicket(t.id, { action: 'mark_read' }).then(loadAll).catch(() => {});
                          }
                        }}
                        style={{
                          padding: '12px 13px',
                          borderRadius: 10,
                          cursor: 'pointer',
                          background: isFocused ? 'rgba(76, 131, 245, 0.12)' : '#1B1B1B',
                          border: isFocused
                            ? '1px solid rgba(76, 131, 245, 0.55)'
                            : '1px solid var(--border-subtle)',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 10,
                          transition: 'border-color 0.15s ease',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleSelect(t.id)}
                          style={{ marginTop: 4 }}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                            <span className="mono" style={{ fontSize: 11.5, color: '#93c5fd', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              {t.unreadByAdmin && (
                                <span
                                  title="Unread user message"
                                  style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--accent-blue)', display: 'inline-block' }}
                                />
                              )}
                              {t.id}
                            </span>
                            <span
                              className={`status-dot ${
                                t.status === 'approved'
                                  ? 'status-active'
                                  : t.status === 'open' || t.status === 'replied'
                                    ? 'status-paused'
                                    : 'status-idle'
                              }`}
                              style={{ fontSize: 10.5 }}
                            >
                              {t.status.toUpperCase()}
                            </span>
                          </div>
                          <div
                            style={{
                              fontWeight: 600,
                              fontSize: 13.5,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {t.subject}
                          </div>
                          <div
                            className="mono"
                            style={{
                              fontSize: 11.5,
                              color: 'var(--text-muted)',
                              marginTop: 2,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {qUser?.discordUsername ? `@${qUser.discordUsername} · ` : ''}{t.email}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {totalTicketPages > 1 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 4 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={safeTicketPage <= 1}
                      onClick={() => setTicketPage((p) => Math.max(1, p - 1))}
                    >
                      Prev
                    </button>
                    <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      Page {safeTicketPage} / {totalTicketPages}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={safeTicketPage >= totalTicketPages}
                      onClick={() => setTicketPage((p) => Math.min(totalTicketPages, p + 1))}
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>

              {/* Right Active Ticket Inspector — Discord Chat Style */}
              {activeTicket && (() => {
                const matchedUser = users.find(
                  (u) =>
                    (activeTicket.userId && u.id === activeTicket.userId) ||
                    (activeTicket.discordId && u.discordId === activeTicket.discordId) ||
                    u.email?.toLowerCase() === activeTicket.email?.toLowerCase()
                );
                const userLabel = matchedUser?.discordUsername
                  ? `@${matchedUser.discordUsername}`
                  : matchedUser?.name || activeTicket.email;
                const userAvatar = matchedUser?.avatar || '';
                const threadMessages =
                  Array.isArray(activeTicket.messages) && activeTicket.messages.length > 0
                    ? activeTicket.messages
                    : [
                        {
                          id: `${activeTicket.id}-init`,
                          author: userLabel,
                          avatar: userAvatar,
                          role: 'user',
                          content: activeTicket.message,
                          timestamp: activeTicket.createdAt,
                        },
                        ...(activeTicket.adminReply
                          ? [
                              {
                                id: `${activeTicket.id}-reply`,
                                author: 'Owlcast Admin',
                                avatar: '',
                                role: 'admin',
                                content: activeTicket.adminReply,
                                timestamp: activeTicket.updatedAt || activeTicket.createdAt,
                              },
                            ]
                          : []),
                      ];

                return (
                  <div
                    style={{
                      borderRadius: 14,
                      background: '#171717',
                      border: '1px solid #262626',
                      display: 'flex',
                      flexDirection: 'column',
                      overflow: 'hidden',
                    }}
                  >
                    {/* Discord Channel Header */}
                    <div
                      style={{
                        padding: '14px 18px',
                        background: '#1B1B1B',
                        borderBottom: '1px solid #262626',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <Hash size={17} color="#7c8598" />
                          <span style={{ fontWeight: 700, fontSize: 15.5, color: '#f5f7fc' }}>
                            {activeTicket.subject}
                          </span>
                          <span className="stat-chip mono" style={{ fontSize: 11 }}>
                            {activeTicket.id}
                          </span>
                          <span className="pill-tag" style={{ marginBottom: 0, fontSize: 11 }}>
                            {activeTicket.category === 'support' ? 'Support' : 'Ask Access'}
                          </span>
                          <span
                            className={`status-dot ${
                              activeTicket.status === 'approved'
                                ? 'status-active'
                                : activeTicket.status === 'open'
                                  ? 'status-paused'
                                  : 'status-idle'
                            }`}
                          >
                            {activeTicket.status.toUpperCase()}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                          {userAvatar && (
                            <img
                              src={userAvatar}
                              alt={userLabel}
                              style={{ width: 18, height: 18, borderRadius: '50%', objectFit: 'cover' }}
                            />
                          )}
                          <span style={{ fontSize: 12.5, color: '#a0a8b8', fontWeight: 500 }}>
                            {userLabel}
                          </span>
                          <span className="mono" style={{ fontSize: 11.5, color: '#7c8598' }}>
                            ({activeTicket.email})
                          </span>
                          {matchedUser && (
                            <span
                              className="pill-tag"
                              style={{
                                marginBottom: 0,
                                fontSize: 10.5,
                                padding: '2px 7px',
                                color:
                                  matchedUser.plan === 'PREMIUM'
                                    ? '#D8AC55'
                                    : matchedUser.plan === 'PENDING'
                                      ? '#f59e0b'
                                      : '#36C98F',
                                borderColor:
                                  matchedUser.plan === 'PENDING'
                                    ? 'rgba(245, 158, 11, 0.35)'
                                    : 'rgba(54, 201, 143, 0.3)',
                              }}
                            >
                              {matchedUser.plan || 'INVITED'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 6 }}>
                        {activeTicket.status === 'closed' ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleReopenTicket(activeTicket)}
                          >
                            <RefreshCw size={13} /> Reopen
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleCloseTicket(activeTicket)}
                          >
                            <XCircle size={13} /> Close
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() =>
                            setConfirmAction({
                              title: `Delete Ticket ${activeTicket.id}?`,
                              message: `Permanently delete ticket from ${activeTicket.email}?`,
                              confirmLabel: 'Delete Ticket',
                              onConfirm: () => {
                                setConfirmAction(null);
                                handleDeleteTicket(activeTicket);
                              },
                            })
                          }
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    {/* Discord Chat Thread */}
                    <div
                      style={{
                        padding: '16px 18px',
                        background: '#111111',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 16,
                        maxHeight: 340,
                        overflowY: 'auto',
                      }}
                    >
                      {threadMessages.map((msg) => {
                        const isAdminMsg = msg.role === 'admin';
                        const avatarSrc = msg.avatar || (!isAdminMsg ? userAvatar : '');
                        const initials = (msg.author || '?').replace(/^@/, '').slice(0, 2).toUpperCase();
                        return (
                          <div key={msg.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                            {avatarSrc ? (
                              <img
                                src={avatarSrc}
                                alt={msg.author}
                                style={{
                                  width: 38,
                                  height: 38,
                                  borderRadius: '50%',
                                  objectFit: 'cover',
                                  flexShrink: 0,
                                  border: isAdminMsg ? '1.5px solid #5865F2' : '1px solid #262626',
                                }}
                              />
                            ) : (
                              <div
                                style={{
                                  width: 38,
                                  height: 38,
                                  borderRadius: '50%',
                                  background: isAdminMsg ? '#5865F2' : '#262626',
                                  color: '#ffffff',
                                  fontSize: 12.5,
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
                                <span
                                  style={{
                                    fontWeight: 600,
                                    fontSize: 14,
                                    color: isAdminMsg ? '#93c5fd' : '#f5f7fc',
                                  }}
                                >
                                  {msg.author}
                                </span>
                                <span
                                  style={{
                                    fontSize: 10,
                                    fontWeight: 700,
                                    padding: '1px 6px',
                                    borderRadius: 4,
                                    background: isAdminMsg ? '#5865F2' : '#262626',
                                    color: isAdminMsg ? '#ffffff' : '#a0a8b8',
                                    letterSpacing: '0.03em',
                                  }}
                                >
                                  {isAdminMsg ? 'ADMIN' : 'DISCORD'}
                                </span>
                                <span style={{ fontSize: 11.5, color: '#7c8598' }}>
                                  {new Date(msg.timestamp).toLocaleString()}
                                </span>
                              </div>
                              <div
                                style={{
                                  marginTop: 4,
                                  fontSize: 14,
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

                    {/* Grant Access Controls Bar */}
                    <div
                      style={{
                        padding: '12px 18px',
                        background: '#171717',
                        borderTop: '1px solid #262626',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                          Discord Access Grant (no password generated — user logs in via Discord)
                        </span>
                      </div>
                      <div className="form-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
                        <div>
                          <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                            Plan
                          </label>
                          <select
                            className="select"
                            style={{ padding: '7px 10px', fontSize: 12.5 }}
                            value={grantPlan}
                            onChange={(e) => {
                              setGrantPlan(e.target.value);
                              if (e.target.value === 'PREMIUM') setGrantDays('14');
                            }}
                          >
                            <option value="INVITED">Standard</option>
                            <option value="PREMIUM">Premium ($4.99/2w)</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                            Duration
                          </label>
                          <select
                            className="select"
                            style={{ padding: '7px 10px', fontSize: 12.5 }}
                            value={grantDays}
                            onChange={(e) => setGrantDays(e.target.value)}
                          >
                            <option value="1">1 Day</option>
                            <option value="7">7 Days</option>
                            <option value="14">14 Days (2w)</option>
                            <option value="30">30 Days</option>
                            <option value="0">Lifetime</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                            Daily Limit (0 = ∞)
                          </label>
                          <input
                            type="number"
                            min={0}
                            className="input"
                            style={{ padding: '7px 10px', fontSize: 12.5 }}
                            value={grantLimit}
                            onChange={(e) => setGrantLimit(e.target.value)}
                          />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={activeTicket.status === 'approved'}
                            style={{ width: '100%', minHeight: 34 }}
                            onClick={() => handleGrantFromTicket(activeTicket)}
                            title={
                              activeTicket.status === 'approved'
                                ? 'Already approved — manage plan changes in Users & Invites'
                                : 'Approve access for this user'
                            }
                          >
                            <CheckCircle2 size={13} />
                            {activeTicket.status === 'approved' ? 'Already Approved' : 'Approve Access'}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Discord-style Chat Input Bar */}
                    <div
                      style={{
                        padding: '12px 16px 14px',
                        background: '#171717',
                        borderTop: '1px solid #242424',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      {showQuickReplies && (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {QUICK_REPLIES.map((qr, idx) => (
                            <button
                              key={idx}
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: 11.5, padding: '4px 10px' }}
                              onClick={() => {
                                setReplyText(qr);
                                setShowQuickReplies(false);
                              }}
                            >
                              Quick Reply #{idx + 1}
                            </button>
                          ))}
                        </div>
                      )}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '6px 10px',
                          borderRadius: 10,
                          background: '#1B1B1B',
                          border: '1px solid #303030',
                        }}
                      >
                        <button
                          type="button"
                          title="Quick replies"
                          onClick={() => setShowQuickReplies((v) => !v)}
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: '50%',
                            border: 'none',
                            background: showQuickReplies ? '#4C83F5' : '#2a3040',
                            color: '#f5f7fc',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          <Plus size={16} />
                        </button>
                        <textarea
                          rows={1}
                          placeholder={`Message ${userLabel}`}
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              if (replyText.trim()) handleTicketReply(activeTicket);
                            }
                          }}
                          style={{
                            flex: 1,
                            background: 'transparent',
                            border: 'none',
                            outline: 'none',
                            color: '#f5f7fc',
                            fontSize: 14,
                            lineHeight: 1.45,
                            resize: 'none',
                            padding: '6px 4px',
                            minHeight: 32,
                            maxHeight: 110,
                          }}
                        />
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={!replyText.trim()}
                          onClick={() => handleTicketReply(activeTicket)}
                          style={{ minHeight: 32, padding: '0 12px', flexShrink: 0 }}
                        >
                          <Send size={13} />
                          Send
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </section>
      )}

      {activeTab === 'users' && (
        <>
          <section className="card anim-fade-up">
            <h3 className="card-title" style={{ marginBottom: 14 }}>
              Invite User (Generates Random Password)
            </h3>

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
                  {['all', 'active', 'premium', 'revoked', 'expired'].map((f) => (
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
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleExportUsersCsv}
                  title="Export all users to CSV"
                >
                  <Download size={13} />
                  CSV
                </button>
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
                  const isEditingIp = editingIpId === u.id;

                  return (
                    <div key={u.id} className="campaign-item">
                      <div className="campaign-top">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                          <img src={u.avatar} alt={u.name} className="user-avatar" />
                          <strong>{u.name}</strong>
                          <span className="mono" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                            {u.email}
                          </span>
                          <span
                            className={`status-dot ${isAdmin ? 'status-active' : u.plan === 'PREMIUM' ? 'status-paused' : 'status-idle'}`}
                          >
                            {isAdmin ? (
                              'ADMIN'
                            ) : u.plan === 'PREMIUM' ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <Crown size={11} />
                                PREMIUM
                              </span>
                            ) : (
                              'INVITED'
                            )}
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
                            >
                              7d
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleSetDuration(u, 30)}
                            >
                              30d
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleSetDuration(u, 0)}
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
                            >
                              <SlidersHorizontal size={12} />
                              Limit
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                if (isEditingIp) {
                                  setEditingIpId(null);
                                } else {
                                  setEditingIpId(u.id);
                                  setEditingIpVal(u.boundIp || '');
                                }
                              }}
                              title="Set or clear IP lock"
                            >
                              <Globe size={12} />
                              IP
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() =>
                                handleSetPlan(u, u.plan === 'PREMIUM' ? 'INVITED' : 'PREMIUM')
                              }
                            >
                              {u.plan === 'PREMIUM' ? (
                                'Set Standard'
                              ) : (
                                <>
                                  <Crown size={12} color="#fbbf24" />
                                  Premium
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleResetPassword(u)}
                            >
                              <RefreshCw size={13} />
                              Reset
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleToggleRevoke(u)}
                            >
                              {u.revoked ? <ShieldCheck size={13} /> : <Ban size={13} />}
                              {u.revoked ? 'Restore' : 'Revoke'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() =>
                                setConfirmAction({
                                  title: 'Remove User?',
                                  message: `Permanently remove ${u.email} and revoke their access?`,
                                  confirmLabel: 'Remove User',
                                  onConfirm: () => {
                                    setConfirmAction(null);
                                    handleDeleteUser(u);
                                  },
                                })
                              }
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

                      {isEditingIp && !isAdmin && (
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
                            Bound IP (blank = any IP):
                          </span>
                          <input
                            type="text"
                            className="input mono"
                            placeholder="e.g. 203.0.113.5"
                            style={{ width: 170, padding: '6px 10px' }}
                            value={editingIpVal}
                            onChange={(e) => setEditingIpVal(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleSetBoundIp(u, editingIpVal)}
                          >
                            Save IP
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleSetBoundIp(u, '')}
                          >
                            Clear Lock
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setEditingIpId(null)}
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
        </>
      )}

      {activeTab === 'monitor' && (
        <>
          <section className="card anim-fade-up">
            <div className="card-header" style={{ flexWrap: 'wrap' }}>
              <div>
                <h2 className="card-title">Live Campaigns Across All Users ({adminCampaigns.length})</h2>
                <p className="card-subtitle">
                  Inspect running campaigns, errors, and pause or resume any campaign in 1 click.
                </p>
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
                    placeholder="Filter campaign, email, @user…"
                    value={monitorSearch}
                    onChange={(e) => setMonitorSearch(e.target.value)}
                    style={{ paddingLeft: 30, paddingTop: 7, paddingBottom: 7, width: 220 }}
                  />
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={loadAll}>
                  <RefreshCw size={13} />
                  Refresh
                </button>
              </div>
            </div>

            {(() => {
              const q = monitorSearch.trim().toLowerCase();
              const visibleCampaigns = adminCampaigns.filter((c) => {
                if (!q) return true;
                return (
                  c.name.toLowerCase().includes(q) ||
                  (c.userEmail || '').toLowerCase().includes(q) ||
                  (c.accountUsername || '').toLowerCase().includes(q)
                );
              });
              if (visibleCampaigns.length === 0) {
                return <div className="empty-box">No campaigns match your filter.</div>;
              }
              return (
                <div className="campaign-list">
                  {visibleCampaigns.map((c) => {
                    const isRunning = c.status === 'running';
                    return (
                      <div key={c.id} className="campaign-item">
                        <div className="campaign-top">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <strong>{c.name}</strong>
                            <span
                              className={`status-dot ${
                                isRunning
                                  ? 'status-active'
                                  : c.status === 'paused'
                                    ? 'status-paused'
                                    : 'status-idle'
                              }`}
                            >
                              {isRunning && <span className="live-dot" />}
                              {c.status.toUpperCase()}
                            </span>
                            <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                              {c.userEmail || c.userId}
                            </span>
                            {c.accountUsername && (
                              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                via @{c.accountUsername}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            className={`btn btn-sm ${isRunning ? 'btn-secondary' : 'btn-primary'}`}
                            onClick={() => handleToggleAdminCampaign(c)}
                          >
                            {isRunning ? <Pause size={13} /> : <Play size={13} />}
                            {isRunning ? 'Pause' : 'Start'}
                          </button>
                        </div>

                        <div className="campaign-stats">
                          <div className="stat-chip">
                            <Send size={12} color="#60a5fa" />
                            <span>Sent: {c.sentCount || 0}</span>
                          </div>
                          {c.failedCount > 0 && (
                            <div className="stat-chip" style={{ color: '#f87171' }}>
                              <span>Failed: {c.failedCount}</span>
                            </div>
                          )}
                        </div>

                        {c.lastError && (
                          <div
                            style={{
                              fontSize: 12,
                              color: '#fbbf24',
                              background: 'rgba(245, 158, 11, 0.08)',
                              border: '1px solid rgba(245, 158, 11, 0.2)',
                              padding: '6px 10px',
                              borderRadius: 7,
                              wordBreak: 'break-word',
                            }}
                          >
                            {c.lastError}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </section>

          <section className="card anim-fade-up">
            <div className="card-header">
              <div>
                <h2 className="card-title">Global Activity Logs ({recentLogs.length})</h2>
                <p className="card-subtitle">Latest 40 message sends, rate limits, and errors across all users.</p>
              </div>
            </div>
            {recentLogs.length === 0 ? (
              <div className="empty-box">No activity logs recorded yet.</div>
            ) : (
              <div className="campaign-list">
                {recentLogs.map((l) => (
                  <div
                    key={l.id}
                    className="account-item"
                    style={{ padding: '10px 12px' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', minWidth: 0 }}>
                      <span
                        className={`status-dot ${
                          l.status === 'sent'
                            ? 'status-active'
                            : l.status === 'rate_limited'
                              ? 'status-paused'
                              : 'status-error'
                        }`}
                      >
                        {l.status}
                      </span>
                      <strong style={{ fontSize: 13 }}>{l.campaignName}</strong>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        @{l.accountUsername} · #{l.channelId}
                      </span>
                      <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                        {l.detail}
                      </span>
                    </div>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0 }}>
                      {new Date(l.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {activeTab === 'referrals' && (
        <>
          <section className="card">
            <div className="section-header" style={{ marginBottom: 14 }}>
              <div>
                <h2 className="section-title">Referral Program Settings</h2>
                <p className="section-subtitle">
                  Control how many bonus days both the inviter and invited user receive, and the max invites per user.
                </p>
              </div>
              <span className="pill">
                Active: +{referralConfig.rewardDays}d / invite · Max {referralConfig.maxReferrals}
              </span>
            </div>

            <form
              onSubmit={handleSaveReferralConfig}
              style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-end' }}
            >
              <div style={{ minWidth: 180, flex: '1 1 180px' }}>
                <label className="label" htmlFor="ref-reward-days">Days Per Invite</label>
                <input
                  id="ref-reward-days"
                  type="number"
                  min={1}
                  max={365}
                  className="input"
                  value={rewardDaysInput}
                  onChange={(e) => {
                    setRewardDaysInput(e.target.value);
                    setReferralConfigDirty(true);
                  }}
                />
              </div>

              <div style={{ minWidth: 180, flex: '1 1 180px' }}>
                <label className="label" htmlFor="ref-max-count">Max Referrals Per User</label>
                <input
                  id="ref-max-count"
                  type="number"
                  min={1}
                  max={1000}
                  className="input"
                  value={maxReferralsInput}
                  onChange={(e) => {
                    setMaxReferralsInput(e.target.value);
                    setReferralConfigDirty(true);
                  }}
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={savingReferral}
              >
                {savingReferral ? 'Saving...' : 'Save Settings'}
              </button>
            </form>
          </section>

          <section className="card">
            <div className="section-header" style={{ marginBottom: 14 }}>
              <div>
                <h2 className="section-title">Who Invited Whom ({referralEdges.length})</h2>
                <p className="section-subtitle">
                  Full referral attribution history showing inviter, referral code used, and invited user.
                </p>
              </div>
              <input
                className="input"
                style={{ maxWidth: 260 }}
                placeholder="Search inviter, invited, or code..."
                value={referralSearch}
                onChange={(e) => setReferralSearch(e.target.value)}
              />
            </div>

            {(() => {
              const q = referralSearch.trim().toLowerCase();
              const filteredEdges = referralEdges.filter((edge) => {
                if (!q) return true;
                return [
                  edge.referrerName,
                  edge.referrerDiscord,
                  edge.referrerEmail,
                  edge.referrerCode,
                  edge.referredName,
                  edge.referredDiscord,
                  edge.referredEmail,
                ]
                  .filter(Boolean)
                  .some((v) => String(v).toLowerCase().includes(q));
              });

              if (filteredEdges.length === 0) {
                return (
                  <p className="empty-state">
                    {referralEdges.length === 0
                      ? 'No referrals have been claimed yet.'
                      : 'No referral records match your search.'}
                  </p>
                );
              }

              return (
                <div className="account-list" style={{ maxHeight: 380, overflowY: 'auto' }}>
                  {filteredEdges.map((edge, idx) => (
                    <div
                      key={`${edge.referrerId}-${edge.referredUserId}-${idx}`}
                      className="account-item"
                      style={{ padding: '12px 14px', gap: 12, flexWrap: 'wrap' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', minWidth: 0 }}>
                        <div>
                          <strong style={{ fontSize: 13.5 }}>
                            {edge.referrerName || edge.referrerEmail}
                          </strong>
                          {edge.referrerDiscord && (
                            <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 6 }}>
                              @{edge.referrerDiscord}
                            </span>
                          )}
                        </div>
                        <span className="pill mono" style={{ fontSize: 11.5 }}>
                          {edge.referrerCode || '—'}
                        </span>
                        <span style={{ color: 'var(--accent)', fontWeight: 700 }}>→</span>
                        <div>
                          <strong style={{ fontSize: 13.5 }}>
                            {edge.referredName || edge.referredEmail}
                          </strong>
                          {edge.referredDiscord && (
                            <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 6 }}>
                              @{edge.referredDiscord}
                            </span>
                          )}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        {edge.referredPlan && (
                          <span className="pill" style={{ fontSize: 11 }}>
                            {edge.referredPlan}
                          </span>
                        )}
                        <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {edge.referredAt ? new Date(edge.referredAt).toLocaleString() : '—'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </section>

          <section className="card">
            <div className="section-header" style={{ marginBottom: 14 }}>
              <div>
                <h2 className="section-title">User Referral Links &amp; Custom Codes</h2>
                <p className="section-subtitle">
                  Inspect or customize any user&apos;s referral code and shareable invite link.
                </p>
              </div>
            </div>

            {(() => {
              const q = referralSearch.trim().toLowerCase();
              const filteredUsers = users.filter((u) => {
                if (!q) return true;
                return [u.name, u.email, u.discordUsername, u.referralCode]
                  .filter(Boolean)
                  .some((v) => String(v).toLowerCase().includes(q));
              });

              if (filteredUsers.length === 0) {
                return <p className="empty-state">No users match your search.</p>;
              }

              return (
                <div className="account-list" style={{ maxHeight: 460, overflowY: 'auto' }}>
                  {filteredUsers.map((u) => {
                    const isEditing = editingCodeUserId === u.id;
                    const inviteLink = u.referralCode
                      ? `${window.location.origin}/?ref=${u.referralCode}`
                      : 'Not generated yet';
                    return (
                      <div
                        key={u.id}
                        className="account-item"
                        style={{ padding: '12px 14px', gap: 12, flexWrap: 'wrap' }}
                      >
                        <div style={{ minWidth: 220, flex: '1 1 260px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 13.5 }}>{u.name || u.email}</strong>
                            {u.discordUsername && (
                              <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                @{u.discordUsername}
                              </span>
                            )}
                            <span className="pill" style={{ fontSize: 11 }}>
                              {u.referralCount || 0} invited · +{u.referralBonusDays || 0}d
                            </span>
                          </div>
                          <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4, wordBreak: 'break-all' }}>
                            {inviteLink}
                          </div>
                          {u.referredBy && (
                            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                              Invited by ID: <span className="mono">{u.referredBy}</span>
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          {isEditing ? (
                            <>
                              <input
                                className="input mono"
                                style={{ width: 150, padding: '6px 10px', fontSize: 12.5, textTransform: 'uppercase' }}
                                value={editingCodeVal}
                                onChange={(e) => setEditingCodeVal(e.target.value.toUpperCase())}
                                placeholder="OWL-CUSTOM"
                                maxLength={24}
                              />
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                disabled={savingReferral}
                                onClick={() => handleSaveUserReferralCode(u.id)}
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => {
                                  setEditingCodeUserId(null);
                                  setEditingCodeVal('');
                                }}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <span className="pill mono" style={{ fontSize: 12 }}>
                                {u.referralCode || '—'}
                              </span>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => {
                                  setEditingCodeUserId(u.id);
                                  setEditingCodeVal(u.referralCode || '');
                                }}
                              >
                                Edit Code
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </section>
        </>
      )}

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={confirmAction?.title}
        message={confirmAction?.message}
        confirmLabel={confirmAction?.confirmLabel}
        onConfirm={confirmAction?.onConfirm}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
