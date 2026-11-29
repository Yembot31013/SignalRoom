export type SkillStage =
  | 'listener'
  | 'first'
  | 'followup'
  | 'reply'
  | 'identity'
  | 'stalled'
  | 'booking'
  | 'referral'
  | 'qualification'

export type SkillPack = {
  name: string
  description: string
  stages: SkillStage[]
  priority: number
  source: string
  body: string
}

export type SkillMetadata = {
  name: string
  description: string
  stages: SkillStage[]
  priority: number
  source: string
}
