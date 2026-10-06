# SignalRoom → Production Implementation Plan

Mirrors `automate-invest` patterns (AI SDK v7, Clerk `proxy.ts`, Upstash Redis, zod 4, structured logger) and fixes its main weakness: **the server owns every agent run**, so a refresh/close never loses work.

---

## Locked decisions

| Decision | Choice |
|---|---|
| WhatsApp | **Wassender**. Rate limits driven by `WASSENDER_PLAN` (and per-limit env overrides). |
| Telegram | **User account via MTProto ([teleproto](https://github.com/sanyok12345/teleproto))** — GramJS fork, TypeScript-first, no native build. Same intent as Wassender (your account, not a bot). Cold 1:1 DMs use a saved `StringSession`. |
| Multi-model | **Vercel AI Gateway** (`@ai-sdk/gateway` + `AI_GATEWAY_API_KEY`). Typed model registry; missing key disables models in UI with a reason. |
| Crawl | **Zero paid crawl APIs.** Hybrid built-in: `fetch`+HTML parse first; **Playwright** (`playwright-core` + `@sparticuz/chromium` on serverless) when the page is a JS shell. Snapshots → Vercel Blob. |
| Data modes | `APP_MODE=demo\|production`. Demo uses an isolated in-memory store with seeded fixtures. Production uses Redis/Blob only — **no mock imports on the production path**. |
| Client data | **SWR** with server `fallback` hydration. Majority of work stays on the server. |
| Auth | Clerk (`proxy.ts`), branded `/sign-in` + `/sign-up`. |

---

## 1. Stack

| Concern | Choice |
|---|---|
| Framework | Next.js 16 App Router |
| Auth | `@clerk/nextjs` v7, `proxy.ts` |
| Data | `@upstash/redis` (typed repos, zod-validated on read) |
| Files | `@vercel/blob` |
| AI | `ai` v7 + `@ai-sdk/gateway` + `@ai-sdk/react` + `resumable-stream` |
| Client data | `swr` |
| Validation | `zod` v4 |
| Channels | Wassender + `teleproto` (MTProto user account) |

## 2. Architecture

```mermaid
flowchart LR
  UI["Client: RSC + SWR"] -->|POST run| API["Route handlers"]
  API --> RUN["Agent run (server-owned)"]
  RUN -->|chunks| RS["Resumable stream in Redis"]
  UI -->|GET resume| RS
  RUN --> TOOLS["Tool registry"]
  TOOLS --> WA["WhatsApp / Wassender"]
  TOOLS --> TG["Telegram / teleproto"]
  TOOLS --> REPO["Redis repositories"]
  WH["Webhooks"] --> QUEUE["Ingest + rate limiter"] --> RUN
  REPO --> BLOB["Vercel Blob"]
```

### Server-owned runs (refresh-safe)
- `POST …/agent`: `streamText` → `consumeSseStream` → Redis resumable stream via `resumable-stream`; `activeStreamId` on conversation; `after()` so the run finishes after disconnect.
- `GET …/agent/stream`: resume endpoint; **204** when idle.
- Client: `useChat({ resume: true })` + `prepareReconnectToStreamRequest`.
- Persist messages on `onEnd` (and partial on abort).

### Tool registry
`lib/agent/tools/` — one file per tool: `{ name, label, description, inputSchema, outputSchema, execute, ui }`. Adding a tool = one file + test.

### Channels
`ChannelAdapter`: connect status, connect, listGroups, getParticipants, sendGroupMessage, sendDirectMessage, verifyWebhook, parseWebhook.

- **WhatsApp**: Wassender HTTP + webhooks.
- **Telegram**: [teleproto](https://github.com/sanyok12345/teleproto) user session (`TelegramClient` + `StringSession`). Phone/2FA login in the wizard; session string stored encrypted in Redis. Incoming updates via `client.updates.on(...)`. Not the Bot API — bots cannot cold-DM members.

### Rate limiting
Redis sliding windows from plan tables (`WASSENDER_PLAN`, `TELEGRAM_PLAN`) + env overrides. Jittered DM spacing, per-group daily caps, hard-stop on admin warn/remove, **defer** (don't fail) when limited.

### Don't-get-kicked guardrails
No in-group pitching. Intro + helpful replies only in-group. 1:1 outreach only after a real pain signal. Safety linter on drafts.

## 3. Feature surfaces

### Auth + onboarding
Paste URL → crawl → AI fills `ProjectDocs` → redirect `/docs` with "AI-filled · review".

### Listener wizard (full-screen)
Channel → Connect (if needed) → Group → Targeting → First message → Launch. 3D-feel CSS scene. Draft persisted server-side.

### Pages
Dashboard, inbox, targeting, schedule, docs, listener console — real repos + SWR. Loading / empty / error / success everywhere.

## 4. Quality bar
- `strict` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`
- ESLint bans `any` / non-null `!`
- External data: `unknown` → zod at boundary
- Typed env fails fast
- `tsc --noEmit`, `eslint`, `vitest`, `next build` all green

## 5. Phases
1. Foundations: env, Clerk, Redis/Blob, logger, types, Vitest, ESLint
2. AI core: model registry, tool registry, resumable runs, console UI
3. Channels: adapters, webhooks, rate limiter, scheduler
4. Workspace onboarding crawler + docs autofill
5. Full-screen listener wizard
6. Migrate pages off mocks, polish states, final verification
