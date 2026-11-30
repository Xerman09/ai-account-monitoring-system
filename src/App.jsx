import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Plus,
  RefreshCw,
  Search,
  Clock,
  Zap,
  RotateCcw,
  HeartPulse,
  Pencil,
  Trash2,
  KeyRound,
  Upload,
  ListFilter,
  ArrowUpDown,
  HelpCircle,
} from 'lucide-react';
import { api, formatTokens, formatCountdown, formatTimeAgo } from './lib/api.js';
import AccountModal from './components/AccountModal.jsx';
import LogUsageModal from './components/LogUsageModal.jsx';
import ImportExportModal from './components/ImportExportModal.jsx';
import ProxyGuideTab from './components/ProxyGuideTab.jsx';
import ConfirmModal from './components/ConfirmModal.jsx';
import ApiKeyHelpModal from './components/ApiKeyHelpModal.jsx';
import ModelsOverviewTab from './components/ModelsOverviewTab.jsx';

const STATUS_META = {
  active: { label: 'Active', dot: 'bg-emerald-400', text: 'text-emerald-400' },
  cooldown: { label: 'Cooldown', dot: 'bg-amber-400', text: 'text-amber-400' },
  exhausted: { label: 'Exhausted', dot: 'bg-red-500', text: 'text-red-400' },
  paused: { label: 'Paused', dot: 'bg-zinc-500', text: 'text-zinc-400' },
  expired: { label: 'Expired', dot: 'bg-red-500', text: 'text-red-400' },
};

function getRemainingBarColor(remainingPct) {
  if (remainingPct >= 45) return 'bg-emerald-500';
  if (remainingPct >= 15) return 'bg-amber-400';
  return 'bg-red-500';
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b]';

function BrandMark() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className="shrink-0 text-zinc-100"
    >
      <rect x="2" y="11" width="3.5" height="7" rx="1" fill="currentColor" opacity="0.45" />
      <rect x="8.25" y="6.5" width="3.5" height="11.5" rx="1" fill="currentColor" opacity="0.75" />
      <rect x="14.5" y="2" width="3.5" height="16" rx="1" fill="currentColor" />
    </svg>
  );
}

