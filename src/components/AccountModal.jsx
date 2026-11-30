import React, { useState } from 'react';
import {
  X,
  KeyRound,
  ChevronLeft,
  ChevronRight,
  Check,
  CheckCircle2,
  Loader2,
  SlidersHorizontal,
  HelpCircle,
} from 'lucide-react';
import { api, formatTokens } from '../lib/api.js';

const PRESETS = [
  {
    name: 'AI Pro (5h)',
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
    name: 'API Free',
    account_type: 'api_key',
    plan_tier: 'Gemini API Free',
    token_limit: 1000000,
    requests_limit: 1500,
    quota_window_hours: 24,
    monthly_cost: 0,
    preferred_model: 'gemini-2.5-flash',
  },
  {
    name: 'AI Pro + API',
    account_type: 'both',
    plan_tier: 'Google AI Pro + API',
    token_limit: 2000000,
    requests_limit: 500,
    quota_window_hours: 24,
    monthly_cost: 19.99,
    preferred_model: 'gemini-2.5-pro',
  },
];

const STEPS = [
  { id: 1, title: 'Identity' },
  { id: 2, title: 'Quotas' },
  { id: 3, title: 'API & Billing' },
];

const INPUT_CLS =
  'w-full rounded-md border border-zinc-800 bg-[#09090b] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus-visible:outline-none focus-visible:border-zinc-500 focus-visible:ring-2 focus-visible:ring-zinc-400/30';

