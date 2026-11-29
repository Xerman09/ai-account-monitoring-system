import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Check,
  Play,
  Terminal,
  Shuffle,
  Info,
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

  const jsSnippet = `// Routes through the local proxy: selects the active account with the
// most remaining tokens, meters exact usageMetadata, and cools down on 429.
const res = await fetch("${proxyBase}/v1beta/models/gemini-2.5-flash:generateContent", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    contents: [{ parts: [{ text: "Explain quantum tunneling briefly." }] }],
  }),
});
console.log("Account:", res.headers.get("X-Monitor-Account-Label"));
console.log("Remaining:", res.headers.get("X-Monitor-Tokens-Remaining"));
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
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Left: Proxy Documentation */}
      <div className="min-w-0 space-y-4">
        <div className="rounded-lg border border-zinc-800 bg-[#111113] p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-200">
              <Shuffle className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-zinc-100">
                Local Proxy &amp; Auto-Metering
              </h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Send Gemini API calls to{' '}
                <code className="rounded border border-zinc-800 bg-[#09090b] px-1.5 py-0.5 text-zinc-200 break-all">
                  {proxyBase}/v1beta
                </code>
                . The proxy dispatches to the active key with the highest remaining budget, deducts
                exact <code className="text-zinc-300">usageMetadata</code> tokens, and marks{' '}
                <code className="text-zinc-300">429</code> responses on cooldown.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {[
              { key: 'curlAuto', label: 'Auto-rotate best account (cURL)', code: curlAuto },
              { key: 'curlPinned', label: 'Pin specific account ID (cURL)', code: curlPinned },
              { key: 'js', label: 'Node.js / Fetch', code: jsSnippet },
            ].map((block) => (
              <div key={block.key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-300">{block.label}</span>
                  <button
                    type="button"
                    onClick={() => copyText(block.key, block.code)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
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
                <pre className="w-full max-w-full overflow-x-auto rounded-md border border-zinc-800 bg-[#09090b] p-3.5 text-xs font-mono text-zinc-300">
                  {block.code}
                </pre>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-zinc-800 bg-[#111113] p-4 flex items-start gap-3">
          <Info className="h-4 w-4 text-zinc-400 shrink-0 mt-0.5" />
          <p className="text-xs text-zinc-400 leading-relaxed">
            <strong className="text-zinc-200">Consumer AI Pro subscriptions:</strong> Google does
            not expose a public quota API for consumer web/app plans. Use{' '}
            <strong className="text-zinc-200">Log Usage</strong> and{' '}
            <strong className="text-zinc-200">Cooldown</strong> on the Accounts tab—rolling window
            timers auto-reset when expired.
          </p>
        </div>
      </div>

      {/* Right: Live Test Playground */}
      <div className="min-w-0 rounded-lg border border-zinc-800 bg-[#111113] p-5 space-y-5 h-fit">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-200">
            <Terminal className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-100">Live Token Test</h3>
            <p className="text-xs text-zinc-400">
              Run a real request against a configured API key and inspect metered tokens
            </p>
          </div>
        </div>

        {apiAccounts.length === 0 ? (
          <div className="rounded-md border border-dashed border-zinc-800 bg-[#0c0c0e] p-6 text-center">
            <p className="text-xs font-medium text-zinc-200">No accounts with an API key</p>
            <p className="text-xs text-zinc-400 mt-1">
              Add a Gemini API key to any account to enable live health checks and proxy metering.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Searchable Account Combobox */}
              <div ref={comboRef} className="relative flex flex-col gap-1.5">
                <label htmlFor="proxy-account-combo" className="text-xs font-medium text-zinc-300">
                  Account ({apiAccounts.length})
                </label>
                <button
                  id="proxy-account-combo"
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={comboOpen}
                  onClick={() => setComboOpen((o) => !o)}
                  className="flex min-h-[44px] sm:min-h-[38px] w-full items-center justify-between gap-2 rounded-md border border-zinc-800 bg-[#09090b] px-3 py-2 text-left text-sm text-zinc-100 hover:border-zinc-700 focus-visible:outline-none focus-visible:border-zinc-500 focus-visible:ring-2 focus-visible:ring-zinc-400/30"
                >
                  <span className="truncate font-mono text-xs">
                    {selectedAccount
                      ? `#${selectedAccount.id} ${selectedAccount.label}`
                      : 'Select account...'}
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400" />
                </button>

                {comboOpen && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1.5 rounded-md border border-zinc-700 bg-[#111113] shadow-2xl overflow-hidden">
                    <div className="relative border-b border-zinc-800 p-2">
                      <Search className="pointer-events-none absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                      <input
                        type="text"
                        autoFocus
                        placeholder="Search by label or email..."
                        value={comboQuery}
                        onChange={(e) => setComboQuery(e.target.value)}
                        className="w-full rounded border border-zinc-800 bg-[#09090b] pl-8 pr-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus-visible:outline-none focus-visible:border-zinc-500"
                      />
                    </div>
                    <ul role="listbox" className="max-h-56 overflow-y-auto py-1">
                      {filteredApiAccounts.length === 0 ? (
                        <li className="px-3 py-3 text-xs text-zinc-400 text-center">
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
                                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-zinc-800/80 ${
                                  isSelected ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-300'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="font-medium truncate">
                                    #{acc.id} {acc.label}
                                  </div>
                                  <div className="font-mono text-[11px] tabular-nums text-zinc-400 truncate">
                                    {acc.email || acc.plan_tier} · {formatTokens(acc.tokens_remaining)} left
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 font-mono text-[10px] ${
                                    acc.status === 'active' ? 'text-emerald-400' : 'text-amber-400'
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
                <label htmlFor="proxy-model" className="text-xs font-medium text-zinc-300">
                  Model
                </label>
                <input
                  id="proxy-model"
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="min-h-[44px] sm:min-h-[38px] w-full rounded-md border border-zinc-800 bg-[#09090b] px-3 py-2 font-mono text-xs text-zinc-100 focus-visible:outline-none focus-visible:border-zinc-500 focus-visible:ring-2 focus-visible:ring-zinc-400/30"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="proxy-prompt" className="text-xs font-medium text-zinc-300">
                Prompt
              </label>
              <textarea
                id="proxy-prompt"
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="w-full rounded-md border border-zinc-800 bg-[#09090b] p-3 text-xs text-zinc-100 focus-visible:outline-none focus-visible:border-zinc-500 focus-visible:ring-2 focus-visible:ring-zinc-400/30"
              />
            </div>

            <button
              type="button"
              onClick={runTest}
              disabled={running}
              className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-md bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {running ? 'Sending...' : 'Run Live Test'}
            </button>

            {error && (
              <div className="rounded-md border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200">
                {error}
              </div>
            )}

            {result && (
              <div className="rounded-md border border-zinc-800 bg-[#0c0c0e] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums text-zinc-400">
                  <span className="text-emerald-400">{result.latency_ms}ms</span>
                  <span>prompt: {result.usage.prompt_tokens}</span>
                  <span>output: {result.usage.output_tokens}</span>
                  <span className="text-zinc-100 font-semibold">
                    total: {result.usage.total_tokens} tok
                  </span>
                </div>
                <div className="rounded border border-zinc-800 bg-[#09090b] p-3 text-xs text-zinc-200 whitespace-pre-wrap break-words">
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
