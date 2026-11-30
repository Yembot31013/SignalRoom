# Contributing

Thanks for helping improve SignalRoom.

## Dev setup

1. Copy `.env.example` → `.env.local` and fill the keys you need (see [docs/SETUP.md](docs/SETUP.md)).
2. `pnpm install`
3. `pnpm dev` — app on [http://localhost:3000](http://localhost:3000)
4. For background jobs without Vercel: `pnpm cron:dev` in a second terminal

## Checks

```bash
pnpm test
pnpm typecheck
pnpm lint
```

## Conventions

- Prefer small, focused PRs.
- Match existing patterns (repos, tools, schemas).
- Keep product hard rules: never post in the group; never send a first DM without approval.
- Docs pricing notes should stay honest (keys free ≠ usage free) and vendor-neutral.

## Roadmap

Ideas and planned work live in [docs/ROADMAP.md](docs/ROADMAP.md). PRs that advance cheap-first items are welcome.
