import React, { useState } from 'react';
import { X, Zap, ClockAlert } from 'lucide-react';
import { formatTokens } from '../lib/api.js';

const QUICK_TOKENS = [10000, 50000, 100000, 250000, 500000];
const COOLDOWN_PRESETS = [
  { label: '15m', minutes: 15 },
  { label: '1h', minutes: 60 },
  { label: '5h', minutes: 300 },
  { label: '24h', minutes: 1440 },
];

const INPUT_CLS =
  'w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-400 focus-visible:outline-none focus-visible:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-500/40';

export default function LogUsageModal({ account, defaultCooldown = false, onClose, onSubmit }) {
  const [totalTokens, setTotalTokens] = useState(defaultCooldown ? 0 : 50000);
  const [requestsDelta, setRequestsDelta] = useState(defaultCooldown ? 0 : 1);
  const [markCooldown, setMarkCooldown] = useState(defaultCooldown);
  const [cooldownMinutes, setCooldownMinutes] = useState(
    Math.round((account.quota_window_hours || 5) * 60)
  );
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await onSubmit(account.id, {
        total_tokens: Number(totalTokens) || 0,
        requests_delta: Number(requestsDelta) || 0,
        mark_cooldown: markCooldown,
        cooldown_minutes: markCooldown ? Number(cooldownMinutes) || 60 : null,
        note: note.trim() || undefined,
      });
    } catch (err) {
      setError(err.message || 'Failed to log usage');
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-usage-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl">
        {/* Pinned Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              {markCooldown ? <ClockAlert className="h-4 w-4" /> : <Zap className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <h3 id="log-usage-title" className="text-base font-semibold text-white truncate">
                Log Usage — {account.label}
              </h3>
              <p className="text-xs text-slate-400">
                Remaining: {formatTokens(account.tokens_remaining)} / {formatTokens(account.token_limit)} tokens
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form id="log-usage-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="space-y-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-200">Quick Token Presets</span>
              <div className="flex flex-wrap gap-2">
                {QUICK_TOKENS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setTotalTokens(val)}
                    className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                      Number(totalTokens) === val
                        ? 'border-indigo-400 bg-indigo-500/20 text-indigo-100'
                        : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-600'
                    }`}
                  >
                    +{formatTokens(val)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="log-tokens" className="text-xs font-medium text-slate-200">
                    Tokens Used
                  </label>
                  <span className="font-mono text-[11px] text-indigo-300">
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
                  className={INPUT_CLS}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="log-requests" className="text-xs font-medium text-slate-200">
                  Requests Count
                </label>
                <input
                  id="log-requests"
                  type="number"
                  min="0"
                  value={requestsDelta}
                  onChange={(e) => setRequestsDelta(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-amber-500/35 bg-amber-500/5 p-4 space-y-3">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={markCooldown}
                onChange={(e) => setMarkCooldown(e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-amber-500 focus-visible:ring-2 focus-visible:ring-amber-400"
              />
              <span className="text-sm font-medium text-amber-200">
                Hit Rate Limit / Start Cooldown
              </span>
            </label>

            {markCooldown && (
              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap gap-2">
                  {COOLDOWN_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setCooldownMinutes(p.minutes)}
                      className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                        Number(cooldownMinutes) === p.minutes
                          ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                          : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="log-cooldown-mins" className="text-xs font-medium text-slate-200">
                    Cooldown Duration (minutes)
                  </label>
                  <input
                    id="log-cooldown-mins"
                    type="number"
                    min="1"
                    value={cooldownMinutes}
                    onChange={(e) => setCooldownMinutes(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="log-note" className="text-xs font-medium text-slate-200">
              Note (optional)
            </label>
            <input
              id="log-note"
              type="text"
              placeholder="e.g. Heavy coding session in Antigravity"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
        </form>

        {/* Pinned Footer */}
        <div className="shrink-0 flex items-center justify-end gap-2.5 border-t border-slate-800 bg-slate-950/60 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-0 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="log-usage-form"
            disabled={submitting}
            className={`min-h-[44px] sm:min-h-0 rounded-xl px-4 py-2 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 disabled:opacity-50 ${
              markCooldown
                ? 'bg-amber-600 hover:bg-amber-500 focus-visible:ring-amber-400'
                : 'bg-indigo-600 hover:bg-indigo-500 focus-visible:ring-indigo-400'
            }`}
          >
            {submitting ? 'Saving...' : markCooldown ? 'Start Cooldown' : 'Save Usage'}
          </button>
        </div>
      </div>
    </div>
  );
}
