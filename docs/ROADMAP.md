# Roadmap (cheap-first, open to more)

These are **planned / ideas**, not shipped features. Bias: low infra cost, reuse the Vercel AI SDK + existing Redis/KV, keep the approve-first Mind → inbox loop.

## Near-term candidates

- **Email channel listener** — IMAP / Gmail watch as another listener type beside WhatsApp and Telegram
- **Deep lead scan modes** — broader archive waves, cheaper batch models, optional enrichment when free/cheap
- **Importable lead database** — CSV/API import per workspace, dedupe by email/phone
- **Self-host pack** — Docker Compose (app + Redis + cron sidecar); `pnpm cron:dev` already covers local ticks
- **Economy mode** — force Flash/Haiku for hunt; reserve stronger models for hard drafts
- **Team invites** — multi-seat workspaces via Clerk orgs when free tier allows
- **Export / backup** — Mind cards, learnings, cerebrum vectors
- **Outbound webhooks** — “lead approved”, “meeting booked” for Zapier-style tools
- **Locale / language packs** for outreach voice
- **Stronger quiet-hours + holiday calendars** without paid calendar APIs

## Bigger / later (PRs welcome)

- LinkedIn / Discord / Slack / forum listeners (same Mind → approve → 1:1 pattern)
- Privacy-first shared intent signals (opt-in)
- Local / on-device LLM option for ultra-cheap self-host
- Native mobile approve inbox
- Hosted SaaS billing/metering (OSS core stays free)

## Channel adapters

WhatsApp today uses WasenderAPI because it is already wired and **cheap on Basic**. Other WhatsApp (or channel) bridges are welcome as adapters — no exclusivity claim.
