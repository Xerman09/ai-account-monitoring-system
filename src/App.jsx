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

const STATUS_META = {
  active: {
    label: 'Active',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    icon: CheckCircle2,
  },
  cooldown: {
    label: 'Cooldown',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    icon: Clock,
  },
  exhausted: {
    label: 'Exhausted',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    icon: AlertTriangle,
  },
  paused: {
    label: 'Paused',
    badge: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    icon: PauseCircle,
  },
  expired: {
    label: 'Expired',
    badge: 'bg-rose-900/40 text-rose-300 border-rose-700/40',
    icon: XCircle,
  },
};

function getRemainingBarColor(remainingPct) {
  if (remainingPct >= 45) return 'bg-emerald-500';
  if (remainingPct >= 15) return 'bg-amber-500';
  return 'bg-rose-500';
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
  const [showImportExport, setShowImportExport] = useState(false);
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

  const handleDeleteAccount = async (acc) => {
    if (!window.confirm(`Delete "${acc.label}" and all its usage logs?`)) return;
    await api.deleteAccount(acc.id);
    showToast(`Deleted "${acc.label}"`, 'info');
    await fetchAll(true);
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
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/20">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">
                Gemini AI Pro Monitor
              </h1>
              <p className="text-xs text-slate-400">
                Unified multi-account token, quota, cooldown &amp; API proxy hub
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => fetchAll(true)}
              title="Refresh data"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              onClick={() => setShowImportExport(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white transition"
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Import / Export</span>
            </button>
            <button
              onClick={() => {
                setEditingAccount(null);
                setShowAddModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 transition"
            >
              <Plus className="h-4 w-4" />
              Add Account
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
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Accounts Fleet</span>
              <Activity className="h-4 w-4 text-indigo-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white">{summary?.counts.total ?? 0}</span>
              <span className="text-xs font-medium text-emerald-400">
                {summary?.counts.active ?? 0} ready
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-400">
              <span className="text-amber-300">{summary?.counts.cooldown ?? 0} cooldown</span>
              <span>•</span>
              <span className="text-rose-300">{summary?.counts.exhausted ?? 0} exhausted</span>
              <span>•</span>
              <span className="text-indigo-300">{summary?.counts.with_api_key ?? 0} API keys</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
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
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all ${getRemainingBarColor(
                  summary?.tokens.overall_remaining_percent ?? 0
                )}`}
                style={{
                  width: `${Math.min(100, summary?.tokens.overall_remaining_percent ?? 0)}%`,
                }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              {summary?.tokens.overall_remaining_percent ?? 0}% of total fleet budget available
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Logged Today</span>
              <Terminal className="h-4 w-4 text-violet-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white">
                {formatTokens(summary?.tokens.logged_today ?? 0)}
              </span>
              <span className="text-xs text-slate-400">tokens</span>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              {summary?.tokens.requests_today ?? 0} tracked requests today (manual + proxy)
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Monthly Spend &amp; Renewals</span>
              <DollarSign className="h-4 w-4 text-amber-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white">
                ${(summary?.total_monthly_cost ?? 0).toFixed(2)}
              </span>
              <span className="text-xs text-slate-400">/mo</span>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-gradient-to-r from-emerald-500/10 via-slate-900/80 to-indigo-500/10 px-5 py-3.5">
            <div className="flex items-center gap-3">
              <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />
              <div className="text-sm">
                <span className="text-slate-400">Best account to use right now: </span>
                <strong className="text-white">{summary.best_available.label}</strong>
                {summary.best_available.email && (
                  <span className="text-slate-400 ml-1.5">({summary.best_available.email})</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 font-semibold text-emerald-300">
                {formatTokens(summary.best_available.tokens_remaining)} tokens remaining
              </span>
              {summary.best_available.has_api_key && (
                <span className="rounded-lg bg-indigo-500/15 border border-indigo-500/30 px-2.5 py-1 font-medium text-indigo-300">
                  Proxy Ready
                </span>
              )}
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex items-center justify-between border-b border-slate-800">
          <nav className="flex gap-1">
            {[
              { id: 'accounts', label: `Accounts (${accounts.length})` },
              { id: 'logs', label: `Activity Logs (${logs.length})` },
              { id: 'proxy', label: 'Smart Proxy & Live Test' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative px-4 py-2.5 text-sm font-medium transition ${
                  activeTab === tab.id
                    ? 'text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
                {activeTab === tab.id && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-indigo-500" />
                )}
              </button>
            ))}
          </nav>
        </div>

        {/* TAB 1: ACCOUNTS */}
        {activeTab === 'accounts' && (
          <div className="space-y-4">
            {/* Search & Filters */}
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search label, email, tag, model..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 pl-10 pr-4 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-2.5 py-1.5">
                  <ListFilter className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="bg-transparent text-xs text-slate-200 focus:outline-none"
                  >
                    <option value="all" className="bg-slate-900">All Statuses</option>
                    <option value="active" className="bg-slate-900">Active</option>
                    <option value="cooldown" className="bg-slate-900">Cooldown</option>
                    <option value="exhausted" className="bg-slate-900">Exhausted</option>
                    <option value="paused" className="bg-slate-900">Paused</option>
                    <option value="expired" className="bg-slate-900">Expired</option>
                  </select>
                </div>

                <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-2.5 py-1.5">
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="bg-transparent text-xs text-slate-200 focus:outline-none"
                  >
                    <option value="all" className="bg-slate-900">All Types</option>
                    <option value="ai_pro" className="bg-slate-900">AI Pro Sub</option>
                    <option value="api_key" className="bg-slate-900">API Key</option>
                    <option value="both" className="bg-slate-900">Both</option>
                  </select>
                </div>

                <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-2.5 py-1.5">
                  <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="bg-transparent text-xs text-slate-200 focus:outline-none"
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
              <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-12 text-center text-sm text-slate-400">
                Loading accounts...
              </div>
            ) : accounts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-12 text-center space-y-4">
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
                    onClick={() => setShowAddModal(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
                  >
                    <Plus className="h-4 w-4" /> Add First Account
                  </button>
                  <button
                    onClick={handleQuickAddSample}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700"
                  >
                    Load 3 Sample Accounts
                  </button>
                </div>
              </div>
            ) : filteredAccounts.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-10 text-center text-sm text-slate-400">
                No accounts match your current filters.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredAccounts.map((acc) => {
                  const statusMeta = STATUS_META[acc.status] || STATUS_META.active;
                  const StatusIcon = statusMeta.icon;
                  const remainingPct = Math.max(0, Math.round((100 - acc.token_usage_percent) * 10) / 10);
                  const countdown = formatCountdown(acc.quota_reset_at, nowMs);

                  return (
                    <div
                      key={acc.id}
                      className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col justify-between gap-4 hover:border-slate-700 transition"
                    >
                      {/* Header row */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-white truncate">
                              {acc.label}
                            </h3>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.badge}`}
                            >
                              <StatusIcon className="h-3 w-3" />
                              {statusMeta.label}
                            </span>
                            {acc.has_api_key && (
                              <span
                                title={`API Key: ${acc.api_key_masked}`}
                                className="inline-flex items-center gap-1 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-300"
                              >
                                <KeyRound className="h-3 w-3" /> API
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                            {acc.email && <span className="truncate">{acc.email}</span>}
                            <span>•</span>
                            <span className="text-slate-300">{acc.plan_tier}</span>
                            <span>•</span>
                            <span className="font-mono text-[11px] text-slate-400">
                              {acc.preferred_model}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => {
                              setEditingAccount(acc);
                              setShowAddModal(true);
                            }}
                            title="Edit account"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteAccount(acc)}
                            title="Delete account"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Token Remaining Progress */}
                      <div className="space-y-2">
                        <div className="flex items-end justify-between">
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
                          <div className="text-right text-xs text-slate-400">
                            <div>
                              Requests:{' '}
                              <span className="font-medium text-slate-200">
                                {acc.requests_used}
                              </span>
                              {acc.requests_limit > 0 && ` / ${acc.requests_limit}`}
                            </div>
                            <div className="text-[11px] text-slate-500">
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

                      {/* Metadata chips: countdown, renewal, health, tags */}
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {countdown ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-mono text-amber-200">
                            <Clock className="h-3.5 w-3.5" />
                            Resets in {countdown}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1 text-slate-400">
                            <Clock className="h-3.5 w-3.5" />
                            Fresh {acc.quota_window_hours}h window
                          </span>
                        )}

                        {acc.renewal_date && (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 ${
                              acc.days_until_renewal !== null && acc.days_until_renewal <= 7
                                ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                                : 'border-slate-800 bg-slate-950/60 text-slate-300'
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
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 ${
                              acc.last_health_status === 'ok'
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                            }`}
                          >
                            <HeartPulse className="h-3.5 w-3.5" />
                            {acc.last_health_status === 'ok' ? 'API Healthy' : acc.last_health_status}
                          </span>
                        )}

                        {acc.tags?.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md bg-slate-800/90 px-2 py-0.5 text-[11px] text-slate-300"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>

                      {acc.notes && (
                        <p className="text-xs text-slate-400 line-clamp-2 border-t border-slate-800/70 pt-2.5">
                          {acc.notes}
                        </p>
                      )}

                      {/* Quick Actions */}
                      <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
                        <button
                          onClick={() => {
                            setLogDefaultCooldown(false);
                            setLoggingAccount(acc);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600/20 border border-indigo-500/30 px-3 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-600/30 transition"
                        >
                          <Zap className="h-3.5 w-3.5" /> Log Usage
                        </button>
                        <button
                          onClick={() => {
                            setLogDefaultCooldown(true);
                            setLoggingAccount(acc);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20 transition"
                        >
                          <Clock className="h-3.5 w-3.5" /> Cooldown
                        </button>
                        <button
                          onClick={() => handleResetQuota(acc)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Reset
                        </button>
                        {acc.has_api_key && (
                          <button
                            onClick={() => handleHealthCheck(acc)}
                            disabled={checkingId === acc.id}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50 transition ml-auto"
                          >
                            <HeartPulse className="h-3.5 w-3.5" />
                            {checkingId === acc.id ? 'Checking...' : 'Ping API'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: USAGE LOGS */}
        {activeTab === 'logs' && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-950/70 text-slate-400 uppercase tracking-wider">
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
                <tbody className="divide-y divide-slate-800/70">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                        No usage activity logged yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-800/30">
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
                              log.status_code >= 400 ? 'text-rose-300 font-medium' : 'text-emerald-300'
                            }
                          >
                            {log.status_code || '—'}
                          </span>
                          {log.latency_ms > 0 && (
                            <span className="text-slate-500 ml-1.5">{log.latency_ms}ms</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-400 max-w-xs truncate">
                          {log.note || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: SMART PROXY & LIVE TEST */}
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

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50">
          <div
            className={`rounded-xl border px-4 py-2.5 text-sm font-medium shadow-xl backdrop-blur-md ${
              toast.tone === 'success'
                ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
                : toast.tone === 'warn'
                  ? 'border-amber-500/40 bg-amber-950/90 text-amber-200'
                  : toast.tone === 'error'
                    ? 'border-rose-500/40 bg-rose-950/90 text-rose-200'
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
