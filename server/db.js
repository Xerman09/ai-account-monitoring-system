import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'monitor.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    label TEXT NOT NULL,
    email TEXT DEFAULT '',
    account_type TEXT NOT NULL DEFAULT 'ai_pro',
    plan_tier TEXT NOT NULL DEFAULT 'Google AI Pro',
    status TEXT NOT NULL DEFAULT 'active',
    token_limit INTEGER NOT NULL DEFAULT 1000000,
    tokens_used INTEGER NOT NULL DEFAULT 0,
    prompt_tokens_used INTEGER NOT NULL DEFAULT 0,
    output_tokens_used INTEGER NOT NULL DEFAULT 0,
    requests_limit INTEGER NOT NULL DEFAULT 100,
    requests_used INTEGER NOT NULL DEFAULT 0,
    quota_window_hours REAL NOT NULL DEFAULT 5,
    quota_reset_at TEXT DEFAULT NULL,
    auto_reset INTEGER NOT NULL DEFAULT 1,
    renewal_date TEXT DEFAULT NULL,
    monthly_cost REAL NOT NULL DEFAULT 19.99,
    api_key TEXT DEFAULT '',
    preferred_model TEXT NOT NULL DEFAULT 'gemini-2.5-pro',
    last_checked_at TEXT DEFAULT NULL,
    last_health_status TEXT NOT NULL DEFAULT 'untested',
    last_health_message TEXT DEFAULT '',
    tags TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS usage_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL,
    source TEXT NOT NULL DEFAULT 'manual',
    model TEXT DEFAULT '',
    prompt_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    total_tokens INTEGER NOT NULL DEFAULT 0,
    requests_delta INTEGER NOT NULL DEFAULT 1,
    status_code INTEGER DEFAULT 200,
    latency_ms INTEGER DEFAULT 0,
    note TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS model_quotas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL,
    model_id TEXT NOT NULL,
    display_name TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    token_limit INTEGER NOT NULL DEFAULT 1000000,
    tokens_used INTEGER NOT NULL DEFAULT 0,
    requests_limit INTEGER NOT NULL DEFAULT 100,
    requests_used INTEGER NOT NULL DEFAULT 0,
    quota_window_hours REAL NOT NULL DEFAULT 5,
    quota_reset_at TEXT DEFAULT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(account_id, model_id),
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS quota_pools (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL,
    pool_key TEXT NOT NULL,
    group_name TEXT NOT NULL,
    window_type TEXT NOT NULL,
    label TEXT NOT NULL,
    remaining_percent REAL NOT NULL DEFAULT 100,
    refresh_at TEXT DEFAULT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(account_id, pool_key),
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_usage_logs_account_id ON usage_logs(account_id);
  CREATE INDEX IF NOT EXISTS idx_usage_logs_created_at ON usage_logs(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_model_quotas_account_id ON model_quotas(account_id);
  CREATE INDEX IF NOT EXISTS idx_quota_pools_account_id ON quota_pools(account_id);
`);

export const DEFAULT_QUOTA_POOLS = [
  {
    pool_key: 'gemini_weekly',
    group_name: 'Gemini Models',
    window_type: 'weekly',
    label: 'Weekly Limit Remaining',
  },
  {
    pool_key: 'gemini_5h',
    group_name: 'Gemini Models',
    window_type: 'five_hour',
    label: 'Five Hour Limit Remaining',
  },
  {
    pool_key: 'claude_gpt_weekly',
    group_name: 'Claude and GPT models',
    window_type: 'weekly',
    label: 'Weekly Limit Remaining',
  },
  {
    pool_key: 'claude_gpt_5h',
    group_name: 'Claude and GPT models',
    window_type: 'five_hour',
    label: 'Five Hour Limit Remaining',
  },
];

export function seedDefaultQuotaPools(accountRow) {
  if (!accountRow) return;
  const count = db
    .prepare('SELECT COUNT(*) AS cnt FROM quota_pools WHERE account_id = ?')
    .get(accountRow.id)?.cnt;
  if (Number(count) >= 4) return;

  const nowIso = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO quota_pools (
      account_id, pool_key, group_name, window_type, label,
      remaining_percent, refresh_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 100, NULL, ?)
  `);
  for (const p of DEFAULT_QUOTA_POOLS) {
    stmt.run(accountRow.id, p.pool_key, p.group_name, p.window_type, p.label, nowIso);
  }
}

