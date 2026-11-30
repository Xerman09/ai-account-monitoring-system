import React, { useEffect } from 'react';
import { X, ExternalLink, KeyRound, ShieldCheck } from 'lucide-react';

const STEPS = [
  {
    num: '01',
    title: 'Open Google AI Studio',
    detail: 'Go to aistudio.google.com/apikey using the Google account you want to monitor.',
  },
  {
    num: '02',
    title: 'Sign in to your Google account',
    detail:
      'If you manage multiple Gemini / AI Pro accounts, switch profiles or use a separate browser profile for each account.',
  },
  {
    num: '03',
    title: 'Click "Create API key"',
    detail:
      'Click the Create API key button in the top-right. If prompted, choose an existing Google Cloud project or create a new one.',
  },
  {
    num: '04',
    title: 'Copy the generated key',
    detail: 'Your key starts with AIza... — click Copy to place it on your clipboard.',
  },
  {
    num: '05',
    title: 'Paste into Add Account here',
    detail:
      'Click Add Account → API Key (Auto-Detect), paste the key, and click Verify & Add Account. Models and defaults are filled automatically.',
  },
];

export default function ApiKeyHelpModal({ onClose }) {
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="apikey-help-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-zinc-800 bg-[#111113] shadow-2xl">
        {/* Pinned Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-zinc-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <KeyRound className="h-4 w-4 shrink-0 text-zinc-200" />
            <div className="min-w-0">
              <h2 id="apikey-help-title" className="text-sm font-semibold text-zinc-100 truncate">
                How to Get a Gemini API Key
              </h2>
              <p className="text-xs text-zinc-400">
                Free from Google AI Studio in under 60 seconds
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help dialog"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] items-center justify-between gap-3 rounded-md border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-zinc-100 hover:border-zinc-500 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 transition"
          >
            <div className="min-w-0">
              <div className="font-semibold">Open Google AI Studio API Keys</div>
              <div className="font-mono text-[11px] text-zinc-400 truncate">
                https://aistudio.google.com/apikey
              </div>
            </div>
            <ExternalLink className="h-4 w-4 shrink-0 text-zinc-300" />
          </a>

          <ol className="space-y-3">
            {STEPS.map((s) => (
              <li
                key={s.num}
                className="flex items-start gap-3 rounded-md border border-zinc-800/80 bg-[#0c0c0e] p-3"
              >
                <span className="font-mono text-[11px] font-semibold text-zinc-400 bg-zinc-900 border border-zinc-800 rounded px-1.5 py-0.5 shrink-0">
                  {s.num}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-100">{s.title}</div>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">{s.detail}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="flex items-start gap-2.5 rounded-md border border-zinc-800 bg-[#0c0c0e] p-3 text-xs text-zinc-400">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="text-zinc-200">Local &amp; Private:</strong> Keys are stored only
              in your local SQLite database (<code className="text-zinc-300">data/monitor.db</code>)
              and are masked in the UI. Never commit <code className="text-zinc-300">data/</code>{' '}
              to Git.
            </p>
          </div>
        </div>

        {/* Pinned Footer */}
        <div className="shrink-0 flex items-center justify-end gap-2 border-t border-zinc-800 bg-[#0d0d0f] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-[34px] rounded-md bg-zinc-100 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
