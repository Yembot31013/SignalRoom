# In-room deep search engine (groups only)

**Status:** Phase 1 shipped in code (2026-10-10): WA export→archive, TG budget+catch-up, ephemeral live notes, `runInRoomSearchWave`. Further People-artifact UX still later.  
**Scope:** Connected WhatsApp + Telegram groups only. No external people DB.  
**Goal:** Explee-like *behavior* (smart query → score → assemble → refine) over room data — like a hired researcher who does **not** read every message.

---

## Locked decisions (operator)

| Topic | Decision |
|-------|----------|
| **WA history bridge** | Operator uploads WhatsApp’s native **`.txt` export** on the **listener** (agent chat / artifact attach). Not a separate product. |
| **WA format** | Always WhatsApp `.txt` (bracket/dash lines). No Wassender JSON path required. |
| **WA storage for analysis** | Prefer whatever is **stable, fast, efficient** = shared **JSONL message-archive** (blob bodies + thin KV index). Roster stays a lean cache, not the corpus. |
| **TG history depth** | **Not full history.** Strategic / bounded backfill only (recent window or “enough for quality waves”). Resource-first. |
| **Ephemeral TG search** | **Yes if possible** — live keyword search to confirm/check without always storing the whole result set. |
| **“1M msgs wall-clock”** | **Not a product target.** 1M was a worst-case stress sample. We design so we **never** attempt to ingest millions. Efficiency over completeness. |

---

## 1. What “share the export” means

**Yes — listener side.**

Flow already in product shape:
1. Open the listener agent chat  
2. Attach WhatsApp `.txt` export (artifact upload)  
3. Agent runs `ingestChatExport` (will be upgraded to write the **archive**, not only roster)

Mental model: you lived in the group before the listener; you hand it the past via `.txt`. From join onward, webhooks cover new messages.

---

## 2. Verified channel realities (code)

### WhatsApp

| Fact | Evidence |
|------|----------|
| No group history API | `wassender-client.ts` |
| Live only via webhook | `inbound.ts` → `appendLiveMessageToArchive` |
| Export parse = WA `.txt` lines | `chat-export.ts` |
| **Gap:** export → roster only (~80 msgs), not archive | `ingest-chat-export.ts` |

### Telegram

| Fact | Evidence |
|------|----------|
| Can fetch older msgs | `telegram-archive-backfill.ts` |
| Today walks until empty / short page (`done`) | same — **too hungry** vs operator decision |
| Live keyword search exists | `searchTelegramGroupMessages` |
| After `done`, no forward catch-up | dead `fetchTelegramRecentGroupMessages` |
| Search loads ≤40 newest chunks | `message-archive.ts` |

---

## 3. Employment logic (how a human would work the room)

A hired researcher would **not** read 1M chats. They would:

1. Skim **recent** traffic for buyer language  
2. Search a few **angles** (pain / role / intent keywords)  
3. Pull **hits**, score who looks real, assemble a short People list  
4. Only dig older if the recent wave is weak  
5. Spot-check with a quick search that doesn’t file everything forever  

That is the engine. Completeness is a trap when resources are finite.

---

## 4. Architecture (resource-first)

### Storage roles

| Store | Role | Bound |
|-------|------|-------|
| **Message archive (JSONL + blob)** | Durable corpus for WA export + TG strategic backfill + WA/TG live append | Chunked; never load whole archive into agent |
| **Roster** | Lean working set (names, last snippets, Mind) | Speaker cap; promote on signal |
| **Live TG search** | Ephemeral probe (confirm / dig older without storing all hits) | Cap hits; optional “pin hit to archive” only when scored useful |
| **People wave** | Ranked output of a search campaign | Small; listener-scoped |

### WhatsApp path

```
.txt upload (listener) → parse → appendArchiveMessages (chunked)
                      → promote top/matched speakers to roster (thin)
webhook new msgs      → appendArchiveMessages
agent                 → multi-angle archive search → score → People
```

### Telegram path

```
Strategic backfill: newest-first until BUDGET hit
  e.g. maxMessages OR maxDays OR “enough unique speakers for a wave”
  then mark done_for_now (not “whole group forever”)
Forward catch-up: only new ids since last newest (cheap)
Live search: ephemeral keyword probe (no full store unless pin)
Agent: angles on bounded archive + live probe if weak → score → People
```

**Not in scope:** walking until Telegram returns empty on a multi-year mega-group.

---

## 5. Possibilities still under test (narrowed)

| Area | Locked lean | Still prove with tests |
|------|-------------|------------------------|
| WA export sink | Archive + thin roster promote | Identity match; chunked ingest memory |
| TG depth | Bounded budget backfill | Which budget knobs (msgs / days / speaker diversity) |
| TG ephemeral search | Live search for confirm/check | Flood safety; when to pin vs discard |
| Query behavior | Multi-angle + paged archive | Recall vs cost |
| Scoring | Score **hits**, not whole group | Batch size / quality |

Dropped as defaults: full-history TG backfill; roster-as-corpus; inverted full-text index (only if paged angles fail).

---

## 6. Confirmation tests (efficiency gate)

### T1 — WA `.txt` → archive (stable/fast)

- [ ] Real WA `.txt` fixture ingested on listener path  
- [ ] Messages in **archive** (not roster-only)  
- [ ] Search hits export-era text  
- [ ] Chunked ingest: large file does not OOM; progress/resume if needed  
- [ ] Roster stays lean (promote matched/speakers only)

### T2 — WA live

- [ ] Webhook → same archive  
- [ ] UI/agent never claims WA API history sync  

### T3 — TG strategic (not full) backfill

- [ ] Stops at budget (max msgs / max age) even if more history exists  
- [ ] Forward catch-up only fetches newer than cursor  
- [ ] Flood preserves progress; no duplicate storm  
- [ ] **No test requires 1M ingest** — use synthetic small/medium budgets  

### T4 — Ephemeral live search

- [ ] TG live keyword returns hits without writing all to archive  
- [ ] Optional pin of scored hits only  
- [ ] Call stays bounded (hit cap)

### T5 — Smart wave (human researcher)

- [ ] 2–3 angles on recent archive > single blind keyword (unique useful speakers)  
- [ ] Single search call never loads unbounded chunks  
- [ ] Batch score ≤N hits; People wave durable; weak → one refine  

### T6 — Resource honesty

- [ ] Pulse copy: WA = export + live; TG = recent window + live probe  
- [ ] Metrics: archive msg count, budget used, search chunks loaded — visible to operator  

**Rule:** Fail a test → change design. Do not ship “read everything” theater.

---

## 7. Build order

1. WA `.txt` ingest → **archive** (listener upload) + lean promote  
2. TG **budgeted** backfill + cheap forward catch-up (replace “until empty”)  
3. Ephemeral live TG search as probe (pin optional)  
4. Multi-angle paged search + batch score + People + steer  
5. Honest pulse / progress narrative  

---

## 8. Non-goals

- External lead databases  
- Full Telegram history on mega-groups  
- Unlimited Redis roster for 3k silent members  
- Designing for “how long to ingest 1M messages”
