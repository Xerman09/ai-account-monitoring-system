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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              {markCooldown ? <ClockAlert className="h-4 w-4" /> : <Zap className="h-4 w-4" />}
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">Log Usage — {account.label}</h3>
              <p className="text-xs text-slate-400">
                Remaining: {formatTokens(account.tokens_remaining)} / {formatTokens(account.token_limit)} tokens
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Quick Add Tokens
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {QUICK_TOKENS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setTotalTokens(val)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    Number(totalTokens) === val
                      ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                      : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  +{formatTokens(val)}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Tokens Used</label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={totalTokens}
                  onChange={(e) => setTotalTokens(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Requests Count</label>
                <input
                  type="number"
                  min="0"
                  value={requestsDelta}
                  onChange={(e) => setRequestsDelta(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 space-y-3">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={markCooldown}
                onChange={(e) => setMarkCooldown(e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-amber-500 focus:ring-amber-500"
              />
              <span className="text-sm font-medium text-amber-200">
                Hit Rate Limit / Put Account on Cooldown
              </span>
            </label>

            {markCooldown && (
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap gap-1.5">
                  {COOLDOWN_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setCooldownMinutes(p.minutes)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                        Number(cooldownMinutes) === p.minutes
                          ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                          : 'border-slate-700 bg-slate-900 text-slate-300'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Cooldown Duration (minutes)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={cooldownMinutes}
                    onChange={(e) => setCooldownMinutes(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Note (optional)</label>
            <input
              type="text"
              placeholder="e.g. Heavy coding session in Antigravity"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                markCooldown
                  ? 'bg-amber-600 hover:bg-amber-500'
                  : 'bg-indigo-600 hover:bg-indigo-500'
              }`}
            >
              {submitting ? 'Saving...' : markCooldown ? 'Start Cooldown' : 'Log Usage'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
