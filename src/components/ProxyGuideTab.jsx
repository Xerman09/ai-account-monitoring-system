import React, { useState } from 'react';
import { Copy, Check, Play, Terminal, Shuffle, ShieldAlert } from 'lucide-react';
import { api } from '../lib/api.js';

export default function ProxyGuideTab({ accounts, onRefresh }) {
  const apiAccounts = accounts.filter((a) => a.has_api_key);
  const [selectedId, setSelectedId] = useState(apiAccounts[0]?.id || '');
  const [model, setModel] = useState('gemini-2.5-flash');
  const [prompt, setPrompt] = useState('Reply with only: Hello from Gemini!');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  const proxyBase = 'http://localhost:3456/proxy';

  const curlAuto = `curl -X POST "${proxyBase}/v1beta/models/gemini-2.5-flash:generateContent" \\
  -H "Content-Type: application/json" \\
  -d '{"contents":[{"parts":[{"text":"Summarize my day in 1 sentence."}]}]}'`;

  const curlPinned = `curl -X POST "${proxyBase}/account/${selectedId || 1}/v1beta/models/gemini-2.5-flash:generateContent" \\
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
    const targetId = selectedId || apiAccounts[0]?.id;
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
      {/* Left: Smart Proxy Guide */}
      <div className="space-y-5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
              <Shuffle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">
                Local Smart Proxy & Auto-Token Metering
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                Route your Gemini API requests through{' '}
                <code className="rounded bg-slate-800 px-1.5 py-0.5 text-indigo-300">
                  {proxyBase}/v1beta
                </code>
                . The proxy automatically selects the active account with the most remaining tokens,
                reads exact <code className="text-slate-300">usageMetadata</code> token counts from
                Google&apos;s response, updates your dashboard in real time, and moves accounts to{' '}
                <span className="text-amber-300">Cooldown</span> if Google returns{' '}
                <code className="text-slate-300">429</code>.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-slate-300">
                  Auto-Rotate Best Account (cURL)
                </span>
                <button
                  onClick={() => copyText('curlAuto', curlAuto)}
                  className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
                >
                  {copiedKey === 'curlAuto' ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs font-mono text-slate-300">
                {curlAuto}
              </pre>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-slate-300">
                  Pin to Specific Account ID (cURL)
                </span>
                <button
                  onClick={() => copyText('curlPinned', curlPinned)}
                  className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
                >
                  {copiedKey === 'curlPinned' ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs font-mono text-slate-300">
                {curlPinned}
              </pre>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-slate-300">Node.js / Fetch Example</span>
                <button
                  onClick={() => copyText('js', jsSnippet)}
                  className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
                >
                  {copiedKey === 'js' ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs font-mono text-slate-300">
                {jsSnippet}
              </pre>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4 flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-300 leading-relaxed">
            <strong className="text-amber-200">About Google AI Pro Consumer Subscriptions:</strong>{' '}
            Google does not provide a public API for consumer Gemini web/app remaining token quotas.
            For pure subscription accounts, use the quick <strong>+ Log</strong> and{' '}
            <strong>Cooldown</strong> actions on the Accounts tab — the dashboard tracks your rolling
            window countdowns and auto-resets them when the window expires.
          </div>
        </div>
      </div>

      {/* Right: Live Test Prompt Playground */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4 h-fit">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <Terminal className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-white">Live API Token Test Playground</h3>
            <p className="text-xs text-slate-400">
              Send a real Gemini request and watch exact prompt + output tokens deduct automatically
            </p>
          </div>
        </div>

        {apiAccounts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center">
            <p className="text-sm text-slate-300 font-medium">No accounts with an API key yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Edit an account or add a new one with a Gemini API key from Google AI Studio to test
              live token metering.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Account</label>
                <select
                  value={selectedId || apiAccounts[0]?.id || ''}
                  onChange={(e) => setSelectedId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                >
                  {apiAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      #{acc.id} {acc.label} ({acc.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Model</label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Test Prompt</label>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <button
              onClick={runTest}
              disabled={running}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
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
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-medium text-emerald-300">
                    {result.latency_ms}ms
                  </span>
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-slate-300">
                    Prompt: {result.usage.prompt_tokens}
                  </span>
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-slate-300">
                    Output: {result.usage.output_tokens}
                  </span>
                  <span className="rounded-md bg-indigo-500/20 px-2 py-0.5 font-semibold text-indigo-300">
                    Total: {result.usage.total_tokens} tokens
                  </span>
                </div>
                <div className="rounded-lg bg-slate-950 p-3 text-sm text-slate-200 whitespace-pre-wrap">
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
