async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getSummary: () => request('/api/summary'),
  getAccounts: () => request('/api/accounts'),
  createAccount: (payload) =>
    request('/api/accounts', { method: 'POST', body: JSON.stringify(payload) }),
  inspectKey: (apiKey) =>
    request('/api/accounts/inspect-key', { method: 'POST', body: JSON.stringify({ api_key: apiKey }) }),
  updateAccount: (id, payload) =>
    request(`/api/accounts/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteAccount: (id) => request(`/api/accounts/${id}`, { method: 'DELETE' }),
  logUsage: (id, payload) =>
    request(`/api/accounts/${id}/log-usage`, { method: 'POST', body: JSON.stringify(payload) }),
  resetQuota: (id) => request(`/api/accounts/${id}/reset-quota`, { method: 'POST' }),
  addAccountModel: (id, payload) =>
    request(`/api/accounts/${id}/models`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteAccountModel: (id, modelQuotaId) =>
    request(`/api/accounts/${id}/models/${modelQuotaId}`, { method: 'DELETE' }),
  resetAccountModel: (id, modelQuotaId) =>
    request(`/api/accounts/${id}/models/${modelQuotaId}/reset`, { method: 'POST' }),
  applyAntigravityModels: (id) =>
    request(`/api/accounts/${id}/models/apply-antigravity`, { method: 'POST' }),
  setModelQuota: (id, modelQuotaId, payload) =>
    request(`/api/accounts/${id}/models/${modelQuotaId}/set-quota`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  syncQuotaPool: (id, poolKey, payload) =>
    request(`/api/accounts/${id}/pools/${poolKey}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  healthCheck: (id) => request(`/api/accounts/${id}/health-check`, { method: 'POST' }),
  testPrompt: (id, payload) =>
    request(`/api/accounts/${id}/test-prompt`, { method: 'POST', body: JSON.stringify(payload) }),
  getLogs: (accountId = null, limit = 80) => {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (accountId) qs.set('account_id', String(accountId));
    return request(`/api/logs?${qs.toString()}`);
  },
  exportAccounts: (includeKeys = false) =>
    request(`/api/accounts/export?include_keys=${includeKeys ? 'true' : 'false'}`),
  importAccounts: (accounts) =>
    request('/api/accounts/import', { method: 'POST', body: JSON.stringify({ accounts }) }),
};

export function formatTokens(n) {
  const num = Number(n) || 0;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return num.toLocaleString();
}

export function formatCountdown(isoString, nowMs = Date.now()) {
  if (!isoString) return null;
  const target = new Date(isoString).getTime();
  if (Number.isNaN(target)) return null;
  const diff = target - nowMs;
  if (diff <= 0) return 'Resetting...';

  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  return `${mins}m ${secs}s`;
}

export function formatTimeAgo(isoString) {
  if (!isoString) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}
