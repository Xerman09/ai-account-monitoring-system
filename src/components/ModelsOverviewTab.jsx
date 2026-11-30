import React from 'react';
import { RotateCcw, Zap, Clock } from 'lucide-react';
import { formatTokens, formatCountdown } from '../lib/api.js';

function barColor(pct) {
  if (pct >= 45) return 'bg-emerald-500';
  if (pct >= 15) return 'bg-amber-400';
  return 'bg-red-500';
}

export default function ModelsOverviewTab({
  modelsOverview = [],
  accounts = [],
  nowMs,
  onLogForModel,
  onResetModel,
}) {
  if (!modelsOverview || modelsOverview.length === 0) {
    return (
      <div className="rounded-lg border border-zinc-800 bg-[#111113] p-12 text-center text-sm text-zinc-400">
        No models tracked yet. Add an account to start monitoring per-model quotas.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {modelsOverview.map((model) => (
        <section
          key={model.model_id}
          className="flex flex-col rounded-lg border border-zinc-800 bg-[#111113] overflow-hidden"
        >
          {/* Model Header */}
          <div className="border-b border-zinc-800 bg-[#0d0d0f] px-4 py-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-zinc-100 truncate">
                  {model.display_name}
                </h3>
                <div className="font-mono text-[11px] text-zinc-400 truncate">
                  {model.model_id}
                </div>
              </div>
              <div className="text-right font-mono tabular-nums shrink-0">
                <div className="text-sm font-semibold text-zinc-100">
                  {model.overall_remaining_percent}%
                </div>
                <div className="text-[11px] text-zinc-400">
                  {formatTokens(model.active_remaining)} / {formatTokens(model.total_limit)}
                </div>
              </div>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full transition-all duration-300 ${barColor(
                  model.overall_remaining_percent
                )}`}
                style={{ width: `${Math.min(100, model.overall_remaining_percent)}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-zinc-400">
              <div className="flex items-center gap-2">
                <span className="text-emerald-400">{model.active_count} ready</span>
                <span className="text-zinc-700">/</span>
                <span className="text-amber-400">{model.cooldown_count} cd</span>
                <span className="text-zinc-700">/</span>
                <span className="text-red-400">{model.exhausted_count} max</span>
              </div>
              {model.best_account && (
                <span className="text-zinc-300 truncate">
                  Best: <strong className="text-zinc-100">{model.best_account.account_label}</strong>
                </span>
              )}
            </div>
          </div>

          {/* Per-Account Breakdown Rows */}
          <div className="divide-y divide-zinc-800/80">
            {model.entries.map((entry) => {
              const countdown = formatCountdown(entry.quota_reset_at, nowMs);
              const accObj = accounts.find((a) => a.id === entry.account_id);
              const effectiveStatus =
                entry.account_status !== 'active' ? entry.account_status : entry.status;
              const dotClass =
                effectiveStatus === 'active'
                  ? 'bg-emerald-400'
                  : effectiveStatus === 'cooldown'
                    ? 'bg-amber-400'
                    : 'bg-red-500';

              return (
                <div
                  key={`${model.model_id}-${entry.account_id}`}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-zinc-900/50 transition"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dotClass}`} />
                        <span className="text-xs font-medium text-zinc-200 truncate">
                          {entry.account_label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums shrink-0">
                        {countdown && (
                          <span className="inline-flex items-center gap-1 text-amber-400">
                            <Clock className="h-3 w-3" />
                            {countdown}
                          </span>
                        )}
                        <span className="text-zinc-100 font-semibold">
                          {entry.remaining_percent}%
                        </span>
                      </div>
                    </div>

                    <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className={`h-full transition-all ${barColor(entry.remaining_percent)}`}
                        style={{ width: `${entry.remaining_percent}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {accObj && (
                      <button
                        type="button"
                        onClick={() => onLogForModel(accObj, model.model_id)}
                        className="inline-flex min-h-[36px] sm:min-h-[28px] items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
                      >
                        <Zap className="h-3 w-3" /> Log
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onResetModel(entry.account_id, entry.model_quota_id, model.model_id)
                      }
                      title={`Reset ${model.model_id} quota`}
                      className="inline-flex min-h-[36px] sm:min-h-[28px] items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-400 hover:border-zinc-700 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
