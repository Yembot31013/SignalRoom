# Skill sources (scout → rewrite → gate → land)

Runtime never fetches remote skills. This file is the human/agent import backlog.

## Scoring rubric (pass all)
- Chat-native (WhatsApp/Telegram), not email prose
- Soft CTA; no calendar-first pressure
- Vertical-agnostic unless clearly tagged niche
- No AI/bot identity disclosure
- No “would you like me to send it” permission loops
- Fits progressive disclosure (clear when-to-use description)

## Internal sales skill audit (applied)
Compared first-party packs against local sales skills (`cold-email`, `outbound-sequence`, `objection-handling`, `discovery-call`):
- Kept: one idea / earn reply / soft CTA / stop rules
- Adapted into packs: standalone follow-ups, mini-ACRC objections, diagnose-before-pitch, hard vs soft close
- Rejected as-is: email deliverability, multi-channel cadence math, long discovery scripts, LinkedIn/phone playbooks

## Candidate sources
- Open GTM / sales agent skill repos on skills.sh and GitHub (outbound, objections, discovery)
- Internal first-party lessons from operator learnings that keep recurring

## Import flow
1. Scout candidate skill
2. Score against rubric
3. Rewrite into first-party pack under `packs/`
4. Run `gateAllSkills` tests
5. Land only the rewritten pack
