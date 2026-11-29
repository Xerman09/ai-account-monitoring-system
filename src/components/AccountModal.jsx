import React, { useState } from 'react';
import { X, Sparkles, KeyRound } from 'lucide-react';

const PRESETS = [
  {
    name: 'AI Pro (5h Rolling)',
    account_type: 'ai_pro',
    plan_tier: 'Google AI Pro',
    token_limit: 1000000,
    requests_limit: 100,
    quota_window_hours: 5,
    monthly_cost: 19.99,
    preferred_model: 'gemini-2.5-pro',
  },
  {
    name: 'AI Pro (Daily)',
    account_type: 'ai_pro',
    plan_tier: 'Google AI Pro',
    token_limit: 2000000,
    requests_limit: 200,
    quota_window_hours: 24,
    monthly_cost: 19.99,
    preferred_model: 'gemini-2.5-pro',
  },
  {
    name: 'AI Ultra',
    account_type: 'ai_pro',
    plan_tier: 'Google AI Ultra',
    token_limit: 5000000,
    requests_limit: 500,
    quota_window_hours: 5,
    monthly_cost: 249.99,
    preferred_model: 'gemini-2.5-pro',
  },
  {
    name: 'Gemini API Free',
    account_type: 'api_key',
    plan_tier: 'Gemini API Free',
    token_limit: 1000000,
    requests_limit: 1500,
    quota_window_hours: 24,
    monthly_cost: 0,
    preferred_model: 'gemini-2.5-flash',
  },
  {
    name: 'AI Pro + API Key',
    account_type: 'both',
    plan_tier: 'Google AI Pro + API',
    token_limit: 2000000,
    requests_limit: 500,
    quota_window_hours: 24,
    monthly_cost: 19.99,
    preferred_model: 'gemini-2.5-pro',
  },
];

export default function AccountModal({ account, onClose, onSave }) {
  const isEdit = Boolean(account);
  const [form, setForm] = useState({
    label: account?.label || '',
    email: account?.email || '',
    account_type: account?.account_type || 'ai_pro',
    plan_tier: account?.plan_tier || 'Google AI Pro',
    status: account?.status || 'active',
    token_limit: account?.token_limit ?? 1000000,
    tokens_used: account?.tokens_used ?? 0,
    requests_limit: account?.requests_limit ?? 100,
    requests_used: account?.requests_used ?? 0,
    quota_window_hours: account?.quota_window_hours ?? 5,
    auto_reset: account?.auto_reset ?? true,
    renewal_date: account?.renewal_date || '',
    monthly_cost: account?.monthly_cost ?? 19.99,
    api_key: '',
    preferred_model: account?.preferred_model || 'gemini-2.5-pro',
    tags: Array.isArray(account?.tags) ? account.tags.join(', ') : account?.tags || '',
    notes: account?.notes || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const applyPreset = (preset) => {
    setForm((prev) => ({
      ...prev,
      account_type: preset.account_type,
      plan_tier: preset.plan_tier,
      token_limit: preset.token_limit,
      requests_limit: preset.requests_limit,
      quota_window_hours: preset.quota_window_hours,
      monthly_cost: preset.monthly_cost,
      preferred_model: preset.preferred_model,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.label.trim()) {
      setError('Account label is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...form,
        token_limit: Number(form.token_limit) || 0,
        tokens_used: Number(form.tokens_used) || 0,
        requests_limit: Number(form.requests_limit) || 0,
        requests_used: Number(form.requests_used) || 0,
        quota_window_hours: Number(form.quota_window_hours) || 5,
        monthly_cost: Number(form.monthly_cost) || 0,
        renewal_date: form.renewal_date || null,
      };
      // If editing and API key field was left blank, do not overwrite existing key
      if (isEdit && !form.api_key.trim()) {
        delete payload.api_key;
      }
      await onSave(payload);
    } catch (err) {
      setError(err.message || 'Failed to save account');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl my-8">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">
                {isEdit ? 'Edit Gemini Account' : 'Add Gemini / AI Pro Account'}
              </h2>
              <p className="text-xs text-slate-400">
                Track subscription quotas, reset timers, renewals, and optional live API keys
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
          {!isEdit && (
            <div>
              <label className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-2">
                Quick Presets
              </label>
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className="rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-500/60 hover:bg-indigo-500/10 hover:text-indigo-200 transition"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Account Label *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Work Pro #1"
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Google Email
              </label>
              <input
                type="email"
                placeholder="account1@gmail.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Account Type
              </label>
              <select
                value={form.account_type}
                onChange={(e) => setForm({ ...form, account_type: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="ai_pro">AI Pro Subscription</option>
                <option value="api_key">Gemini API Key</option>
                <option value="both">Both (Sub + API Key)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Plan Tier
              </label>
              <input
                type="text"
                value={form.plan_tier}
                onChange={(e) => setForm({ ...form, plan_tier: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="active">Active</option>
                <option value="cooldown">Cooldown</option>
                <option value="exhausted">Exhausted</option>
                <option value="paused">Paused</option>
                <option value="expired">Expired</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Token Limit
              </label>
              <input
                type="number"
                min="0"
                step="10000"
                value={form.token_limit}
                onChange={(e) => setForm({ ...form, token_limit: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Tokens Used
              </label>
              <input
                type="number"
                min="0"
                step="1000"
                value={form.tokens_used}
                onChange={(e) => setForm({ ...form, tokens_used: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Request Limit
              </label>
              <input
                type="number"
                min="0"
                value={form.requests_limit}
                onChange={(e) => setForm({ ...form, requests_limit: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Reset Window (hrs)
              </label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={form.quota_window_hours}
                onChange={(e) => setForm({ ...form, quota_window_hours: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Preferred Model
              </label>
              <input
                type="text"
                value={form.preferred_model}
                onChange={(e) => setForm({ ...form, preferred_model: e.target.value })}
                placeholder="gemini-2.5-pro"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Renewal / Expiry Date
              </label>
              <input
                type="date"
                value={form.renewal_date}
                onChange={(e) => setForm({ ...form, renewal_date: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Monthly Cost (USD)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.monthly_cost}
                onChange={(e) => setForm({ ...form, monthly_cost: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-medium text-indigo-300">
                <KeyRound className="h-3.5 w-3.5" />
                Gemini API Key (Optional — enables live health check & auto token proxy)
              </label>
              {isEdit && account.has_api_key && (
                <span className="text-[11px] font-mono text-emerald-400">
                  Saved: {account.api_key_masked}
                </span>
              )}
            </div>
            <input
              type="password"
              placeholder={
                isEdit && account.has_api_key
                  ? 'Leave blank to keep existing API key'
                  : 'AIzaSy...'
              }
              value={form.api_key}
              onChange={(e) => setForm({ ...form, api_key: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-mono text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Tags (comma separated)
              </label>
              <input
                type="text"
                placeholder="antigravity, cli, personal"
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.auto_reset}
                  onChange={(e) => setForm({ ...form, auto_reset: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
                />
                <span className="text-sm text-slate-300">
                  Auto-reset quota when countdown expires
                </span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Notes
            </label>
            <textarea
              rows={2}
              placeholder="Device assigned, billing card, backup email, etc."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