export const DEFAULT_TRACKED_MODELS = [
  { model_id: 'gemini-3.1-pro-high', display_name: 'Gemini 3.1 Pro (High)', token_limit: 1000000, requests_limit: 100 },
  { model_id: 'gemini-3.1-pro-low', display_name: 'Gemini 3.1 Pro (Low)', token_limit: 1000000, requests_limit: 150 },
  { model_id: 'gemini-3-flash', display_name: 'Gemini 3 Flash', token_limit: 1000000, requests_limit: 300 },
  { model_id: 'claude-sonnet-4-6', display_name: 'Claude Sonnet 4.6', token_limit: 1000000, requests_limit: 100 },
  { model_id: 'claude-opus-4-6', display_name: 'Claude Opus 4.6', token_limit: 1000000, requests_limit: 50 },
  { model_id: 'gpt-oss-120b', display_name: 'GPT-OSS 120B', token_limit: 1000000, requests_limit: 200 },
];

export function seedDefaultModelQuotas(accountRow, customModels = null) {
  if (!accountRow) return;
  const existingCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM model_quotas WHERE account_id = ?')
    .get(accountRow.id)?.cnt;
  if (Number(existingCount) > 0) return;

  const nowIso = new Date().toISOString();
  const windowHours = Number(accountRow.quota_window_hours) || 5;
  const modelsToSeed =
    Array.isArray(customModels) && customModels.length > 0
      ? customModels
      : DEFAULT_TRACKED_MODELS;

  const stmt = db.prepare(`
    INSERT OR IGNORE INTO model_quotas (
      account_id, model_id, display_name, status,
      token_limit, tokens_used, requests_limit, requests_used,
      quota_window_hours, quota_reset_at, updated_at
    ) VALUES (?, ?, ?, 'active', ?, 0, ?, 0, ?, NULL, ?)
  `);

  for (const m of modelsToSeed) {
    const modelId = String(m.model_id || m.id || '').trim();
    if (!modelId) continue;
    stmt.run(
      accountRow.id,
      modelId,
      String(m.display_name || m.displayName || modelId).trim(),
      Math.max(0, Number(m.token_limit || m.inputTokenLimit || accountRow.token_limit || 1000000)),
      Math.max(0, Number(m.requests_limit || accountRow.requests_limit || 100)),
      Number(m.quota_window_hours) > 0 ? Number(m.quota_window_hours) : windowHours,
      nowIso
    );
  }
}

export function formatModelQuota(m) {
  const tokenLimit = Math.max(0, Number(m.token_limit) || 0);
  const tokensUsed = Math.max(0, Number(m.tokens_used) || 0);
  const tokensRemaining = Math.max(0, tokenLimit - tokensUsed);
  const tokenUsagePercent =
    tokenLimit > 0 ? Math.min(100, Math.round((tokensUsed / tokenLimit) * 1000) / 10) : 0;
  const remainingPercent = Math.max(0, Math.round((100 - tokenUsagePercent) * 10) / 10);

  const requestsLimit = Math.max(0, Number(m.requests_limit) || 0);
  const requestsUsed = Math.max(0, Number(m.requests_used) || 0);
  const requestsRemaining = Math.max(0, requestsLimit - requestsUsed);

  return {
    id: m.id,
    account_id: m.account_id,
    model_id: m.model_id,
    display_name: m.display_name || m.model_id,
    status: m.status || 'active',
    token_limit: tokenLimit,
    tokens_used: tokensUsed,
    tokens_remaining: tokensRemaining,
    token_usage_percent: tokenUsagePercent,
    remaining_percent: remainingPercent,
    requests_limit: requestsLimit,
    requests_used: requestsUsed,
    requests_remaining: requestsRemaining,
    quota_window_hours: Number(m.quota_window_hours) || 5,
    quota_reset_at: m.quota_reset_at || null,
    updated_at: m.updated_at,
  };
}

export function maskApiKey(key) {
  if (!key || typeof key !== 'string') return '';
  const trimmed = key.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
}

export function computeNextResetIso(windowHours) {
  const hours = Number(windowHours) > 0 ? Number(windowHours) : 5;
  return new Date(Date.now() + hours * 3600 * 1000).toISOString();
}

/**
 * Checks if any account has passed its quota_reset_at timestamp and auto_reset is enabled.
 * If so, resets its window usage and sets status back to active.
 */
