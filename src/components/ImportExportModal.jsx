import React, { useState } from 'react';
import { X, Upload, Download, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api.js';

const SAMPLE_JSON = JSON.stringify(
  [
    {
      label: 'AI Pro #1 (Main)',
      email: 'main.pro@gmail.com',
      account_type: 'ai_pro',
      plan_tier: 'Google AI Pro',
      token_limit: 1000000,
      requests_limit: 100,
      quota_window_hours: 5,
      renewal_date: '2026-12-15',
      monthly_cost: 19.99,
      tags: ['antigravity', 'primary'],
    },
    {
      label: 'AI Pro #2 (Backup)',
      email: 'backup.pro@gmail.com',
      account_type: 'both',
      plan_tier: 'Google AI Pro + API',
      token_limit: 2000000,
      requests_limit: 500,
      quota_window_hours: 24,
      renewal_date: '2026-12-20',
      monthly_cost: 19.99,
      api_key: '',
      tags: ['cli', 'backup'],
    },
  ],
  null,
  2
);

export default function ImportExportModal({ onClose, onImported }) {
  const [jsonText, setJsonText] = useState('');
  const [includeKeys, setIncludeKeys] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleExport = async () => {
    setBusy(true);
    setError('');
    try {
      const data = await api.exportAccounts(includeKeys);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gemini-accounts-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg(`Exported ${data.count} account(s).`);
    } catch (err) {
      setError(err.message || 'Export failed');
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async () => {
    if (!jsonText.trim()) {
      setError('Paste a JSON array of accounts first.');
      return;
    }
    setBusy(true);
    setError('');
    setStatusMsg('');
    try {
      const parsed = JSON.parse(jsonText);
      const list = Array.isArray(parsed) ? parsed : parsed.accounts;
      if (!Array.isArray(list)) {
        throw new Error('JSON must be an array of accounts or { "accounts": [...] }.');
      }
      const res = await api.importAccounts(list);
      setStatusMsg(`Successfully imported ${res.imported} account(s).`);
      onImported();
    } catch (err) {
      setError(err.message || 'Invalid JSON');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-export-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl">
        {/* Pinned Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-slate-800 px-6 py-4">
          <div className="min-w-0">
            <h3 id="import-export-title" className="text-lg font-semibold text-white">
              Bulk Import &amp; Export
            </h3>
            <p className="text-xs text-slate-400">
              Load many Google AI Pro / Gemini API accounts at once or download a JSON backup
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200">
              {error}
            </div>
          )}
          {statusMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          <div className="rounded-xl border border-slate-700/80 bg-slate-950/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-medium text-white">Export Current Accounts</h4>
              <label className="mt-1.5 flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeKeys}
                  onChange={(e) => setIncludeKeys(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400"
                />
                Include raw API keys in export file
              </label>
            </div>
            <button
              type="button"
              onClick={handleExport}
              disabled={busy}
              className="inline-flex min-h-[44px] sm:min-h-0 items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Download JSON
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="bulk-json" className="text-sm font-medium text-white">
                Bulk Import JSON
              </label>
              <button
                type="button"
                onClick={() => setJsonText(SAMPLE_JSON)}
                className="rounded-lg px-2 py-1 text-xs font-medium text-indigo-300 hover:bg-indigo-500/15 hover:text-indigo-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                Load Sample Template
              </button>
            </div>
            <textarea
              id="bulk-json"
              rows={9}
              placeholder='Paste JSON array of accounts, e.g. [{"label": "Pro #1", "email": "a@gmail.com"}]'
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3.5 font-mono text-xs text-slate-200 placeholder-slate-400 focus-visible:outline-none focus-visible:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            />
          </div>
        </div>

        {/* Pinned Footer */}
        <div className="shrink-0 flex items-center justify-end gap-3 border-t border-slate-800 bg-slate-950/60 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-0 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={busy}
            className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            Import Accounts
          </button>
        </div>
      </div>
    </div>
  );
}
