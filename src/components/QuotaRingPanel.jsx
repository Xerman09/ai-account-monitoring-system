import React from 'react';
import { Info } from 'lucide-react';

function CircularRing({ percent }) {
  const pct = Math.min(100, Math.max(0, Number(percent) || 0));
  const size = 28;
  const strokeWidth = 3.2;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct / 100);

  const strokeColor =
    pct >= 45 ? '#52a346' : pct >= 15 ? '#f59e0b' : '#ef4444';

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
      className="shrink-0 -rotate-90"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="#27272a"
        strokeWidth={strokeWidth}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        strokeLinecap="round"
        className="transition-all duration-300"
      />
    </svg>
  );
}

function formatRefreshSentence(pool, nowMs) {
  const pct = Math.min(100, Math.max(0, Math.round(Number(pool.remaining_percent) || 0)));
  if (pct >= 100 && !pool.refresh_at) return null;

  const limitName = pool.window_type === 'weekly' ? 'weekly limit' : '5-hour limit';
  const prefix =
    pct <= 0
      ? `You have reached your ${limitName}`
      : `You have used some of your ${limitName}`;

  if (!pool.refresh_at) {
    return `${prefix}. Click to set refresh timer.`;
  }

  const diffMs = new Date(pool.refresh_at).getTime() - nowMs;
  if (Number.isNaN(diffMs) || diffMs <= 0) {
    return `${prefix}, refreshing now...`;
  }

  const totalMinutes = Math.max(1, Math.ceil(diffMs / 60000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const mins = totalMinutes % 60;

  const parts = [];
  if (days > 0) parts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);
  if (days === 0 && mins > 0) parts.push(`${mins} ${mins === 1 ? 'minute' : 'minutes'}`);
  if (parts.length === 0) parts.push('less than 1 minute');

  return `${prefix}, it will fully refresh in ${parts.join(', ')}.`;
}

const GROUPS = [
  {
    name: 'Gemini Models',
    tooltip: 'Shared Weekly & 5-Hour quota pool for Gemini Pro and Gemini Flash models in Antigravity.',
    keys: ['gemini_weekly', 'gemini_5h'],
  },
  {
    name: 'Claude and GPT models',
    tooltip: 'Shared Weekly & 5-Hour quota pool for Claude Sonnet/Opus and GPT models in Antigravity.',
    keys: ['claude_gpt_weekly', 'claude_gpt_5h'],
  },
];

export default function QuotaRingPanel({ account, nowMs, onSelectPool }) {
  const poolMap = new Map((account.quota_pools || []).map((p) => [p.pool_key, p]));

  return (
    <div className="space-y-4">
      {GROUPS.map((group) => {
        const rows = group.keys
          .map((k) => poolMap.get(k))
          .filter(Boolean);
        if (rows.length === 0) return null;

        return (
          <div key={group.name} className="space-y-2">
            <div className="flex items-center gap-1.5">
              <h4 className="text-xs font-semibold text-zinc-100">{group.name}</h4>
              <span
                title={group.tooltip}
                className="inline-flex text-zinc-500 hover:text-zinc-300 cursor-help"
              >
                <Info className="h-3.5 w-3.5" />
              </span>
            </div>

            <div className="rounded-xl border border-zinc-800/90 bg-[#0b0b0d] divide-y divide-zinc-800/80 overflow-hidden">
              {rows.map((pool) => {
                const subtitle = formatRefreshSentence(pool, nowMs);
                return (
                  <button
                    key={pool.pool_key}
                    type="button"
                    onClick={() => onSelectPool(account, pool)}
                    className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-zinc-900/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-400 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-zinc-100">{pool.label}</div>
                      {subtitle && (
                        <p className="mt-0.5 text-xs text-zinc-400 leading-snug">{subtitle}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-semibold tabular-nums text-zinc-100">
                        {pool.remaining_percent}%
                      </span>
                      <CircularRing percent={pool.remaining_percent} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
