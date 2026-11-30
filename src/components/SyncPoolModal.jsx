import React, { useEffect, useState } from 'react';
import { X, RotateCcw } from 'lucide-react';

const QUICK_PERCENTS = [100, 80, 66, 50, 25, 0];

const INPUT_CLS =
  'w-full rounded-md border border-zinc-800 bg-[#09090b] px-3 py-2 font-mono text-sm tabular-nums text-zinc-100 placeholder-zinc-500 focus-visible:outline-none focus-visible:border-zinc-500 focus-visible:ring-2 focus-visible:ring-zinc-400/30';

function splitRemaining(refreshAt, windowType) {
  if (refreshAt) {
    const diffMs = new Date(refreshAt).getTime() - Date.now();
    if (!Number.isNaN(diffMs) && diffMs > 0) {
      const totalMins = Math.ceil(diffMs / 60000);
      return {
        days: Math.floor(totalMins / 1440),
        hours: Math.floor((totalMins % 1440) / 60),
        minutes: totalMins % 60,
      };
    }
  }
  return windowType === 'weekly'
    ? { days: 6, hours: 23, minutes: 0 }
    : { days: 0, hours: 5, minutes: 0 };
}

export default function SyncPoolModal({ account, pool, onClose, onSave }) {
  const initialTimer = splitRemaining(pool.refresh_at, pool.window_type);
  const [percent, setPercent] = useState(Math.round(Number(pool.remaining_percent) ?? 100));
  const [days, setDays] = useState(initialTimer.days);
  const [hours, setHours] = useState(initialTimer.hours);
  const [minutes, setMinutes] = useState(initialTimer.minutes);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saving, onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSave(account.id, pool.pool_key, {
        remaining_percent: Math.min(100, Math.max(0, Number(percent) || 0)),
        days: Number(percent) < 100 ? Number(days) || 0 : 0,
        hours: Number(percent) < 100 ? Number(hours) || 0 : 0,
        minutes: Number(percent) < 100 ? Number(minutes) || 0 : 0,
      });
    } catch (err) {
      setError(err.message || 'Failed to sync limit');
      setSaving(false);
    }
  };

  const handleResetFull = async () => {
    setSaving(true);
    setError('');
    try {
      await onSave(account.id, pool.pool_key, {
        remaining_percent: 100,
        days: 0,
        hours: 0,
        minutes: 0,
      });
    } catch (err) {
      setError(err.message || 'Failed to reset limit');
      setSaving(false);
    }
  };

  const size = 34;
  const strokeWidth = 3.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.min(100, Math.max(0, Number(percent) || 0));
  const strokeColor = pct >= 45 ? '#52a346' : pct >= 15 ? '#f59e0b' : '#ef4444';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-pool-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-lg border border-zinc-800 bg-[#111113] shadow-2xl">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-zinc-800 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0">
              <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#27272a" strokeWidth={strokeWidth} />
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={strokeColor}
                strokeWidth={strokeWidth}
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - pct / 100)}
                strokeLinecap="round"
              />
            </svg>
            <div className="min-w-0">
              <h3 id="sync-pool-title" className="text-sm font-semibold text-zinc-100 truncate">
                {pool.group_name}
              </h3>
              <p className="text-xs text-zinc-400 truncate">
                {account.label} · {pool.label}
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

        {/* Body */}
        <form id="sync-pool-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="rounded-md border border-red-500/40 bg-red-950/40 px-3.5 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="pool-percent" className="text-xs font-medium text-zinc-300">
                Remaining Limit (%)
              </label>
              <span className="font-mono text-sm font-semibold tabular-nums text-zinc-100">
                {pct}%
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_PERCENTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setPercent(val)}
                  className={`min-h-[34px] rounded-md border px-2.5 py-1 font-mono text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 ${
                    pct === val
                      ? 'border-zinc-300 bg-zinc-100 text-zinc-950 font-semibold'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  {val}%
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={pct}
                onChange={(e) => setPercent(Number(e.target.value))}
                className="flex-1 accent-zinc-100 cursor-pointer"
              />
              <input
                id="pool-percent"
                type="number"
                min="0"
                max="100"
                value={percent}
                onChange={(e) => setPercent(e.target.value)}
                className="w-20 rounded-md border border-zinc-800 bg-[#09090b] px-2.5 py-1.5 font-mono text-sm tabular-nums text-zinc-100 text-right focus-visible:outline-none focus-visible:border-zinc-500"
              />
            </div>
          </div>

          {pct < 100 && (
            <div className="rounded-md border border-zinc-800 bg-[#0c0c0e] p-4 space-y-3">
              <div>
                <span className="text-xs font-medium text-zinc-200">Fully refreshes in</span>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Match the refresh time shown in Antigravity (auto-resets to 100% when done).
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="pool-days" className="text-[11px] text-zinc-400">
                    Days
                  </label>
                  <input
                    id="pool-days"
                    type="number"
                    min="0"
                    max="30"
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="pool-hours" className="text-[11px] text-zinc-400">
                    Hours
                  </label>
                  <input
                    id="pool-hours"
                    type="number"
                    min="0"
                    max="23"
                    value={hours}
                    onChange={(e) => setHours(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="pool-mins" className="text-[11px] text-zinc-400">
                    Minutes
                  </label>
                  <input
                    id="pool-mins"
                    type="number"
                    min="0"
                    max="59"
                    value={minutes}
                    onChange={(e) => setMinutes(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="shrink-0 flex items-center justify-between gap-2 border-t border-zinc-800 bg-[#0d0d0f] px-5 py-3">
          <button
            type="button"
            onClick={handleResetFull}
            disabled={saving}
            className="inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset 100%
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] sm:min-h-[34px] rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="sync-pool-form"
              disabled={saving}
              className="min-h-[44px] sm:min-h-[34px] rounded-md bg-zinc-100 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Limit'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
