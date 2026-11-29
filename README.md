# Gemini AI Pro — Account & Token Monitor

A local web dashboard + SQLite database + smart Gemini API proxy for monitoring multiple **Google AI Pro** subscription accounts and **Gemini API keys** in one place.

## Features

- **Unified Fleet Overview**: Track total accounts, active/cooldown/exhausted statuses, aggregate remaining tokens, today's usage, monthly spend, upcoming renewal alerts, and a **Best Account to Use Right Now** recommendation.
- **Google AI Pro Subscription Tracking**: Track token budgets, request counts, live rolling-window reset countdowns (e.g., 5-hour or 24-hour windows), auto-resets when windows expire, cooldown timers, tags, and subscription renewal dates.
- **Live Gemini API Key Monitoring & Smart Proxy**:
  - One-click **Ping API** health check (validates key & measures latency).
  - Built-in **Live Token Test Playground** that reads real `usageMetadata` from Gemini responses.
  - **Local Auto-Rotating Proxy** (`http://localhost:3001/proxy/v1beta/...`): automatically routes requests to your active account with the most remaining tokens, deducts exact prompt + output tokens, and places accounts on cooldown if Google returns `429`.
- **Bulk Import & Export**: Load many accounts at once via JSON or back up your configuration.

## Quick Start

```bash
# Install dependencies
npm install

# Run in development mode (Backend API on :3456 + Vite UI on :5173)
npm run dev
```

Or build and run as a single server:

```bash
npm run build
npm start
# Open http://localhost:3456
```

## Smart Proxy Endpoints

- **Auto-rotate best active account**:
  `POST http://localhost:3456/proxy/v1beta/models/gemini-2.5-flash:generateContent`
- **Pin to a specific account ID**:
  `POST http://localhost:3456/proxy/account/<ID>/v1beta/models/gemini-2.5-flash:generateContent`
- **Response Headers**:
  - `X-Monitor-Account-Id`
  - `X-Monitor-Account-Label`
  - `X-Monitor-Tokens-Remaining`

> **Note**: All data is stored locally in `data/monitor.db` (SQLite) and never sent to any third-party service.

## Git Workflow

- **Always commit every change**: After making any code, configuration, or documentation change in this repository, stage and commit the changes with a clear, concise Git commit message (and push to `origin main` when appropriate).