export default function AccountModal({ account, onClose, onSave, onOpenKeyHelp }) {
  const isEdit = Boolean(account);
  const [mode, setMode] = useState(
    !isEdit || account?.has_api_key || account?.account_type === 'api_key'
      ? 'quick_key'
      : 'manual'
  ); // quick_key | manual
  const [step, setStep] = useState(1);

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

  const [inspecting, setInspecting] = useState(false);
  const [detected, setDetected] = useState(null);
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

  const runInspect = async () => {
    const key = form.api_key.trim();
    if (!key) {
      setError('Paste a Gemini API key first.');
      return null;
    }
    setInspecting(true);
    setError('');
    try {
      const info = await api.inspectKey(key);
      setDetected(info);
      setForm((prev) => ({
        ...prev,
        label: prev.label.trim() ? prev.label : info.suggested.label,
        account_type: info.suggested.account_type,
        plan_tier: info.suggested.plan_tier,
        token_limit: info.suggested.token_limit,
        requests_limit: info.suggested.requests_limit,
        quota_window_hours: info.suggested.quota_window_hours,
        monthly_cost: info.suggested.monthly_cost,
        preferred_model: info.suggested.preferred_model,
      }));
      return info;
    } catch (err) {
      setDetected(null);
      setError(err.message || 'Could not verify API key');
      return null;
    } finally {
      setInspecting(false);
    }
  };

  const handleQuickAddSubmit = async (e) => {
    e.preventDefault();
    const key = form.api_key.trim();

    if (!isEdit && !key) {
      setError('Paste a Gemini API key first.');
      return;
    }

    let info = detected;
    if (key && !info) {
      info = await runInspect();
      if (!info) return;
    }

    setSaving(true);
    setError('');
    try {
      const chosenModel = form.preferred_model || info?.recommended_model || 'gemini-2.5-pro';
      const modelObj = info?.models?.find((m) => m.id === chosenModel);

      if (isEdit) {
        const payload = {
          label: form.label.trim() || account.label,
          email: form.email.trim(),
          status: form.status,
          preferred_model: chosenModel,
          notes: form.notes.trim(),
        };
        if (key) {
          payload.api_key = key;
        }
        if (info) {
          payload.last_checked_at = info.checked_at;
          payload.last_health_status = info.health_status;
          payload.last_health_message = info.health_message;
          if (modelObj?.inputTokenLimit) {
            payload.token_limit = modelObj.inputTokenLimit;
          }
        }
        await onSave(payload);
        return;
      }

      const payload = {
        label: form.label.trim() || info.suggested.label,
        email: form.email.trim(),
        account_type: 'api_key',
        plan_tier: 'Gemini API',
        status: 'active',
        token_limit: modelObj?.inputTokenLimit || info.suggested.token_limit || 1000000,
        tokens_used: 0,
        requests_limit: info.suggested.requests_limit || 1500,
        requests_used: 0,
        quota_window_hours: 24,
        auto_reset: true,
        renewal_date: null,
        monthly_cost: 0,
        api_key: key,
        preferred_model: chosenModel,
        last_checked_at: info.checked_at,
        last_health_status: info.health_status,
        last_health_message: info.health_message,
        tags: form.tags.trim() || 'api',
        notes: form.notes.trim(),
      };
      await onSave(payload);
    } catch (err) {
      setError(err.message || 'Failed to save account');
      setSaving(false);
    }
  };

  const handleNext = () => {
    if (step === 1 && !form.label.trim()) {
      setError('Account label is required before continuing.');
      return;
    }
    setError('');
    setStep((s) => Math.min(3, s + 1));
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!form.label.trim()) {
      setStep(1);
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
      if (detected) {
        payload.last_checked_at = detected.checked_at;
        payload.last_health_status = detected.health_status;
        payload.last_health_message = detected.health_message;
      }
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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-zinc-800 bg-[#111113] shadow-2xl">
        {/* Pinned Header */}
        <div className="shrink-0 border-b border-zinc-800 px-5 py-4 space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 id="account-modal-title" className="text-base font-semibold text-zinc-100 truncate">
                {isEdit ? 'Edit Account' : 'Add Account'}
              </h2>
              <p className="text-xs font-mono text-zinc-400">
                {mode === 'quick_key'
                  ? isEdit
                    ? 'Quick edit account details or rotate API key'
                    : 'Paste a Gemini API key to verify and auto-fill'
                  : `Step ${step} / ${STEPS.length} — ${STEPS[step - 1].title}`}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-1.5 rounded-md border border-zinc-800 bg-[#09090b] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('quick_key');
                setError('');
              }}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 ${
                mode === 'quick_key'
                  ? 'bg-zinc-100 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              {isEdit ? 'Quick Edit (API Key)' : 'API Key (Auto-Detect)'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('manual');
                setError('');
              }}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 ${
                mode === 'manual'
                  ? 'bg-zinc-100 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {isEdit ? 'Full Settings (Quotas)' : 'Manual / Subscription'}
            </button>
          </div>

          {/* Manual Stepper */}
          {mode === 'manual' && (
            <div className="grid grid-cols-3 gap-2">
              {STEPS.map((s) => {
                const active = step === s.id;
                const completed = step > s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      if (s.id > 1 && !form.label.trim()) {
                        setError('Enter an account label first.');
                        return;
                      }
                      setError('');
                      setStep(s.id);
                    }}
                    className={`flex items-center justify-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 ${
                      active
                        ? 'border-zinc-500 bg-zinc-900 text-zinc-100'
                        : completed
                          ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-400'
                          : 'border-zinc-800 bg-[#0c0c0e] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full font-mono text-[10px] font-semibold ${
                        active
                          ? 'bg-zinc-100 text-zinc-950'
                          : completed
                            ? 'bg-emerald-500 text-zinc-950'
                            : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {completed ? <Check className="h-2.5 w-2.5" /> : s.id}
                    </span>
                    <span className="truncate">{s.title}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* QUICK ADD BY API KEY */}
        {mode === 'quick_key' ? (
          <>
            <form
              id="quick-key-form"
              onSubmit={handleQuickAddSubmit}
              className="flex-1 overflow-y-auto p-5 space-y-5"
            >
              {error && (
                <div className="rounded-md border border-red-500/40 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200">
                  {error}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="quick-apikey" className="text-xs font-medium text-zinc-300">
                    {isEdit ? 'Replace Gemini API Key (optional)' : 'Gemini API Key *'}
                  </label>
                  <div className="flex items-center gap-2">
                    {isEdit && account.has_api_key && (
                      <span className="font-mono text-[11px] text-emerald-400">
                        Saved: {account.api_key_masked}
                      </span>
                    )}
                    {onOpenKeyHelp && (
                      <button
                        type="button"
                        onClick={onOpenKeyHelp}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 rounded px-1 py-0.5"
                      >
                        <HelpCircle className="h-3 w-3" />
                        How to get a key?
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="quick-apikey"
                    type="password"
                    required={!isEdit}
                    autoFocus={!isEdit}
                    placeholder={
                      isEdit && account.has_api_key
                        ? 'Leave blank to keep existing API key'
                        : 'AIzaSy...'
                    }
                    value={form.api_key}
                    onChange={(e) => {
                      setForm({ ...form, api_key: e.target.value });
                      if (detected) setDetected(null);
                    }}
                    className={`${INPUT_CLS} font-mono flex-1`}
                  />
                  <button
                    type="button"
                    onClick={runInspect}
                    disabled={inspecting || !form.api_key.trim()}
                    className="inline-flex min-h-[44px] sm:min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:opacity-50"
                  >
                    {inspecting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking...
                      </>
                    ) : (
                      'Verify Key'
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-zinc-500">
                  Stored locally in SQLite only. We ping Google&apos;s models endpoint to verify
                  access and pull your unlocked models.
                </p>
              </div>

              {detected && (
                <div className="rounded-md border border-emerald-500/30 bg-emerald-950/20 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" />
                      Key Verified
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-zinc-300">
                      {detected.latency_ms}ms · {detected.models_count} models unlocked
                    </span>
                  </div>

                  {detected.models?.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="quick-model" className="text-xs font-medium text-zinc-300">
                        Default Model (fetched from your key)
                      </label>
                      <select
                        id="quick-model"
                        value={form.preferred_model}
                        onChange={(e) => setForm({ ...form, preferred_model: e.target.value })}
                        className={`${INPUT_CLS} font-mono text-xs`}
                      >
                        {detected.models.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.id}
                            {m.inputTokenLimit > 0
                              ? ` (${formatTokens(m.inputTokenLimit)} ctx)`
                              : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {isEdit && !detected && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="quick-edit-status" className="text-xs font-medium text-zinc-300">
                      Status
                    </label>
                    <select
                      id="quick-edit-status"
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value })}
                      className={INPUT_CLS}
                    >
                      <option value="active">Active</option>
                      <option value="cooldown">Cooldown</option>
                      <option value="exhausted">Exhausted</option>
                      <option value="paused">Paused</option>
                      <option value="expired">Expired</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="quick-edit-model" className="text-xs font-medium text-zinc-300">
                      Preferred Model
                    </label>
                    <input
                      id="quick-edit-model"
                      type="text"
                      value={form.preferred_model}
                      onChange={(e) => setForm({ ...form, preferred_model: e.target.value })}
                      className={`${INPUT_CLS} font-mono text-xs`}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-zinc-800 pt-5">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="quick-label" className="text-xs font-medium text-zinc-300">
                    Label (optional — auto-named if blank)
                  </label>
                  <input
                    id="quick-label"
                    type="text"
                    placeholder="e.g. Dev Key #1"
                    value={form.label}
                    onChange={(e) => setForm({ ...form, label: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="quick-email" className="text-xs font-medium text-zinc-300">
                    Google Email (optional)
                  </label>
                  <input
                    id="quick-email"
                    type="email"
                    placeholder="account@gmail.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            </form>

            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 bg-[#0d0d0f] px-5 py-3.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] sm:min-h-[34px] rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
              >
                Cancel
              </button>

              <div className="flex items-center gap-2">
                {detected && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('manual');
                      setStep(2);
                    }}
                    className="min-h-[44px] sm:min-h-[34px] rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
                  >
                    Customize Quotas
                  </button>
                )}
                <button
                  type="submit"
                  form="quick-key-form"
                  disabled={saving || inspecting || (!isEdit && !form.api_key.trim())}
                  className="inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-md bg-zinc-100 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:opacity-50"
                >
                  {saving || inspecting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {inspecting ? 'Verifying...' : 'Saving...'}
                    </>
                  ) : isEdit ? (
                    'Save Changes'
                  ) : detected ? (
                    'Add Account'
                  ) : (
                    'Verify & Add Account'
                  )}
                </button>
              </div>
            </div>
          </>
        ) : (
          /* MANUAL / SUBSCRIPTION 3-STEP WIZARD */
          <>
            <form
              id="account-wizard-form"
              onSubmit={handleManualSubmit}
              className="flex-1 overflow-y-auto p-5 space-y-5"
            >
              {error && (
                <div className="rounded-md border border-red-500/40 bg-red-950/40 px-3.5 py-2 text-xs text-red-200">
                  {error}
                </div>
              )}

              {step === 1 && (
                <div className="space-y-5">
                  {!isEdit && (
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                        Presets
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {PRESETS.map((p) => (
                          <button
                            key={p.name}
                            type="button"
                            onClick={() => applyPreset(p)}
                            className="min-h-[36px] rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:border-zinc-600 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 transition"
                          >
                            {p.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="acc-label" className="text-xs font-medium text-zinc-300">
                        Account Label *
                      </label>
                      <input
                        id="acc-label"
                        type="text"
                        required
                        placeholder="e.g. Work Pro #1"
                        value={form.label}
                        onChange={(e) => setForm({ ...form, label: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="acc-email" className="text-xs font-medium text-zinc-300">
                        Google Email
                      </label>
                      <input
                        id="acc-email"
                        type="email"
                        placeholder="account1@gmail.com"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-zinc-800 pt-5">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="acc-type" className="text-xs font-medium text-zinc-300">
                        Account Type
                      </label>
                      <select
                        id="acc-type"
                        value={form.account_type}
                        onChange={(e) => setForm({ ...form, account_type: e.target.value })}
                        className={INPUT_CLS}
                      >
                        <option value="ai_pro">AI Pro Subscription</option>
                        <option value="api_key">Gemini API Key</option>
                        <option value="both">Both (Sub + API Key)</option>
                      </select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="acc-tier" className="text-xs font-medium text-zinc-300">
                        Plan Tier
                      </label>
                      <input
                        id="acc-tier"
                        type="text"
                        value={form.plan_tier}
                        onChange={(e) => setForm({ ...form, plan_tier: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="acc-status" className="text-xs font-medium text-zinc-300">
                        Status
                      </label>
                      <select
                        id="acc-status"
                        value={form.status}
                        onChange={(e) => setForm({ ...form, status: e.target.value })}
                        className={INPUT_CLS}
                      >
                        <option value="active">Active</option>
                        <option value="cooldown">Cooldown</option>
                        <option value="exhausted">Exhausted</option>
                        <option value="paused">Paused</option>
                        <option value="expired">Expired</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="acc-model" className="text-xs font-medium text-zinc-300">
                      Preferred Model
                    </label>
                    <input
                      id="acc-model"
                      type="text"
                      value={form.preferred_model}
                      onChange={(e) => setForm({ ...form, preferred_model: e.target.value })}
                      placeholder="gemini-2.5-pro"
                      className={`${INPUT_CLS} font-mono`}
                    />
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <label htmlFor="acc-token-limit" className="text-xs font-medium text-zinc-300">
                          Token Budget (Window Limit)
                        </label>
                        <span className="font-mono text-xs tabular-nums text-zinc-400">
                          = {formatTokens(form.token_limit)}
                        </span>
                      </div>
                      <input
                        id="acc-token-limit"
                        type="number"
                        min="0"
                        step="10000"
                        value={form.token_limit}
                        onChange={(e) => setForm({ ...form, token_limit: e.target.value })}
                        className={`${INPUT_CLS} font-mono tabular-nums`}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <label htmlFor="acc-tokens-used" className="text-xs font-medium text-zinc-300">
                          Tokens Already Used
                        </label>
                        <span className="font-mono text-xs tabular-nums text-zinc-400">
                          = {formatTokens(form.tokens_used)}
                        </span>
                      </div>
                      <input
                        id="acc-tokens-used"
                        type="number"
                        min="0"
                        step="1000"
                        value={form.tokens_used}
                        onChange={(e) => setForm({ ...form, tokens_used: e.target.value })}
                        className={`${INPUT_CLS} font-mono tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-zinc-800 pt-5">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="acc-req-limit" className="text-xs font-medium text-zinc-300">
                        Request Cap
                      </label>
                      <input
                        id="acc-req-limit"
                        type="number"
                        min="0"
                        value={form.requests_limit}
                        onChange={(e) => setForm({ ...form, requests_limit: e.target.value })}
                        className={`${INPUT_CLS} font-mono tabular-nums`}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="acc-req-used" className="text-xs font-medium text-zinc-300">
                        Requests Used
                      </label>
                      <input
                        id="acc-req-used"
                        type="number"
                        min="0"
                        value={form.requests_used}
                        onChange={(e) => setForm({ ...form, requests_used: e.target.value })}
                        className={`${INPUT_CLS} font-mono tabular-nums`}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="acc-window" className="text-xs font-medium text-zinc-300">
                        Reset Window (hours)
                      </label>
                      <input
                        id="acc-window"
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={form.quota_window_hours}
                        onChange={(e) => setForm({ ...form, quota_window_hours: e.target.value })}
                        className={`${INPUT_CLS} font-mono tabular-nums`}
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-3 rounded-md border border-zinc-800 bg-[#0c0c0e] p-3.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={form.auto_reset}
                      onChange={(e) => setForm({ ...form, auto_reset: e.target.checked })}
                      className="h-4 w-4 rounded border-zinc-600 bg-zinc-950 accent-zinc-100 focus-visible:ring-2 focus-visible:ring-zinc-300"
                    />
                    <div className="text-xs">
                      <span className="font-medium text-zinc-200">
                        Auto-reset quota when timer expires
                      </span>
                      <p className="text-zinc-400 mt-0.5">
                        Clears window usage and restores status to Active automatically.
                      </p>
                    </div>
                  </label>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-5">
                  <div className="rounded-md border border-zinc-800 bg-[#0c0c0e] p-4 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="acc-apikey"
                        className="flex items-center gap-1.5 text-xs font-medium text-zinc-200"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-zinc-400" />
                        Gemini API Key (Optional — enables health checks &amp; proxy)
                      </label>
                      <div className="flex items-center gap-2">
                        {isEdit && account.has_api_key && (
                          <span className="text-[11px] font-mono text-emerald-400">
                            Saved: {account.api_key_masked}
                          </span>
                        )}
                        {onOpenKeyHelp && (
                          <button
                            type="button"
                            onClick={onOpenKeyHelp}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 rounded px-1 py-0.5"
                          >
                            <HelpCircle className="h-3 w-3" />
                            How to get a key?
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      id="acc-apikey"
                      type="password"
                      placeholder={
                        isEdit && account.has_api_key
                          ? 'Leave blank to keep existing API key'
                          : 'AIzaSy...'
                      }
                      value={form.api_key}
                      onChange={(e) => setForm({ ...form, api_key: e.target.value })}
                      className={`${INPUT_CLS} font-mono`}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <label htmlFor="acc-renewal" className="text-xs font-medium text-zinc-300">
                          Renewal / Expiry Date
                        </label>
                        <span className="font-mono text-[11px] text-zinc-500">YYYY-MM-DD</span>
                      </div>
                      <input
                        id="acc-renewal"
                        type="date"
                        value={form.renewal_date}
                        onChange={(e) => setForm({ ...form, renewal_date: e.target.value })}
                        className={`${INPUT_CLS} font-mono`}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="acc-cost" className="text-xs font-medium text-zinc-300">
                        Monthly Cost (USD)
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-zinc-500">
                          $
                        </span>
                        <input
                          id="acc-cost"
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="19.99"
                          value={form.monthly_cost}
                          onChange={(e) => setForm({ ...form, monthly_cost: e.target.value })}
                          className={`${INPUT_CLS} pl-7 font-mono tabular-nums`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-zinc-800 pt-5">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="acc-tags" className="text-xs font-medium text-zinc-300">
                        Tags (comma separated)
                      </label>
                      <input
                        id="acc-tags"
                        type="text"
                        placeholder="antigravity, cli, personal"
                        value={form.tags}
                        onChange={(e) => setForm({ ...form, tags: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="acc-notes" className="text-xs font-medium text-zinc-300">
                        Notes
                      </label>
                      <input
                        id="acc-notes"
                        type="text"
                        placeholder="Assigned device, backup email, etc."
                        value={form.notes}
                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </div>
                  </div>
                </div>
              )}
            </form>

            {/* Pinned Footer */}
            <div className="shrink-0 flex items-center justify-between gap-3 border-t border-zinc-800 bg-[#0d0d0f] px-5 py-3.5">
              <div>
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => Math.max(1, s - 1))}
                    className="inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Back
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] sm:min-h-[34px] rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
                  >
                    Cancel
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {isEdit && step < 3 && (
                  <button
                    type="submit"
                    form="account-wizard-form"
                    disabled={saving}
                    className="min-h-[44px] sm:min-h-[34px] rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                )}
                {step < 3 ? (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1 rounded-md bg-zinc-100 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    form="account-wizard-form"
                    disabled={saving}
                    className="min-h-[44px] sm:min-h-[34px] rounded-md bg-zinc-100 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Account'}
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
