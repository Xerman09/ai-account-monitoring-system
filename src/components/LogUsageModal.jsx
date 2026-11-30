import React, { useState } from 'react';
import { X, Zap, ClockAlert, Gauge } from 'lucide-react';
import { formatTokens } from '../lib/api.js';

const QUICK_TOKENS = [10000, 50000, 100000, 250000, 500000];
const QUICK_PERCENTS = [100, 80, 60, 40, 20, 0];
const TIMER_PRESETS = [
  { label: '15m', minutes: 15 },
  { label: '1h', minutes: 60 },
  { label: '3h', minutes: 180 },
  { label: '5h', minutes: 300 },
  { label: '24h', minutes: 1440 },
];

const INPUT_CLS =
  'w-full rounded-md border border-zinc-800 bg-[#09090b] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus-visible:outline-none focus-visible:border-zinc-500 focus-visible:ring-2 focus-visible:ring-zinc-400/30';

export default function LogUsageModal({
  account,
  defaultCooldown = false,
  defaultModel = '',
  onClose,
  onSubmit,
  onSetModelQuota,
}) {
  const trackedModels = account.models || [];
  const initialModelId =
    defaultModel || trackedModels[0]?.model_id || account.preferred_model || 'gemini-3.1-pro-high';
  const initialModelObj = trackedModels.find((m) => m.model_id === initialModelId);

  const [mode, setMode] = useState(
    trackedModels.length > 0 && !defaultCooldown ? 'percent' : 'tokens'
  ); // percent | tokens
  const [selectedModel, setSelectedModel] = useState(initialModelId);
  const [remainingPercent, setRemainingPercent] = useState(
    initialModelObj ? Math.round(initialModelObj.remaining_percent) : 80
  );
  const [resetMinutes, setResetMinutes] = useState(
    Math.round((initialModelObj?.quota_window_hours || account.quota_window_hours || 5) * 60)
  );
  const [totalTokens, setTotalTokens] = useState(defaultCooldown ? 0 : 50000);
  const [requestsDelta, setRequestsDelta] = useState(defaultCooldown ? 0 : 1);
  const [markCooldown, setMarkCooldown] = useState(defaultCooldown);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const activeModelObj = trackedModels.find((m) => m.model_id === selectedModel);

  const handleModelChange = (modelId) => {
    setSelectedModel(modelId);
    const found = trackedModels.find((m) => m.model_id === modelId);
    if (found) {
      setRemainingPercent(Math.round(found.remaining_percent));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      if (mode === 'percent' && activeModelObj && onSetModelQuota) {
        await onSetModelQuota(account.id, activeModelObj.id, {
          remaining_percent: Number(remainingPercent),
          reset_in_minutes: Number(remainingPercent) < 100 || markCooldown ? Number(resetMinutes) || 300 : null,
          mark_cooldown: markCooldown,
          note: note.trim() || undefined,
        });
      } else {
        await onSubmit(account.id, {
          model: selectedModel.trim() || account.preferred_model,
          total_tokens: Number(totalTokens) || 0,
          requests_delta: Number(requestsDelta) || 0,
          mark_cooldown: markCooldown,
          cooldown_minutes: markCooldown ? Number(resetMinutes) || 60 : null,
          note: note.trim() || undefined,
        });
      }
    } catch (err) {
      setError(err.message || 'Failed to update quota');
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-usage-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-lg border border-zinc-800 bg-[#111113] shadow-2xl">
        {/* Pinned Header */}
        <div className="shrink-0 border-b border-zinc-800 px-5 py-3.5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {markCooldown ? (
                <ClockAlert className="h-4 w-4 shrink-0 text-amber-400" />
              ) : mode === 'percent' ? (
                <Gauge className="h-4 w-4 shrink-0 text-zinc-200" />
              ) : (
                <Zap className="h-4 w-4 shrink-0 text-zinc-200" />
              )}
              <div className="min-w-0">
                <h3 id="log-usage-title" className="text-sm font-semibold text-zinc-100 truncate">
                  {account.label}
                </h3>
                <p className="text-xs font-mono tabular-nums text-zinc-400">
                  {formatTokens(account.tokens_remaining)} / {formatTokens(account.token_limit)} remaining
                </p>
              </div>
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

          {trackedModels.length > 0 && (
            <div className="grid grid-cols-2 gap-1 rounded-md border border-zinc-800 bg-[#09090b] p-1">
              <button
                type="button"
                onClick={() => setMode('percent')}
                className={`min-h-[34px] rounded px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 ${
                  mode === 'percent'
                    ? 'bg-zinc-100 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Set % Remaining
              </button>
              <button
                type="button"
                onClick={() => setMode('tokens')}
                className={`min-h-[34px] rounded px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 ${
                  mode === 'tokens'
                    ? 'bg-zinc-100 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Add Tokens
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <form id="log-usage-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="rounded-md border border-red-500/40 bg-red-950/40 px-3.5 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          {/* Target Model Selector */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="log-model" className="text-xs font-medium text-zinc-300">
              Model
            </label>
            {trackedModels.length > 0 ? (
              <select
                id="log-model"
                value={selectedModel}
                onChange={(e) => handleModelChange(e.target.value)}
                className={`${INPUT_CLS} font-mono text-xs`}
              >
                {trackedModels.map((m) => (
                  <option key={m.id} value={m.model_id}>
                    {m.display_name || m.model_id} ({m.remaining_percent}% left)
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="log-model"
                type="text"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                placeholder="gemini-3.1-pro-high"
                className={`${INPUT_CLS} font-mono text-xs`}
              />
            )}
          </div>

          {mode === 'percent' ? (
            <div className="space-y-4">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="pct-range" className="text-xs font-medium text-zinc-300">
                    Remaining Quota (%)
                  </label>
                  <span className="font-mono text-sm font-semibold tabular-nums text-zinc-100">
                    {remainingPercent}%
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PERCENTS.map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setRemainingPercent(pct)}
                      className={`min-h-[34px] rounded-md border px-2.5 py-1 font-mono text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 ${
                        Number(remainingPercent) === pct
                          ? 'border-zinc-300 bg-zinc-100 text-zinc-950 font-semibold'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
                <input
                  id="pct-range"
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={remainingPercent}
                  onChange={(e) => setRemainingPercent(Number(e.target.value))}
                  className="w-full accent-zinc-100 cursor-pointer"
                />
              </div>

              {(Number(remainingPercent) < 100 || markCooldown) && (
                <div className="flex flex-col gap-2 rounded-md border border-zinc-800 bg-[#0c0c0e] p-3.5">
                  <span className="text-xs font-medium text-zinc-300">Resets In</span>
                  <div className="flex flex-wrap gap-1.5">
                    {TIMER_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setResetMinutes(p.minutes)}
                        className={`min-h-[34px] rounded-md border px-2.5 py-1 font-mono text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 ${
                          Number(resetMinutes) === p.minutes
                            ? 'border-zinc-300 bg-zinc-100 text-zinc-950 font-semibold'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-col gap-1 pt-1">
                    <label htmlFor="sync-reset-mins" className="text-[11px] text-zinc-400">
                      Custom minutes until reset
                    </label>
                    <input
                      id="sync-reset-mins"
                      type="number"
                      min="1"
                      value={resetMinutes}
                      onChange={(e) => setResetMinutes(e.target.value)}
                      className={`${INPUT_CLS} font-mono tabular-nums`}
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-300">Quick Token Presets</span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TOKENS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setTotalTokens(val)}
                      className={`min-h-[36px] rounded-md border px-2.5 py-1 font-mono text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 ${
                        Number(totalTokens) === val
                          ? 'border-zinc-300 bg-zinc-100 text-zinc-950 font-semibold'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      +{formatTokens(val)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="log-tokens" className="text-xs font-medium text-zinc-300">
                      Tokens Used
                    </label>
                    <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                      = {formatTokens(totalTokens)}
                    </span>
                  </div>
                  <input
                    id="log-tokens"
                    type="number"
                    min="0"
                    step="1000"
                    value={totalTokens}
                    onChange={(e) => setTotalTokens(e.target.value)}
                    className={`${INPUT_CLS} font-mono tabular-nums`}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="log-requests" className="text-xs font-medium text-zinc-300">
                    Requests Count
                  </label>
                  <input
                    id="log-requests"
                    type="number"
                    min="0"
                    value={requestsDelta}
                    onChange={(e) => setRequestsDelta(e.target.value)}
                    className={`${INPUT_CLS} font-mono tabular-nums`}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="rounded-md border border-zinc-800 bg-[#0c0c0e] p-3.5 space-y-3">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={markCooldown}
                onChange={(e) => setMarkCooldown(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-600 bg-zinc-950 accent-amber-400 focus-visible:ring-2 focus-visible:ring-amber-400"
              />
              <span className="text-xs font-medium text-amber-300">
                Hit Rate Limit / Start Cooldown
              </span>
            </label>

            {markCooldown && mode === 'tokens' && (
              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap gap-1.5">
                  {TIMER_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setResetMinutes(p.minutes)}
                      className={`min-h-[36px] rounded-md border px-2.5 py-1 font-mono text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                        Number(resetMinutes) === p.minutes
                          ? 'border-amber-400 bg-amber-400/15 text-amber-200 font-semibold'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="log-cooldown-mins" className="text-xs font-medium text-zinc-300">
                    Cooldown Duration (minutes)
                  </label>
                  <input
                    id="log-cooldown-mins"
                    type="number"
                    min="1"
                    value={resetMinutes}
                    onChange={(e) => setResetMinutes(e.target.value)}
                    className={`${INPUT_CLS} font-mono tabular-nums`}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="log-note" className="text-xs font-medium text-zinc-300">
              Note (optional)
            </label>
            <input
              id="log-note"
              type="text"
              placeholder="e.g. Heavy Antigravity session"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
        </form>

        {/* Pinned Footer */}
        <div className="shrink-0 flex items-center justify-end gap-2 border-t border-zinc-800 bg-[#0d0d0f] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-[34px] rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="log-usage-form"
            disabled={submitting}
            className={`min-h-[44px] sm:min-h-[34px] rounded-md px-3.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 disabled:opacity-50 ${
              markCooldown
                ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400 focus-visible:ring-amber-300'
                : 'bg-zinc-100 text-zinc-950 hover:bg-white focus-visible:ring-zinc-300'
            }`}
          >
            {submitting
              ? 'Saving...'
              : markCooldown
                ? 'Start Cooldown'
                : mode === 'percent'
                  ? 'Update Quota'
                  : 'Save Usage'}
          </button>
        </div>
      </div>
    </div>
  );
}
