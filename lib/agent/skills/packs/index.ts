import type { SkillPack } from '@/lib/agent/skills/types'
import { attentionToDetailSkill } from './attention-to-detail'
import { bookingAfterValueSkill } from './booking-after-value'
import { chatReplyCraftSkill } from './chat-reply-craft'
import { closeOutreachSkill } from './close-outreach'
import { conversationLoopCloseSkill } from './conversation-loop-close'
import { firstDmPeerSkill } from './first-dm-peer'
import { interestToNextStepSkill } from './interest-to-next-step'
import { listenerIntentRoutingSkill } from './listener-intent-routing'
import { objectionHandlingSkill } from './objection-handling'
import { purposeOverlayOpsSkill } from './purpose-overlay-ops'
import { qualificationGenericSkill } from './qualification-generic'
import { quietFollowupSkill } from './quiet-followup'
import { referralHandoffSkill } from './referral-handoff'
import { teammatePersonalitySkill } from './teammate-personality'
import { whoIsThisSkill } from './who-is-this'
import { workspaceMemorySkill } from './workspace-memory'

/** Bundled first-party skills — progressive disclosure catalog. */
export const SKILL_PACKS: SkillPack[] = [
  teammatePersonalitySkill,
  workspaceMemorySkill,
  listenerIntentRoutingSkill,
  attentionToDetailSkill,
  purposeOverlayOpsSkill,
  chatReplyCraftSkill,
  whoIsThisSkill,
  objectionHandlingSkill,
  quietFollowupSkill,
  bookingAfterValueSkill,
  conversationLoopCloseSkill,
  closeOutreachSkill,
  referralHandoffSkill,
  qualificationGenericSkill,
  firstDmPeerSkill,
  interestToNextStepSkill,
]
