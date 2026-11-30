import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  db,
  formatAccount,
  formatModelQuota,
  processAutoResets,
  computeNextResetIso,
  seedDefaultModelQuotas,
  DEFAULT_TRACKED_MODELS,
} from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3456;
const GEMINI_UPSTREAM = 'https://generativelanguage.googleapis.com';

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

function getAccountRow(id) {
  return db.prepare('SELECT * FROM accounts WHERE id = ?').get(Number(id));
}

function recordUsageAndUpdateAccount(accountRow, {
  source = 'manual',
  model = '',
  promptTokens = 0,
  outputTokens = 0,
  totalTokens = 0,
  requestsDelta = 1,
  statusCode = 200,
  latencyMs = 0,
  note = '',
  markCooldown = false,
  cooldownMinutes = null,
}) {
  const nowIso = new Date().toISOString();
  const pTokens = Math.max(0, Number(promptTokens) || 0);
  const oTokens = Math.max(0, Number(outputTokens) || 0);
  const tTokens = Math.max(0, Number(totalTokens) || pTokens + oTokens);
  const reqDelta = Math.max(0, Number(requestsDelta) || 0);

  const newTokensUsed = (Number(accountRow.tokens_used) || 0) + tTokens;
  const newPromptUsed = (Number(accountRow.prompt_tokens_used) || 0) + pTokens;
  const newOutputUsed = (Number(accountRow.output_tokens_used) || 0) + oTokens;
  const newRequestsUsed = (Number(accountRow.requests_used) || 0) + reqDelta;

  let nextStatus = accountRow.status;
  let nextResetAt = accountRow.quota_reset_at;

  // Start the rolling window timer on first usage if not already running
  if (!nextResetAt && (tTokens > 0 || reqDelta > 0)) {
    nextResetAt = computeNextResetIso(accountRow.quota_window_hours);
  }

  if (markCooldown || statusCode === 429) {
    nextStatus = 'cooldown';
    if (Number(cooldownMinutes) > 0) {
      nextResetAt = new Date(Date.now() + Number(cooldownMinutes) * 60 * 1000).toISOString();
    } else if (!nextResetAt) {
      nextResetAt = computeNextResetIso(accountRow.quota_window_hours);
    }
  } else if (
    (Number(accountRow.token_limit) > 0 && newTokensUsed >= Number(accountRow.token_limit)) ||
    (Number(accountRow.requests_limit) > 0 && newRequestsUsed >= Number(accountRow.requests_limit))
  ) {
    nextStatus = 'exhausted';
    if (!nextResetAt) {
      nextResetAt = computeNextResetIso(accountRow.quota_window_hours);
    }
  }

  db.prepare(
    `UPDATE accounts
     SET tokens_used = ?,
         prompt_tokens_used = ?,
         output_tokens_used = ?,
         requests_used = ?,
         status = ?,
         quota_reset_at = ?,
         updated_at = ?
     WHERE id = ?`
  ).run(
    newTokensUsed,
    newPromptUsed,
    newOutputUsed,
    newRequestsUsed,
    nextStatus,
    nextResetAt,
    nowIso,
    accountRow.id
  );

  db.prepare(
    `INSERT INTO usage_logs (
       account_id, source, model, prompt_tokens, output_tokens,
       total_tokens, requests_delta, status_code, latency_ms, note, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    accountRow.id,
    source,
    model || accountRow.preferred_model || '',
    pTokens,
    oTokens,
    tTokens,
    reqDelta,
    statusCode,
    Math.max(0, Math.round(Number(latencyMs) || 0)),
    note || '',
    nowIso
  );

  // Also update per-model quota row for this specific model
  const targetModelId = String(model || accountRow.preferred_model || '').trim();
  if (targetModelId) {
    let mq = db
      .prepare('SELECT * FROM model_quotas WHERE account_id = ? AND model_id = ?')
      .get(accountRow.id, targetModelId);

    if (!mq) {
      db.prepare(
        `INSERT INTO model_quotas (
           account_id, model_id, display_name, status,
           token_limit, tokens_used, requests_limit, requests_used,
           quota_window_hours, quota_reset_at, updated_at
         ) VALUES (?, ?, ?, 'active', ?, 0, ?, 0, ?, NULL, ?)`
      ).run(
        accountRow.id,
        targetModelId,
        targetModelId,
        Math.max(0, Number(accountRow.token_limit) || 1000000),
        Math.max(0, Number(accountRow.requests_limit) || 100),
        Number(accountRow.quota_window_hours) || 5,
        nowIso
      );
      mq = db
        .prepare('SELECT * FROM model_quotas WHERE account_id = ? AND model_id = ?')
        .get(accountRow.id, targetModelId);
    }

    if (mq) {
      const nextModelTokens = (Number(mq.tokens_used) || 0) + tTokens;
      const nextModelReqs = (Number(mq.requests_used) || 0) + reqDelta;
      let nextModelStatus = mq.status || 'active';
      let nextModelReset = mq.quota_reset_at;

      if (!nextModelReset && (tTokens > 0 || reqDelta > 0)) {
        nextModelReset = computeNextResetIso(mq.quota_window_hours);
      }

      if (markCooldown || statusCode === 429) {
        nextModelStatus = 'cooldown';
        if (Number(cooldownMinutes) > 0) {
          nextModelReset = new Date(Date.now() + Number(cooldownMinutes) * 60 * 1000).toISOString();
        } else if (!nextModelReset) {
          nextModelReset = computeNextResetIso(mq.quota_window_hours);
        }
      } else if (
        (Number(mq.token_limit) > 0 && nextModelTokens >= Number(mq.token_limit)) ||
        (Number(mq.requests_limit) > 0 && nextModelReqs >= Number(mq.requests_limit))
      ) {
        nextModelStatus = 'exhausted';
        if (!nextModelReset) {
          nextModelReset = computeNextResetIso(mq.quota_window_hours);
        }
      }

      db.prepare(
        `UPDATE model_quotas
         SET tokens_used = ?,
             requests_used = ?,
             status = ?,
             quota_reset_at = ?,
             updated_at = ?
         WHERE id = ?`
      ).run(nextModelTokens, nextModelReqs, nextModelStatus, nextModelReset, nowIso, mq.id);
    }
  }

  return formatAccount(getAccountRow(accountRow.id));
}

// --- Health ---
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// --- Dashboard Summary ---
app.get('/api/summary', (_req, res) => {
  processAutoResets();
  const rows = db.prepare('SELECT * FROM accounts ORDER BY id DESC').all();
  const accounts = rows.map(formatAccount);

  const counts = {
    total: accounts.length,
    active: 0,
    cooldown: 0,
    exhausted: 0,
    paused: 0,
    expired: 0,
    with_api_key: 0,
  };

  let totalTokenLimit = 0;
  let totalTokensUsed = 0;
  let totalTokensRemaining = 0;
  let totalMonthlyCost = 0;
  const upcomingRenewals = [];

  for (const acc of accounts) {
    if (counts[acc.status] !== undefined) counts[acc.status] += 1;
    if (acc.has_api_key) counts.with_api_key += 1;
    totalTokenLimit += acc.token_limit;
    totalTokensUsed += acc.tokens_used;
    if (acc.status === 'active') {
      totalTokensRemaining += acc.tokens_remaining;
    }
    totalMonthlyCost += acc.monthly_cost;

    if (acc.days_until_renewal !== null && acc.days_until_renewal <= 7) {
      upcomingRenewals.push({
        id: acc.id,
        label: acc.label,
        email: acc.email,
        renewal_date: acc.renewal_date,
        days_until_renewal: acc.days_until_renewal,
      });
    }
  }

  // Pick best available active account by highest remaining tokens
  const activeSorted = accounts
    .filter((a) => a.status === 'active' && a.tokens_remaining > 0)
    .sort((a, b) => b.tokens_remaining - a.tokens_remaining);
  const bestAvailable = activeSorted[0] || null;

  // Today's logged usage
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayStats = db
    .prepare(
      `SELECT COALESCE(SUM(total_tokens), 0) AS tokens_today,
              COALESCE(SUM(requests_delta), 0) AS requests_today
       FROM usage_logs
       WHERE created_at >= ?`
    )
    .get(todayStart.toISOString());

  // Aggregate per-model summary across the fleet
  const modelMap = new Map();
  for (const acc of accounts) {
    for (const m of acc.models || []) {
      const key = m.model_id;
      if (!modelMap.has(key)) {
        modelMap.set(key, {
          model_id: m.model_id,
          display_name: m.display_name || m.model_id,
          accounts_count: 0,
          active_count: 0,
          cooldown_count: 0,
          exhausted_count: 0,
          total_limit: 0,
          total_used: 0,
          active_remaining: 0,
          best_account: null,
          entries: [],
        });
      }
      const bucket = modelMap.get(key);
      bucket.accounts_count += 1;
      bucket.total_limit += m.token_limit;
      bucket.total_used += m.tokens_used;
      const isEffectivelyActive = acc.status === 'active' && m.status === 'active';
      if (isEffectivelyActive) {
        bucket.active_count += 1;
        bucket.active_remaining += m.tokens_remaining;
      } else if (m.status === 'cooldown' || acc.status === 'cooldown') {
        bucket.cooldown_count += 1;
      } else if (m.status === 'exhausted' || acc.status === 'exhausted') {
        bucket.exhausted_count += 1;
      }

      bucket.entries.push({
        model_quota_id: m.id,
        account_id: acc.id,
        account_label: acc.label,
        account_email: acc.email,
        account_status: acc.status,
        status: m.status,
        token_limit: m.token_limit,
        tokens_used: m.tokens_used,
        tokens_remaining: m.tokens_remaining,
        remaining_percent: m.remaining_percent,
        requests_used: m.requests_used,
        requests_limit: m.requests_limit,
        quota_window_hours: m.quota_window_hours,
        quota_reset_at: m.quota_reset_at,
      });
    }
  }

  const modelsOverview = Array.from(modelMap.values()).map((b) => {
    b.entries.sort((a, c) => c.tokens_remaining - a.tokens_remaining);
    const best = b.entries.find(
      (e) => e.account_status === 'active' && e.status === 'active' && e.tokens_remaining > 0
    );
    b.best_account = best
      ? {
          account_id: best.account_id,
          account_label: best.account_label,
          tokens_remaining: best.tokens_remaining,
          remaining_percent: best.remaining_percent,
        }
      : null;
    b.overall_remaining_percent =
      b.total_limit > 0 ? Math.round((b.active_remaining / b.total_limit) * 1000) / 10 : 0;
    return b;
  });

  res.json({
    counts,
    tokens: {
      total_limit: totalTokenLimit,
      total_used: totalTokensUsed,
      active_remaining: totalTokensRemaining,
      overall_remaining_percent:
        totalTokenLimit > 0
          ? Math.round((totalTokensRemaining / totalTokenLimit) * 1000) / 10
          : 0,
      logged_today: Number(todayStats?.tokens_today) || 0,
      requests_today: Number(todayStats?.requests_today) || 0,
    },
    total_monthly_cost: Math.round(totalMonthlyCost * 100) / 100,
    upcoming_renewals: upcomingRenewals.sort(
      (a, b) => a.days_until_renewal - b.days_until_renewal
    ),
    best_available: bestAvailable
      ? {
          id: bestAvailable.id,
          label: bestAvailable.label,
          email: bestAvailable.email,
          tokens_remaining: bestAvailable.tokens_remaining,
          token_usage_percent: bestAvailable.token_usage_percent,
          has_api_key: bestAvailable.has_api_key,
        }
      : null,
    models_overview: modelsOverview,
  });
});

// --- Accounts CRUD ---
app.get('/api/accounts', (_req, res) => {
  processAutoResets();
  const rows = db.prepare('SELECT * FROM accounts ORDER BY id DESC').all();
  res.json(rows.map(formatAccount));
});

app.post('/api/accounts', (req, res) => {
  const body = req.body || {};
  const label = String(body.label || '').trim();
  if (!label) {
    return res.status(400).json({ error: 'Account label is required.' });
  }

  const nowIso = new Date().toISOString();
  const tagsStr = Array.isArray(body.tags)
    ? body.tags.map((t) => String(t).trim()).filter(Boolean).join(',')
    : String(body.tags || '').trim();

  const stmt = db.prepare(`
    INSERT INTO accounts (
      label, email, account_type, plan_tier, status,
      token_limit, tokens_used, prompt_tokens_used, output_tokens_used,
      requests_limit, requests_used, quota_window_hours, quota_reset_at,
      auto_reset, renewal_date, monthly_cost, api_key, preferred_model,
      last_checked_at, last_health_status, last_health_message,
      tags, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    label,
    String(body.email || '').trim(),
    body.account_type || 'ai_pro',
    String(body.plan_tier || 'Google AI Pro').trim(),
    body.status || 'active',
    Math.max(0, Number(body.token_limit ?? 1000000)),
    Math.max(0, Number(body.tokens_used ?? 0)),
    Math.max(0, Number(body.prompt_tokens_used ?? 0)),
    Math.max(0, Number(body.output_tokens_used ?? 0)),
    Math.max(0, Number(body.requests_limit ?? 100)),
    Math.max(0, Number(body.requests_used ?? 0)),
    Number(body.quota_window_hours) > 0 ? Number(body.quota_window_hours) : 5,
    body.quota_reset_at || null,
    body.auto_reset === false ? 0 : 1,
    body.renewal_date || null,
    Math.max(0, Number(body.monthly_cost ?? 19.99)),
    String(body.api_key || '').trim(),
    String(body.preferred_model || 'gemini-2.5-pro').trim(),
    body.last_checked_at || null,
    String(body.last_health_status || 'untested').trim(),
    String(body.last_health_message || '').trim(),
    tagsStr,
    String(body.notes || '').trim(),
    nowIso,
    nowIso
  );

  const created = formatAccount(getAccountRow(result.lastInsertRowid));
  res.status(201).json(created);
});

