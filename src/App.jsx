import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Activity,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Clock,
  CheckCircle2,
  AlertTriangle,
  PauseCircle,
  XCircle,
  Zap,
  RotateCcw,
  HeartPulse,
  Pencil,
  Trash2,
  KeyRound,
  CalendarClock,
  Upload,
  Terminal,
  ListFilter,
  ArrowUpDown,
  DollarSign,
} from 'lucide-react';
import { api, formatTokens, formatCountdown, formatTimeAgo } from './lib/api.js';
import AccountModal from './components/AccountModal.jsx';
import LogUsageModal from './components/LogUsageModal.jsx';
import ImportExportModal from './components/ImportExportModal.jsx';
import ProxyGuideTab from './components/ProxyGuideTab.jsx';
import ConfirmModal from './components/ConfirmModal.jsx';

const STATUS_META = {
  active: {
    label: 'Active',
    badge: 'bg-emerald-500/15 text-emerald-300',
    icon: CheckCircle2,
  },
  cooldown: {
    label: 'Cooldown',
    badge: 'bg-amber-500/15 text-amber-300',
    icon: Clock,
  },
  exhausted: {
    label: 'Exhausted',
    badge: 'bg-rose-500/15 text-rose-300',
    icon: AlertTriangle,
  },
  paused: {
    label: 'Paused',
    badge: 'bg-slate-700/80 text-slate-300',
    icon: PauseCircle,
  },
  expired: {
    label: 'Expired',
    badge: 'bg-rose-900/50 text-rose-200',
    icon: XCircle,
  },
};

