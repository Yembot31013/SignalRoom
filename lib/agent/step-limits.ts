/**
 * How many model↔tool rounds fit in one listener reply.
 * Not money — a depth ceiling so one turn can hunt deeply without running forever.
 *
 * Tuned for large WhatsApp/Telegram rooms: multi-beat hunt (pulse → wave →
 * promote → evaluate → propose) with narration between tools, similar spirit to
 * Explee campaign waves but scoped to one connected group.
 */
export const LISTENER_AGENT_MAX_STEPS = 20

/** Kickoff is a hello + live pulse (+ optional one sharp find), not a full campaign. */
export const LISTENER_KICKOFF_MAX_STEPS = 10
