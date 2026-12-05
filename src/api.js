const TOKEN_KEY = 'owlcast_auth_token';
const USER_KEY = 'owlcast_auth_user';
const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');

export function getStoredAuth() {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const userRaw = localStorage.getItem(USER_KEY);
    const user = userRaw ? JSON.parse(userRaw) : null;
    return { token, user };
  } catch {
    return { token: null, user: null };
  }
}

export function setStoredAuth(token, user) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    if (user) {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    }
  } catch {
    // ignore storage errors in restricted mobile browsers
  }
}

export function clearStoredAuth() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // ignore storage errors in restricted mobile browsers
  }
}

async function request(path, options = {}) {
  const { token } = getStoredAuth();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutMs = typeof options.timeoutMs === 'number' ? options.timeoutMs : 30000;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      signal: options.signal || controller?.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('Request timed out. Please check your connection and try again.');
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const api = {
  login: (payload) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  securityConfig: () => request('/api/auth/security-config'),
  getMe: () => request('/api/auth/me', { timeoutMs: 8000 }),
  updatePreferences: (payload) =>
    request('/api/auth/preferences', { method: 'PATCH', body: JSON.stringify(payload) }),
  claimReferral: (code) =>
    request('/api/referrals/claim', { method: 'POST', body: JSON.stringify({ code }) }),
  skipReferral: () => request('/api/referrals/skip', { method: 'POST' }),
  adminListUsers: () => request('/api/admin/users'),
  adminInviteUser: (payload) =>
    request('/api/admin/users', { method: 'POST', body: JSON.stringify(payload) }),
  adminUpdateUser: (id, payload) =>
    request(`/api/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  adminDeleteUser: (id) => request(`/api/admin/users/${id}`, { method: 'DELETE' }),
  adminUpdateCampaign: (id, payload) =>
    request(`/api/admin/campaigns/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  createTicket: (payload) =>
    request('/api/tickets', { method: 'POST', body: JSON.stringify(payload) }),
  getMyTickets: () => request('/api/my/tickets'),
  replyMyTicket: (id, message) =>
    request(`/api/my/tickets/${encodeURIComponent(id)}/reply`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),
  lookupTicket: (id, email) =>
    request(`/api/tickets/lookup?id=${encodeURIComponent(id)}&email=${encodeURIComponent(email)}`),
  listTicketsByEmail: (email) =>
    request(`/api/tickets/by-email?email=${encodeURIComponent(email)}`),
  adminListTickets: () => request('/api/admin/tickets'),
  adminUpdateTicket: (id, payload) =>
    request(`/api/admin/tickets/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  adminDeleteTicket: (id) => request(`/api/admin/tickets/${id}`, { method: 'DELETE' }),
  adminGetReferrals: () => request('/api/admin/referrals'),
  adminUpdateReferrals: (payload) =>
    request('/api/admin/referrals', { method: 'PATCH', body: JSON.stringify(payload) }),
  adminGetProxies: () => request('/api/admin/proxies'),
  adminUpdateProxies: (payload) =>
    request('/api/admin/proxies', { method: 'POST', body: JSON.stringify(payload), timeoutMs: 45000 }),
  getDashboard: () => request('/api/dashboard'),
  getAccounts: () => request('/api/accounts'),
  addAccount: (token) =>
    request('/api/accounts', { method: 'POST', body: JSON.stringify({ token }) }),
  verifyAccount: (id) => request(`/api/accounts/${id}/verify`, { method: 'POST' }),
  updateAccountAutoReply: (id, payload) =>
    request(`/api/accounts/${id}/auto-reply`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteAccount: (id) => request(`/api/accounts/${id}`, { method: 'DELETE' }),
  getCampaigns: () => request('/api/campaigns'),
  createCampaign: (payload) =>
    request('/api/campaigns', { method: 'POST', body: JSON.stringify(payload) }),
  editCampaign: (id, payload) =>
    request(`/api/campaigns/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  updateCampaign: (id, payload) =>
    request(`/api/campaigns/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  getCampaignChannels: (id) => request(`/api/campaigns/${id}/channels`),
  runCampaignNow: (id) => request(`/api/campaigns/${id}/run-now`, { method: 'POST' }),
  bulkCampaignStatus: (status) =>
    request('/api/campaigns/bulk', { method: 'POST', body: JSON.stringify({ status }) }),
  deleteCampaign: (id) => request(`/api/campaigns/${id}`, { method: 'DELETE' }),
  getLogs: () => request('/api/logs'),
  clearLogs: () => request('/api/logs', { method: 'DELETE' }),
};