// --- Auto-Detect / Inspect Gemini API Key ---
app.post('/api/accounts/inspect-key', async (req, res) => {
  const rawKey = String(req.body?.api_key || '').trim();
  if (!rawKey) {
    return res.status(400).json({ error: 'API key is required.' });
  }

  const startedAt = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const url = `${GEMINI_UPSTREAM}/v1beta/models?pageSize=100&key=${encodeURIComponent(rawKey)}`;
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    const latencyMs = Date.now() - startedAt;
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const msg =
        data?.error?.message ||
        (response.status === 429
          ? 'Rate limited (429 Too Many Requests)'
          : `Invalid or restricted API key (HTTP ${response.status})`);
      return res.status(response.status).json({
        valid: false,
        health_status: response.status === 429 ? 'rate_limited' : 'invalid_key',
        latency_ms: latencyMs,
        error: msg,
      });
    }

    const allModels = Array.isArray(data?.models) ? data.models : [];
    const generativeModels = allModels
      .filter((m) =>
        Array.isArray(m.supportedGenerationMethods)
          ? m.supportedGenerationMethods.includes('generateContent')
          : true
      )
      .map((m) => ({
        id: String(m.name || '').replace(/^models\//, ''),
        displayName: m.displayName || String(m.name || '').replace(/^models\//, ''),
        inputTokenLimit: Number(m.inputTokenLimit) || 0,
        outputTokenLimit: Number(m.outputTokenLimit) || 0,
      }))
      .filter((m) => m.id);

    const priority = [
      'gemini-2.5-pro',
      'gemini-2.5-flash',
      'gemini-2.0-flash',
      'gemini-1.5-pro',
      'gemini-1.5-flash',
    ];
    let recommended = null;
    for (const p of priority) {
      const hit = generativeModels.find((m) => m.id === p || m.id.startsWith(`${p}-`));
      if (hit) {
        recommended = hit;
        break;
      }
    }
    if (!recommended) {
      recommended =
        generativeModels.find((m) => m.id.includes('gemini')) ||
        generativeModels[0] || {
          id: 'gemini-2.5-flash',
          displayName: 'Gemini 2.5 Flash',
          inputTokenLimit: 1000000,
          outputTokenLimit: 65536,
        };
    }

    const suffix = rawKey.length >= 4 ? rawKey.slice(-4) : rawKey;
    return res.json({
      valid: true,
      health_status: 'ok',
      health_message: `Verified (${generativeModels.length} models unlocked)`,
      checked_at: new Date().toISOString(),
      latency_ms: latencyMs,
      models_count: generativeModels.length,
      recommended_model: recommended.id,
      models: generativeModels.slice(0, 40),
      suggested: {
        label: `Gemini API ••••${suffix}`,
        account_type: 'api_key',
        plan_tier: 'Gemini API',
        token_limit: recommended.inputTokenLimit || 1000000,
        requests_limit: 1500,
        quota_window_hours: 24,
        monthly_cost: 0,
        preferred_model: recommended.id,
      },
    });
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const msg =
      err?.name === 'AbortError'
        ? 'Request to Google Gemini API timed out (10s)'
        : err.message || 'Network error while verifying API key';
    return res.status(502).json({
      valid: false,
      health_status: 'error',
      latency_ms: latencyMs,
      error: msg,
    });
  }
});

