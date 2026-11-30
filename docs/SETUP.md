# SignalRoom setup

Verified field notes as of **November 2026**. Vendor prices and free tiers change — always re-check the linked pages.

Product story: [PRODUCT.md](../PRODUCT.md) · Roadmap: [ROADMAP.md](ROADMAP.md)

---

## 1. Quick path

```bash
cp .env.example .env.local
pnpm install
# Fill Clerk + AI key + Upstash Redis + Vercel Blob (required)
pnpm dev
```

Set at least:

- Clerk keys (sign-in)
- One AI key — **Gemini recommended** (`GOOGLE_GENERATIVE_AI_API_KEY`)
- `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`
- `BLOB_READ_WRITE_TOKEN`

We deliberately do **not** store durable data on the Vercel local filesystem.

Background jobs (sends / Mind hunt / Telegram archive) need a second process when you are not on Vercel:

```bash
pnpm cron:dev
```

---

## 2. Clerk (auth)

1. Create an app at [clerk.com](https://clerk.com) — **Hobby** is free (no card; ~50k monthly retained users per app as of late 2026).
2. Copy **Publishable key** → `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
3. Copy **Secret key** → `CLERK_SECRET_KEY`
4. Keep sign-in/up paths as `/sign-in` and `/sign-up` (or update both env + Clerk dashboard)

---

## 3. AI providers (pick one or many)

The Vercel AI SDK makes providers swappable. Put **multiple keys** in env to unlock the workspace model picker (Project docs → AI model). Per-listener override is available via the listener API (`modelId`).

| Provider | Env key | Key free? | Usage |
| --- | --- | --- | --- |
| **Gemini (recommended)** | `GOOGLE_GENERATIVE_AI_API_KEY` or `GEMINI_API_KEY` | Yes ([AI Studio](https://aistudio.google.com/apikey)) | Free tier for some models (rate-limited; free-tier data may improve Google products). Cheapest default: **Gemini 2.5 Flash** |
| **OpenAI** | `OPENAI_API_KEY` | Yes ([platform.openai.com](https://platform.openai.com/api-keys)) | Usage usually needs prepaid credits (min ~$5). Free *usage tier* exists in some geos — not a universal cash grant |
| **Anthropic Claude** | `ANTHROPIC_API_KEY` | Yes ([console.anthropic.com](https://console.anthropic.com/)) | New accounts may get small unpublished test credits; then prepaid |

**Honest rule:** creating a key is free; calling models usually costs money (or burns trial credit). Gemini is the cheap start.

---

## 4. Storage (required)

### Upstash Redis

1. [upstash.com](https://upstash.com) → create a Redis database  
2. Free tier (as of late 2026): ~250 MB, 500k commands/month, 1 DB  
3. Copy REST URL + token → `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`

### Vercel Blob

1. Vercel project → Storage → Blob  
2. `BLOB_READ_WRITE_TOKEN` for chat exports, archives, videos  

Without these, the app will not start its data layer (except unit tests under `NODE_ENV=test`).

---

## 5. Telegram (`api_id` / `api_hash`)

Needed only if you connect Telegram listeners. Free.

1. Sign in at [my.telegram.org](https://my.telegram.org) with your phone (code arrives **in Telegram**, not SMS).
2. Open **API development tools**.
3. Create an application (typical values):

| Field | Example |
| --- | --- |
| App title | `SignalRoom` |
| Short name | `signalrm` (5–32 letters/digits, no spaces) |
| URL | optional |
| Platform | **Desktop** or **Other** (this is a user client, not a BotFather bot) |
| Description | short honest line |

4. Copy **App api_id** → `TELEGRAM_API_ID`  
5. Copy **App api_hash** → `TELEGRAM_API_HASH` (secret — never commit)

Each phone number can only have one `api_id`. Official overview: [core.telegram.org/api/obtaining_api_id](https://core.telegram.org/api/obtaining_api_id).

---

## 6. WhatsApp (WasenderAPI)

SignalRoom’s WhatsApp path is wired to **WasenderAPI** today because it is already integrated and **cheap on Basic**. Other bridges are welcome later via channel adapters — no exclusivity claim.

1. Sign up at [wasenderapi.com](https://www.wasenderapi.com/pricing)
2. **Trial** (~3 days): fine for a smoke test only — tight caps (~1 msg/min, ~50/day).
3. For real listening/sending: take **Basic (~$6/mo)** — 1 session, unlimited messages, no per-message fee. That is the recommended plan for production, not the trial.
4. Copy API key → `WASSENDER_API_KEY`
5. Set webhook secret → `WASSENDER_WEBHOOK_SECRET`
6. Point Wasender webhooks at: `https://<your-APP_URL>/api/webhooks/whatsapp`
7. Set `WASSENDER_PLAN=basic` (or match your paid tier)

---

## 7. App secrets

```bash
# Public URL of THIS app (not the Wasender API host)
APP_URL=https://your-app.example.com

# Encrypt Telegram sessions
openssl rand -hex 32   # → SESSION_ENCRYPTION_KEY

# Protect /api/cron/*
openssl rand -hex 32   # → CRON_SECRET
```

On Vercel, `vercel.json` already schedules:

- `/api/cron/sends` every 2 minutes  
- `/api/cron/hunt` every 2 minutes  
- `/api/cron/telegram-archive` every 5 minutes  

Locally / self-host without Vercel:

```bash
APP_URL=http://localhost:3000 CRON_SECRET=... pnpm cron:dev
```

Same bearer auth as production. You can also hit those URLs from system crontab, systemd, or GitHub Actions.

---

## 8. Pricing snapshot (re-check vendors)

| Service | Typical start cost |
| --- | --- |
| Clerk Hobby | Free |
| Gemini free tier | Free (limits) |
| OpenAI / Claude | Key free; usage prepaid / trial credits |
| Upstash Redis free | Free (limits) |
| Wasender Basic | ~$6/mo (prefer over trial for real use) |
| Telegram API app | Free |
| Vercel Hobby | Free tier for hosting (limits) |

Numbers change. Prefer official pricing pages when you budget.
