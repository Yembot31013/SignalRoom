# SignalRoom — How It Works

SignalRoom is a lead-intelligence workspace for people who sit inside high-trust WhatsApp and Telegram groups. It listens quietly, finds people who match what you sell, asks you before anyone gets a message, then runs the 1:1 conversation from a shared inbox — all inside your working hours.

**One-line story:** SignalRoom turns closed WhatsApp/Telegram communities into an approve-first 1:1 outreach machine — listen in silence, think on AI Mind, send only when a human says yes, then run the conversation from a shared inbox that remembers how *this* workspace likes to sell.

Setup & providers: [docs/SETUP.md](docs/SETUP.md) · Planned work: [docs/ROADMAP.md](docs/ROADMAP.md) · License: [MIT](LICENSE)

---

## The big idea

Most outreach tools blast people. SignalRoom does the opposite:

1. You teach it your company and who you want.
2. You connect a group and it **listens** (it never posts in the group).
3. It surfaces people on an **AI Mind** board with “why them” and a draft first DM.
4. **You** approve. Only then does a real 1:1 DM go out.
5. Replies, follow-ups, and “stop selling” live in **Inbox**.

Human stays in control. AI does the heavy reading and drafting.

---

## Storage (Redis + Blob only)

SignalRoom always uses **Upstash Redis** for app state (workspaces, Mind, learnings, cerebrum vectors, leads…) and **Vercel Blob** for file bytes (WhatsApp `.txt` exports, archive chunks, videos).

We intentionally do **not** write durable data to the Vercel/local filesystem (ephemeral across deploys and instances). Unit tests use an in-memory stand-in only under `NODE_ENV=test` — never for running the app.

---

## Architecture: the three “brains” (this is the product)

SignalRoom is not one chatbot with a giant prompt. It is a small team of roles that hand work off cleanly.

```text
  Group (WhatsApp/Telegram)
           │ listen only — never post in the room
           ▼
   ┌───────────────────┐
   │  Archive + roster │  webhooks, Telegram sync, WhatsApp .txt ingest
   └─────────┬─────────┘
             │
     ┌───────┴────────┐
     ▼                ▼
 Listener agent    Background hunt / cron
 (you chat here)   (fills Mind while you sleep)
     │                │
     └───────┬────────┘
             ▼
         AI Mind  ──approve──►  First DM (schedule window)
                                   │
                                   ▼
                              Inbox thread
                         (replies, labels, follow-ups)
```

### 1. Listener agent — the teammate you talk to

On `/listen/[slug]` you chat in plain language. This agent:

- Reports what’s going on in the room (“pulse”, sync, who’s speaking)
- Hunts and evaluates people against **this** workspace brief + listener purpose
- Puts people on **AI Mind**, proposes first DMs (pending — not sent)
- Answers questions about schedule, inbox threads from this listener, hunt status
- Can set **thread strategy** notes the inbox path will respect
- Stores **learnings** when you correct it (“remember we don’t pitch freelancers”)
- Loads **skills** only when the turn needs craft (personality, objections, memory, first DM, close…)

You can ask it things like: “what’s new?”, “fill Mind”, “why is this person on Mind?”, “anything on schedule?”, “pause that thread”, “what do we remember about agencies?”

It does **not** own the ongoing 1:1 reply loop after the first approved DM — that’s Inbox.

### 2. Background workers — hunt without babysitting

Cron (Vercel or `pnpm cron:dev` locally) keeps the system moving:

- **Sends** — deliver queued DMs / follow-ups inside working hours
- **Hunt** — keyword waves + evaluate batches + auto-add should-reach to Mind; Mind pipeline after Telegram/WhatsApp history lands
- **Telegram archive** — keep pulling history when backfill isn’t done

So: you chat when you want; the background brain keeps filling Mind and clearing the send queue.

### 3. Inbox path — the closer after approve

Once a first DM is approved and sent, the **Inbox** owns that lead:

- Shows the 1:1 thread
- Auto-drafts **replies** from the thread + brief + learnings + strategy notes
- Applies **labels** (Hot, Interested, Not interested, Wrong number, Out of office, …) that change urgency and stop rules
- Queues **quiet follow-ups** if they’re silent (soft, capped)
- **Engaged nudges** after they reply and go quiet again
- Pause / stop selling when they decline or it’s the wrong number

The listener agent can still *report* on those threads and push strategy; it is not a second free-roaming tool agent inside the composer.

---

## Skills, memory, labels (why it’s interesting)

### Skills (progressive disclosure)

The always-on prompt only lists skill **names**. When a turn needs depth, the agent loads a pack — e.g. teammate personality, workspace memory, first-DM peer voice, objections, booking-after-value, quiet follow-up, close outreach, who-is-this, referrals.