function getRemainingBarColor(remainingPct) {
  if (remainingPct >= 45) return 'bg-emerald-500';
  if (remainingPct >= 15) return 'bg-amber-500';
  return 'bg-rose-500';
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950';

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
  const [showImportExport, setShowImportExport] = useState(false);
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

  // 1-second ticker for live countdown timers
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
    showToast('Loaded 3 sample accounts to get you started', 'success');
    await fetchAll(true);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Compact Single-Row Sticky Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-nowrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/20">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-white truncate">
                Gemini AI Pro Monitor
              </h1>
              <p className="hidden sm:block text-xs text-slate-400 truncate">
                Unified multi-account token, quota, cooldown &amp; API proxy hub
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fetchAll(true)}
              aria-label="Refresh dashboard data"
              title="Refresh data"
              className={`inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-600 hover:bg-slate-800 hover:text-white transition ${FOCUS_RING}`}
            >
              <RefreshCw className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden md:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setShowImportExport(true)}
              aria-label="Import or export accounts"
              title="Import / Export"
              className={`inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-600 hover:bg-slate-800 hover:text-white transition ${FOCUS_RING}`}
            >
              <Upload className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden md:inline">Import / Export</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingAccount(null);
                setShowAddModal(true);
              }}
              className={`inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 sm:px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 transition ${FOCUS_RING}`}
            >
              <Plus className="h-4 w-4" />
              <span>Add</span>
              <span className="hidden sm:inline">Account</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        {error && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="flex flex-col rounded-2xl border border-slate-700/80 bg-slate-900/80 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-400">
              <span>Accounts Fleet</span>
              <Activity className="h-4 w-4 text-indigo-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white">{summary?.counts.total ?? 0}</span>
              <span className="text-xs font-medium text-emerald-400">
                {summary?.counts.active ?? 0} ready
              </span>
            </div>
            <div className="mt-auto pt-3 flex flex-wrap gap-2 text-xs text-slate-400">
              <span className="text-amber-300">{summary?.counts.cooldown ?? 0} cooldown</span>
              <span>•</span>
              <span className="text-rose-300">{summary?.counts.exhausted ?? 0} exhausted</span>
              <span>•</span>
              <span className="text-indigo-300">{summary?.counts.with_api_key ?? 0} API</span>
            </div>
          </div>

          <div className="flex flex-col rounded-2xl border border-slate-700/80 bg-slate-900/80 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-400">
              <span>Active Remaining Tokens</span>
              <Zap className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white">
                {formatTokens(summary?.tokens.active_remaining ?? 0)}
              </span>
              <span className="text-xs text-slate-400">
                / {formatTokens(summary?.tokens.total_limit ?? 0)}
              </span>
            </div>
            <div className="mt-auto pt-3 space-y-1.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all ${getRemainingBarColor(
                    summary?.tokens.overall_remaining_percent ?? 0
                  )}`}
                  style={{
                    width: `${Math.min(100, summary?.tokens.overall_remaining_percent ?? 0)}%`,
                  }}
                />
              </div>
              <p className="text-xs text-slate-400">
                {summary?.tokens.overall_remaining_percent ?? 0}% of total fleet budget available
              </p>
            </div>
          </div>

          <div className="flex flex-col rounded-2xl border border-slate-700/80 bg-slate-900/80 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-400">
              <span>Logged Today</span>
              <Terminal className="h-4 w-4 text-violet-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white">
                {formatTokens(summary?.tokens.logged_today ?? 0)}
              </span>
              <span className="text-xs text-slate-400">tokens</span>
            </div>
            <p className="mt-auto pt-3 text-xs text-slate-400">
              {summary?.tokens.requests_today ?? 0} tracked requests today (manual + proxy)
            </p>
          </div>

          <div className="flex flex-col rounded-2xl border border-slate-700/80 bg-slate-900/80 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-400">
              <span>Monthly Spend &amp; Renewals</span>
              <DollarSign className="h-4 w-4 text-amber-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white">
                ${(summary?.total_monthly_cost ?? 0).toFixed(2)}
              </span>
              <span className="text-xs text-slate-400">/mo</span>
            </div>
            <p className="mt-auto pt-3 text-xs text-slate-400">
              {summary?.upcoming_renewals?.length ? (
                <span className="text-amber-300 font-medium">
                  {summary.upcoming_renewals.length} renewal(s) within 7 days
                </span>
              ) : (
                'No renewals due within 7 days'
              )}
            </p>
          </div>
        </section>

        {/* Best Available Account Banner */}
        {summary?.best_available && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 via-slate-900/90 to-indigo-500/10 px-5 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />
              <div className="text-sm min-w-0">
                <span className="text-slate-300">Best account to use right now: </span>
                <strong className="text-white">{summary.best_available.label}</strong>
                {summary.best_available.email && (
                  <span className="text-slate-400 ml-1.5">({summary.best_available.email})</span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-emerald-500/15 px-3 py-1 font-semibold text-emerald-300">
                {formatTokens(summary.best_available.tokens_remaining)} tokens remaining
              </span>
              {summary.best_available.has_api_key && (
                <span className="rounded-full bg-indigo-500/15 px-3 py-1 font-medium text-indigo-300">
                  Proxy Ready
                </span>
              )}
            </div>
          </div>
        )}

        {/* Crisp Single-Word Navigation Tabs */}
        <div className="border-b border-slate-800">
          <nav
            aria-label="Primary sections"
            className="flex gap-1 overflow-x-auto whitespace-nowrap -mb-px"
          >
            {[
              { id: 'accounts', label: 'Accounts', count: accounts.length },
              { id: 'logs', label: 'Activity', count: logs.length },
              { id: 'proxy', label: 'Proxy', count: null },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex min-h-[44px] items-center gap-2 px-4 py-2.5 text-sm font-medium transition ${FOCUS_RING} ${
                    isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count !== null && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        isActive
                          ? 'bg-indigo-500/20 text-indigo-200'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                  {isActive && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-indigo-500" />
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
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  aria-label="Search accounts"
                  placeholder="Search label, email, tag, model..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="min-h-[44px] sm:min-h-[40px] w-full rounded-xl border border-slate-700 bg-slate-900 pl-10 pr-4 py-2 text-sm text-white placeholder-slate-400 focus-visible:outline-none focus-visible:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5">
                  <ListFilter className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="bg-transparent text-xs text-slate-200 focus-visible:outline-none"
                  >
                    <option value="all" className="bg-slate-900">All Statuses</option>
                    <option value="active" className="bg-slate-900">Active</option>
                    <option value="cooldown" className="bg-slate-900">Cooldown</option>
                    <option value="exhausted" className="bg-slate-900">Exhausted</option>
                    <option value="paused" className="bg-slate-900">Paused</option>
                    <option value="expired" className="bg-slate-900">Expired</option>
                  </select>
                </div>

                <div className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5">
                  <select
                    aria-label="Filter by account type"
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="bg-transparent text-xs text-slate-200 focus-visible:outline-none"
                  >
                    <option value="all" className="bg-slate-900">All Types</option>
                    <option value="ai_pro" className="bg-slate-900">AI Pro Sub</option>
                    <option value="api_key" className="bg-slate-900">API Key</option>
                    <option value="both" className="bg-slate-900">Both</option>
                  </select>
                </div>

                <div className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5">
                  <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    aria-label="Sort accounts"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="bg-transparent text-xs text-slate-200 focus-visible:outline-none"
                  >
                    <option value="remaining_desc" className="bg-slate-900">Most Tokens Left</option>
                    <option value="remaining_asc" className="bg-slate-900">Least Tokens Left</option>
                    <option value="reset_asc" className="bg-slate-900">Soonest Reset</option>
                    <option value="renewal_asc" className="bg-slate-900">Soonest Renewal</option>
                    <option value="label" className="bg-slate-900">Name (A-Z)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Accounts Grid */}
            {loading ? (
              <div className="rounded-2xl border border-slate-700/80 bg-slate-900/50 p-12 text-center text-sm text-slate-400">
                Loading accounts...
              </div>
            ) : accounts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 p-10 sm:p-12 text-center space-y-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
                  <Sparkles className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">No Gemini accounts added yet</h3>
                  <p className="mt-1 text-sm text-slate-400 max-w-md mx-auto">
                    Add your Google AI Pro subscriptions and Gemini API keys to monitor remaining
                    tokens, cooldown timers, and renewal dates in one place.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(true)}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 ${FOCUS_RING}`}
                  >
                    <Plus className="h-4 w-4" /> Add First Account
                  </button>
                  <button
                    type="button"
                    onClick={handleQuickAddSample}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700 ${FOCUS_RING}`}
                  >
                    Load 3 Sample Accounts
                  </button>
                </div>
              </div>
            ) : filteredAccounts.length === 0 ? (
              <div className="rounded-2xl border border-slate-700/80 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
                No accounts match your current filters.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredAccounts.map((acc) => {
                  const statusMeta = STATUS_META[acc.status] || STATUS_META.active;
                  const StatusIcon = statusMeta.icon;
                  const remainingPct = Math.max(
                    0,
                    Math.round((100 - acc.token_usage_percent) * 10) / 10
                  );
                  const countdown = formatCountdown(acc.quota_reset_at, nowMs);

                  return (
                    <article
                      key={acc.id}
                      className="flex h-full flex-col rounded-2xl border border-slate-700/80 bg-slate-900/80 p-5 hover:border-slate-600 hover:bg-slate-900 transition"
                    >
                      {/* Top-aligned content wrapper (locks sibling card symmetry) */}
                      <div className="space-y-4">
                        {/* Header row */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-semibold text-white truncate">
                                {acc.label}
                              </h3>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.badge}`}
                              >
                                <StatusIcon className="h-3 w-3" />
                                {statusMeta.label}
                              </span>
                              {acc.has_api_key && (
                                <span
                                  title={`API Key: ${acc.api_key_masked}`}
                                  className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300"
                                >
                                  <KeyRound className="h-3 w-3" /> API
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                              {acc.email && <span className="truncate">{acc.email}</span>}
                              {acc.email && <span>•</span>}
                              <span className="text-slate-300">{acc.plan_tier}</span>
                              <span>•</span>
                              <span className="font-mono text-[11px] text-slate-400">
                                {acc.preferred_model}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAccount(acc);
                                setShowAddModal(true);
                              }}
                              aria-label={`Edit ${acc.label}`}
                              title="Edit account"
                              className={`inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white ${FOCUS_RING}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingAccount(acc)}
                              aria-label={`Delete ${acc.label}`}
                              title="Delete account"
                              className={`inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-lg p-2 text-slate-400 hover:bg-red-600/20 hover:text-red-300 ${FOCUS_RING}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        {/* Token Remaining Progress */}
                        <div className="space-y-2">
                          <div className="flex items-end justify-between gap-2">
                            <div>
                              <span className="text-xs text-slate-400">Tokens Remaining</span>
                              <div className="flex items-baseline gap-2">
                                <span className="text-xl font-bold text-white">
                                  {formatTokens(acc.tokens_remaining)}
                                </span>
                                <span className="text-xs text-slate-400">
                                  / {formatTokens(acc.token_limit)} ({remainingPct}% left)
                                </span>
                              </div>
                            </div>
                            <div className="text-right text-xs text-slate-400 shrink-0">
                              <div>
                                Requests:{' '}
                                <span className="font-medium text-slate-200">
                                  {acc.requests_used}
                                </span>
                                {acc.requests_limit > 0 && ` / ${acc.requests_limit}`}
                              </div>
                              <div className="text-xs text-slate-400">
                                Window: {acc.quota_window_hours}h
                              </div>
                            </div>
                          </div>

                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${getRemainingBarColor(
                                remainingPct
                              )}`}
                              style={{ width: `${remainingPct}%` }}
                            />
                          </div>
                        </div>

                        {/* Static Telemetry Metadata (flat, borderless to distinguish from buttons) */}
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {countdown ? (
                            <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/10 px-2.5 py-1 font-mono text-amber-300">
                              <Clock className="h-3.5 w-3.5" />
                              Resets in {countdown}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-800/70 px-2.5 py-1 text-slate-300">
                              <Clock className="h-3.5 w-3.5 text-slate-400" />
                              Fresh {acc.quota_window_hours}h window
                            </span>
                          )}

                          {acc.renewal_date && (
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 ${
                                acc.days_until_renewal !== null && acc.days_until_renewal <= 7
                                  ? 'bg-rose-500/15 text-rose-200'
                                  : 'bg-slate-800/70 text-slate-300'
                              }`}
                            >
                              <CalendarClock className="h-3.5 w-3.5" />
                              Renews {acc.renewal_date}
                              {acc.days_until_renewal !== null && ` (${acc.days_until_renewal}d)`}
                            </span>
                          )}

                          {acc.has_api_key && acc.last_health_status !== 'untested' && (
                            <span
                              title={acc.last_health_message}
                              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${
                                acc.last_health_status === 'ok'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              <HeartPulse className="h-3.5 w-3.5" />
                              {acc.last_health_status === 'ok' ? 'API Healthy' : acc.last_health_status}
                            </span>
                          )}

                          {acc.tags?.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-md bg-slate-800/60 px-2 py-0.5 text-[11px] text-slate-300"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>

                        {acc.notes && (
                          <p className="text-xs text-slate-300 line-clamp-2 border-t border-slate-800/80 pt-2.5">
                            {acc.notes}
                          </p>
                        )}
                      </div>

                      {/* Pinned Bottom Action Bar (distinct elevated button affordances) */}
                      <div className="mt-auto pt-4">
                        <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3.5">
                          <button
                            type="button"
                            onClick={() => {
                              setLogDefaultCooldown(false);
                              setLoggingAccount(acc);
                            }}
                            className={`inline-flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 sm:py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 transition ${FOCUS_RING}`}
                          >
                            <Zap className="h-3.5 w-3.5" /> Log Usage
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLogDefaultCooldown(true);
                              setLoggingAccount(acc);
                            }}
                            className={`inline-flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-600/80 bg-slate-800 px-3 py-2 sm:py-1.5 text-xs font-medium text-amber-200 shadow-sm hover:border-amber-500/50 hover:bg-slate-700 transition ${FOCUS_RING}`}
                          >
                            <Clock className="h-3.5 w-3.5" /> Cooldown
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResetQuota(acc)}
                            className={`inline-flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-600/80 bg-slate-800 px-3 py-2 sm:py-1.5 text-xs font-medium text-slate-100 shadow-sm hover:bg-slate-700 transition ${FOCUS_RING}`}
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Reset Quota
                          </button>
                          {acc.has_api_key && (
                            <button
                              type="button"
                              onClick={() => handleHealthCheck(acc)}
                              disabled={checkingId === acc.id}
                              className={`inline-flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-600/20 px-3 py-2 sm:py-1.5 text-xs font-medium text-emerald-200 shadow-sm hover:bg-emerald-600/30 disabled:opacity-50 transition sm:ml-auto ${FOCUS_RING}`}
                            >
                              <HeartPulse className="h-3.5 w-3.5" />
                              {checkingId === acc.id ? 'Checking...' : 'Ping API'}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ACTIVITY LOGS (Stacked cards on mobile, full table on md+) */}
        {activeTab === 'logs' && (
          <div className="space-y-3">
            {logs.length === 0 ? (
              <div className="rounded-2xl border border-slate-700/80 bg-slate-900/70 px-4 py-12 text-center text-sm text-slate-400">
                No usage activity logged yet.
              </div>
            ) : (
              <>
                {/* Mobile Stacked Cards */}
                <div className="md:hidden space-y-3">
                  {logs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-2xl border border-slate-700/80 bg-slate-900/80 p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white truncate">
                          {log.account_label}
                        </span>
                        <span className="font-mono text-xs font-semibold text-indigo-300 shrink-0">
                          {log.total_tokens > 0 ? `+${formatTokens(log.total_tokens)}` : '—'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-200">
                          {log.source}
                        </span>
                        {log.model && <span className="font-mono text-slate-300">{log.model}</span>}
                        <span>•</span>
                        <span
                          className={
                            log.status_code >= 400 ? 'text-rose-300 font-medium' : 'text-emerald-300'
                          }
                        >
                          HTTP {log.status_code || '—'}
                        </span>
                        {log.latency_ms > 0 && <span>{log.latency_ms}ms</span>}
                        <span className="ml-auto">{formatTimeAgo(log.created_at)}</span>
                      </div>
                      {log.note && <p className="text-xs text-slate-300">{log.note}</p>}
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block rounded-2xl border border-slate-700/80 bg-slate-900/80 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-800 bg-slate-950/80 text-slate-400 uppercase tracking-wider">
                        <tr>
                          <th className="px-4 py-3">Time</th>
                          <th className="px-4 py-3">Account</th>
                          <th className="px-4 py-3">Source</th>
                          <th className="px-4 py-3">Model</th>
                          <th className="px-4 py-3 text-right">Tokens</th>
                          <th className="px-4 py-3 text-right">HTTP / Latency</th>
                          <th className="px-4 py-3">Note</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80">
                        {logs.map((log) => (
                          <tr key={log.id} className="hover:bg-slate-800/40">
                            <td className="px-4 py-3 whitespace-nowrap text-slate-400">
                              {formatTimeAgo(log.created_at)}
                            </td>
                            <td className="px-4 py-3 font-medium text-white whitespace-nowrap">
                              {log.account_label}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                                  log.source === 'proxy'
                                    ? 'bg-indigo-500/15 text-indigo-300'
                                    : log.source === 'reset'
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : log.source === 'health_check'
                                        ? 'bg-cyan-500/15 text-cyan-300'
                                        : 'bg-slate-800 text-slate-300'
                                }`}
                              >
                                {log.source}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono text-slate-300 whitespace-nowrap">
                              {log.model || '—'}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-white whitespace-nowrap">
                              {log.total_tokens > 0 ? `+${formatTokens(log.total_tokens)}` : '—'}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <span
                                className={
                                  log.status_code >= 400
                                    ? 'text-rose-300 font-medium'
                                    : 'text-emerald-300'
                                }
                              >
                                {log.status_code || '—'}
                              </span>
                              {log.latency_ms > 0 && (
                                <span className="text-slate-400 ml-1.5">{log.latency_ms}ms</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-300 max-w-xs truncate">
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
        />
      )}

      {loggingAccount && (
        <LogUsageModal
          account={loggingAccount}
          defaultCooldown={logDefaultCooldown}
          onClose={() => setLoggingAccount(null)}
          onSubmit={handleLogUsage}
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
          description={`Are you sure you want to permanently delete "${deletingAccount.label}" and all of its usage logs? This action cannot be undone.`}
          confirmLabel="Delete Account"
          cancelLabel="Cancel"
          busy={deletingBusy}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeletingAccount(null)}
        />
      )}

      {/* Accessible Mobile-Safe Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:right-5 sm:bottom-5 z-50"
        >
          <div
            className={`rounded-xl border px-4 py-3 text-sm font-medium shadow-xl backdrop-blur-md ${
              toast.tone === 'success'
                ? 'border-emerald-500/40 bg-emerald-950/95 text-emerald-200'
                : toast.tone === 'warn'
                  ? 'border-amber-500/40 bg-amber-950/95 text-amber-200'
                  : toast.tone === 'error'
                    ? 'border-rose-500/40 bg-rose-950/95 text-rose-200'
                    : 'border-slate-700 bg-slate-900/95 text-slate-100'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}