app.put('/api/accounts/:id', (req, res) => {
  const existing = getAccountRow(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Account not found.' });
  }

  const body = req.body || {};
  const nowIso = new Date().toISOString();
  const tagsStr =
    body.tags === undefined
      ? existing.tags
      : Array.isArray(body.tags)
        ? body.tags.map((t) => String(t).trim()).filter(Boolean).join(',')
        : String(body.tags || '').trim();

  // Only overwrite api_key if explicitly provided (non-undefined)
  const nextApiKey =
    body.api_key === undefined ? existing.api_key : String(body.api_key || '').trim();

  db.prepare(`
    UPDATE accounts
    SET label = ?,
        email = ?,
        account_type = ?,
        plan_tier = ?,
        status = ?,
        token_limit = ?,
        tokens_used = ?,
        requests_limit = ?,
        requests_used = ?,
        quota_window_hours = ?,
        quota_reset_at = ?,
        auto_reset = ?,
        renewal_date = ?,
        monthly_cost = ?,
        api_key = ?,
        preferred_model = ?,
        tags = ?,
        notes = ?,
        updated_at = ?
    WHERE id = ?
  `).run(
    body.label !== undefined ? String(body.label).trim() || existing.label : existing.label,
    body.email !== undefined ? String(body.email).trim() : existing.email,
    body.account_type ?? existing.account_type,
    body.plan_tier !== undefined ? String(body.plan_tier).trim() : existing.plan_tier,
    body.status ?? existing.status,
    body.token_limit !== undefined ? Math.max(0, Number(body.token_limit)) : existing.token_limit,
    body.tokens_used !== undefined ? Math.max(0, Number(body.tokens_used)) : existing.tokens_used,
    body.requests_limit !== undefined
      ? Math.max(0, Number(body.requests_limit))
      : existing.requests_limit,
    body.requests_used !== undefined
      ? Math.max(0, Number(body.requests_used))
      : existing.requests_used,
    body.quota_window_hours !== undefined && Number(body.quota_window_hours) > 0
      ? Number(body.quota_window_hours)
      : existing.quota_window_hours,
    body.quota_reset_at !== undefined ? body.quota_reset_at || null : existing.quota_reset_at,
    body.auto_reset !== undefined ? (body.auto_reset ? 1 : 0) : existing.auto_reset,
    body.renewal_date !== undefined ? body.renewal_date || null : existing.renewal_date,
    body.monthly_cost !== undefined ? Math.max(0, Number(body.monthly_cost)) : existing.monthly_cost,
    nextApiKey,
    body.preferred_model !== undefined
      ? String(body.preferred_model).trim()
      : existing.preferred_model,
    tagsStr,
    body.notes !== undefined ? String(body.notes).trim() : existing.notes,
    nowIso,
    existing.id
  );

  res.json(formatAccount(getAccountRow(existing.id)));
});

