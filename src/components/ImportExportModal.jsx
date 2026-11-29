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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-zinc-800 bg-[#111113] shadow-2xl">
        {/* Pinned Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-zinc-800 px-5 py-3.5">
          <div className="min-w-0">
            <h3 id="import-export-title" className="text-base font-semibold text-zinc-100">
              Bulk Import &amp; Export
            </h3>
            <p className="text-xs text-zinc-400">
              Load accounts in bulk via JSON or download a local backup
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

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="rounded-md border border-red-500/40 bg-red-950/40 px-3.5 py-2 text-xs text-red-200">
              {error}
            </div>
          )}
          {statusMsg && (
            <div className="flex items-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-950/30 px-3.5 py-2 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          <div className="rounded-md border border-zinc-800 bg-[#0c0c0e] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-semibold text-zinc-100">Export Current Accounts</h4>
              <label className="mt-1.5 flex items-center gap-2 text-xs text-zinc-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeKeys}
                  onChange={(e) => setIncludeKeys(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-600 bg-zinc-950 accent-zinc-100 focus-visible:ring-2 focus-visible:ring-zinc-300"
                />
                Include raw API keys in export file
              </label>
            </div>
            <button
              type="button"
              onClick={handleExport}
              disabled={busy}
              className="inline-flex min-h-[44px] sm:min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download JSON
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="bulk-json" className="text-xs font-semibold text-zinc-200">
                Bulk Import JSON
              </label>
              <button
                type="button"
                onClick={() => setJsonText(SAMPLE_JSON)}
                className="rounded px-2 py-1 text-xs font-mono text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
              >
                Load template
              </button>
            </div>
            <textarea
              id="bulk-json"
              rows={9}
              placeholder='Paste JSON array of accounts, e.g. [{"label": "Pro #1", "email": "a@gmail.com"}]'
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              className="w-full rounded-md border border-zinc-800 bg-[#09090b] p-3 font-mono text-xs text-zinc-200 placeholder-zinc-500 focus-visible:outline-none focus-visible:border-zinc-500 focus-visible:ring-2 focus-visible:ring-zinc-400/30"
            />
          </div>
        </div>

        {/* Pinned Footer */}
        <div className="shrink-0 flex items-center justify-end gap-2 border-t border-zinc-800 bg-[#0d0d0f] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-[34px] rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={busy}
            className="inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-md bg-zinc-100 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Import Accounts
          </button>
        </div>
      </div>
    </div>
  );
}