export default function App() {
  const [summary, setSummary] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('accounts'); // accounts | logs | proxy
  const [nowMs, setNowMs] = useState(Date.now());

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('remaining_desc');

  // Modals
  const [editingAccount, setEditingAccount] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [loggingAccount, setLoggingAccount] = useState(null);
  const [logDefaultCooldown, setLogDefaultCooldown] = useState(false);
  const [logDefaultModel, setLogDefaultModel] = useState('');
  const [addingModelAccountId, setAddingModelAccountId] = useState(null);
  const [newModelId, setNewModelId] = useState('');
  const [showImportExport, setShowImportExport] = useState(false);
  const [showKeyHelp, setShowKeyHelp] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [checkingId, setCheckingId] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, tone = 'info') => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 3200);
  }, []);

  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [sumData, accData, logData] = await Promise.all([
        api.getSummary(),
        api.getAccounts(),
        api.getLogs(null, 80),
      ]);
      setSummary(sumData);
      setAccounts(accData);
      setLogs(logData);
      setError('');
    } catch (err) {
      setError(err.message || 'Could not connect to monitoring server.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll(false);
    const pollId = setInterval(() => fetchAll(true), 15000);
    return () => clearInterval(pollId);
  }, [fetchAll]);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = accounts.filter((acc) => {
      if (statusFilter !== 'all' && acc.status !== statusFilter) return false;
      if (typeFilter !== 'all' && acc.account_type !== typeFilter) return false;
      if (!q) return true;
      const haystack = [
        acc.label,
        acc.email,
        acc.plan_tier,
        acc.preferred_model,
        acc.notes,
        ...(acc.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    list.sort((a, b) => {
      if (sortBy === 'remaining_desc') return b.tokens_remaining - a.tokens_remaining;
      if (sortBy === 'remaining_asc') return a.tokens_remaining - b.tokens_remaining;
      if (sortBy === 'reset_asc') {
        const tA = a.quota_reset_at ? new Date(a.quota_reset_at).getTime() : Infinity;
        const tB = b.quota_reset_at ? new Date(b.quota_reset_at).getTime() : Infinity;
        return tA - tB;
      }
      if (sortBy === 'renewal_asc') {
        const dA = a.days_until_renewal ?? Infinity;
        const dB = b.days_until_renewal ?? Infinity;
        return dA - dB;
      }
      return a.label.localeCompare(b.label);
    });

    return list;
  }, [accounts, search, statusFilter, typeFilter, sortBy]);

  const handleSaveAccount = async (payload) => {
    if (editingAccount) {
      await api.updateAccount(editingAccount.id, payload);
      showToast(`Updated "${payload.label}"`, 'success');
    } else {
      await api.createAccount(payload);
      showToast(`Added "${payload.label}"`, 'success');
    }
    setShowAddModal(false);
    setEditingAccount(null);
    await fetchAll(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingAccount) return;
    setDeletingBusy(true);
    try {
      await api.deleteAccount(deletingAccount.id);
      showToast(`Deleted "${deletingAccount.label}"`, 'info');
      setDeletingAccount(null);
      await fetchAll(true);
    } catch (err) {
      showToast(err.message || 'Failed to delete account', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleLogUsage = async (id, payload) => {
    const updated = await api.logUsage(id, payload);
    setLoggingAccount(null);
    showToast(
      payload.mark_cooldown
        ? `"${updated.label}" placed on cooldown`
        : `Logged usage for "${updated.label}"`,
      payload.mark_cooldown ? 'warn' : 'success'
    );
    await fetchAll(true);
  };

  const handleResetQuota = async (acc) => {
    await api.resetQuota(acc.id);
    showToast(`Quota reset for "${acc.label}"`, 'success');
    await fetchAll(true);
  };

  const handleResetSingleModel = async (accountId, modelQuotaId, modelName) => {
    await api.resetAccountModel(accountId, modelQuotaId);
    showToast(`Reset quota for ${modelName}`, 'success');
    await fetchAll(true);
  };

  const handleAddModel = async (accountId) => {
    const trimmed = newModelId.trim();
    if (!trimmed) return;
    await api.addAccountModel(accountId, { model_id: trimmed, display_name: trimmed });
    setNewModelId('');
    setAddingModelAccountId(null);
    showToast(`Tracking ${trimmed}`, 'success');
    await fetchAll(true);
  };

  const handleApplyAntigravityModels = async (acc) => {
    await api.applyAntigravityModels(acc.id);
    showToast(`Added Antigravity model lineup to "${acc.label}"`, 'success');
    await fetchAll(true);
  };

  const handleSetModelQuota = async (accountId, modelQuotaId, payload) => {
    await api.setModelQuota(accountId, modelQuotaId, payload);
    setLoggingAccount(null);
    setLogDefaultModel('');
    showToast(`Synced model quota to ${payload.remaining_percent}%`, 'success');
    await fetchAll(true);
  };

  const handleHealthCheck = async (acc) => {
    setCheckingId(acc.id);
    try {
      const res = await api.healthCheck(acc.id);
      const ok = res.health.status === 'ok';
      showToast(
        `${acc.label}: ${res.health.message} (${res.health.latency_ms}ms)`,
        ok ? 'success' : 'warn'
      );
      await fetchAll(true);
    } catch (err) {
      showToast(err.message || 'Health check failed', 'error');
    } finally {
      setCheckingId(null);
    }
  };

  const handleQuickAddSample = async () => {
    await api.importAccounts([
      {
        label: 'Gemini AI Pro #1 (Main)',
        email: 'work.main@gmail.com',
        account_type: 'ai_pro',
        plan_tier: 'Google AI Pro',
        token_limit: 1000000,
        tokens_used: 240000,
        requests_limit: 100,
        requests_used: 22,
        quota_window_hours: 5,
        renewal_date: new Date(Date.now() + 18 * 86400000).toISOString().slice(0, 10),
        monthly_cost: 19.99,
        tags: ['antigravity', 'primary'],
        notes: 'Primary coding & research account',
      },
      {
        label: 'Gemini AI Pro #2 (CLI)',
        email: 'dev.cli@gmail.com',
        account_type: 'ai_pro',
        plan_tier: 'Google AI Pro',
        token_limit: 1000000,
        tokens_used: 780000,
        requests_limit: 100,
        requests_used: 74,
        quota_window_hours: 5,
        renewal_date: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
        monthly_cost: 19.99,
        tags: ['gemini-cli', 'backup'],
        notes: 'Used for terminal workflows',
      },
      {
        label: 'AI Studio API Key #1',
        email: 'api.studio@gmail.com',
        account_type: 'api_key',
        plan_tier: 'Gemini API Free',
        token_limit: 1000000,
        tokens_used: 125000,
        requests_limit: 1500,
        requests_used: 48,
        quota_window_hours: 24,
        monthly_cost: 0,
        preferred_model: 'gemini-2.5-flash',
        tags: ['api', 'automation'],
        notes: 'Add your AI Studio key to enable live health checks & proxy metering',
      },
    ]);
    showToast('Loaded 3 sample accounts', 'success');
    await fetchAll(true);
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-[#09090b]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-nowrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-[#111113]">
              <BrandMark />
            </div>
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h1 className="text-sm sm:text-base font-semibold tracking-tight text-zinc-100 truncate">
                Antigravity Monitor
              </h1>
              <span className="hidden md:inline font-mono text-[11px] text-zinc-500">
                / token &amp; quota hub
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowKeyHelp(true)}
              aria-label="How to get a Gemini API key"
              title="How to get an API key"
              className={`inline-flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-0 items-center justify-center gap-1.5 rounded-md border border-zinc-800 bg-[#111113] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100 transition ${FOCUS_RING}`}
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span className="hidden md:inline">API Key Help</span>
            </button>
            <button
              type="button"
              onClick={() => fetchAll(true)}
              aria-label="Refresh dashboard data"
              title="Refresh data"
              className={`inline-flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-0 items-center justify-center gap-1.5 rounded-md border border-zinc-800 bg-[#111113] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100 transition ${FOCUS_RING}`}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setShowImportExport(true)}
              aria-label="Import or export accounts"
              title="Import / Export"
              className={`inline-flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-0 items-center justify-center gap-1.5 rounded-md border border-zinc-800 bg-[#111113] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100 transition ${FOCUS_RING}`}
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Import / Export</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingAccount(null);
                setShowAddModal(true);
              }}
              className={`inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white transition ${FOCUS_RING}`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
              <span className="hidden sm:inline">Account</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-5">
        {error && (
          <div className="rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {/* Unified Hairline Metrics Strip */}
        <section
          aria-label="Fleet summary"
          className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-zinc-800 rounded-lg border border-zinc-800 bg-[#111113] overflow-hidden"
        >
          <div className="p-4 flex flex-col justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Fleet Status
            </span>
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-2xl font-semibold text-zinc-100">
                {summary?.counts.total ?? 0}
              </span>
              <span className="text-xs font-medium text-emerald-400">
                {summary?.counts.active ?? 0} ready
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-400 font-mono tabular-nums">
              <span className="text-amber-400">{summary?.counts.cooldown ?? 0} cd</span>
              <span className="text-zinc-600">/</span>
              <span className="text-red-400">{summary?.counts.exhausted ?? 0} max</span>
              <span className="text-zinc-600">/</span>
              <span>{summary?.counts.with_api_key ?? 0} api</span>
            </div>
          </div>

          <div className="p-4 flex flex-col justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Remaining Tokens
            </span>
            <div className="flex items-baseline gap-1.5 tabular-nums font-mono">
              <span className="text-2xl font-semibold text-zinc-100">
                {formatTokens(summary?.tokens.active_remaining ?? 0)}
              </span>
              <span className="text-xs text-zinc-400">
                / {formatTokens(summary?.tokens.total_limit ?? 0)}
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className={`h-full transition-all ${getRemainingBarColor(
                    summary?.tokens.overall_remaining_percent ?? 0
                  )}`}
                  style={{
                    width: `${Math.min(100, summary?.tokens.overall_remaining_percent ?? 0)}%`,
                  }}
                />
              </div>
              <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                {summary?.tokens.overall_remaining_percent ?? 0}% fleet capacity open
              </div>
            </div>
          </div>

          <div className="p-4 flex flex-col justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Logged Today
            </span>
            <div className="flex items-baseline gap-1.5 tabular-nums font-mono">
              <span className="text-2xl font-semibold text-zinc-100">
                {formatTokens(summary?.tokens.logged_today ?? 0)}
              </span>
              <span className="text-xs text-zinc-400">tok</span>
            </div>
            <div className="text-[11px] font-mono tabular-nums text-zinc-400">
              {summary?.tokens.requests_today ?? 0} requests (manual + proxy)
            </div>
          </div>

          <div className="p-4 flex flex-col justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Monthly Spend
            </span>
            <div className="flex items-baseline gap-1 tabular-nums font-mono">
              <span className="text-2xl font-semibold text-zinc-100">
                ${(summary?.total_monthly_cost ?? 0).toFixed(2)}
              </span>
              <span className="text-xs text-zinc-400">/mo</span>
            </div>
            <div className="text-[11px] text-zinc-400">
              {summary?.upcoming_renewals?.length ? (
                <span className="text-amber-400 font-medium">
                  {summary.upcoming_renewals.length} renewal(s) due ≤ 7d
                </span>
              ) : (
                'No renewals within 7 days'
              )}
            </div>
          </div>
        </section>

        {/* Inline Dispatch Recommendation Strip (flat, zero gradients) */}
        {summary?.best_available && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#111113] px-4 py-2.5">
            <div className="flex items-center gap-3 min-w-0 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-400 shrink-0">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Next Up
              </span>
              <span className="text-zinc-700">|</span>
              <span className="font-medium text-zinc-100 truncate">
                {summary.best_available.label}
              </span>
              {summary.best_available.email && (
                <span className="hidden sm:inline text-zinc-400 truncate">
                  {summary.best_available.email}
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
              <span className="text-zinc-200">
                {formatTokens(summary.best_available.tokens_remaining)}{' '}
                <span className="text-zinc-400">left</span>
              </span>
              {summary.best_available.has_api_key && (
                <span className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-zinc-300">
                  Proxy
                </span>
              )}
            </div>
          </div>
        )}

        {/* Single-Word Navigation Tabs */}
        <div className="border-b border-zinc-800">
          <nav
            aria-label="Primary sections"
            className="flex gap-1 overflow-x-auto whitespace-nowrap -mb-px"
          >
            {[
              { id: 'accounts', label: 'Accounts', count: accounts.length },
              { id: 'models', label: 'Models', count: summary?.models_overview?.length ?? 0 },
              { id: 'logs', label: 'Activity', count: logs.length },
              { id: 'proxy', label: 'Proxy', count: null },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex min-h-[44px] items-center gap-2 px-3.5 py-2.5 text-sm font-medium transition ${FOCUS_RING} ${
                    isActive ? 'text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count !== null && (
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                        isActive
                          ? 'bg-zinc-800 text-zinc-100'
                          : 'bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                  {isActive && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-zinc-100" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* TAB 1: ACCOUNTS */}
        {activeTab === 'accounts' && (
          <div className="space-y-4">
            {/* Search & Filters */}
            <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  aria-label="Search accounts"
                  placeholder="Filter by label, email, tag, or model..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="min-h-[44px] sm:min-h-[36px] w-full rounded-md border border-zinc-800 bg-[#111113] pl-9 pr-3 py-1.5 text-sm text-zinc-100 placeholder-zinc-500 focus-visible:outline-none focus-visible:border-zinc-500 focus-visible:ring-2 focus-visible:ring-zinc-400/30"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-md border border-zinc-800 bg-[#111113] px-2.5">
                  <ListFilter className="h-3.5 w-3.5 text-zinc-400" />
                  <select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="bg-transparent text-xs text-zinc-200 focus-visible:outline-none"
                  >
                    <option value="all" className="bg-zinc-900">All Statuses</option>
                    <option value="active" className="bg-zinc-900">Active</option>
                    <option value="cooldown" className="bg-zinc-900">Cooldown</option>
                    <option value="exhausted" className="bg-zinc-900">Exhausted</option>
                    <option value="paused" className="bg-zinc-900">Paused</option>
                    <option value="expired" className="bg-zinc-900">Expired</option>
                  </select>
                </div>

                <div className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-md border border-zinc-800 bg-[#111113] px-2.5">
                  <select
                    aria-label="Filter by account type"
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="bg-transparent text-xs text-zinc-200 focus-visible:outline-none"
                  >
                    <option value="all" className="bg-zinc-900">All Types</option>
                    <option value="ai_pro" className="bg-zinc-900">AI Pro Sub</option>
                    <option value="api_key" className="bg-zinc-900">API Key</option>
                    <option value="both" className="bg-zinc-900">Both</option>
                  </select>
                </div>

                <div className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-md border border-zinc-800 bg-[#111113] px-2.5">
                  <ArrowUpDown className="h-3.5 w-3.5 text-zinc-400" />
                  <select
                    aria-label="Sort accounts"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="bg-transparent text-xs text-zinc-200 focus-visible:outline-none"
                  >
                    <option value="remaining_desc" className="bg-zinc-900">Most Tokens Left</option>
                    <option value="remaining_asc" className="bg-zinc-900">Least Tokens Left</option>
                    <option value="reset_asc" className="bg-zinc-900">Soonest Reset</option>
                    <option value="renewal_asc" className="bg-zinc-900">Soonest Renewal</option>
                    <option value="label" className="bg-zinc-900">Name (A-Z)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Accounts Grid */}
            {loading ? (
              <div className="rounded-lg border border-zinc-800 bg-[#111113] p-12 text-center text-sm text-zinc-400">
                Loading accounts...
              </div>
            ) : accounts.length === 0 ? (
              <div className="rounded-lg border border-dashed border-zinc-800 bg-[#111113] p-10 sm:p-12 text-center space-y-4">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900">
                  <BrandMark />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-100">No accounts configured</h3>
                  <p className="mt-1 text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                    Add your Google AI Pro subscriptions and Gemini API keys to track remaining
                    tokens, rolling window resets, and renewal dates.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(true)}
                    className={`inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-md bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white ${FOCUS_RING}`}
                  >
                    <Plus className="h-3.5 w-3.5" /> Add First Account
                  </button>
                  <button
                    type="button"
                    onClick={handleQuickAddSample}
                    className={`inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 ${FOCUS_RING}`}
                  >
                    Load 3 Sample Accounts
                  </button>
                </div>
              </div>
            ) : filteredAccounts.length === 0 ? (
              <div className="rounded-lg border border-zinc-800 bg-[#111113] p-10 text-center text-sm text-zinc-400">
                No accounts match your current filters.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredAccounts.map((acc) => {
                  const statusMeta = STATUS_META[acc.status] || STATUS_META.active;
                  const remainingPct = Math.max(
                    0,
                    Math.round((100 - acc.token_usage_percent) * 10) / 10
                  );
                  const countdown = formatCountdown(acc.quota_reset_at, nowMs);

                  return (
                    <article
                      key={acc.id}
                      className="flex h-full flex-col rounded-lg border border-zinc-800 bg-[#111113] hover:border-zinc-700 transition"
                    >
                      {/* Top Content */}
                      <div className="p-4 sm:p-5 space-y-4">
                        {/* Title + Status + Edit/Delete */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-semibold text-zinc-100 truncate">
                                {acc.label}
                              </h3>
                              <span
                                className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${statusMeta.text}`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                                {statusMeta.label}
                              </span>
                              {acc.has_api_key && (
                                <span
                                  title={`API Key: ${acc.api_key_masked}`}
                                  className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300"
                                >
                                  <KeyRound className="h-2.5 w-2.5" /> API
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400">
                              {acc.email && <span className="truncate">{acc.email}</span>}
                              {acc.email && <span className="text-zinc-700">·</span>}
                              <span>{acc.plan_tier}</span>
                              <span className="text-zinc-700">·</span>
                              <span className="font-mono text-[11px] text-zinc-400">
                                {acc.preferred_model}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAccount(acc);
                                setShowAddModal(true);
                              }}
                              aria-label={`Edit ${acc.label}`}
                              title="Edit account"
                              className={`inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 ${FOCUS_RING}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingAccount(acc)}
                              aria-label={`Delete ${acc.label}`}
                              title="Delete account"
                              className={`inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center rounded-md text-zinc-400 hover:bg-red-950/60 hover:text-red-400 ${FOCUS_RING}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Quota Meter */}
                        <div className="space-y-2">
                          <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                            <div className="flex items-baseline gap-2">
                              <span className="text-lg font-semibold text-zinc-100">
                                {formatTokens(acc.tokens_remaining)}
                              </span>
                              <span className="text-xs text-zinc-400">
                                / {formatTokens(acc.token_limit)}
                              </span>
                            </div>
                            <span className="text-xs text-zinc-300">{remainingPct}% left</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                            <div
                              className={`h-full transition-all duration-300 ${getRemainingBarColor(
                                remainingPct
                              )}`}
                              style={{ width: `${remainingPct}%` }}
                            />
                          </div>
                        </div>

                        {/* Structured Key-Value Telemetry Row */}
                        <dl className="grid grid-cols-3 gap-2 rounded-md border border-zinc-800/80 bg-[#0c0c0e] px-3 py-2 text-[11px]">
                          <div className="min-w-0">
                            <dt className="text-zinc-500">Reset</dt>
                            <dd className="mt-0.5 font-mono tabular-nums text-zinc-200 truncate">
                              {countdown ? (
                                <span className="text-amber-400">{countdown}</span>
                              ) : (
                                `${acc.quota_window_hours}h window`
                              )}
                            </dd>
                          </div>
                          <div className="min-w-0">
                            <dt className="text-zinc-500">Requests</dt>
                            <dd className="mt-0.5 font-mono tabular-nums text-zinc-200 truncate">
                              {acc.requests_used}
                              {acc.requests_limit > 0 && (
                                <span className="text-zinc-500"> / {acc.requests_limit}</span>
                              )}
                            </dd>
                          </div>
                          <div className="min-w-0">
                            <dt className="text-zinc-500">
                              {acc.renewal_date ? 'Renewal' : 'API Health'}
                            </dt>
                            <dd className="mt-0.5 font-mono tabular-nums truncate">
                              {acc.renewal_date ? (
                                <span
                                  className={
                                    acc.days_until_renewal !== null && acc.days_until_renewal <= 7
                                      ? 'text-red-400'
                                      : 'text-zinc-200'
                                  }
                                >
                                  {acc.renewal_date}
                                </span>
                              ) : acc.has_api_key ? (
                                <span
                                  className={
                                    acc.last_health_status === 'ok'
                                      ? 'text-emerald-400'
                                      : acc.last_health_status === 'untested'
                                        ? 'text-zinc-400'
                                        : 'text-red-400'
                                  }
                                >
                                  {acc.last_health_status === 'ok'
                                    ? 'Healthy'
                                    : acc.last_health_status}
                                </span>
                              ) : (
                                <span className="text-zinc-500">—</span>
                              )}
                            </dd>
                          </div>
                        </dl>

                        {/* Per-Model Quota Breakdown (Antigravity-style) */}
                        <div className="space-y-2 border-t border-zinc-800/80 pt-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                              Model Quotas
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleApplyAntigravityModels(acc)}
                                title="Load Antigravity model lineup (Gemini 3.1 Pro, Gemini 3 Flash, Claude 4.6, GPT-OSS)"
                                className="text-[11px] font-mono text-zinc-400 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 rounded px-1"
                              >
                                + AGY Models
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAddingModelAccountId(
                                    addingModelAccountId === acc.id ? null : acc.id
                                  );
                                  setNewModelId('');
                                }}
                                className="text-[11px] font-mono text-zinc-400 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 rounded px-1"
                              >
                                {addingModelAccountId === acc.id ? 'Cancel' : '+ Custom'}
                              </button>
                            </div>
                          </div>

                          {addingModelAccountId === acc.id && (
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                placeholder="e.g. gemini-2.5-flash-lite"
                                value={newModelId}
                                onChange={(e) => setNewModelId(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddModel(acc.id);
                                  }
                                }}
                                className="flex-1 rounded border border-zinc-700 bg-[#09090b] px-2.5 py-1 font-mono text-xs text-zinc-100 placeholder-zinc-500 focus-visible:outline-none focus-visible:border-zinc-500"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddModel(acc.id)}
                                className="rounded bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-white"
                              >
                                Add
                              </button>
                            </div>
                          )}

                          <div className="space-y-2">
                            {(acc.models || []).map((m) => {
                              const mCountdown = formatCountdown(m.quota_reset_at, nowMs);
                              const mDot =
                                m.status === 'active'
                                  ? 'bg-emerald-400'
                                  : m.status === 'cooldown'
                                    ? 'bg-amber-400'
                                    : 'bg-red-500';
                              return (
                                <div key={m.id} className="space-y-1">
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${mDot}`} />
                                      <span className="text-zinc-200 truncate font-medium">
                                        {m.display_name || m.model_id}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums shrink-0">
                                      {mCountdown && (
                                        <span className="text-amber-400">{mCountdown}</span>
                                      )}
                                      <span className="text-zinc-200">{m.remaining_percent}%</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setLogDefaultCooldown(false);
                                          setLogDefaultModel(m.model_id);
                                          setLoggingAccount(acc);
                                        }}
                                        title={`Log usage for ${m.model_id}`}
                                        className="rounded px-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                                      >
                                        +
                                      </button>
                                      {m.tokens_used > 0 || m.status !== 'active' ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleResetSingleModel(acc.id, m.id, m.model_id)
                                          }
                                          title={`Reset ${m.model_id}`}
                                          className="rounded px-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                                        >
                                          ↺
                                        </button>
                                      ) : null}
                                    </div>
                                  </div>
                                  <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                                    <div
                                      className={`h-full transition-all duration-300 ${getRemainingBarColor(
                                        m.remaining_percent
                                      )}`}
                                      style={{ width: `${m.remaining_percent}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Per-Model Quota Breakdown (Antigravity-style) */}
                        <div className="space-y-2 border-t border-zinc-800/80 pt-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                              Model Quotas
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleApplyAntigravityModels(acc)}
                                title="Load Antigravity model lineup (Gemini 3.1 Pro, Gemini 3 Flash, Claude 4.6, GPT-OSS)"
                                className="text-[11px] font-mono text-zinc-400 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 rounded px-1"
                              >
                                + AGY Models
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAddingModelAccountId(
                                    addingModelAccountId === acc.id ? null : acc.id
                                  );
                                  setNewModelId('');
                                }}
                                className="text-[11px] font-mono text-zinc-400 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 rounded px-1"
                              >
                                {addingModelAccountId === acc.id ? 'Cancel' : '+ Custom'}
                              </button>
                            </div>
                          </div>

                          {addingModelAccountId === acc.id && (
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                placeholder="e.g. gemini-2.5-flash-lite"
                                value={newModelId}
                                onChange={(e) => setNewModelId(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddModel(acc.id);
                                  }
                                }}
                                className="flex-1 rounded border border-zinc-700 bg-[#09090b] px-2.5 py-1 font-mono text-xs text-zinc-100 placeholder-zinc-500 focus-visible:outline-none focus-visible:border-zinc-500"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddModel(acc.id)}
                                className="rounded bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-white"
                              >
                                Add
                              </button>
                            </div>
                          )}

                          <div className="space-y-2">
                            {(acc.models || []).map((m) => {
                              const mCountdown = formatCountdown(m.quota_reset_at, nowMs);
                              const mDot =
                                m.status === 'active'
                                  ? 'bg-emerald-400'
                                  : m.status === 'cooldown'
                                    ? 'bg-amber-400'
                                    : 'bg-red-500';
                              return (
                                <div key={m.id} className="space-y-1">
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${mDot}`} />
                                      <span className="text-zinc-200 truncate font-medium">
                                        {m.display_name || m.model_id}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums shrink-0">
                                      {mCountdown && (
                                        <span className="text-amber-400">{mCountdown}</span>
                                      )}
                                      <span className="text-zinc-200">{m.remaining_percent}%</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setLogDefaultCooldown(false);
                                          setLogDefaultModel(m.model_id);
                                          setLoggingAccount(acc);
                                        }}
                                        title={`Log usage for ${m.model_id}`}
                                        className="rounded px-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                                      >
                                        +
                                      </button>
                                      {m.tokens_used > 0 || m.status !== 'active' ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleResetSingleModel(acc.id, m.id, m.model_id)
                                          }
                                          title={`Reset ${m.model_id}`}
                                          className="rounded px-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                                        >
                                          ↺
                                        </button>
                                      ) : null}
                                    </div>
                                  </div>
                                  <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                                    <div
                                      className={`h-full transition-all duration-300 ${getRemainingBarColor(
                                        m.remaining_percent
                                      )}`}
                                      style={{ width: `${m.remaining_percent}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Optional Tags & Notes */}
                        {(acc.tags?.length > 0 || acc.notes) && (
                          <div className="space-y-1.5">
                            {acc.tags?.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {acc.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="font-mono text-[11px] text-zinc-400 bg-zinc-900 px-1.5 py-0.5 rounded"
                                  >
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                            )}
                            {acc.notes && (
                              <p className="text-xs text-zinc-400 line-clamp-2">{acc.notes}</p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Pinned Hairline Footer Action Bar */}
                      <div className="mt-auto border-t border-zinc-800 bg-[#0d0d0f] px-4 py-2.5 flex flex-wrap items-center gap-2 rounded-b-lg">
                        <button
                          type="button"
                          onClick={() => {
                            setLogDefaultCooldown(false);
                            setLogDefaultModel('');
                            setLoggingAccount(acc);
                          }}
                          className={`inline-flex min-h-[40px] sm:min-h-[30px] items-center gap-1.5 rounded-md bg-zinc-100 px-2.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white transition ${FOCUS_RING}`}
                        >
                          <Zap className="h-3 w-3" /> Log Usage
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setLogDefaultCooldown(true);
                            setLogDefaultModel('');
                            setLoggingAccount(acc);
                          }}
                          className={`inline-flex min-h-[40px] sm:min-h-[30px] items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-amber-500/50 hover:text-amber-300 transition ${FOCUS_RING}`}
                        >
                          <Clock className="h-3 w-3" /> Cooldown
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResetQuota(acc)}
                          className={`inline-flex min-h-[40px] sm:min-h-[30px] items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100 transition ${FOCUS_RING}`}
                        >
                          <RotateCcw className="h-3 w-3" /> Reset
                        </button>
                        {acc.has_api_key && (
                          <button
                            type="button"
                            onClick={() => handleHealthCheck(acc)}
                            disabled={checkingId === acc.id}
                            className={`inline-flex min-h-[40px] sm:min-h-[30px] items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-emerald-400 hover:border-emerald-500/50 hover:bg-emerald-950/30 disabled:opacity-50 transition sm:ml-auto ${FOCUS_RING}`}
                          >
                            <HeartPulse className="h-3 w-3" />
                            {checkingId === acc.id ? 'Checking...' : 'Ping API'}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: MODELS (Per-Model Fleet Overview) */}
        {activeTab === 'models' && (
          <ModelsOverviewTab
            modelsOverview={summary?.models_overview || []}
            accounts={accounts}
            nowMs={nowMs}
            onLogForModel={(acc, modelId) => {
              setLogDefaultCooldown(false);
              setLogDefaultModel(modelId);
              setLoggingAccount(acc);
            }}
            onResetModel={handleResetSingleModel}
          />
        )}

        {/* TAB 3: ACTIVITY LOGS */}
        {activeTab === 'logs' && (
          <div className="space-y-3">
            {logs.length === 0 ? (
              <div className="rounded-lg border border-zinc-800 bg-[#111113] px-4 py-12 text-center text-sm text-zinc-400">
                No usage activity logged yet.
              </div>
            ) : (
              <>
                {/* Mobile Stacked Cards */}
                <div className="md:hidden space-y-2.5">
                  {logs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg border border-zinc-800 bg-[#111113] p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-zinc-100 truncate">
                          {log.account_label}
                        </span>
                        <span className="font-mono text-xs font-semibold tabular-nums text-zinc-100 shrink-0">
                          {log.total_tokens > 0 ? `+${formatTokens(log.total_tokens)}` : '—'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-400">
                        <span className="rounded bg-zinc-900 border border-zinc-800 px-1.5 py-0.5 text-zinc-300">
                          {log.source}
                        </span>
                        {log.model && <span>{log.model}</span>}
                        <span
                          className={log.status_code >= 400 ? 'text-red-400' : 'text-emerald-400'}
                        >
                          {log.status_code || '—'}
                        </span>
                        {log.latency_ms > 0 && <span>{log.latency_ms}ms</span>}
                        <span className="ml-auto">{formatTimeAgo(log.created_at)}</span>
                      </div>
                      {log.note && <p className="text-xs text-zinc-400">{log.note}</p>}
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block rounded-lg border border-zinc-800 bg-[#111113] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-zinc-800 bg-[#0d0d0f] font-mono text-[11px] text-zinc-400 uppercase tracking-wider">
                        <tr>
                          <th className="px-4 py-2.5">Time</th>
                          <th className="px-4 py-2.5">Account</th>
                          <th className="px-4 py-2.5">Source</th>
                          <th className="px-4 py-2.5">Model</th>
                          <th className="px-4 py-2.5 text-right">Tokens</th>
                          <th className="px-4 py-2.5 text-right">Status / Latency</th>
                          <th className="px-4 py-2.5">Note</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/80">
                        {logs.map((log) => (
                          <tr key={log.id} className="hover:bg-zinc-900/60">
                            <td className="px-4 py-2.5 whitespace-nowrap font-mono tabular-nums text-zinc-400">
                              {formatTimeAgo(log.created_at)}
                            </td>
                            <td className="px-4 py-2.5 font-medium text-zinc-100 whitespace-nowrap">
                              {log.account_label}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap">
                              <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] text-zinc-300">
                                {log.source}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-zinc-300 whitespace-nowrap">
                              {log.model || '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-100 whitespace-nowrap">
                              {log.total_tokens > 0 ? `+${formatTokens(log.total_tokens)}` : '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                              <span
                                className={
                                  log.status_code >= 400 ? 'text-red-400' : 'text-emerald-400'
                                }
                              >
                                {log.status_code || '—'}
                              </span>
                              {log.latency_ms > 0 && (
                                <span className="text-zinc-500 ml-2">{log.latency_ms}ms</span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-zinc-400 max-w-xs truncate">
                              {log.note || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: PROXY */}
        {activeTab === 'proxy' && (
          <ProxyGuideTab accounts={accounts} onRefresh={() => fetchAll(true)} />
        )}
      </main>

      {/* Modals */}
      {showAddModal && (
        <AccountModal
          account={editingAccount}
          onClose={() => {
            setShowAddModal(false);
            setEditingAccount(null);
          }}
          onSave={handleSaveAccount}
          onOpenKeyHelp={() => setShowKeyHelp(true)}
        />
      )}

      {loggingAccount && (
        <LogUsageModal
          account={loggingAccount}
          defaultCooldown={logDefaultCooldown}
          defaultModel={logDefaultModel}
          onClose={() => {
            setLoggingAccount(null);
            setLogDefaultModel('');
          }}
          onSubmit={handleLogUsage}
          onSetModelQuota={handleSetModelQuota}
        />
      )}

      {showImportExport && (
        <ImportExportModal
          onClose={() => setShowImportExport(false)}
          onImported={() => fetchAll(true)}
        />
      )}

      {deletingAccount && (
        <ConfirmModal
          title="Delete Account"
          description={`Permanently delete "${deletingAccount.label}" and all of its usage logs? This action cannot be undone.`}
          confirmLabel="Delete Account"
          cancelLabel="Cancel"
          busy={deletingBusy}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeletingAccount(null)}
        />
      )}

      {showKeyHelp && <ApiKeyHelpModal onClose={() => setShowKeyHelp(false)} />}

      {/* Accessible Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:right-5 sm:bottom-5 z-50"
        >
          <div
            className={`rounded-md border px-3.5 py-2.5 text-xs font-medium shadow-2xl ${
              toast.tone === 'success'
                ? 'border-emerald-500/40 bg-[#111113] text-emerald-300'
                : toast.tone === 'warn'
                  ? 'border-amber-500/40 bg-[#111113] text-amber-300'
                  : toast.tone === 'error'
                    ? 'border-red-500/40 bg-[#111113] text-red-300'
                    : 'border-zinc-700 bg-[#111113] text-zinc-100'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}
