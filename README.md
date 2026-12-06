# BlogFlow

**Write once, it spreads itself.**

BlogFlow is an open-core micro-SaaS for content/blog automation. Connect a
blog via RSS and every new post is automatically shared to Telegram. The
automation core is a **generic workflow engine (trigger → actions)** — the
blog RSS → Telegram auto-share is the first built-in workflow template, not
a hardcoded special case.

- Author/owner: **zfamsz**
- License: MIT
- Stack: Next.js (App Router, TypeScript) + Tailwind CSS, deployable to the
  Vercel free tier. No paid services required to run v1.

## What v1 does (free / open-core)

- Connect a blog via its RSS/Atom URL.
- Auto-share new posts to Telegram (channel, group, or personal chat —
  configurable per blog).
- Daily automatic check via Vercel Cron, plus a manual **Check now** button.
- Simple dashboard with run history.
- 1 blog (1 workflow) on the free plan.

## Free vs Pro

| Feature | Free | Pro |
| --- | --- | --- |
| Blogs (workflows) | 1 | Unlimited |
| Auto-share to Telegram | ✓ | ✓ |
| Scheduled checks + manual check | ✓ | ✓ |
| Run history | ✓ | ✓ |
| Multi-platform (Facebook, Medium, LinkedIn) | — | 🔒 planned |
| AI caption + hashtags | — | 🔒 planned |
| Bulk scheduling | — | 🔒 planned |
| Analytics (clicks & engagement) | — | 🔒 planned |

Pro is **locked in v1** — the features are listed in the UI and in
`lib/pro.ts`, but not implemented yet. Suggested price: Rp29,000/month.

## Quick start (local)

```bash
npm install
cp .env.example .env.local   # then fill in TELEGRAM_BOT_TOKEN (see below)
npm run dev                  # http://localhost:3000
```

Build check:

```bash
npm run build
```

## Telegram setup (required for auto-share)

1. Create a bot with [@BotFather](https://t.me/BotFather) on Telegram and
   copy the bot token.
2. Set `TELEGRAM_BOT_TOKEN` in `.env.local` (local) or in the Vercel
   dashboard (production).
3. Add the bot as an **admin** of the destination channel/group — or start
   the bot in a personal chat if the destination is a personal chat.
   Posting fails until this is done.
4. Set the destination per blog in the dashboard: a channel `@username`, a
   group id (`-100...`), or a personal chat id. You can also set a default
   with `TELEGRAM_CHAT_ID`.

For the author's own Crypton blog, the destination is his existing Crypton
API Telegram channel — enter that channel's `@username` or id as the
per-blog destination (it is intentionally not hardcoded in this repo).

## Environment variables

See `.env.example`. Summary:

| Variable | Required | Description |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | Yes (for sharing) | Bot token from @BotFather. |
| `TELEGRAM_CHAT_ID` | No | Default Telegram destination (per-blog setting overrides it). |
| `CRON_SECRET` | Recommended | Protects `/api/cron/*`. Vercel Cron sends it as a Bearer token automatically when set. |
| `BLOGFLOW_PLAN` | No | `free` (default, 1 workflow) or `pro`. |

## Deploy to Vercel (free tier)

1. Push this repo to GitHub and import it in Vercel, **or** run
   `npx vercel@latest deploy --temporary` for a temporary preview URL.
2. Set `TELEGRAM_BOT_TOKEN` (and optionally `TELEGRAM_CHAT_ID`,
   `CRON_SECRET`) in the Vercel project settings → Environment Variables.
3. The cron in `vercel.json` hits `/api/cron/run` once a day at 07:00 UTC
   (14:00 WIB). Note: **Vercel Hobby cron is limited to 1 run/day** — more
   frequent checks need a Vercel Pro plan (separate from BlogFlow Pro).

## How the engine works

```
lib/engine/registry.ts  — trigger & action registries (extension points)
lib/engine/runner.ts    — runs a workflow: trigger → actions per new item
lib/rss.ts              — RSS/Atom fetch + parse
lib/telegram.ts         — Telegram Bot API sendMessage
lib/store.ts            — JSON file store (data/blogflow.json)
lib/pro.ts              — free-plan limits + locked Pro feature list
```

A workflow is `{ trigger, actions[] }`. v1 ships one trigger
(`rss-new-item`) and one action (`telegram-send-message`), composed by the
built-in `rss-to-telegram` template. To add a new trigger or action,
implement its handler and register it in `lib/engine/registry.ts` — the
runner, store, and API routes do not need to change.

First-run behaviour: the first check only records the newest feed item as
a baseline and shares nothing, so old posts are never blasted to the
channel. Later runs share only items newer than the stored cursor,
oldest-first.

## API routes

| Route | Method | Description |
| --- | --- | --- |
| `/api/health` | GET | Health check. |
| `/api/settings` | GET | Plan, limits, Telegram configured (booleans only, no secrets). |
| `/api/workflows` | GET / POST / PATCH / DELETE | List, create (from template), enable/disable, delete workflows. |
| `/api/runs` | GET | Run history (`?limit=`). |
| `/api/check` | POST | Run all enabled workflows now (or one, with `{ workflowId }`). |
| `/api/cron/run` | GET | Vercel Cron entry point (runs all enabled workflows). |
| `/api/cron/check-rss` | GET | Alias of `/api/cron/run`. |

## Storage & Supabase upgrade path

v1 stores state in `data/blogflow.json` (gitignored) with an in-memory
fallback. This is fine for local dev and single-instance use, but **on
Vercel the serverless filesystem is ephemeral** — writes do not persist
across invocations, so the dashboard state resets. For persistent
production storage:

1. Create a Supabase project (free tier) and a table mirroring
   `StoreData` in `lib/store.ts` (`workflows` + `runs`, JSONB columns work).
2. Replace `readStore`/`writeStore` in `lib/store.ts` with Supabase calls
   (keep the same function signatures — no other file needs to change).
3. Add Supabase Auth later for multi-user accounts; v1 is single-user
   with no login.
4. Set `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` (server
   only) as env vars. Never commit keys.

No Supabase project exists yet — that step is intentionally left to the
owner (no accounts are created by this repo).

## Roadmap

1. **BlogFlow (this repo)** — blog automation, as above.
2. **General workflow automation** — grow the same engine into a general
   n8n-like tool: schedule/webhook triggers, more actions (X, Facebook,
   Medium, LinkedIn), a visual workflow builder.

## License

MIT — see [LICENSE](LICENSE).
