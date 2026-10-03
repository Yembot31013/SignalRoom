# SignalRoom 📡

> **Autonomous Community Lead Listener & Multi-Agent Engagement Platform**  
> *Scan private WhatsApp & Telegram groups, detect high-intent buyer pain signals, inspect member rosters with AI Mind reasoning, and convert qualified leads inside a shared B2B inbox.*

---

[![Next.js](https://img.shields.io/badge/Next.js-16.3.3-black?style=flat&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-blue?style=flat&logo=react)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-38bdf8?style=flat&logo=tailwind-css)](https://tailwindcss.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue?style=flat&logo=typescript)](https://www.typescriptlang.org/)
[![Theme](https://img.shields.io/badge/Theme-Dark%20by%20Default-purple?style=flat)](#dark-mode-first-architecture)

---

## 💡 Overview

Unlike generic web scrapers that harvest raw links without context or control, **SignalRoom** operates as an **autonomous, environment-specific AI listener agent** built for high-trust closed communities (WhatsApp Groups and Telegram Channels).

It continuously monitors incoming message webhooks, correlates user activity against 10 granular Ideal Customer Profile (ICP) targeting dimensions, updates a real-time group member roster, and drafts personalized 1-on-1 outreach directly into a shared multi-agent inbox.

---

## 🌟 Key Platform Modules

### 1. 📊 Explee-Inspired Performance Dashboard (`/dashboard`)
- **Metric Sparklines**: Smooth SVG performance curves tracking weekly trends for **Leads Identified**, **Hot Inbounds**, **Positive Replies**, and **Meetings Booked**.
- **Autonomous Autopilot Status**: Live runtime indicator tracking listener uptime, scanning frequency, and safety guardrails.
- **Community Listeners Roster**: Table overview of all active community bridge agents with platform badges (WhatsApp / Telegram), scanning cadence, and conversion rates.

### 2. 🤖 Autonomous Listener Agent Console (`/listen/[slug]`)
- **Split-View Autonomous Console**: Left-hand AI stream displaying trigger pings, message detections, milestone signals, and human-friendly tool execution verifications.
- **Targeting Brief Tab**: 10 distinct ICP dimensions where each input can independently inherit **Project Defaults** or toggle to **Custom Group Overrides**:
  1. Demo Booking Calendar Link
  2. Core Value Proposition & Offer
  3. Primary Customer Problem
  4. Target Geographies & Territories
  5. Fleet Scale & Company Profile
  6. Decision-Maker Titles
  7. Buying Pain Triggers
  8. Negative Exclusions & Disqualifiers
  9. Positive Criteria & Must-Haves
  10. Example Benchmark Clients
- **Live Member Radar & AI Mind Tab**:
  - **Pipeline Donut Chart**: Breakdown showing Active Lead Signals vs Silent Members in the group roster.
  - **Numbers Roster Table**: Clean, short-labeled table displaying phone numbers, member names, roles, message counts, roster sync flags, inbox activity, AI status, and intent scores.
  - **AI Mind & Insights Feed**: Card stream with webhook quote snippets, reasoning analysis, and a **`+ Add to Thread Context`** button for ongoing conversations.
  - **Historical Chat Ingestion**: File dropzone supporting WhatsApp and Wassender `.txt` / `.json` export uploads.

### 3. 📥 Multi-Agent Shared Mailbox (`/inbox`)
- **3-Column B2B Layout**:
  - **Column 1**: Leads conversation queue, search filter, active conversion tabs (`needs-reply`, `got-reply`, `sent`), and conversion status filter pills (`🔥 Hot`, `⚡ Reply scheduled`, `📅 Demo booked`).
  - **Column 2**: Active thread timeline with WhatsApp/Telegram bubbles, system alerts, scheduled follow-up timers, and a 3-tab composer dock (**Draft Reply**, **AI Agent Review & Confidence Check**, and **Team Notes**).
  - **Column 3**: Lead CRM dossier with one-click direct WhatsApp web trigger (`wa.me/<phone>`), company fit explanation, and historical internal notes.

### 4. 🎯 Targeting Intelligence Hub (`/targeting`)
- Global baseline ICP management.
- Quick scope switcher between **Project Defaults** and individual community group listeners.
- Interactive add/remove tags for geographic markets, fleet tiers, decision-makers, and negative keyword disqualifiers.

### 5. ⏰ Delivery Schedule & Working Windows (`/schedule`)
- Configurable delivery windows to ensure messages only send during local working hours (e.g. 8:00 AM – 5:00 PM WAT).
- **Smart Weekend & Holiday Guard**: Automatically holds automated drafts during national holidays and weekends until Monday morning.

### 6. 📚 Project Docs & Knowledge Hub (`/docs`)
- **Company Profile**: Brand overview, domain, and competitor tags used to steer leads away from rivals.
- **Reply Facts**: Dedicated knowledge snippets for pricing models, capabilities, case study metrics, and demo booking links.
- **Document Uploader**: Knowledge repository for objection-handling playbooks and product manuals.

---

## 🌙 Dark Mode-First Architecture

SignalRoom features a curated **Dark Mode by default** with a persistent zero-flash switcher:

- **Root Palette**: Deep obsidian surface (`#0c0c0e`), card elevated layer (`#161619`), borders (`#222226`), crisp white typography, and vibrant accents (Gold `#ffc93c`, Emerald `#10b981`, Purple `#673ab7`, Tangerine `#f48a5b`).
- **Tailwind v4 Integration**: Configured with `@custom-variant dark (&:where(.dark, .dark *));`.
- **Zero-Flash Script**: Inline hydration script inside `<head>` in `app/layout.tsx` checks `localStorage` and system preferences before initial render.
- **Sidebar Quick Switcher**: Toggle easily between Dark and Light mode via the sidebar footer control.

---

## 📁 Project Structure

```text
lead-management-platform/
├── app/
│   ├── dashboard/page.tsx      # Explee-style analytics & listener table
│   ├── docs/page.tsx           # Knowledge base & reply facts
│   ├── globals.css             # Tailwind v4 theme tokens & custom dark variant
│   ├── inbox/page.tsx          # 3-column shared multi-agent mailbox
│   ├── layout.tsx              # Root HTML wrapper with zero-flash dark mode
│   ├── listen/[slug]/page.tsx  # Autonomous listener console, radar, & targeting
│   ├── page.tsx                # Root redirect to /dashboard
│   ├── schedule/page.tsx       # Sending windows & timezone rules
│   └── targeting/page.tsx      # Global ICP and listener override manager
├── components/
│   ├── signalroom/
│   │   ├── channel-icons.tsx   # Custom WhatsApp & Telegram SVG icons
│   │   ├── data.ts             # Typed mocks, listeners, leads, and event bus
│   │   └── shell.tsx           # Sidebar navigation, theme hook, & layout shell
│   └── ui/
│       └── button.tsx          # Base UI primitive button
├── public/                     # Static assets and icons
├── package.json
├── tsconfig.json
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js**: `v18.18+` or `v20+`
- **Package Manager**: `pnpm` (recommended), `npm`, or `yarn`

### Installation

1. **Clone the repository**:
   ```bash
   git clone <repository-url>
   cd lead-management-platform
   ```

2. **Install dependencies**:
   ```bash
   pnpm install
   # or
   npm install
   ```

3. **Run the development server**:
   ```bash
   pnpm dev
   # or
   npm run dev
   ```

4. **Open in browser**:
   Navigate to [http://localhost:3000](http://localhost:3000) to view the platform.

---

## 🛠️ Verification & Build Commands

- **Typecheck**:
  ```bash
  npx tsc --noEmit
  ```
- **Production Build**:
  ```bash
  pnpm build
  # or
  npm run build
  ```
- **Start Production Server**:
  ```bash
  pnpm start
  # or
  npm run start
  ```

---

## 🔐 Privacy & Compliance

- **WhatsApp Bridge**: Uses authorized Wassender session tokens to read participant rosters and webhook events within approved business groups.
- **Telegram Privacy Mode**: In privacy-restricted groups where silent member numbers are masked by Telegram policy, SignalRoom strictly ingests user profile context only when members actively post in the channel.

---

## 📄 License

Private & Proprietary — Developed for internal lead management and autonomous community engagement.