export function processAutoResets() {
  const nowIso = new Date().toISOString();
  const due = db
    .prepare(
      `SELECT * FROM accounts
       WHERE auto_reset = 1
         AND quota_reset_at IS NOT NULL
         AND quota_reset_at <= ?
         AND status IN ('active', 'cooldown', 'exhausted')`
    )
    .all(nowIso);

  const updateStmt = db.prepare(
    `UPDATE accounts
     SET tokens_used = 0,
         prompt_tokens_used = 0,
         output_tokens_used = 0,
         requests_used = 0,
         status = 'active',
         quota_reset_at = NULL,
         updated_at = ?
     WHERE id = ?`
  );

  const insertLogStmt = db.prepare(
    `INSERT INTO usage_logs (account_id, source, model, prompt_tokens, output_tokens, total_tokens, requests_delta, status_code, latency_ms, note, created_at)
     VALUES (?, 'reset', '', 0, 0, 0, 0, 200, 0, ?, ?)`
  );

  for (const acc of due) {
    updateStmt.run(nowIso, acc.id);
    insertLogStmt.run(acc.id, 'Auto-reset triggered after quota window expired', nowIso);
  }

  // Also auto-reset any individual model quotas whose window has expired
  db.prepare(
    `UPDATE model_quotas
     SET tokens_used = 0,
         requests_used = 0,
         status = 'active',
         quota_reset_at = NULL,
         updated_at = ?
     WHERE quota_reset_at IS NOT NULL
       AND quota_reset_at <= ?
       AND status IN ('active', 'cooldown', 'exhausted')`
  ).run(nowIso, nowIso);

  // Also auto-refresh any Antigravity Weekly / 5-Hour quota pool whose refresh_at has passed
  db.prepare(
    `UPDATE quota_pools
     SET remaining_percent = 100,
         refresh_at = NULL,
         updated_at = ?
     WHERE refresh_at IS NOT NULL
       AND refresh_at <= ?`
  ).run(nowIso, nowIso);
}

export function formatAccount(row) {
  if (!row) return null;
  const tokenLimit = Math.max(0, Number(row.token_limit) || 0);
  const tokensUsed = Math.max(0, Number(row.tokens_used) || 0);
  const tokensRemaining = Math.max(0, tokenLimit - tokensUsed);
  const tokenUsagePercent =
    tokenLimit > 0 ? Math.min(100, Math.round((tokensUsed / tokenLimit) * 1000) / 10) : 0;

  const requestsLimit = Math.max(0, Number(row.requests_limit) || 0);
  const requestsUsed = Math.max(0, Number(row.requests_used) || 0);
  const requestsRemaining = Math.max(0, requestsLimit - requestsUsed);
  const requestUsagePercent =
    requestsLimit > 0 ? Math.min(100, Math.round((requestsUsed / requestsLimit) * 1000) / 10) : 0;

  let daysUntilRenewal = null;
  if (row.renewal_date) {
    const renewalMs = new Date(`${row.renewal_date}T23:59:59`).getTime();
    if (!Number.isNaN(renewalMs)) {
      daysUntilRenewal = Math.ceil((renewalMs - Date.now()) / (1000 * 60 * 60 * 24));
    }
  }

  let modelRows = db
    .prepare('SELECT * FROM model_quotas WHERE account_id = ? ORDER BY id ASC')
    .all(row.id);

  if (modelRows.length === 0) {
    seedDefaultModelQuotas(row);
    modelRows = db
      .prepare('SELECT * FROM model_quotas WHERE account_id = ? ORDER BY id ASC')
      .all(row.id);
  }

  let poolRows = db
    .prepare('SELECT * FROM quota_pools WHERE account_id = ? ORDER BY id ASC')
    .all(row.id);

  if (poolRows.length < 4) {
    seedDefaultQuotaPools(row);
    poolRows = db
      .prepare('SELECT * FROM quota_pools WHERE account_id = ? ORDER BY id ASC')
      .all(row.id);
  }

  return {
    id: row.id,
    label: row.label,
    email: row.email || '',
    account_type: row.account_type,
    plan_tier: row.plan_tier,
    status: row.status,
    token_limit: tokenLimit,
    tokens_used: tokensUsed,
    prompt_tokens_used: Number(row.prompt_tokens_used) || 0,
    output_tokens_used: Number(row.output_tokens_used) || 0,
    tokens_remaining: tokensRemaining,
    token_usage_percent: tokenUsagePercent,
    requests_limit: requestsLimit,
    requests_used: requestsUsed,
    requests_remaining: requestsRemaining,
    request_usage_percent: requestUsagePercent,
    quota_window_hours: Number(row.quota_window_hours) || 5,
    quota_reset_at: row.quota_reset_at || null,
    auto_reset: Boolean(row.auto_reset),
    renewal_date: row.renewal_date || null,
    days_until_renewal: daysUntilRenewal,
    monthly_cost: Number(row.monthly_cost) || 0,
    has_api_key: Boolean(row.api_key && row.api_key.trim().length > 0),
    api_key_masked: maskApiKey(row.api_key),
    preferred_model: row.preferred_model || 'gemini-2.5-pro',
    last_checked_at: row.last_checked_at || null,
    last_health_status: row.last_health_status || 'untested',
    last_health_message: row.last_health_message || '',
    tags: row.tags
      ? row.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [],
    notes: row.notes || '',
    models: modelRows.map(formatModelQuota),
    quota_pools: poolRows.map((p) => ({
      id: p.id,
      pool_key: p.pool_key,
      group_name: p.group_name,
      window_type: p.window_type,
      label: p.label,
      remaining_percent: Math.min(100, Math.max(0, Math.round(Number(p.remaining_percent) || 0))),
      refresh_at: p.refresh_at || null,
      updated_at: p.updated_at,
    })),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}
