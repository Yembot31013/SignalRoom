# SignalRoom

Listen in WhatsApp & Telegram groups, surface people on **AI Mind**, approve before any 1:1 DM, then run replies from a shared inbox — inside local working hours.

Full product walkthrough (non-technical): **[PRODUCT.md](PRODUCT.md)**  
Setup & provider notes: **[docs/SETUP.md](docs/SETUP.md)**  
Ideas & planned work: **[docs/ROADMAP.md](docs/ROADMAP.md)**

## What it does

1. Crawl your site into a Sales OS brief (Project Docs).
2. Connect a group listener (WhatsApp via WasenderAPI, or Telegram).
3. Hunt / evaluate speakers → **AI Mind** cards with evidence + draft.
4. **You approve** → first DM queues into your send window.
5. Inbox owns replies and follow-ups; learnings + embedding “cerebrum” remember how this workspace likes to sell.

## Hard rules

- Never posts in the group
- Never sends a first DM without human approval
- Never opens inbox for random personal chats (only DMs SignalRoom started)
- Booking links stay out of cold first DMs

## Stack

- Next.js / React / TypeScript
- Vercel AI SDK (Gemini, OpenAI, Anthropic) — swap models by env key + picker
- Clerk auth · Upstash Redis · Vercel Blob (production mode)
- WhatsApp: WasenderAPI (cheap **Basic** plan recommended for real use)
- Telegram: user API via `api_id` / `api_hash`

## Quick start

```bash
pnpm install
cp .env.example .env.local
# Fill Clerk + at least one AI key (Gemini recommended)
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

Requires **Upstash Redis** + **Vercel Blob** (set in `.env.local`). We do **not** write durable state to the Vercel filesystem.

For local background jobs (without Vercel cron):

```bash
pnpm cron:dev
```

How the listener agent, background hunt, inbox, skills, and memory fit together: [PRODUCT.md](PRODUCT.md).  
Env keys, Telegram form fields, Wasender Basic vs trial, pricing honesty: [docs/SETUP.md](docs/SETUP.md).

## AI models

- **Gemini 2.5 Flash** — cheap recommended default (free-tier friendly)
- Optional **OpenAI** and **Claude** keys unlock more choices in Project docs → AI model
- Workspace default + optional per-listener `modelId` override

Creating API keys is free; **usage is usually paid** (or burns trial credit). See SETUP.

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Next.js app |
| `pnpm cron:dev` | Local cron loop (sends / hunt / telegram archive) |
| `pnpm test` | Vitest |
| `pnpm typecheck` | TypeScript |
| `pnpm build` | Production build |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). License: [MIT](LICENSE).