Hard product rules always beat skill advice (no group posts, no unapproved first DM, no calendar in cold open).

### Memory / cerebrum

Two layers, ChatGPT-memory style but **per workspace**:

1. **Always-on spine** — ~12 distilled operator rules injected into prompts (Mind + drafts + inbox).
2. **Embedding cerebrum** — those learnings are embedded in Redis; `recallLearnings` does semantic RAG when the short list isn’t enough for *this* moment.

Correct the agent once → it should distill a principle, confirm in plain language, index it, and reuse it next week.

### Labels + follow-up behavior

Inbox labels are not decoration. They steer automation:

- Hot / Interested → tighter timing, sharper next step
- Not interested / Wrong number → cancel queue, stop pitching
- Out of office → don’t treat as a hard no
- Neutral short acks → don’t over-react

Quiet follow-ups and engaged nudges respect pause flags and stop rules.

---

## The pieces (in plain language)

| Piece | What it is |
| --- | --- |
| **Workspace** | Your company project — one home for the brief, listeners, inbox, schedule. |
| **Project Docs / brief** | The Sales OS: who you are, ICP, voice, do/never say, booking link, proof, FAQ. Built from your website, then you review. |
| **Listener** | One connected group (WhatsApp or Telegram) with optional “this room only” rules. |
| **Member** | Someone in that group’s roster/history. |
| **AI Mind** | The “should we reach them?” board — judgment, evidence, draft. |
| **Lead** | An outreach thread once someone is proposed/approved. |
| **Inbox** | The 1:1 chat UI for leads SignalRoom started. |
| **Schedule** | Queued outbound messages waiting for your local send window. |
| **Learnings / cerebrum** | What the operator taught the system (“remember that…”). Short rules always on; deeper memory searchable like ChatGPT memory. |
| **Skills** | Specialized playbooks the agent loads only when needed (first DM, objections, booking, memory, etc.). |

---

## End-to-end journey

### 1. Onboarding — teach the product

You paste a public product URL. SignalRoom crawls the site, drafts a playbook from what’s actually there, and marks what still needs your judgment. You review and land in **Project Docs**.

That brief becomes the source of truth for every judgment and draft.

### 2. Connect a listener — plug into a group

Wizard flow:

1. Pick WhatsApp or Telegram
2. Connect the account
3. Choose the group
4. Decide targeting (inherit project ICP, or specialize purpose for this room)
5. Launch

The listener is now listening. It never posts in that group.

### 3. Listen — history comes in

- New messages arrive as people chat.
- **Telegram** can pull a bounded recent history in the background.
- **WhatsApp** past history usually needs you to export the chat as `.txt` and drop it into the agent chat.

Roster + searchable archive grow. You can pause a listener (stop ingest) or resume.

### 4. Hunt — fill AI Mind

Two ways:

- **Chat with the listener agent** like a teammate: “fill Mind”, “who fits?”, “find more of X”.
- **Background hunt** after enough history lands: it plans a few search angles from your ICP/pains, finds speakers, evaluates them in batches, and auto-adds strong **should-reach** people to Mind.

You don’t need to babysit dozens of evaluations in one chat turn — the system is built to hunt in waves.

### 5. Propose — not a send yet

When someone looks right, the agent proposes:

- why they fit
- outreach angle
- a chat-native first DM draft

That creates a **pending** lead. Nothing has been sent.

### 6. Approve — human gate

On **AI Mind** (or inbox), you approve or skip.

Approve → first DM is **queued** into your local send window (timezone, weekdays, hours), not fired instantly into the night.

### 7. First DM goes out

When the window hits, SignalRoom sends a real WhatsApp/Telegram 1:1. The thread appears in **Inbox**. Schedule shows what’s waiting until then.

### 8. Replies and follow-ups

- Their reply → thread often lands in **needs-reply**.
- Inbox drafts a natural reply (and can queue it into the window).
- Quiet follow-ups can run later if they’re silent (soft, capped).
- Engaged people can get gentler, sooner nudges.
- Hot / Interested labels can tighten timing.

**Important split:**

- **Listener agent** = hunt the room, fill Mind, propose first DM, report, set strategy, learn.
- **Inbox** = own replies and follow-ups after the first approved DM.

### 9. Pause / close / stop

- Pause a thread → stop outreach for that chat.
- “Not interested”, wrong number, hard no → cancel queued sends, stop pitching.
- Pause the listener → stop listening to the group itself.

---

## How the AI feels day-to-day

### Listener agent (the teammate on a listener)

You talk normal English. It talks like a sharp colleague — short, warm, operational.

Typical rhythm:

1. One short line (“Pulling a fresh pulse…”)
2. It checks the room / archive / Mind / schedule
3. It comes back with something concrete

What you see are friendly deeds (“Checking roster…”, “Adding to Mind…”), not internal machinery. Drafts you might send appear in a special copyable **DM card**. Status chatter stays outside that card.

Hard habits baked in:

- Confirm live numbers before claiming them
- Don’t invent sync/inbox state
- Don’t ask you which internal step to run
- Stay inside *this* workspace brief + *this* listener purpose

### How it “thinks” about a person (AI Mind)

For one person it roughly:

1. Reads their group history
2. Compares to brief + listener purpose + your learnings
3. Decides a category (should reach / not yet / already reached / excluded / passive)
4. Writes a thought + evidence quote
5. Optionally drafts a first DM
6. Can put them on the Mind board

Admins/bots are skipped when you’ve said to avoid them.

### Background hunt (fill Mind at scale)

Think of it as a quiet researcher:

1. Plan a few search angles from your ICP
2. Sweep the archive
3. Queue candidates
4. Evaluate a few per tick
5. Auto-add strong fits to Mind

You can ask “how’s the hunt?” or cancel it.

### Inbox drafting (after first DM)

Different job. It sees:

- the thread
- labels / strategy notes
- your voice rules
- learnings

It drafts like a chat, not an email. Booking links and pitch videos wait until there’s real interest — not in the cold first DM.

---

## Memory: how it gets smarter (cerebrum)

When you correct it — “those Mind cards are wrong”, “don’t pitch freelancers”, “remember we only want mid-market teams” — it should:

1. Understand the **principle** (not paste your chat)
2. Save a crisp learning (who / stop / do instead)
3. Confirm back in plain language
4. Fix affected Mind cards when needed

Two layers:

- **Always-on spine** — a short list of active rules injected into prompts (~dozen lines).
- **Cerebrum** — those learnings are also embedded and searchable. When the short list isn’t enough for *this* moment, the agent can **recall** the right memories by meaning, like ChatGPT memory for *this workspace*.

Default: workspace-wide. “This group only” only when you clearly mean that.

There’s also a **workspace-memory** skill that teaches the agent *when* to store vs recall.

You can browse/edit learnings from Project Docs (and compactly on the listener).

---

## Skills (progressive craft)

The agent doesn’t load every playbook every turn. The prompt keeps a short index. When a turn needs depth, it loads a skill — e.g.:

- teammate personality / intent routing
- workspace memory
- first DM / reply craft / quiet follow-up
- objections / booking after value
- close outreach / stop selling
- who-is-this / referrals / qualification

Product hard rules always win over skill advice (never post in group, never send without approve, no calendar in cold DM, etc.).

---

## What SignalRoom never does

- Never posts in the group
- Never sends a first DM without your approval
- Never opens inbox for random personal chats — only DMs it started
- Never treats admins/bots as leads (when avoid-admins is on)
- Never puts booking/calendar in the cold first DM
- Never claims to be an AI in outbound copy (“who is this?” → company representative)
- Never invents prices, customers, logos, or live counts
- Never recalls a message already delivered on WhatsApp/Telegram (only cancel/edit while queued)
- Never keeps selling after hard no / wrong number / stop signals

---

## Where you live in the product

| Place | What you do there |
| --- | --- |
| **Onboarding** | URL → draft brief → review |
| **Project Docs** | Edit Sales OS + learnings + videos |
| **Targeting** | Project defaults + per-listener overlays |
| **Sending schedule** | Working hours + outbound queue |
| **Listener console** | Chat with the agent + AI Mind board |
| **Inbox** | 1:1 threads, drafts, pause/resume, labels |
| **Dashboard** | High-level listener / performance view |

---

## AI models (operator choice)

Put Gemini, OpenAI, and/or Claude keys in env. Gemini Flash is the cheap recommended default. Project Docs has a workspace model picker; listeners can override. Creating keys is free; usage is usually paid or trial credit.

## Investor / teammate one-pager

**Problem:** High-intent buyers hang out in closed WhatsApp/Telegram groups, but sales teams either spam the room, miss the signal, or drown in manual reading.

**Product:** SignalRoom listens in those rooms, surfaces the right people on an AI Mind board with evidence and a draft DM, and only sends 1:1 outreach after a human approves — then runs replies from a shared inbox inside local working hours.

**Why it wins:**

- Listen-only in the group (trust-preserving)
- Approve-first (no silent blast)
- Workspace Sales OS + learnable memory (gets sharper per company)
- Chat-native outreach, not email paste into WhatsApp
- Clear handoff: agent hunts → human approves → inbox closes

**Core loop:** Connect group → hunt Mind → approve → send in window → reply → book / stop.
