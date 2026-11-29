import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Check,
  Play,
  Terminal,
  Shuffle,
  ShieldAlert,
  Search,
  ChevronDown,
} from 'lucide-react';
import { api, formatTokens } from '../lib/api.js';

export default function ProxyGuideTab({ accounts, onRefresh }) {
  const apiAccounts = useMemo(() => accounts.filter((a) => a.has_api_key), [accounts]);
  const [selectedId, setSelectedId] = useState(apiAccounts[0]?.id || '');
  const [comboOpen, setComboOpen] = useState(false);
  const [comboQuery, setComboQuery] = useState('');
  const comboRef = useRef(null);

  const [model, setModel] = useState('gemini-2.5-flash');
  const [prompt, setPrompt] = useState('Reply with only: Hello from Gemini!');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  useEffect(() => {
    if (!selectedId && apiAccounts.length > 0) {
      setSelectedId(apiAccounts[0].id);
    }
  }, [apiAccounts, selectedId]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (comboRef.current && !comboRef.current.contains(e.target)) {
        setComboOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const selectedAccount = useMemo(
    () => apiAccounts.find((a) => a.id === Number(selectedId)) || apiAccounts[0] || null,
    [apiAccounts, selectedId]
  );

  const filteredApiAccounts = useMemo(() => {
    const q = comboQuery.trim().toLowerCase();
    if (!q) return apiAccounts;
    return apiAccounts.filter((a) =>
      `${a.id} ${a.label} ${a.email} ${a.status}`.toLowerCase().includes(q)
    );
  }, [apiAccounts, comboQuery]);

  const proxyBase = 'http://localhost:3456/proxy';

  const curlAuto = `curl -X POST "${proxyBase}/v1beta/models/gemini-2.5-flash:generateContent" \\
  -H "Content-Type: application/json" \\
  -d '{"contents":[{"parts":[{"text":"Summarize my day in 1 sentence."}]}]}'`;

  const curlPinned = `curl -X POST "${proxyBase}/account/${selectedAccount?.id || 1}/v1beta/models/gemini-2.5-flash:generateContent" \\
  -H "Content-Type: application/json" \\
  -d '{"contents":[{"parts":[{"text":"Hello!"}]}]}'`;

  const jsSnippet = `// Point any Gemini HTTP client to the local smart proxy.
// It automatically picks your active account with the most remaining tokens,
// meters real usageMetadata tokens, and puts 429 accounts on cooldown!
const res = await fetch("${proxyBase}/v1beta/models/gemini-2.5-flash:generateContent", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    contents: [{ parts: [{ text: "Explain quantum tunneling briefly." }] }],
  }),
});
console.log("Served by:", res.headers.get("X-Monitor-Account-Label"));
console.log("Tokens left:", res.headers.get("X-Monitor-Tokens-Remaining"));
const data = await res.json();`;

  const copyText = (key, text) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const runTest = async () => {
    const targetId = selectedAccount?.id;
    if (!targetId) return;
    setRunning(true);
    setError('');
    setResult(null);
    try {
      const res = await api.testPrompt(targetId, { model, prompt });
      setResult(res);
      onRefresh();
    } catch (err) {
      setError(err.message || 'Test prompt failed');
      onRefresh();
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Left: Smart Proxy Guide (min-w-0 prevents <pre> from breaking CSS grid width on mobile) */}
      <div className="min-w-0 space-y-5">
        <div className="rounded-2xl border border-slate-700/80 bg-slate-900/80 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
              <Shuffle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-white">
                Local Smart Proxy &amp; Auto-Token Metering
              </h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Route Gemini API requests through{' '}
                <code className="rounded bg-slate-800 px-1.5 py-0.5 text-indigo-300 break-all">
                  {proxyBase}/v1beta
                </code>
                . The proxy picks your active account with the most remaining tokens, reads exact{' '}
                <code className="text-slate-200">usageMetadata</code> counts, and places accounts on{' '}
                <span className="text-amber-300 font-medium">Cooldown</span> on{' '}
                <code className="text-slate-200">429</code>.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {[
              { key: 'curlAuto', label: 'Auto-Rotate Best Account (cURL)', code: curlAuto },
              { key: 'curlPinned', label: 'Pin to Specific Account ID (cURL)', code: curlPinned },
              { key: 'js', label: 'Node.js / Fetch Example', code: jsSnippet },
            ].map((block) => (
              <div key={block.key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-200">{block.label}</span>
                  <button
                    type="button"
                    onClick={() => copyText(block.key, block.code)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-indigo-300 hover:bg-slate-700 hover:text-indigo-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                  >
                    {copiedKey === block.key ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </>
                    )}
                  </button>
                </div>
                <pre className="w-full max-w-full overflow-x-auto rounded-xl border border-slate-700/80 bg-slate-950 p-3.5 text-xs font-mono text-slate-200">
                  {block.code}
                </pre>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-300 leading-relaxed">
            <strong className="text-amber-200">About Google AI Pro Consumer Subscriptions:</strong>{' '}
            Google does not provide a public API for consumer Gemini web/app remaining token quotas.
            For pure subscription accounts, use <strong>Log Usage</strong> and{' '}
            <strong>Cooldown</strong> on the Accounts tab — rolling window countdowns auto-reset
            when expired.
          </div>
        </div>
      </div>

      {/* Right: Live Test Prompt Playground */}
      <div className="min-w-0 rounded-2xl border border-slate-700/80 bg-slate-900/80 p-5 space-y-5 h-fit">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <Terminal className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-white">Live API Token Test Playground</h3>
            <p className="text-xs text-slate-400">
              Send a real Gemini request and watch exact prompt + output tokens deduct live
            </p>
          </div>
        </div>

        {apiAccounts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center">
            <p className="text-sm text-slate-200 font-medium">No accounts with an API key yet</p>
            <p className="text-xs text-slate-400 mt-1">
              Edit an account or add a new one with a Gemini API key from Google AI Studio to test
              live token metering.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Searchable Account Combobox */}
              <div ref={comboRef} className="relative flex flex-col gap-1.5">
                <label htmlFor="proxy-account-combo" className="text-xs font-medium text-slate-200">
                  Account ({apiAccounts.length} available)
                </label>
                <button
                  id="proxy-account-combo"
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={comboOpen}
                  onClick={() => setComboOpen((o) => !o)}
                  className="flex min-h-[44px] sm:min-h-[40px] w-full items-center justify-between gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-left text-sm text-white hover:border-slate-600 focus-visible:outline-none focus-visible:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                >
                  <span className="truncate">
                    {selectedAccount
                      ? `#${selectedAccount.id} ${selectedAccount.label}`
                      : 'Select account...'}
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                </button>

                {comboOpen && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1.5 rounded-xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
                    <div className="relative border-b border-slate-800 p-2">
                      <Search className="pointer-events-none absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        autoFocus
                        placeholder="Search accounts by name or email..."
                        value={comboQuery}
                        onChange={(e) => setComboQuery(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-400 focus-visible:outline-none focus-visible:border-indigo-400"
                      />
                    </div>
                    <ul role="listbox" className="max-h-56 overflow-y-auto py-1">
                      {filteredApiAccounts.length === 0 ? (
                        <li className="px-3.5 py-3 text-xs text-slate-400 text-center">
                          No matching API accounts
                        </li>
                      ) : (
                        filteredApiAccounts.map((acc) => {
                          const isSelected = selectedAccount?.id === acc.id;
                          return (
                            <li key={acc.id}>
                              <button
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => {
                                  setSelectedId(acc.id);
                                  setComboOpen(false);
                                  setComboQuery('');
                                }}
                                className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs transition hover:bg-slate-800 ${
                                  isSelected ? 'bg-indigo-500/15 text-indigo-200' : 'text-slate-200'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="font-medium truncate">
                                    #{acc.id} {acc.label}
                                  </div>
                                  <div className="text-[11px] text-slate-400 truncate">
                                    {acc.email || acc.plan_tier} • {formatTokens(acc.tokens_remaining)} left
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                    acc.status === 'active'
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : 'bg-amber-500/15 text-amber-300'
                                  }`}
                                >
                                  {acc.status}
                                </span>
                              </button>
                            </li>
                          );
                        })
                      )}
                    </ul>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="proxy-model" className="text-xs font-medium text-slate-200">
                  Model
                </label>
                <input
                  id="proxy-model"
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="min-h-[44px] sm:min-h-[40px] w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus-visible:outline-none focus-visible:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="proxy-prompt" className="text-xs font-medium text-slate-200">
                Test Prompt
              </label>
              <textarea
                id="proxy-prompt"
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3.5 text-sm text-white focus-visible:outline-none focus-visible:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-500/40"
              />
            </div>

            <button
              type="button"
              onClick={runTest}
              disabled={running}
              className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {running ? 'Sending to Gemini...' : 'Run Live Token Test'}
            </button>

            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            {result && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/5 p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-medium text-emerald-300">
                    {result.latency_ms}ms
                  </span>
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-slate-200">
                    Prompt: {result.usage.prompt_tokens}
                  </span>
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-slate-200">
                    Output: {result.usage.output_tokens}
                  </span>
                  <span className="rounded-md bg-indigo-500/20 px-2 py-0.5 font-semibold text-indigo-200">
                    Total: {result.usage.total_tokens} tokens
                  </span>
                </div>
                <div className="rounded-lg bg-slate-950 p-3 text-sm text-slate-200 whitespace-pre-wrap break-words">
                  {result.reply}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