app.delete('/api/accounts/:id', (req, res) => {
  const existing = getAccountRow(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  db.prepare('DELETE FROM accounts WHERE id = ?').run(existing.id);
  res.json({ deleted: true, id: existing.id });
});

// --- Manual / Quick Usage Logging ---
app.post('/api/accounts/:id/log-usage', (req, res) => {
  const existing = getAccountRow(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  const body = req.body || {};
  const updated = recordUsageAndUpdateAccount(existing, {
    source: 'manual',
    model: body.model || existing.preferred_model,
    promptTokens: body.prompt_tokens || 0,
    outputTokens: body.output_tokens || 0,
    totalTokens: body.total_tokens || 0,
    requestsDelta: body.requests_delta !== undefined ? body.requests_delta : 1,
    statusCode: body.mark_cooldown ? 429 : 200,
    note: body.note || (body.mark_cooldown ? 'Marked on cooldown manually' : 'Manual usage log'),
    markCooldown: Boolean(body.mark_cooldown),
    cooldownMinutes: body.cooldown_minutes,
  });
  res.json(updated);
});

// --- Reset Quota Window ---
app.post('/api/accounts/:id/reset-quota', (req, res) => {
  const existing = getAccountRow(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE accounts
     SET tokens_used = 0,
         prompt_tokens_used = 0,
         output_tokens_used = 0,
         requests_used = 0,
         status = 'active',
         quota_reset_at = NULL,
         updated_at = ?
     WHERE id = ?`
  ).run(nowIso, existing.id);

  db.prepare(
    `UPDATE model_quotas
     SET tokens_used = 0,
         requests_used = 0,
         status = 'active',
         quota_reset_at = NULL,
         updated_at = ?
     WHERE account_id = ?`
  ).run(nowIso, existing.id);

  db.prepare(
    `UPDATE quota_pools
     SET remaining_percent = 100,
         refresh_at = NULL,
         updated_at = ?
     WHERE account_id = ?`
  ).run(nowIso, existing.id);

  db.prepare(
    `INSERT INTO usage_logs (account_id, source, model, prompt_tokens, output_tokens, total_tokens, requests_delta, status_code, latency_ms, note, created_at)
     VALUES (?, 'reset', '', 0, 0, 0, 0, 200, 0, ?, ?)`
  ).run(existing.id, 'Manual quota reset (all pools & models)', nowIso);

  res.json(formatAccount(getAccountRow(existing.id)));
});

// --- Antigravity Weekly / 5-Hour Quota Pool Sync ---
app.post('/api/accounts/:id/pools/:poolKey', (req, res) => {
  const existing = getAccountRow(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  const poolKey = String(req.params.poolKey || '').trim();
  const formatted = formatAccount(existing); // ensures pools are seeded
  const pool = db
    .prepare('SELECT * FROM quota_pools WHERE account_id = ? AND pool_key = ?')
    .get(existing.id, poolKey);
  if (!pool) {
    return res.status(404).json({ error: `Quota pool "${poolKey}" not found.` });
  }

  const body = req.body || {};
  const pct = Math.min(100, Math.max(0, Math.round(Number(body.remaining_percent ?? 100))));
  const days = Math.max(0, Number(body.days) || 0);
  const hours = Math.max(0, Number(body.hours) || 0);
  const minutes = Math.max(0, Number(body.minutes) || 0);
  const totalMs = (days * 86400 + hours * 3600 + minutes * 60) * 1000;
  const nowIso = new Date().toISOString();

  let refreshAt = null;
  if (pct < 100) {
    if (totalMs > 0) {
      refreshAt = new Date(Date.now() + totalMs).toISOString();
    } else if (pool.refresh_at) {
      refreshAt = pool.refresh_at;
    } else {
      const defaultHours = pool.window_type === 'weekly' ? 168 : 5;
      refreshAt = new Date(Date.now() + defaultHours * 3600 * 1000).toISOString();
    }
  }

  db.prepare(
    `UPDATE quota_pools
     SET remaining_percent = ?,
         refresh_at = ?,
         updated_at = ?
     WHERE id = ?`
  ).run(pct, refreshAt, nowIso, pool.id);

  // Sync account-level status & remaining tokens roughly from the 5h & weekly pools
  const pools = db
    .prepare('SELECT remaining_percent, refresh_at FROM quota_pools WHERE account_id = ?')
    .all(existing.id);
  const avgPct =
    pools.length > 0
      ? pools.reduce((sum, p) => sum + Number(p.remaining_percent), 0) / pools.length
      : 100;
  const nextTokensUsed = Math.round((Number(existing.token_limit) || 1000000) * ((100 - avgPct) / 100));
  const allExhausted = pools.length > 0 && pools.every((p) => Number(p.remaining_percent) <= 0);
  const nextStatus = allExhausted ? 'exhausted' : existing.status === 'exhausted' ? 'active' : existing.status;

  db.prepare(
    `UPDATE accounts
     SET tokens_used = ?,
         status = ?,
         updated_at = ?
     WHERE id = ?`
  ).run(nextTokensUsed, nextStatus, nowIso, existing.id);

  db.prepare(
    `INSERT INTO usage_logs (account_id, source, model, prompt_tokens, output_tokens, total_tokens, requests_delta, status_code, latency_ms, note, created_at)
     VALUES (?, 'manual', ?, 0, 0, 0, 0, 200, 0, ?, ?)`
  ).run(
    existing.id,
    pool.group_name,
    `Synced ${pool.group_name} — ${pool.label} to ${pct}%`,
    nowIso
  );

  res.json(formatAccount(getAccountRow(existing.id)));
});

// --- Per-Model Quota Management ---
app.post('/api/accounts/:id/models', (req, res) => {
  const existing = getAccountRow(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  const body = req.body || {};
  const modelId = String(body.model_id || '').trim();
  if (!modelId) {
    return res.status(400).json({ error: 'Model ID is required.' });
  }
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO model_quotas (
       account_id, model_id, display_name, status,
       token_limit, tokens_used, requests_limit, requests_used,
       quota_window_hours, quota_reset_at, updated_at
     ) VALUES (?, ?, ?, 'active', ?, 0, ?, 0, ?, NULL, ?)
     ON CONFLICT(account_id, model_id) DO UPDATE SET
       display_name = excluded.display_name,
       token_limit = excluded.token_limit,
       requests_limit = excluded.requests_limit,
       quota_window_hours = excluded.quota_window_hours,
       updated_at = excluded.updated_at`
  ).run(
    existing.id,
    modelId,
    String(body.display_name || modelId).trim(),
    Math.max(0, Number(body.token_limit ?? existing.token_limit ?? 1000000)),
    Math.max(0, Number(body.requests_limit ?? existing.requests_limit ?? 100)),
    Number(body.quota_window_hours) > 0
      ? Number(body.quota_window_hours)
      : Number(existing.quota_window_hours) || 5,
    nowIso
  );

  res.status(201).json(formatAccount(getAccountRow(existing.id)));
});

app.delete('/api/accounts/:id/models/:modelQuotaId', (req, res) => {
  const existing = getAccountRow(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  db.prepare('DELETE FROM model_quotas WHERE id = ? AND account_id = ?').run(
    Number(req.params.modelQuotaId),
    existing.id
  );
  res.json(formatAccount(getAccountRow(existing.id)));
});

app.post('/api/accounts/:id/models/:modelQuotaId/reset', (req, res) => {
  const existing = getAccountRow(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  const mq = db
    .prepare('SELECT * FROM model_quotas WHERE id = ? AND account_id = ?')
    .get(Number(req.params.modelQuotaId), existing.id);
  if (!mq) {
    return res.status(404).json({ error: 'Model quota not found.' });
  }

  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE model_quotas
     SET tokens_used = 0,
         requests_used = 0,
         status = 'active',
         quota_reset_at = NULL,
         updated_at = ?
     WHERE id = ?`
  ).run(nowIso, mq.id);

  db.prepare(
    `INSERT INTO usage_logs (account_id, source, model, prompt_tokens, output_tokens, total_tokens, requests_delta, status_code, latency_ms, note, created_at)
     VALUES (?, 'reset', ?, 0, 0, 0, 0, 200, 0, ?, ?)`
  ).run(existing.id, mq.model_id, `Reset quota for ${mq.model_id}`, nowIso);

  res.json(formatAccount(getAccountRow(existing.id)));
});

// Apply full Antigravity model lineup to an account
app.post('/api/accounts/:id/models/apply-antigravity', (req, res) => {
  const existing = getAccountRow(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  const nowIso = new Date().toISOString();
  const windowHours = Number(existing.quota_window_hours) || 5;
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO model_quotas (
      account_id, model_id, display_name, status,
      token_limit, tokens_used, requests_limit, requests_used,
      quota_window_hours, quota_reset_at, updated_at
    ) VALUES (?, ?, ?, 'active', ?, 0, ?, 0, ?, NULL, ?)
  `);
  for (const m of DEFAULT_TRACKED_MODELS) {
    stmt.run(existing.id, m.model_id, m.display_name, m.token_limit, m.requests_limit, windowHours, nowIso);
  }
  res.json(formatAccount(getAccountRow(existing.id)));
});

// Directly sync a model's remaining % (Antigravity-style quota sync)
app.post('/api/accounts/:id/models/:modelQuotaId/set-quota', (req, res) => {
  const existing = getAccountRow(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  const mq = db
    .prepare('SELECT * FROM model_quotas WHERE id = ? AND account_id = ?')
    .get(Number(req.params.modelQuotaId), existing.id);
  if (!mq) {
    return res.status(404).json({ error: 'Model quota not found.' });
  }

  const body = req.body || {};
  const remainingPct = Math.min(100, Math.max(0, Number(body.remaining_percent ?? 100)));
  const tokenLimit = Math.max(1, Number(mq.token_limit) || 1000000);
  const nextTokensUsed = Math.round(tokenLimit * ((100 - remainingPct) / 100));
  const nowIso = new Date().toISOString();

  let nextStatus = 'active';
  if (body.mark_cooldown) {
    nextStatus = 'cooldown';
  } else if (remainingPct <= 0) {
    nextStatus = 'exhausted';
  }

  let nextResetAt = mq.quota_reset_at;
  if (remainingPct >= 100 && !body.mark_cooldown) {
    nextResetAt = null;
  } else if (Number(body.reset_in_minutes) > 0) {
    nextResetAt = new Date(Date.now() + Number(body.reset_in_minutes) * 60 * 1000).toISOString();
  } else if (!nextResetAt) {
    nextResetAt = computeNextResetIso(mq.quota_window_hours || 5);
  }

  db.prepare(
    `UPDATE model_quotas
     SET tokens_used = ?,
         status = ?,
         quota_reset_at = ?,
         updated_at = ?
     WHERE id = ?`
  ).run(nextTokensUsed, nextStatus, nextResetAt, nowIso, mq.id);

  // Sync account-level tokens_used to reflect average usage across tracked models if requested
  const allModels = db
    .prepare('SELECT token_limit, tokens_used FROM model_quotas WHERE account_id = ?')
    .all(existing.id);
  if (allModels.length > 0) {
    const avgUsedRatio =
      allModels.reduce(
        (acc, row) => acc + (Number(row.token_limit) > 0 ? Number(row.tokens_used) / Number(row.token_limit) : 0),
        0
      ) / allModels.length;
    const syncedAccountUsed = Math.round((Number(existing.token_limit) || 1000000) * avgUsedRatio);
    db.prepare('UPDATE accounts SET tokens_used = ?, updated_at = ? WHERE id = ?').run(
      syncedAccountUsed,
      nowIso,
      existing.id
    );
  }

  db.prepare(
    `INSERT INTO usage_logs (account_id, source, model, prompt_tokens, output_tokens, total_tokens, requests_delta, status_code, latency_ms, note, created_at)
     VALUES (?, 'manual', ?, 0, 0, ?, 0, ?, 0, ?, ?)`
  ).run(
    existing.id,
    mq.model_id,
    Math.max(0, nextTokensUsed - (Number(mq.tokens_used) || 0)),
    nextStatus === 'cooldown' ? 429 : 200,
    body.note || `Synced ${mq.display_name || mq.model_id} to ${remainingPct}% remaining`,
    nowIso
  );

  res.json(formatAccount(getAccountRow(existing.id)));
});

// --- Live Gemini API Key Health Check ---
app.post('/api/accounts/:id/health-check', async (req, res) => {
  const existing = getAccountRow(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  if (!existing.api_key || !existing.api_key.trim()) {
    return res.status(400).json({ error: 'No Gemini API key configured for this account.' });
  }

  const startedAt = Date.now();
  const nowIso = new Date().toISOString();
  let healthStatus = 'error';
  let healthMessage = '';
  let httpStatus = 0;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const url = `${GEMINI_UPSTREAM}/v1beta/models?pageSize=1&key=${encodeURIComponent(existing.api_key.trim())}`;
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    httpStatus = response.status;

    if (response.ok) {
      healthStatus = 'ok';
      healthMessage = 'API key valid & reachable';
    } else if (response.status === 429) {
      healthStatus = 'rate_limited';
      healthMessage = '429 Too Many Requests (Rate limited)';
    } else if (response.status === 400 || response.status === 401 || response.status === 403) {
      healthStatus = 'invalid_key';
      const errData = await response.json().catch(() => ({}));
      healthMessage = errData?.error?.message || `HTTP ${response.status} — Invalid or restricted key`;
    } else {
      healthStatus = 'error';
      healthMessage = `Upstream returned HTTP ${response.status}`;
    }
  } catch (err) {
    healthStatus = 'error';
    healthMessage = err?.name === 'AbortError' ? 'Request timed out (10s)' : err.message || 'Network error';
  }

  const latencyMs = Date.now() - startedAt;

  db.prepare(
    `UPDATE accounts
     SET last_checked_at = ?,
         last_health_status = ?,
         last_health_message = ?,
         updated_at = ?
     WHERE id = ?`
  ).run(nowIso, healthStatus, healthMessage, nowIso, existing.id);

  db.prepare(
    `INSERT INTO usage_logs (account_id, source, model, prompt_tokens, output_tokens, total_tokens, requests_delta, status_code, latency_ms, note, created_at)
     VALUES (?, 'health_check', '', 0, 0, 0, 0, ?, ?, ?, ?)`
  ).run(existing.id, httpStatus, latencyMs, healthMessage, nowIso);

  res.json({
    account: formatAccount(getAccountRow(existing.id)),
    health: { status: healthStatus, message: healthMessage, http_status: httpStatus, latency_ms: latencyMs },
  });
});

// --- Live Test Prompt (measures real tokens from Gemini API) ---
app.post('/api/accounts/:id/test-prompt', async (req, res) => {
  const existing = getAccountRow(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  if (!existing.api_key || !existing.api_key.trim()) {
    return res.status(400).json({ error: 'No Gemini API key configured for this account.' });
  }

  const model = String(req.body?.model || existing.preferred_model || 'gemini-2.5-flash').trim();
  const promptText = String(req.body?.prompt || 'Reply with only the word OK.').trim();
  const startedAt = Date.now();

  try {
    const url = `${GEMINI_UPSTREAM}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(existing.api_key.trim())}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }],
      }),
    });
    const latencyMs = Date.now() - startedAt;
    const data = await response.json().catch(() => ({}));

    const usage = data?.usageMetadata || {};
    const promptTokens = Number(usage.promptTokenCount) || 0;
    const outputTokens = Number(usage.candidatesTokenCount) || 0;
    const totalTokens = Number(usage.totalTokenCount) || promptTokens + outputTokens;

    const updated = recordUsageAndUpdateAccount(existing, {
      source: 'proxy',
      model,
      promptTokens,
      outputTokens,
      totalTokens,
      requestsDelta: 1,
      statusCode: response.status,
      latencyMs,
      note: response.ok
        ? 'Dashboard live test prompt'
        : data?.error?.message || `HTTP ${response.status}`,
      markCooldown: response.status === 429,
    });

    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || `Gemini API returned HTTP ${response.status}`,
        account: updated,
      });
    }

    const replyText =
      data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '(empty response)';

    res.json({
      reply: replyText,
      model,
      latency_ms: latencyMs,
      usage: {
        prompt_tokens: promptTokens,
        output_tokens: outputTokens,
        total_tokens: totalTokens,
      },
      account: updated,
    });
  } catch (err) {
    res.status(502).json({ error: err.message || 'Failed to reach Gemini API' });
  }
});

// --- Usage Logs ---
app.get('/api/logs', (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const accountId = req.query.account_id ? Number(req.query.account_id) : null;

  const sql = accountId
    ? `SELECT l.*, a.label AS account_label, a.email AS account_email
       FROM usage_logs l
       JOIN accounts a ON a.id = l.account_id
       WHERE l.account_id = ?
       ORDER BY l.id DESC
       LIMIT ?`
    : `SELECT l.*, a.label AS account_label, a.email AS account_email
       FROM usage_logs l
       JOIN accounts a ON a.id = l.account_id
       ORDER BY l.id DESC
       LIMIT ?`;

  const rows = accountId ? db.prepare(sql).all(accountId, limit) : db.prepare(sql).all(limit);
  res.json(rows);
});

// --- Bulk Import & Export ---
app.get('/api/accounts/export', (req, res) => {
  const includeKeys = req.query.include_keys === 'true';
  const rows = db.prepare('SELECT * FROM accounts ORDER BY id ASC').all();
  const payload = rows.map((r) => {
    const formatted = formatAccount(r);
    if (includeKeys) {
      return { ...formatted, api_key: r.api_key || '' };
    }
    return formatted;
  });
  res.json({ exported_at: new Date().toISOString(), count: payload.length, accounts: payload });
});

app.post('/api/accounts/import', (req, res) => {
  const items = Array.isArray(req.body?.accounts)
    ? req.body.accounts
    : Array.isArray(req.body)
      ? req.body
      : null;

  if (!items) {
    return res.status(400).json({ error: 'Expected an array of accounts.' });
  }

  const nowIso = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO accounts (
      label, email, account_type, plan_tier, status,
      token_limit, tokens_used, requests_limit, requests_used,
      quota_window_hours, auto_reset, renewal_date, monthly_cost,
      api_key, preferred_model, tags, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let imported = 0;
  for (const item of items) {
    const label = String(item?.label || item?.email || '').trim();
    if (!label) continue;
    const tagsStr = Array.isArray(item.tags)
      ? item.tags.join(',')
      : String(item.tags || '').trim();
    stmt.run(
      label,
      String(item.email || '').trim(),
      item.account_type || (item.api_key ? 'both' : 'ai_pro'),
      String(item.plan_tier || 'Google AI Pro').trim(),
      item.status || 'active',
      Math.max(0, Number(item.token_limit ?? 1000000)),
      Math.max(0, Number(item.tokens_used ?? 0)),
      Math.max(0, Number(item.requests_limit ?? 100)),
      Math.max(0, Number(item.requests_used ?? 0)),
      Number(item.quota_window_hours) > 0 ? Number(item.quota_window_hours) : 5,
      item.auto_reset === false ? 0 : 1,
      item.renewal_date || null,
      Math.max(0, Number(item.monthly_cost ?? 19.99)),
      String(item.api_key || '').trim(),
      String(item.preferred_model || 'gemini-2.5-pro').trim(),
      tagsStr,
      String(item.notes || '').trim(),
      nowIso,
      nowIso
    );
    imported += 1;
  }

  res.status(201).json({ imported });
});

// --- Smart Local Gemini API Proxy ---
// Usage:
//   Auto-rotate best active account: POST http://localhost:3001/proxy/v1beta/models/gemini-2.5-flash:generateContent
//   Pin to specific account ID:      POST http://localhost:3001/proxy/account/3/v1beta/models/gemini-2.5-flash:generateContent
app.use('/proxy', async (req, res) => {
  processAutoResets();

  let targetPath = req.url; // e.g. /v1beta/models/... or /account/3/v1beta/models/...
  let pinnedAccountId = req.headers['x-monitor-account-id']
    ? Number(req.headers['x-monitor-account-id'])
    : null;

  const pinnedMatch = targetPath.match(/^\/account\/(\d+)(\/.*)$/);
  if (pinnedMatch) {
    pinnedAccountId = Number(pinnedMatch[1]);
    targetPath = pinnedMatch[2];
  }

  let accountRow = null;
  if (pinnedAccountId) {
    accountRow = getAccountRow(pinnedAccountId);
    if (!accountRow) {
      return res.status(404).json({ error: `Account #${pinnedAccountId} not found.` });
    }
    if (!accountRow.api_key || !accountRow.api_key.trim()) {
      return res.status(400).json({ error: `Account #${pinnedAccountId} has no API key configured.` });
    }
  } else {
    // Auto-select active account with an API key and the most remaining tokens
    const candidates = db
      .prepare(
        `SELECT * FROM accounts
         WHERE status = 'active'
           AND api_key IS NOT NULL
           AND TRIM(api_key) != ''`
      )
      .all();

    candidates.sort((a, b) => {
      const remA = Math.max(0, Number(a.token_limit) - Number(a.tokens_used));
      const remB = Math.max(0, Number(b.token_limit) - Number(b.tokens_used));
      return remB - remA;
    });

    accountRow = candidates[0] || null;
    if (!accountRow) {
      return res.status(503).json({
        error: 'No active Gemini account with an API key is currently available.',
      });
    }
  }

  // Strip any caller-supplied key param and inject the selected account's API key
  const upstreamUrl = new URL(targetPath, GEMINI_UPSTREAM);
  upstreamUrl.searchParams.set('key', accountRow.api_key.trim());

  // Extract model name from path if present (e.g. /v1beta/models/gemini-2.5-flash:generateContent)
  const modelMatch = upstreamUrl.pathname.match(/\/models\/([^/:]+)/);
  const modelName = modelMatch ? modelMatch[1] : accountRow.preferred_model;

  const startedAt = Date.now();
  try {
    const fetchOptions = {
      method: req.method,
      headers: {
        'Content-Type': req.headers['content-type'] || 'application/json',
      },
    };
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body !== undefined) {
      fetchOptions.body = JSON.stringify(req.body);
    }

    const upstreamRes = await fetch(upstreamUrl.toString(), fetchOptions);
    const latencyMs = Date.now() - startedAt;
    const rawText = await upstreamRes.text();

    let parsed = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }

    const usage = parsed?.usageMetadata || {};
    const promptTokens = Number(usage.promptTokenCount) || 0;
    const outputTokens = Number(usage.candidatesTokenCount) || 0;
    const totalTokens = Number(usage.totalTokenCount) || promptTokens + outputTokens;

    const updated = recordUsageAndUpdateAccount(accountRow, {
      source: 'proxy',
      model: modelName,
      promptTokens,
      outputTokens,
      totalTokens,
      requestsDelta: 1,
      statusCode: upstreamRes.status,
      latencyMs,
      note: upstreamRes.ok
        ? `Proxied ${req.method} ${upstreamUrl.pathname}`
        : parsed?.error?.message || `Upstream HTTP ${upstreamRes.status}`,
      markCooldown: upstreamRes.status === 429,
      cooldownMinutes: upstreamRes.status === 429 ? 15 : null,
    });

    res.setHeader('X-Monitor-Account-Id', String(updated.id));
    res.setHeader('X-Monitor-Account-Label', updated.label);
    res.setHeader('X-Monitor-Tokens-Remaining', String(updated.tokens_remaining));
    res.status(upstreamRes.status);

    const contentType = upstreamRes.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);
    return res.send(rawText);
  } catch (err) {
    return res.status(502).json({
      error: 'Proxy failed to reach Google Gemini API',
      details: err.message,
    });
  }
});

// --- Serve built frontend in production ---
const distDir = path.resolve(__dirname, '..', 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Gemini AI Monitor API & Proxy listening on http://localhost:${PORT}`);
});
