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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h3 className="text-lg font-semibold text-white">Bulk Import & Export Accounts</h3>
            <p className="text-xs text-slate-400">
              Quickly load many Google AI Pro / Gemini API accounts or back up your setup
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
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

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-medium text-white">Export Current Accounts</h4>
              <label className="mt-1.5 flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeKeys}
                  onChange={(e) => setIncludeKeys(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-900 text-indigo-500"
                />
                Include raw API keys in export file
              </label>
            </div>
            <button
              onClick={handleExport}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Download JSON
            </button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-white">Bulk Import JSON</label>
              <button
                type="button"
                onClick={() => setJsonText(SAMPLE_JSON)}
                className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
              >
                Load Sample Template
              </button>
            </div>
            <textarea
              rows={9}
              placeholder='Paste JSON array of accounts, e.g. [{"label": "Pro #1", "email": "a@gmail.com"}]'
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3.5 font-mono text-xs text-slate-200 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
            <button
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              Close
            </button>
            <button
              onClick={handleImport}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              Import Accounts
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
