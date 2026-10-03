'use client'

import React, { useState, use, useRef, useEffect } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  ArrowRight,
  Bot,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  Flame,
  Globe,
  Info,
  Layers,
  LayoutGrid,
  Link2,
  MapPin,
  Maximize2,
  MessageSquare,
  Minimize2,
  Phone,
  PieChart,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Sliders,
  Sparkles,
  Table,
  Tag,
  Target,
  Terminal,
  Upload,
  UploadCloud,
  UserCheck,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react'
import { Shell } from '@/components/signalroom/shell'
import {
  getListener,
  listeners,
  defaultTargetingScopes,
  groupMembersData,
  type GroupMemberSignal,
  type TargetingScope,
  type TargetingDimension,
} from '@/components/signalroom/data'
import { WhatsAppIcon, TelegramIcon } from '@/components/signalroom/channel-icons'

interface ToolCall {
  id: string
  name: string
  friendlyTitle: string
  label: string
  humanSummary: string
  impact: string
  params: Record<string, any>
  result: Record<string, any>
}

interface LeadMilestone {
  name: string
  role: string
  company: string
  quote: string
  intentScore: number
  inboxLink: string
}

interface ChatMessage {
  id: string
  sender: 'user' | 'agent' | 'trigger-ping'
  time: string
  headerTitle?: string
  introText?: string
  toolCalls?: ToolCall[]
  text?: string
  leadCard?: LeadMilestone
  trailingToolCalls?: ToolCall[]
  closingText?: string
}

export type TargetingSectionKey =
  | 'bookingLink'
  | 'offer'
  | 'customerProblem'
  | 'geography'
  | 'companySize'
  | 'decisionMakers'
  | 'painTriggers'
  | 'negativeExclusions'
  | 'positiveCriteria'
  | 'exampleClients'

export default function ListenerPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const resolvedParams = use(params)
  const slug = resolvedParams.slug
  const listener = getListener(slug)

  if (slug !== listener.slug && !listeners.some((l) => l.slug === slug)) {
    notFound()
  }

  // Active Tooltip / Modal for tool details
  const [activeToolModal, setActiveToolModal] = useState<ToolCall | null>(null)
  const [showRawJson, setShowRawJson] = useState(false)
  const [userPrompt, setUserPrompt] = useState('')
  const [isThinking, setIsThinking] = useState(false)
  const [uploadModalOpen, setUploadModalOpen] = useState(false)
  const [uploadedFileName, setUploadedFileName] = useState('')
  const [uploadSuccess, setUploadSuccess] = useState(false)

  // Right sidebar 2-Tab state: 'targeting' vs 'radar'
  const [rightSidebarTab, setRightSidebarTab] = useState<'targeting' | 'radar'>('targeting')
  const [radarSubTab, setRadarSubTab] = useState<'roster' | 'mind'>('roster')
  const [chartMode, setChartMode] = useState<'leads' | 'roster'>('leads')
  const [isRadarExpanded, setIsRadarExpanded] = useState(false)
  const [radarFilter, setRadarFilter] = useState<
    'all' | 'has-new-context' | 'reached-out' | 'high-intent' | 'evaluating' | 'excluded' | 'passive'
  >('all')
  const [radarSearch, setRadarSearch] = useState('')
  const [membersList, setMembersList] = useState<GroupMemberSignal[]>(groupMembersData)
  const [inspectMember, setInspectMember] = useState<GroupMemberSignal | null>(null)
  const [addedThreadToast, setAddedThreadToast] = useState<string | null>(null)

  // Scopes reference: Project Defaults vs Listener Specific Scope
  const projectScope = defaultTargetingScopes.find((s) => s.id === 'project-defaults')!
  const listenerScope =
    defaultTargetingScopes.find((s) => s.listenerSlug === slug) ??
    defaultTargetingScopes.find((s) => s.id === slug) ??
    projectScope

  // Per-input-section tab state: 'project' | 'custom'
  const [sectionModes, setSectionModes] = useState<Record<TargetingSectionKey, 'project' | 'custom'>>({
    bookingLink: 'custom',
    offer: 'project',
    customerProblem: 'custom',
    geography: 'custom',
    companySize: 'custom',
    decisionMakers: 'project',
    painTriggers: 'custom',
    negativeExclusions: 'custom',
    positiveCriteria: 'project',
    exampleClients: 'project',
  })

  // Custom values for this listener (editable when 'custom' is active)
  const [customBookingLink, setCustomBookingLink] = useState(
    listenerScope.bookingLink || 'https://cal.com/kilobusiness/lagos-demo'
  )
  const [customOffer, setCustomOffer] = useState(listenerScope.offer || listener.offer)
  const [customCustomerProblem, setCustomCustomerProblem] = useState(
    listenerScope.customerProblem || listener.customerProblem
  )
  const [customGeography, setCustomGeography] = useState<string[]>(
    listenerScope.geography ? [...listenerScope.geography.selected] : ['Lagos Island', 'Lekki Phase 1', 'Victoria Island', 'Ikoyi']
  )
  const [customCompanySize, setCustomCompanySize] = useState<string[]>(
    listenerScope.companySize ? [...listenerScope.companySize.selected] : ['1–20 riders', 'Restaurants & QSRs']
  )
  const [customDecisionMakers, setCustomDecisionMakers] = useState<string[]>(
    listenerScope.decisionMakers ? [...listenerScope.decisionMakers.selected] : ['Founder & CEO', 'Head of Operations']
  )
  const [customPainTriggers, setCustomPainTriggers] = useState<string[]>(
    listenerScope.painTriggers ? [...listenerScope.painTriggers.selected] : ['Lunch rush order drops', '4 dispatchers sharing one phone']
  )
  const [customNegativeExclusions, setCustomNegativeExclusions] = useState<string[]>(
    listenerScope.negativeExclusions ? [...listenerScope.negativeExclusions.selected] : ['Job seekers', 'Consumer lunch orders']
  )
  const [customPositiveCriteria, setCustomPositiveCriteria] = useState<string[]>(
    listenerScope.positiveCriteria || listener.positiveCriteria
  )
  const [customExampleClients, setCustomExampleClients] = useState<string[]>(
    listenerScope.exampleClients || listener.exampleClients
  )

  // Project defaults (read-only reference)
  const projectBookingLink = projectScope.bookingLink || 'https://cal.com/kilobusiness/demo'
  const projectOffer = projectScope.offer || listener.offer
  const projectCustomerProblem = projectScope.customerProblem || listener.customerProblem
  const projectGeography = projectScope.geography.selected
  const projectCompanySize = projectScope.companySize.selected
  const projectDecisionMakers = projectScope.decisionMakers.selected
  const projectPainTriggers = projectScope.painTriggers.selected
  const projectNegativeExclusions = projectScope.negativeExclusions.selected
  const projectPositiveCriteria = projectScope.positiveCriteria || listener.positiveCriteria
  const projectExampleClients = projectScope.exampleClients || listener.exampleClients

  // Active booking link based on section mode
  const activeBookingLink = sectionModes.bookingLink === 'custom' ? customBookingLink : projectBookingLink

  // Add tag inputs state
  const [newGeoInput, setNewGeoInput] = useState('')
  const [showAddGeo, setShowAddGeo] = useState(false)

  const [newSizeInput, setNewSizeInput] = useState('')
  const [showAddSize, setShowAddSize] = useState(false)

  const [newRoleInput, setNewRoleInput] = useState('')
  const [showAddRole, setShowAddRole] = useState(false)

  const [newPainInput, setNewPainInput] = useState('')
  const [showAddPain, setShowAddPain] = useState(false)

  const [newExclusionInput, setNewExclusionInput] = useState('')
  const [showAddExclusion, setShowAddExclusion] = useState(false)

  const [newClientInput, setNewClientInput] = useState('')
  const [showAddClient, setShowAddClient] = useState(false)

  const [newCriteriaInput, setNewCriteriaInput] = useState('')
  const [showAddCriteria, setShowAddCriteria] = useState(false)

  const [copiedLink, setCopiedLink] = useState(false)
  const [savedTargetingToast, setSavedTargetingToast] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Capability Quick Action Chips
  const capabilityChips = [
    {
      label: '⚡ Scan recent 100 messages',
      prompt: `Run a fresh scan across the last 100 messages in ${listener.name} for dispatch bottlenecks.`,
      bg: 'bg-[#ede5fa] hover:bg-[#e4d7f7] text-[#4f279b]',
    },
    {
      label: '🎯 Spot dispatch bottlenecks',
      prompt: `Identify any founders in ${listener.name} complaining about late food drops or dispatchers sharing one phone.`,
      bg: 'bg-[#fff1d6] hover:bg-[#ffe7ba] text-[#8f5200]',
    },
    {
      label: '💡 Offer 1-month free pilot',
      prompt: 'Update our outreach strategy to offer a complimentary 1-month pilot for 4 dispatchers as an entry hook.',
      bg: 'bg-[#e2f7eb] hover:bg-[#cfedd9] text-[#1a6e38]',
    },
    {
      label: '📍 Focus on Lekki & VI fleets',
      prompt: 'Prioritize founders managing food & grocery delivery riders in Lekki Phase 1 and Victoria Island.',
      bg: 'bg-[#def3fc] hover:bg-[#c9eaf8] text-[#0d6486]',
    },
    {
      label: '📅 Insert demo booking link',
      prompt: `Include our active demo booking link (${activeBookingLink}) in all qualified outreach drafts.`,
      bg: 'bg-[#ffeedd] hover:bg-[#ffe0c4] text-[#a4460f]',
    },
    {
      label: '🛡️ Pitch collision lock',
      prompt: 'Focus our pitch on multi-agent collision lock when founders mention order chaos.',
      bg: 'bg-[#ffe4e4] hover:bg-[#ffd1d1] text-[#9c2b2b]',
    },
  ]

  // Conversation history with user-friendly inline tools and plain-English summaries
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'm-user-1',
      sender: 'user',
      time: 'Today 12:40pm',
      text: 'Scan the group for food delivery founders who are complaining about order drops or dispatcher delays.',
    },
    {
      id: 'm-agent-1',
      sender: 'agent',
      headerTitle: 'AUTONOMOUS LISTENER AGENT · Lagos Founders',
      time: 'Today 12:41pm',
      introText: "Understood. Scanning live messages from the Lagos Founders WhatsApp group.",
      toolCalls: [
        {
          id: 'tc-1',
          name: 'scan_wassender_history',
          friendlyTitle: 'Scanned WhatsApp Group Messages',
          label: '✓ Scanned 250 WhatsApp messages in Lagos Founders',
          humanSummary:
            'The listener scanned the last 250 messages posted in Lagos Founders via the Wassender webhook, filtering for dispatch, delivery, and courier pain points.',
          impact: 'Identified 14 relevant founder discussions mentioning rider delays and lost orders.',
          params: {
            group: listener.name,
            platform: listener.channel,
            message_limit: 250,
            keywords: ['riders', 'dispatch', 'orders', 'delivery', 'whatsapp'],
          },
          result: {
            messages_analyzed: 250,
            relevant_transcripts: 14,
            profiles_parsed: 9,
          },
        },
        {
          id: 'tc-2',
          name: 'evaluate_icp_criteria',
          friendlyTitle: 'Lead Qualified: Adaeze Nwosu',
          label: '✓ Qualified lead: Adaeze Nwosu (QuickChow Foods)',
          humanSummary:
            'Adaeze Nwosu confirmed she operates 24 dispatch riders in Lekki and is losing peak lunch orders because 4 dispatchers share one WhatsApp phone. Matches 100% of our ICP.',
          impact: 'Approved for automated outreach. Buying readiness score: 97%.',
          params: {
            candidate: 'Adaeze Nwosu',
            title: 'Founder & CEO',
            company: 'QuickChow Foods',
            quote:
              '“Honestly we are losing so many lunch rush orders because 4 dispatchers are sharing one WhatsApp phone.”',
          },
          result: {
            match_score: 97,
            criteria_matched: [
              'Founder authority',
              'Runs 24 dispatch riders in Lekki',
              'Losing orders in WhatsApp DMs',
            ],
            decision: 'APPROVED_FOR_OUTREACH',
          },
        },
      ],
      text: 'Quick scan of the group feed caught a high-intent signal from Adaeze Nwosu at QuickChow Foods. Her team is losing lunch rush orders because 4 dispatchers are colliding on a single WhatsApp number.\n\nI’ve drafted the outreach offering our multi-agent collision lock and forwarded the thread directly to your Inbox for approval.',
      leadCard: {
        name: 'Adaeze Nwosu',
        role: 'Founder & CEO',
        company: 'QuickChow Foods',
        quote:
          '“Honestly we are losing so many lunch rush orders because 4 dispatchers are sharing one WhatsApp phone.”',
        intentScore: 97,
        inboxLink: '/inbox',
      },
      trailingToolCalls: [
        {
          id: 'tc-3',
          name: 'draft_personalized_outreach',
          friendlyTitle: 'Personalized Outreach Queued',
          label: '✓ Prepared personalized outreach with Cal.com link',
          humanSummary:
            'AI prepared a tailored message addressing Adaeze’s exact pain point (4 dispatchers on 1 phone), proposing the Kilo multi-agent collision lock and offering our 15-min Cal.com walkthrough.',
          impact: 'Thread queued in Inbox with automated follow-up timer.',
          params: {
            lead: 'Adaeze Nwosu',
            channel: 'whatsapp',
            pain_point: '4 dispatchers sharing 1 phone',
            solution: 'Multi-agent collision lock',
            calendar_link: 'https://cal.com/kilobusiness/demo',
          },
          result: {
            draft_status: 'QUEUED_IN_INBOX',
            scheduled_send: 'APPROVED_AND_SENT',
          },
        },
      ],
      closingText: 'Standing by for additional signals. What would you like to steer next?',
    },
    // Independent background autonomous system logs
    {
      id: 'event-1',
      sender: 'trigger-ping',
      time: 'Today 1:04pm',
      text: '⚡ Live Webhook Event — Checked 42 incoming WhatsApp messages (No bottlenecks detected)',
    },
    {
      id: 'event-2',
      sender: 'trigger-ping',
      time: 'Today 1:15pm',
      text: '🟢 Background Monitor — Wassender WhatsApp session healthy · Latency 38ms',
    },
    {
      id: 'm-user-2',
      sender: 'user',
      time: 'Today 1:20pm',
      text: 'Focus pitch on multi-agent collision lock when founders mention order chaos.',
    },
    {
      id: 'm-agent-2',
      sender: 'agent',
      headerTitle: 'AUTONOMOUS LISTENER AGENT · Lagos Founders',
      time: 'Today 1:20pm',
      introText: 'Understood! Updating Lagos Founders evaluation prompt and outreach tactics.',
      toolCalls: [
        {
          id: 'tc-4',
          name: 'update_listener_tactics',
          friendlyTitle: 'Strategy Updated: Multi-Agent Collision Lock',
          label: '✓ Updated strategy: Prioritize multi-agent collision lock',
          humanSummary:
            'The agent updated its live evaluation prompt for Lagos Founders. It will now actively scan upcoming messages for dispatcher collision bottlenecks and pitch the multi-agent shared inbox.',
          impact: 'Live evaluation prompt re-compiled. Instant outreach enabled on matching leads.',
          params: {
            instruction: 'Focus pitch on multi-agent collision lock when founders mention order chaos.',
            group: listener.name,
            platform: 'whatsapp',
          },
          result: {
            status: 'APPLIED_TO_AUTONOMOUS_WORKER',
            timestamp: new Date().toISOString(),
          },
        },
        {
          id: 'tc-5',
          name: 'test_qualification_rules',
          friendlyTitle: 'Tested Qualification Rules',
          label: '✓ Tested ICP rules on 50 recent group discussions',
          humanSummary:
            'Simulated the new tactic against the last 50 group messages to ensure it correctly identifies fleet founders without flagging consumer food buyers or job seekers.',
          impact: 'Rule validation passed with 96% confidence score.',
          params: {
            sample_size: 50,
            target_group: listener.name,
          },
          result: {
            validation: 'PASSED',
            confidence: 0.96,
          },
        },
      ],
      text: 'I have updated my evaluation prompt for Lagos Founders. When scanning upcoming messages, I will immediately leverage: "Focus pitch on multi-agent collision lock". If a matching founder appears, I will draft outreach with this specific angle.',
    },
  ])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  // Steer the Listener Agent with user-friendly inline tools
  const handleSendPrompt = (promptText: string) => {
    if (!promptText.trim()) return

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      time: 'Just now',
      text: promptText.trim(),
    }

    setMessages((prev) => [...prev, userMsg])
    setUserPrompt('')
    setIsThinking(true)

    setTimeout(() => {
      let friendlyTitle1 = 'Updated Strategy Directive'
      let tool1Label = '✓ Updated strategy with new group criteria'
      let humanSummary1 = `The agent applied your directive: "${promptText}".`
      let impact1 = 'Evaluation prompt active for upcoming group messages.'

      let friendlyTitle2 = 'Verified Against Group Corpus'
      let tool2Label = '✓ Attuned AI to 50 recent group discussions'
      let humanSummary2 = 'Simulated prompt against recent discussions to ensure high match accuracy.'
      let impact2 = 'Passed accuracy verification with 95% confidence.'

      let intro = 'Directive received and compiled into live agent prompt.'
      let body = ''

      if (promptText.toLowerCase().includes('pilot') || promptText.toLowerCase().includes('free')) {
        friendlyTitle1 = 'Applied Low-Risk Offer'
        tool1Label = '✓ Updated offer tactic: 1-month complimentary pilot'
        humanSummary1 = 'Added a 1-month complimentary pilot offer for 4 dispatchers to lower buying resistance.'
        impact1 = 'Future outreach will lead with the low-risk free pilot and Cal.com link.'
        intro = 'Offer parameters updated for the Lagos Founders autonomous agent.'
        body = `I updated the outreach tactic to offer a complimentary 1-month pilot for 4 dispatchers. Any qualified lead from ${listener.name} will now receive this low-risk offer along with the Cal.com booking link.`
      } else if (promptText.toLowerCase().includes('scan') || promptText.toLowerCase().includes('recent')) {
        friendlyTitle1 = 'Scanned Recent Group Activity'
        tool1Label = '✓ Scanned recent 100 messages for dispatch bottlenecks'
        humanSummary1 = 'Performed a deep scan across the last 100 messages ingested via the Wassender webhook.'
        impact1 = 'Analyzed conversations against our positive courier fleet criteria.'
        intro = `I ran a scan across recent messages in ${listener.name}.`
        body = `All active conversations have been reviewed against our positive criteria. Verified that Adaeze and Emeka remain the highest buying-readiness signals in the current session.`
      } else if (promptText.toLowerCase().includes('lekki') || promptText.toLowerCase().includes('food')) {
        friendlyTitle1 = 'Attuned to Lekki & VI Food Corridor'
        tool1Label = '✓ Prioritized Lekki & VI restaurant and cloud kitchen fleets'
        humanSummary1 = 'Filtered for food delivery founders running bike messengers in Lekki Phase 1, Victoria Island, and Ikoyi.'
        impact1 = 'AI will prioritize lunch rush delivery pain and multi-branch operations.'
        intro = 'Geographic and industry focus updated.'
        body = 'I have attuned the listener to Lekki and VI food delivery operations. Any founder posting about lunch order delays or rider tracking will be prioritized for automated outreach.'
      } else {
        tool1Label = `✓ Updated strategy: "${promptText.slice(0, 36)}..."`
        intro = 'Strategy directive received and compiled into live agent prompt.'
        body = `Understood! I have updated my evaluation prompt for Lagos Founders. When scanning upcoming messages, I will immediately leverage: "${promptText}". If a matching founder appears, I will draft outreach with this specific angle.`
      }

      const agentMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        sender: 'agent',
        headerTitle: 'AUTONOMOUS LISTENER AGENT · Lagos Founders',
        time: 'Just now',
        introText: intro,
        toolCalls: [
          {
            id: `tc-dyn1-${Date.now()}`,
            name: 'update_listener_tactics',
            friendlyTitle: friendlyTitle1,
            label: tool1Label,
            humanSummary: humanSummary1,
            impact: impact1,
            params: {
              instruction: promptText,
              group: listener.name,
              platform: listener.channel,
            },
            result: {
              status: 'APPLIED_TO_AUTONOMOUS_WORKER',
              timestamp: new Date().toISOString(),
            },
          },
          {
            id: `tc-dyn2-${Date.now()}`,
            name: 'verify_icp_rules',
            friendlyTitle: friendlyTitle2,
            label: tool2Label,
            humanSummary: humanSummary2,
            impact: impact2,
            params: {
              target_group: listener.name,
              test_corpus: '50 recent messages',
            },
            result: {
              validation: 'PASSED',
              confidence: 0.95,
            },
          },
        ],
        text: body,
      }

      setMessages((prev) => [...prev, agentMsg])
      setIsThinking(false)
    }, 600)
  }

  // Upload chat history simulation
  const handleUploadChat = () => {
    if (!uploadedFileName) return
    setUploadSuccess(true)
    setTimeout(() => {
      setUploadModalOpen(false)
      setUploadSuccess(false)
      setUploadedFileName('')

      const uploadPing: ChatMessage = {
        id: `up-${Date.now()}`,
        sender: 'trigger-ping',
        time: 'Just now',
        text: `📁 Chat History Ingested — Chat export imported (${uploadedFileName}) · Ingested 1,200 archived historical messages`,
      }

      const agentResponse: ChatMessage = {
        id: `ag-${Date.now()}`,
        sender: 'agent',
        headerTitle: 'AUTONOMOUS LISTENER AGENT · Lagos Founders',
        time: 'Just now',
        introText: 'Historical chat export indexed successfully.',
        toolCalls: [
          {
            id: `tc-up-${Date.now()}`,
            name: 'parse_historical_export',
            friendlyTitle: 'Extracted Historical Leads',
            label: '✓ Extracted 3 prospective leads from historical chat',
            humanSummary:
              'Parsed 1,200 archived messages. Identified 3 past founder conversations discussing courier delays and rider tracking.',
            impact: 'Indexed profiles and prepared prospective outreach in your Inbox.',
            params: {
              file: uploadedFileName,
              messages_count: 1200,
            },
            result: {
              candidates_identified: ['Emeka Adebayo', 'Yusuf Bello', 'Bola Adeyemi'],
              confidence: 'HIGH_INTENT',
            },
          },
        ],
        text: 'I’ve parsed the uploaded WhatsApp export. I identified 3 past conversations where founders discussed courier delays and rider tracking. I’ve indexed their profiles for prospective outreach in your Inbox.',
      }

      setMessages((prev) => [...prev, uploadPing, agentResponse])
    }, 800)
  }

  // Handle adding live group context to an ongoing 1-on-1 thread in Inbox
  const handleAddToThreadContext = (member: GroupMemberSignal) => {
    // 1. Mark threadAdded as true in local state
    setMembersList((prev) =>
      prev.map((m) => (m.id === member.id ? { ...m, threadAdded: true, status: 'reached-out' } : m))
    )

    const snippet = member.newContextSnippet || member.lastSnippet
    setAddedThreadToast(`✓ Added new context to ${member.name}'s active thread in Inbox`)
    setTimeout(() => setAddedThreadToast(null), 3500)

    // 2. Inject autonomous background event and agent response into chat stream
    const contextPing: ChatMessage = {
      id: `ctx-${Date.now()}`,
      sender: 'trigger-ping',
      time: 'Just now',
      text: `⚡ Thread Context Synchronized — Appended new quote from ${member.name} to active thread in Inbox`,
    }

    const agentNote: ChatMessage = {
      id: `ag-ctx-${Date.now()}`,
      sender: 'agent',
      headerTitle: `AUTONOMOUS LISTENER AGENT · ${listener.name}`,
      time: 'Just now',
      introText: `Context synchronized with 1-on-1 Inbox conversation for ${member.name}.`,
      toolCalls: [
        {
          id: `tc-ctx-${Date.now()}`,
          name: 'inject_thread_context',
          friendlyTitle: `Injected New Context into ${member.name}'s Thread`,
          label: `✓ Attached group intelligence quote to Inbox lead #${member.inboxLeadId || member.id}`,
          humanSummary: `The listener noticed a new message from ${member.name} in the group: "${snippet}". This detail has been appended as an internal note to the ongoing thread in your Inbox so you or the AI auto-responder can reference it seamlessly.`,
          impact: `Active conversation context updated in Inbox. Auto-draft will reference recent fleet expansion.`,
          params: {
            lead_name: member.name,
            lead_phone: member.phone,
            new_message_snippet: snippet,
            inbox_thread_id: member.inboxLeadId || member.id,
          },
          result: {
            status: 'CONTEXT_ATTACHED_TO_INBOX_THREAD',
            timestamp: new Date().toISOString(),
          },
        },
      ],
      text: `I've attached this fresh group signal from ${member.name} to the active thread in your Inbox. When drafting the next reply or when you message them, this fleet expansion detail will be right there in the conversation notes!`,
    }

    setMessages((prev) => [...prev, contextPing, agentNote])
  }

  const handleCopyLink = (url: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(url)
    }
    setCopiedLink(true)
    setTimeout(() => setCopiedLink(false), 2000)
  }

  const handleSetAllModes = (mode: 'project' | 'custom') => {
    setSectionModes({
      bookingLink: mode,
      offer: mode,
      customerProblem: mode,
      geography: mode,
      companySize: mode,
      decisionMakers: mode,
      painTriggers: mode,
      negativeExclusions: mode,
      positiveCriteria: mode,
      exampleClients: mode,
    })
  }

  const handleSaveTargeting = () => {
    setSavedTargetingToast(true)
    setTimeout(() => setSavedTargetingToast(false), 2500)

    const cCount = Object.values(sectionModes).filter((m) => m === 'custom').length
    const pCount = Object.values(sectionModes).filter((m) => m === 'project').length

    const ping: ChatMessage = {
      id: `ping-tgt-${Date.now()}`,
      sender: 'trigger-ping',
      time: 'Just now',
      text: `🎯 Targeting Synchronized — Targeting brief re-compiled for ${listener.name} · ${cCount} custom overrides active, ${pCount} inherited from project defaults`,
    }

    const agentConfirmation: ChatMessage = {
      id: `tgt-confirm-${Date.now()}`,
      sender: 'agent',
      headerTitle: `AUTONOMOUS LISTENER AGENT · ${listener.name}`,
      time: 'Just now',
      introText: 'Targeting rules updated and synchronized with live group webhook scanner.',
      toolCalls: [
        {
          id: `tc-tgt-${Date.now()}`,
          name: 'sync_targeting_brief',
          friendlyTitle: 'Targeting Brief Synchronized',
          label: `✓ Synchronized targeting: ${cCount} custom dimensions active`,
          humanSummary: `Re-compiled qualification rules for ${listener.name}. The AI will match members using the active custom parameters for ${slug} and fallback to project defaults for inherited sections.`,
          impact: `Active booking link set to: ${activeBookingLink}`,
          params: {
            group: listener.name,
            active_booking_link: activeBookingLink,
            custom_sections: Object.entries(sectionModes)
              .filter(([_, m]) => m === 'custom')
              .map(([k]) => k),
          },
          result: {
            status: 'SUCCESS_ACTIVE_IN_SCANNER',
            rule_version: '2026.10',
          },
        },
      ],
      text: `I have updated my evaluation model for ${listener.name}. All incoming webhook messages from ${listener.name} will now be evaluated against these exact parameters. When qualified leads are found, outreach drafts will include: ${activeBookingLink}`,
    }

    setMessages((prev) => [...prev, ping, agentConfirmation])
  }

  const handleAddClient = () => {
    if (!newClientInput.trim()) return
    setCustomExampleClients((prev) => [...new Set([...prev, newClientInput.trim()])])
    setNewClientInput('')
    setShowAddClient(false)
  }

  const handleAddCriteria = () => {
    if (!newCriteriaInput.trim()) return
    setCustomPositiveCriteria((prev) => [...prev, newCriteriaInput.trim()])
    setNewCriteriaInput('')
    setShowAddCriteria(false)
  }

  // Filter group members for this listener from local reactive state
  const currentGroupMembers = membersList.filter(
    (m) => m.listenerSlug === slug
  )

  const filteredMembers = currentGroupMembers.filter((m) => {
    if (radarFilter !== 'all') {
      if (radarFilter === 'has-new-context') {
        if (m.status !== 'has-new-context') return false
      } else if (radarFilter === 'reached-out') {
        if (m.status !== 'reached-out' && m.status !== 'has-new-context') return false
      } else if (m.status !== radarFilter) {
        return false
      }
    }
    if (radarSearch.trim()) {
      const q = radarSearch.toLowerCase()
      const matchPhone = m.phone.toLowerCase().includes(q)
      const matchName = m.name.toLowerCase().includes(q)
      const matchCompany = m.company.toLowerCase().includes(q)
      const matchSnippet = (m.lastSnippet || '').toLowerCase().includes(q)
      const matchThought = (m.aiMindThought || '').toLowerCase().includes(q)
      return matchPhone || matchName || matchCompany || matchSnippet || matchThought
    }
    return true
  })

  const memberStats = {
    total: currentGroupMembers.length,
    newContext: currentGroupMembers.filter((m) => m.status === 'has-new-context').length,
    reached: currentGroupMembers.filter((m) => m.status === 'reached-out' || m.status === 'has-new-context').length,
    highIntent: currentGroupMembers.filter((m) => m.status === 'high-intent').length,
    evaluating: currentGroupMembers.filter((m) => m.status === 'evaluating').length,
    excluded: currentGroupMembers.filter((m) => m.status === 'excluded').length,
    passive: currentGroupMembers.filter((m) => m.status === 'passive').length,
  }

  // Pie chart calculation data
  const totalRosterCount = listener.channel === 'whatsapp' ? 248 : 42
  const activeLeadsCount = memberStats.total
  const silentRosterCount = Math.max(0, totalRosterCount - activeLeadsCount)

  const leadDistribution = [
    { label: 'In Inbox', key: 'reached-out', count: memberStats.reached, color: '#f97316', bg: 'bg-orange-50 dark:bg-orange-950/30 border-orange-200 dark:border-orange-800/50 text-[#c2410c] dark:text-orange-300' },
    { label: 'High Intent', key: 'high-intent', count: memberStats.highIntent, color: '#8b5cf6', bg: 'bg-purple-50 dark:bg-purple-950/30 border-purple-200 dark:border-purple-800/50 text-[#673ab7] dark:text-purple-300' },
    { label: 'Evaluating', key: 'evaluating', count: memberStats.evaluating, color: '#0ea5e9', bg: 'bg-sky-50 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/50 text-[#0277bd] dark:text-sky-300' },
    { label: 'Excluded', key: 'excluded', count: memberStats.excluded, color: '#9ca3af', bg: 'bg-gray-50 dark:bg-zinc-800/40 border-gray-200 dark:border-zinc-700/50 text-[#757575] dark:text-zinc-400' },
    { label: 'Passive Roster', key: 'passive', count: memberStats.passive, color: '#64748b', bg: 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300' },
  ]

  const rosterDistribution = [
    { label: 'Active Signals', key: 'all', count: activeLeadsCount, color: '#8b5cf6', bg: 'bg-purple-50 dark:bg-purple-950/30 border-purple-200 dark:border-purple-800/50 text-[#673ab7] dark:text-purple-300' },
    { label: 'Silent in Roster', key: 'passive', count: silentRosterCount, color: '#10b981', bg: 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-300' },
  ]

  const activeChartData = chartMode === 'leads' ? leadDistribution : rosterDistribution
  const chartTotal = activeChartData.reduce((acc, curr) => acc + curr.count, 0) || 1
  const circumference = 2 * Math.PI * 44 // r = 44 -> ~276.46

  let accumulatedPercent = 0
  const chartSlices = activeChartData.map((item) => {
    const percent = item.count / chartTotal
    const strokeLength = percent * circumference
    const strokeOffset = accumulatedPercent * circumference
    accumulatedPercent += percent
    return {
      ...item,
      percent: Math.round(percent * 100),
      strokeLength,
      strokeOffset,
    }
  })

  const customCount = Object.values(sectionModes).filter((m) => m === 'custom').length
  const projectCount = Object.values(sectionModes).filter((m) => m === 'project').length

  return (
    <Shell>
      <div className="flex h-full w-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#fffdf8] dark:bg-[#0c0c0e] text-[var(--ink)] dark:text-[#f4f4f6]">
        {/* Top Header Bar */}
        <header className="shrink-0 border-b border-[var(--border)] dark:border-[#222226] bg-white/95 dark:bg-[#111114]/90 px-6 py-3.5 backdrop-blur-md">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-[#fff4df] dark:bg-[#251e12] border border-[#f5dda6] dark:border-[#4a3a1d] text-[var(--ink)] dark:text-white shadow-2xs">
                {listener.channel === 'whatsapp' ? (
                  <WhatsAppIcon className="size-4 text-[#25D366]" />
                ) : (
                  <TelegramIcon className="size-4 text-[#229ED9]" />
                )}
              </div>

              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-base font-black text-[var(--ink)] dark:text-white tracking-tight">
                    {listener.name}
                  </h1>
                  <span className="flex items-center gap-1 rounded-full bg-[#f0fadf] dark:bg-[#122818] px-2 py-0.5 text-[9px] font-extrabold text-[#327017] dark:text-[#86efac]">
                    <span className="size-1.5 rounded-full bg-[#327017] dark:bg-[#86efac] animate-pulse" />
                    Listening Live
                  </span>
                </div>
                <p className="text-[11px] text-[var(--muted)] dark:text-[#8c8c9a] flex items-center gap-2">
                  <span>{listener.source}</span>
                  <span>·</span>
                  <span>{listener.activeSignals} active signals captured</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setUploadModalOpen(true)}
                className="flex items-center gap-1.5 rounded-full border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#161619] px-3.5 py-1.5 text-xs font-bold text-[var(--ink)] dark:text-white shadow-2xs hover:bg-[#fff9eb] dark:hover:bg-[#1c1c22] transition"
              >
                <UploadCloud size={13} />
                <span>Upload Chat History</span>
              </button>

              <Link
                href="/inbox"
                className="flex items-center gap-1.5 rounded-full bg-[var(--ink)] dark:bg-white px-4 py-1.5 text-xs font-black text-white dark:text-[#0c0c0e] hover:bg-black dark:hover:bg-zinc-200 transition shadow-xs"
              >
                <span>View Inbox</span>
                <ArrowRight size={12} />
              </Link>
            </div>
          </div>
        </header>

        {/* 2-Column Split: Left 60% (AI Chat Console) | Right 40% (Targeting & Member Radar Tabs) */}
        <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
          {/* LEFT 60%: Conversational AI Listener Console */}
          <section
            className={`min-h-0 min-w-0 flex-col border-r border-[var(--border)] dark:border-[#222226] bg-[#fffefc] dark:bg-[#0c0c0e] transition-all duration-200 ${
              rightSidebarTab === 'radar' && isRadarExpanded
                ? 'hidden'
                : 'flex flex-1 sm:flex-[.55] lg:flex-[.58]'
            }`}
          >
            {/* Header: Cleaned up, focused on Project Capabilities (No confusing trading terms) */}
            <div className="border-b border-[var(--border)] dark:border-[#222226] bg-[#fffcf6] dark:bg-[#111114] px-6 py-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex size-6 items-center justify-center rounded-lg bg-[var(--yellow)] text-[var(--ink)]">
                      <Sparkles size={13} />
                    </span>
                    <h2 className="text-base font-black text-[var(--ink)] dark:text-white tracking-tight">
                      Autonomous Group Listener
                    </h2>
                  </div>
                  <p className="text-[11px] text-[var(--muted)] dark:text-[#8c8c9a] mt-0.5">
                    Live AI monitoring WhatsApp & Telegram messages · Detects logistics pain · Drafts personalized outreach.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1.5 rounded-full bg-[#f0fadf] dark:bg-[#122818] border border-[#d6f0be] dark:border-[#1e4d2e] px-2.5 py-0.5 text-[10px] font-extrabold text-[#327017] dark:text-[#86efac]">
                    <span className="size-1.5 rounded-full bg-[#327017] dark:bg-[#86efac] animate-pulse" />
                    Listening Live
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([
                        {
                          id: 'ping-reset',
                          sender: 'trigger-ping',
                          time: 'Just now',
                          text: `🔄 Session Reset — Listener buffer cleared & re-attuned to ${listener.name}`,
                        },
                      ])
                    }}
                    className="rounded-full border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#161619] px-2.5 py-0.5 text-[10px] font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white shadow-2xs"
                  >
                    Clear Chat
                  </button>
                </div>
              </div>

              {/* Capability Quick Action Chips (Project-Specific & Educational) */}
              <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5 custom-scrollbar">
                {capabilityChips.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => handleSendPrompt(chip.prompt)}
                    className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-black transition shadow-2xs whitespace-nowrap ${chip.bg}`}
                    title={chip.prompt}
                  >
                    <span>{chip.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Conversation Stream with User-Friendly Inline Tools & Autonomous Status Logs */}
            <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 custom-scrollbar">
              <div className="mx-auto max-w-[700px] space-y-4">
                {messages.map((msg) => {
                  // 1) Autonomous Background System Event (e.g. Webhook ingest, targeting sync, monitor status)
                  if (msg.sender === 'trigger-ping') {
                    return (
                      <div key={msg.id} className="flex justify-center my-2.5">
                        <div className="rounded-full border border-emerald-200/90 dark:border-emerald-800/60 bg-emerald-50/95 dark:bg-[#0c2415] px-4 py-1 text-[10px] font-semibold text-emerald-950 dark:text-emerald-200 shadow-2xs flex items-center gap-2">
                          <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                          <span>{msg.text}</span>
                          <span className="text-emerald-700/60 dark:text-emerald-400/60 font-normal shrink-0">· {msg.time}</span>
                        </div>
                      </div>
                    )
                  }

                  // 2) User Instruction (Dark bubble on the right)
                  if (msg.sender === 'user') {
                    return (
                      <div key={msg.id} className="flex flex-col items-end">
                        <div className="max-w-[76%] rounded-2xl rounded-tr-sm bg-[#1e1e1e] dark:bg-[#27272f] p-4 text-xs text-white shadow-xs leading-relaxed">
                          <div className="flex items-center justify-between gap-3 pb-1 border-b border-white/10 mb-2">
                            <span className="status-label text-[9px] font-bold text-white/60">YOU</span>
                            <span className="text-[10px] text-white/40">{msg.time}</span>
                          </div>
                          <p>{msg.text}</p>
                        </div>
                      </div>
                    )
                  }

                  // 3) Agent Message with USER-FRIENDLY INLINE TOOL CALLS
                  return (
                    <div key={msg.id} className="flex flex-col items-start">
                      <div className="w-full max-w-[90%] rounded-2xl border border-[#dfe6eb] dark:border-[#26262b] bg-[#f6f9fa] dark:bg-[#161619] p-5 text-xs text-[var(--ink)] dark:text-zinc-100 shadow-2xs leading-relaxed">
                        {/* Header Row: Agent Title on left, Timestamp on right */}
                        <div className="flex items-center justify-between pb-2 border-b border-[#e2eaee] dark:border-[#242429] mb-3">
                          <span className="status-label text-[10px] font-black text-[#5a6a75] dark:text-[#a1a1aa] tracking-wide">
                            {msg.headerTitle || 'AUTONOMOUS LISTENER AGENT'}
                          </span>
                          <span className="text-[10px] font-medium text-[var(--muted)] dark:text-[#8c8c9a]">
                            {msg.time}
                          </span>
                        </div>

                        {/* Intro / Salutation */}
                        {msg.introText && (
                          <p className="text-xs font-medium text-[var(--ink)] dark:text-zinc-100 mb-3">
                            {msg.introText}
                          </p>
                        )}

                        {/* Inline Tool Call Badges (Non-Tech Plain English) */}
                        {msg.toolCalls && msg.toolCalls.length > 0 && (
                          <div className="mb-3.5 flex flex-wrap gap-2">
                            {msg.toolCalls.map((tc) => (
                              <button
                                key={tc.id}
                                type="button"
                                onClick={() => {
                                  setActiveToolModal(tc)
                                  setShowRawJson(false)
                                }}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#c3e3cb] dark:border-[#1a4a2b] bg-[#eefaf2] dark:bg-[#0e2a18] px-3.5 py-1 text-xs font-bold text-[#1a7431] dark:text-[#4ade80] hover:bg-[#e1f5e7] dark:hover:bg-[#143922] transition shadow-2xs cursor-pointer"
                                title="Click to view full non-technical explanation and execution details"
                              >
                                <span className="flex size-3.5 items-center justify-center rounded-full bg-[#28a745] text-white text-[9px]">
                                  ✓
                                </span>
                                <span>{tc.label}</span>
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Main Message Explanation Text */}
                        {msg.text && (
                          <p className="whitespace-pre-line text-xs leading-relaxed text-[#2c3338] dark:text-zinc-200">
                            {msg.text}
                          </p>
                        )}

                        {/* In-stream Lead Milestone Card (if lead qualified) */}
                        {msg.leadCard && (
                          <div className="mt-4 rounded-xl border border-[#f5dda6] dark:border-[#4a3a1d] bg-white dark:bg-[#1d1912] p-4 shadow-2xs">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2.5">
                                <span className="flex size-7 items-center justify-center rounded-lg bg-[#ffc93c] text-[var(--ink)] font-black text-xs">
                                  <Sparkles size={13} />
                                </span>
                                <div>
                                  <p className="text-xs font-black text-[#5f3e04] dark:text-[#fde047]">
                                    Lead Qualified & Queued: {msg.leadCard.name}
                                  </p>
                                  <p className="text-[10px] text-[#8a5b0e] dark:text-[#fcd34d]">
                                    {msg.leadCard.role} · {msg.leadCard.company}
                                  </p>
                                </div>
                              </div>

                              <Link
                                href={msg.leadCard.inboxLink}
                                className="flex items-center gap-1 rounded-full bg-[var(--ink)] dark:bg-white px-3.5 py-1.5 text-[10px] font-black text-white dark:text-[#0c0c0e] hover:bg-black dark:hover:bg-zinc-200 transition shadow-xs"
                              >
                                <span>Open in Inbox</span>
                                <ArrowRight size={10} />
                              </Link>
                            </div>

                            <div className="mt-3 rounded-lg bg-[#fffdf7] dark:bg-[#262016] p-3 border border-[#f5e4c4] dark:border-[#4a3915]">
                              <p className="text-xs italic text-[#4a3f2c] dark:text-zinc-300">
                                {msg.leadCard.quote}
                              </p>
                            </div>

                            <div className="mt-2.5 flex items-center justify-between text-[10px] font-bold text-[#805307] dark:text-[#fde047]">
                              <span>
                                Intent Match: {msg.leadCard.intentScore}% (High Buying Readiness)
                              </span>
                              <span>Forwarded to WhatsApp thread</span>
                            </div>
                          </div>
                        )}

                        {/* Trailing Tool Calls */}
                        {msg.trailingToolCalls && msg.trailingToolCalls.length > 0 && (
                          <div className="mt-3.5 flex flex-wrap gap-2">
                            {msg.trailingToolCalls.map((tc) => (
                              <button
                                key={tc.id}
                                type="button"
                                onClick={() => {
                                  setActiveToolModal(tc)
                                  setShowRawJson(false)
                                }}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#c3e3cb] dark:border-[#1a4a2b] bg-[#eefaf2] dark:bg-[#0e2a18] px-3.5 py-1 text-xs font-bold text-[#1a7431] dark:text-[#4ade80] hover:bg-[#e1f5e7] dark:hover:bg-[#143922] transition shadow-2xs cursor-pointer"
                                title="Click to view tool details"
                              >
                                <span className="flex size-3.5 items-center justify-center rounded-full bg-[#28a745] text-white text-[9px]">
                                  ✓
                                </span>
                                <span>{tc.label}</span>
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Closing question / prompt */}
                        {msg.closingText && (
                          <p className="mt-3 text-xs font-medium text-[var(--ink)] dark:text-zinc-100">
                            {msg.closingText}
                          </p>
                        )}
                      </div>
                    </div>
                  )
                })}

                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Steer Console Input Dock */}
            <div className="border-t border-[var(--border)] dark:border-[#222226] bg-white dark:bg-[#111114] p-3.5 sm:p-4">
              <div className="mx-auto max-w-[700px]">
                <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-[#fffbf4] dark:bg-[#161619] p-2 focus-within:border-[#f5a623] focus-within:ring-2 focus-within:ring-[#f5c842]/40 shadow-xs">
                  <input
                    value={userPrompt}
                    onChange={(e) => setUserPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSendPrompt(userPrompt)
                    }}
                    placeholder="Steer the listener... (e.g. Focus on Lekki food dispatchers, offer 1 month free pilot)"
                    className="min-w-0 flex-1 bg-transparent px-3 text-xs text-[var(--ink)] dark:text-white outline-none placeholder:text-[var(--muted)] dark:placeholder:text-[#767682]"
                  />
                  <button
                    type="button"
                    onClick={() => handleSendPrompt(userPrompt)}
                    disabled={!userPrompt.trim() || isThinking}
                    className="flex items-center gap-1.5 rounded-full bg-[var(--ink)] dark:bg-white px-4 py-2 text-xs font-black text-white dark:text-[#0c0c0e] hover:bg-black dark:hover:bg-zinc-200 disabled:opacity-40 transition shadow-xs"
                  >
                    <span>{isThinking ? 'Updating…' : 'Steer agent'}</span>
                    <Send size={11} />
                  </button>
                </div>
                <p className="mt-1 text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] text-center">
                  Autonomous agent runs continuously · Instruct strategy anytime · Tools execute inline
                </p>
              </div>
            </div>
          </section>

          {/* RIGHT PANEL: 2-Tab View (1: Targeting Brief | 2: Member Radar & AI Mind) */}
          <aside
            className={`flex min-h-0 min-w-0 flex-col overflow-y-auto bg-[#fffcf7] dark:bg-[#111114] p-4 sm:p-6 space-y-4 custom-scrollbar transition-all duration-200 ${
              rightSidebarTab === 'radar' && isRadarExpanded
                ? 'flex-1 w-full max-w-full'
                : 'flex-[.40]'
            }`}
          >
            {/* Top Tabs Switcher */}
            <div className="flex items-center rounded-xl bg-[#ece5d8] dark:bg-[#1c1c22] p-1 gap-1">
              <button
                type="button"
                onClick={() => setRightSidebarTab('targeting')}
                className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition ${
                  rightSidebarTab === 'targeting'
                    ? 'bg-white dark:bg-[#282832] text-[var(--ink)] dark:text-white shadow-xs'
                    : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                }`}
              >
                <Target size={13} />
                <span>Targeting Brief</span>
              </button>

              <button
                type="button"
                onClick={() => setRightSidebarTab('radar')}
                className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition ${
                  rightSidebarTab === 'radar'
                    ? 'bg-white dark:bg-[#282832] text-[var(--ink)] dark:text-white shadow-xs'
                    : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                }`}
              >
                <Users size={13} />
                <span>Member Radar & Mind</span>
                <span className="rounded-full bg-[#f48a5b] px-1.5 py-0.2 text-[9px] font-black text-white">
                  {currentGroupMembers.length}
                </span>
              </button>
            </div>

            {/* TAB 1: TARGETING BRIEF */}
            {rightSidebarTab === 'targeting' && (
              <div className="space-y-4">
                {/* Header & Status Bar */}
                <div className="border-b border-[var(--border)] dark:border-[#222226] pb-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">Targeting Brief & ICP</span>
                      <h2 className="text-base font-black text-[var(--ink)] dark:text-white mt-0.5">What should we notice?</h2>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Link
                        href="/targeting"
                        className="flex items-center gap-1 rounded-full border border-[#dec9ab] dark:border-[#2a2a30] bg-white dark:bg-[#161619] px-2.5 py-1 text-[10px] font-extrabold text-[var(--ink)] dark:text-white shadow-2xs hover:bg-[#fff9eb] dark:hover:bg-[#1c1c22] transition"
                        title="Open in full Targeting Hub"
                      >
                        <Target size={11} />
                        <span>Targeting Hub</span>
                      </Link>
                    </div>
                  </div>

                  <p className="text-xs text-[var(--muted)] dark:text-[#8c8c9a] leading-relaxed">
                    Qualification parameters for <span className="font-bold text-[var(--ink)] dark:text-white">{listener.name}</span>. Toggle between <span className="font-bold text-[var(--ink)] dark:text-white">🏢 Project Default</span> and <span className="font-bold text-[var(--ink)] dark:text-white">🎯 Custom</span> on each input section to manage group targeting.
                  </p>

                  {/* Summary & Batch Controls Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#161619] border border-[var(--border)] dark:border-[#26262b] p-2.5 shadow-2xs">
                    <div className="flex items-center gap-1.5 text-[10px] font-black">
                      <span className="rounded-full bg-[#ffebd9] dark:bg-[#331c10] text-[#c2410c] dark:text-[#fb923c] px-2 py-0.5">
                        🎯 {customCount} Custom
                      </span>
                      <span className="rounded-full bg-[#f0ebd9] dark:bg-[#242429] text-[var(--muted)] dark:text-[#8c8c9a] px-2 py-0.5">
                        🏢 {projectCount} Default
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleSetAllModes('project')}
                        className="rounded-lg border border-[var(--border)] dark:border-[#2a2a30] bg-[#fffdf8] dark:bg-[#1f1f26] px-2 py-1 text-[10px] font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white hover:bg-white dark:hover:bg-[#282832] shadow-2xs transition"
                        title="Set all sections to inherit project defaults"
                      >
                        Reset All
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetAllModes('custom')}
                        className="rounded-lg border border-[var(--border)] dark:border-[#2a2a30] bg-[#fffdf8] dark:bg-[#1f1f26] px-2 py-1 text-[10px] font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white hover:bg-white dark:hover:bg-[#282832] shadow-2xs transition"
                        title="Set all sections to custom for this listener"
                      >
                        Customize All
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveTargeting}
                        className="flex items-center gap-1 rounded-lg bg-[var(--ink)] dark:bg-white px-2.5 py-1 text-[10px] font-black text-white dark:text-[#0c0c0e] hover:bg-black dark:hover:bg-zinc-200 shadow-xs transition"
                      >
                        {savedTargetingToast ? (
                          <>
                            <Check size={11} className="text-[#85e396] dark:text-[#10b981]" />
                            <span>Saved!</span>
                          </>
                        ) : (
                          <>
                            <Sparkles size={11} className="text-[#ffd043]" />
                            <span>Save & Attune</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* 1. DEMO BOOKING LINK (Per-section Tab) */}
                <div className="space-y-2 rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 border-b border-[#f3eee4] dark:border-[#242429] pb-2">
                    <div className="flex items-center gap-1.5">
                      <Calendar size={13} className="text-[#c2410c] dark:text-[#fb923c]" />
                      <h4 className="text-xs font-black text-[var(--ink)] dark:text-white">Demo Booking Link</h4>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                          sectionModes.bookingLink === 'custom'
                            ? 'bg-[#ffebd9] dark:bg-[#331c10] text-[#c2410c] dark:text-[#fb923c]'
                            : 'bg-[#f0ebd9] dark:bg-[#242429] text-[var(--muted)] dark:text-[#8c8c9a]'
                        }`}
                      >
                        {sectionModes.bookingLink === 'custom' ? 'Custom Active' : 'Project Default'}
                      </span>
                    </div>

                    <div className="flex items-center rounded-lg bg-[#efe9dd] dark:bg-[#202028] p-0.5 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, bookingLink: 'project' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.bookingLink === 'project'
                            ? 'bg-white dark:bg-[#2c2c36] text-[var(--ink)] dark:text-white shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🏢 Project
                      </button>
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, bookingLink: 'custom' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.bookingLink === 'custom'
                            ? 'bg-[var(--ink)] dark:bg-white text-white dark:text-[#0c0c0e] shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🎯 Custom
                      </button>
                    </div>
                  </div>

                  {sectionModes.bookingLink === 'custom' ? (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center gap-2 rounded-xl border border-[#f5dda6] dark:border-[#4a3915] bg-[#fffdf9] dark:bg-[#1c1710] p-2 focus-within:border-[var(--ink)] dark:focus-within:border-zinc-400">
                        <Link2 size={13} className="text-[#c2410c] dark:text-[#fb923c] shrink-0" />
                        <input
                          value={customBookingLink}
                          onChange={(e) => setCustomBookingLink(e.target.value)}
                          placeholder="e.g. https://cal.com/kilobusiness/lagos-demo"
                          className="min-w-0 flex-1 text-xs font-mono text-[var(--ink)] dark:text-white bg-transparent outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleCopyLink(customBookingLink)}
                          className="flex items-center gap-1 rounded-md border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#202026] px-2 py-1 text-[10px] font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white shadow-2xs"
                          title="Copy Link"
                        >
                          {copiedLink ? <Check size={11} className="text-green-600 dark:text-green-400" /> : <Copy size={11} />}
                          <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                        </button>
                        <a
                          href={customBookingLink}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 rounded-md bg-[#fff4df] dark:bg-[#2c200c] px-2 py-1 text-[10px] font-bold text-[#805307] dark:text-[#fcd34d] hover:bg-[#ffecc4] dark:hover:bg-[#382b12]"
                          title="Test Link"
                        >
                          <ExternalLink size={11} />
                          <span>Test</span>
                        </a>
                      </div>
                      <p className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
                        Custom calendar booking link for {listener.name}. Automatically inserted into AI outreach messages when leads qualify.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1 pt-1">
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-[#fbf9f4] dark:bg-[#121215] p-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Link2 size={13} className="text-[var(--muted)] dark:text-[#8c8c9a] shrink-0" />
                          <span className="truncate font-mono text-xs text-[#524b42] dark:text-zinc-300">
                            {projectBookingLink}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyLink(projectBookingLink)}
                            className="rounded-md border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#202026] px-2 py-1 text-[10px] font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white shadow-2xs"
                          >
                            {copiedLink ? 'Copied' : 'Copy'}
                          </button>
                          <a
                            href={projectBookingLink}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-md border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#202026] px-2 py-1 text-[10px] font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white shadow-2xs"
                          >
                            Test ↗
                          </a>
                        </div>
                      </div>
                      <p className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] italic">
                        Using Project Default link. Switch to 'Custom' above to assign a dedicated calendar or UTM link for this group.
                      </p>
                    </div>
                  )}
                </div>

                {/* 2. YOUR OFFER & POSITIONING (Per-section Tab) */}
                <div className="space-y-2 rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 border-b border-[#f3eee4] dark:border-[#242429] pb-2">
                    <div className="flex items-center gap-1.5">
                      <Target size={13} className="text-[#855400] dark:text-[#fcd34d]" />
                      <h4 className="text-xs font-black text-[var(--ink)] dark:text-white">Your Offer</h4>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                          sectionModes.offer === 'custom'
                            ? 'bg-[#ffebd9] dark:bg-[#331c10] text-[#c2410c] dark:text-[#fb923c]'
                            : 'bg-[#f0ebd9] dark:bg-[#242429] text-[var(--muted)] dark:text-[#8c8c9a]'
                        }`}
                      >
                        {sectionModes.offer === 'custom' ? 'Custom Active' : 'Project Default'}
                      </span>
                    </div>

                    <div className="flex items-center rounded-lg bg-[#efe9dd] dark:bg-[#202028] p-0.5 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, offer: 'project' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.offer === 'project'
                            ? 'bg-white dark:bg-[#2c2c36] text-[var(--ink)] dark:text-white shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🏢 Project
                      </button>
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, offer: 'custom' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.offer === 'custom'
                            ? 'bg-[var(--ink)] dark:bg-white text-white dark:text-[#0c0c0e] shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🎯 Custom
                      </button>
                    </div>
                  </div>

                  {sectionModes.offer === 'custom' ? (
                    <div className="space-y-1 pt-1">
                      <textarea
                        value={customOffer}
                        onChange={(e) => setCustomOffer(e.target.value)}
                        rows={3}
                        className="w-full rounded-xl border border-[#f5dda6] dark:border-[#4a3915] bg-[#fffdfa] dark:bg-[#1c1710] p-3 text-xs text-[#3d372f] dark:text-zinc-200 leading-relaxed outline-none focus:border-[var(--ink)] dark:focus:border-zinc-400 resize-none"
                      />
                      <p className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
                        Custom pitch angle used by the AI when engaging leads detected in {listener.name}.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1 pt-1">
                      <div className="rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-[#fbf9f4] dark:bg-[#121215] p-3 text-xs text-[#524b42] dark:text-zinc-300 leading-relaxed">
                        {projectOffer}
                      </div>
                      <p className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] italic">
                        Using Project Default offer. Switch to 'Custom' above to tailor the value proposition for this group.
                      </p>
                    </div>
                  )}
                </div>

                {/* 3. CUSTOMER PROBLEM (Per-section Tab) */}
                <div className="space-y-2 rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 border-b border-[#f3eee4] dark:border-[#242429] pb-2">
                    <div className="flex items-center gap-1.5">
                      <Info size={13} className="text-[#855400] dark:text-[#fcd34d]" />
                      <h4 className="text-xs font-black text-[var(--ink)] dark:text-white">Customer Problem</h4>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                          sectionModes.customerProblem === 'custom'
                            ? 'bg-[#ffebd9] dark:bg-[#331c10] text-[#c2410c] dark:text-[#fb923c]'
                            : 'bg-[#f0ebd9] dark:bg-[#242429] text-[var(--muted)] dark:text-[#8c8c9a]'
                        }`}
                      >
                        {sectionModes.customerProblem === 'custom' ? 'Custom Active' : 'Project Default'}
                      </span>
                    </div>

                    <div className="flex items-center rounded-lg bg-[#efe9dd] dark:bg-[#202028] p-0.5 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, customerProblem: 'project' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.customerProblem === 'project'
                            ? 'bg-white dark:bg-[#2c2c36] text-[var(--ink)] dark:text-white shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🏢 Project
                      </button>
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, customerProblem: 'custom' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.customerProblem === 'custom'
                            ? 'bg-[var(--ink)] dark:bg-white text-white dark:text-[#0c0c0e] shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🎯 Custom
                      </button>
                    </div>
                  </div>

                  {sectionModes.customerProblem === 'custom' ? (
                    <div className="space-y-1 pt-1">
                      <textarea
                        value={customCustomerProblem}
                        onChange={(e) => setCustomCustomerProblem(e.target.value)}
                        rows={2}
                        className="w-full rounded-xl border border-[#f5dda6] dark:border-[#4a3915] bg-[#fffdfa] dark:bg-[#1c1710] p-3 text-xs text-[#3d372f] dark:text-zinc-200 leading-relaxed outline-none focus:border-[var(--ink)] dark:focus:border-zinc-400 resize-none"
                      />
                      <p className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
                        Pain trigger that activates qualification for members of {listener.name}.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1 pt-1">
                      <div className="rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-[#fbf9f4] dark:bg-[#121215] p-3 text-xs text-[#524b42] dark:text-zinc-300 leading-relaxed">
                        {projectCustomerProblem}
                      </div>
                      <p className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] italic">
                        Using Project Default customer problem.
                      </p>
                    </div>
                  )}
                </div>

                {/* 4. TARGET GEOGRAPHIES (Per-section Tab) */}
                <div className="space-y-2 rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 border-b border-[#f3eee4] dark:border-[#242429] pb-2">
                    <div className="flex items-center gap-1.5">
                      <MapPin size={13} className="text-[#c2410c] dark:text-[#fb923c]" />
                      <h4 className="text-xs font-black text-[var(--ink)] dark:text-white">Target Geographies</h4>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                          sectionModes.geography === 'custom'
                            ? 'bg-[#ffebd9] dark:bg-[#331c10] text-[#c2410c] dark:text-[#fb923c]'
                            : 'bg-[#f0ebd9] dark:bg-[#242429] text-[var(--muted)] dark:text-[#8c8c9a]'
                        }`}
                      >
                        {sectionModes.geography === 'custom' ? 'Custom Active' : 'Project Default'}
                      </span>
                    </div>

                    <div className="flex items-center rounded-lg bg-[#efe9dd] dark:bg-[#202028] p-0.5 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, geography: 'project' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.geography === 'project'
                            ? 'bg-white dark:bg-[#2c2c36] text-[var(--ink)] dark:text-white shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🏢 Project
                      </button>
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, geography: 'custom' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.geography === 'custom'
                            ? 'bg-[var(--ink)] dark:bg-white text-white dark:text-[#0c0c0e] shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🎯 Custom
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {(sectionModes.geography === 'custom' ? customGeography : projectGeography).map((geo) => (
                      <span
                        key={geo}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold transition shadow-2xs ${
                          sectionModes.geography === 'custom'
                            ? 'border border-[#f0cfa0] dark:border-[#523d24] bg-[#fffdfa] dark:bg-[#221c12] text-[var(--ink)] dark:text-zinc-200'
                            : 'border border-[var(--border)] dark:border-[#26262b] bg-[#f8f4ec] dark:bg-[#18181c] text-[#4a453e] dark:text-zinc-400'
                        }`}
                      >
                        <span>{geo}</span>
                        {sectionModes.geography === 'custom' && (
                          <button
                            type="button"
                            onClick={() => setCustomGeography((p) => p.filter((g) => g !== geo))}
                            className="text-[var(--muted)] dark:text-[#8c8c9a] hover:text-red-600 ml-0.5"
                          >
                            <X size={10} />
                          </button>
                        )}
                      </span>
                    ))}

                    {sectionModes.geography === 'custom' && (
                      showAddGeo ? (
                        <div className="flex items-center gap-1">
                          <input
                            value={newGeoInput}
                            onChange={(e) => setNewGeoInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && newGeoInput.trim()) {
                                setCustomGeography((p) => [...new Set([...p, newGeoInput.trim()])])
                                setNewGeoInput('')
                                setShowAddGeo(false)
                              }
                            }}
                            placeholder="e.g. Lekki Phase 1"
                            className="rounded-full border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#18181c] px-2.5 py-1 text-xs text-[var(--ink)] dark:text-white outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newGeoInput.trim()) return
                              setCustomGeography((p) => [...new Set([...p, newGeoInput.trim()])])
                              setNewGeoInput('')
                              setShowAddGeo(false)
                            }}
                            className="rounded-full bg-[var(--ink)] dark:bg-white px-2.5 py-1 text-[10px] font-bold text-white dark:text-[#0c0c0e]"
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAddGeo(false)}
                            className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white px-1"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowAddGeo(true)}
                          className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#dec9ab] dark:border-[#4a3915] px-2.5 py-1 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:border-[var(--ink)] dark:hover:border-zinc-400 hover:text-[var(--ink)] dark:hover:text-white"
                        >
                          <Plus size={10} /> + Add
                        </button>
                      )
                    )}
                  </div>

                  {sectionModes.geography === 'custom' ? (
                    <p className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] pt-1">
                      AI matches mentions of these cities and operating zones in group messages.
                    </p>
                  ) : (
                    <p className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] italic pt-0.5">
                      Using Project Default locations.
                    </p>
                  )}
                </div>

                {/* 5. FLEET SCALE & COMPANY PROFILE (Per-section Tab) */}
                <div className="space-y-2 rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 border-b border-[#f3eee4] dark:border-[#242429] pb-2">
                    <div className="flex items-center gap-1.5">
                      <Building2 size={13} className="text-[#0277bd] dark:text-[#38bdf8]" />
                      <h4 className="text-xs font-black text-[var(--ink)] dark:text-white">Fleet Scale & Size</h4>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                          sectionModes.companySize === 'custom'
                            ? 'bg-[#ffebd9] dark:bg-[#331c10] text-[#c2410c] dark:text-[#fb923c]'
                            : 'bg-[#f0ebd9] dark:bg-[#242429] text-[var(--muted)] dark:text-[#8c8c9a]'
                        }`}
                      >
                        {sectionModes.companySize === 'custom' ? 'Custom Active' : 'Project Default'}
                      </span>
                    </div>

                    <div className="flex items-center rounded-lg bg-[#efe9dd] dark:bg-[#202028] p-0.5 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, companySize: 'project' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.companySize === 'project'
                            ? 'bg-white dark:bg-[#2c2c36] text-[var(--ink)] dark:text-white shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🏢 Project
                      </button>
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, companySize: 'custom' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.companySize === 'custom'
                            ? 'bg-[var(--ink)] dark:bg-white text-white dark:text-[#0c0c0e] shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🎯 Custom
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {(sectionModes.companySize === 'custom' ? customCompanySize : projectCompanySize).map((size) => (
                      <span
                        key={size}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold transition shadow-2xs ${
                          sectionModes.companySize === 'custom'
                            ? 'border border-[#b3e5fc] dark:border-[#164e63] bg-[#f0f8fd] dark:bg-[#0c2430] text-[var(--ink)] dark:text-zinc-200'
                            : 'border border-[var(--border)] dark:border-[#26262b] bg-[#f8f4ec] dark:bg-[#18181c] text-[#4a453e] dark:text-zinc-400'
                        }`}
                      >
                        <span>{size}</span>
                        {sectionModes.companySize === 'custom' && (
                          <button
                            type="button"
                            onClick={() => setCustomCompanySize((p) => p.filter((s) => s !== size))}
                            className="text-[var(--muted)] dark:text-[#8c8c9a] hover:text-red-600 ml-0.5"
                          >
                            <X size={10} />
                          </button>
                        )}
                      </span>
                    ))}

                    {sectionModes.companySize === 'custom' && (
                      showAddSize ? (
                        <div className="flex items-center gap-1">
                          <input
                            value={newSizeInput}
                            onChange={(e) => setNewSizeInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && newSizeInput.trim()) {
                                setCustomCompanySize((p) => [...new Set([...p, newSizeInput.trim()])])
                                setNewSizeInput('')
                                setShowAddSize(false)
                              }
                            }}
                            placeholder="e.g. 5–20 dispatchers"
                            className="rounded-full border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#18181c] px-2.5 py-1 text-xs text-[var(--ink)] dark:text-white outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newSizeInput.trim()) return
                              setCustomCompanySize((p) => [...new Set([...p, newSizeInput.trim()])])
                              setNewSizeInput('')
                              setShowAddSize(false)
                            }}
                            className="rounded-full bg-[var(--ink)] dark:bg-white px-2.5 py-1 text-[10px] font-bold text-white dark:text-[#0c0c0e]"
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAddSize(false)}
                            className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white px-1"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowAddSize(true)}
                          className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#dec9ab] dark:border-[#4a3915] px-2.5 py-1 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:border-[var(--ink)] dark:hover:border-zinc-400 hover:text-[var(--ink)] dark:hover:text-white"
                        >
                          <Plus size={10} /> + Add
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* 6. DECISION-MAKER ROLES (Per-section Tab) */}
                <div className="space-y-2 rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 border-b border-[#f3eee4] dark:border-[#242429] pb-2">
                    <div className="flex items-center gap-1.5">
                      <Users size={13} className="text-[#673ab7] dark:text-[#a78bfa]" />
                      <h4 className="text-xs font-black text-[var(--ink)] dark:text-white">Decision-Maker Titles</h4>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                          sectionModes.decisionMakers === 'custom'
                            ? 'bg-[#ffebd9] dark:bg-[#331c10] text-[#c2410c] dark:text-[#fb923c]'
                            : 'bg-[#f0ebd9] dark:bg-[#242429] text-[var(--muted)] dark:text-[#8c8c9a]'
                        }`}
                      >
                        {sectionModes.decisionMakers === 'custom' ? 'Custom Active' : 'Project Default'}
                      </span>
                    </div>

                    <div className="flex items-center rounded-lg bg-[#efe9dd] dark:bg-[#202028] p-0.5 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, decisionMakers: 'project' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.decisionMakers === 'project'
                            ? 'bg-white dark:bg-[#2c2c36] text-[var(--ink)] dark:text-white shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🏢 Project
                      </button>
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, decisionMakers: 'custom' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.decisionMakers === 'custom'
                            ? 'bg-[var(--ink)] dark:bg-white text-white dark:text-[#0c0c0e] shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🎯 Custom
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {(sectionModes.decisionMakers === 'custom' ? customDecisionMakers : projectDecisionMakers).map((role) => (
                      <span
                        key={role}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold transition shadow-2xs ${
                          sectionModes.decisionMakers === 'custom'
                            ? 'border border-[#d8c5f8] dark:border-[#4a2e7c] bg-[#fdfcff] dark:bg-[#1c152a] text-[var(--ink)] dark:text-zinc-200'
                            : 'border border-[var(--border)] dark:border-[#26262b] bg-[#f8f4ec] dark:bg-[#18181c] text-[#4a453e] dark:text-zinc-400'
                        }`}
                      >
                        <span>{role}</span>
                        {sectionModes.decisionMakers === 'custom' && (
                          <button
                            type="button"
                            onClick={() => setCustomDecisionMakers((p) => p.filter((r) => r !== role))}
                            className="text-[var(--muted)] dark:text-[#8c8c9a] hover:text-red-600 ml-0.5"
                          >
                            <X size={10} />
                          </button>
                        )}
                      </span>
                    ))}

                    {sectionModes.decisionMakers === 'custom' && (
                      showAddRole ? (
                        <div className="flex items-center gap-1">
                          <input
                            value={newRoleInput}
                            onChange={(e) => setNewRoleInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && newRoleInput.trim()) {
                                setCustomDecisionMakers((p) => [...new Set([...p, newRoleInput.trim()])])
                                setNewRoleInput('')
                                setShowAddRole(false)
                              }
                            }}
                            placeholder="e.g. Operations Director"
                            className="rounded-full border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#18181c] px-2.5 py-1 text-xs text-[var(--ink)] dark:text-white outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newRoleInput.trim()) return
                              setCustomDecisionMakers((p) => [...new Set([...p, newRoleInput.trim()])])
                              setNewRoleInput('')
                              setShowAddRole(false)
                            }}
                            className="rounded-full bg-[var(--ink)] dark:bg-white px-2.5 py-1 text-[10px] font-bold text-white dark:text-[#0c0c0e]"
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAddRole(false)}
                            className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white px-1"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowAddRole(true)}
                          className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#dec9ab] dark:border-[#4a3915] px-2.5 py-1 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:border-[var(--ink)] dark:hover:border-zinc-400 hover:text-[var(--ink)] dark:hover:text-white"
                        >
                          <Plus size={10} /> + Add
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* 7. PAIN TRIGGERS & KEYWORDS (Per-section Tab) */}
                <div className="space-y-2 rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 border-b border-[#f3eee4] dark:border-[#242429] pb-2">
                    <div className="flex items-center gap-1.5">
                      <Zap size={13} className="text-[#f59e0b] dark:text-[#fbbf24]" />
                      <h4 className="text-xs font-black text-[var(--ink)] dark:text-white">Pain Triggers & Keywords</h4>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                          sectionModes.painTriggers === 'custom'
                            ? 'bg-[#ffebd9] dark:bg-[#331c10] text-[#c2410c] dark:text-[#fb923c]'
                            : 'bg-[#f0ebd9] dark:bg-[#242429] text-[var(--muted)] dark:text-[#8c8c9a]'
                        }`}
                      >
                        {sectionModes.painTriggers === 'custom' ? 'Custom Active' : 'Project Default'}
                      </span>
                    </div>

                    <div className="flex items-center rounded-lg bg-[#efe9dd] dark:bg-[#202028] p-0.5 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, painTriggers: 'project' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.painTriggers === 'project'
                            ? 'bg-white dark:bg-[#2c2c36] text-[var(--ink)] dark:text-white shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🏢 Project
                      </button>
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, painTriggers: 'custom' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.painTriggers === 'custom'
                            ? 'bg-[var(--ink)] dark:bg-white text-white dark:text-[#0c0c0e] shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🎯 Custom
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {(sectionModes.painTriggers === 'custom' ? customPainTriggers : projectPainTriggers).map((pain) => (
                      <span
                        key={pain}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold transition shadow-2xs ${
                          sectionModes.painTriggers === 'custom'
                            ? 'border border-[#fde68a] dark:border-[#534015] bg-[#fffbeb] dark:bg-[#261f0e] text-[var(--ink)] dark:text-zinc-200'
                            : 'border border-[var(--border)] dark:border-[#26262b] bg-[#f8f4ec] dark:bg-[#18181c] text-[#4a453e] dark:text-zinc-400'
                        }`}
                      >
                        <span>{pain}</span>
                        {sectionModes.painTriggers === 'custom' && (
                          <button
                            type="button"
                            onClick={() => setCustomPainTriggers((p) => p.filter((t) => t !== pain))}
                            className="text-[var(--muted)] dark:text-[#8c8c9a] hover:text-red-600 ml-0.5"
                          >
                            <X size={10} />
                          </button>
                        )}
                      </span>
                    ))}

                    {sectionModes.painTriggers === 'custom' && (
                      showAddPain ? (
                        <div className="flex items-center gap-1">
                          <input
                            value={newPainInput}
                            onChange={(e) => setNewPainInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && newPainInput.trim()) {
                                setCustomPainTriggers((p) => [...new Set([...p, newPainInput.trim()])])
                                setNewPainInput('')
                                setShowAddPain(false)
                              }
                            }}
                            placeholder="e.g. Lost waybills"
                            className="rounded-full border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#18181c] px-2.5 py-1 text-xs text-[var(--ink)] dark:text-white outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newPainInput.trim()) return
                              setCustomPainTriggers((p) => [...new Set([...p, newPainInput.trim()])])
                              setNewPainInput('')
                              setShowAddPain(false)
                            }}
                            className="rounded-full bg-[var(--ink)] dark:bg-white px-2.5 py-1 text-[10px] font-bold text-white dark:text-[#0c0c0e]"
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAddPain(false)}
                            className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white px-1"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowAddPain(true)}
                          className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#dec9ab] dark:border-[#4a3915] px-2.5 py-1 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:border-[var(--ink)] dark:hover:border-zinc-400 hover:text-[var(--ink)] dark:hover:text-white"
                        >
                          <Plus size={10} /> + Add
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* 8. NEGATIVE EXCLUSIONS (Per-section Tab) */}
                <div className="space-y-2 rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 border-b border-[#f3eee4] dark:border-[#242429] pb-2">
                    <div className="flex items-center gap-1.5">
                      <ShieldAlert size={13} className="text-[#e11d48] dark:text-[#f43f5e]" />
                      <h4 className="text-xs font-black text-[var(--ink)] dark:text-white">Negative Exclusions</h4>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                          sectionModes.negativeExclusions === 'custom'
                            ? 'bg-[#ffebd9] dark:bg-[#331c10] text-[#c2410c] dark:text-[#fb923c]'
                            : 'bg-[#f0ebd9] dark:bg-[#242429] text-[var(--muted)] dark:text-[#8c8c9a]'
                        }`}
                      >
                        {sectionModes.negativeExclusions === 'custom' ? 'Custom Active' : 'Project Default'}
                      </span>
                    </div>

                    <div className="flex items-center rounded-lg bg-[#efe9dd] dark:bg-[#202028] p-0.5 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, negativeExclusions: 'project' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.negativeExclusions === 'project'
                            ? 'bg-white dark:bg-[#2c2c36] text-[var(--ink)] dark:text-white shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🏢 Project
                      </button>
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, negativeExclusions: 'custom' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.negativeExclusions === 'custom'
                            ? 'bg-[var(--ink)] dark:bg-white text-white dark:text-[#0c0c0e] shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🎯 Custom
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {(sectionModes.negativeExclusions === 'custom' ? customNegativeExclusions : projectNegativeExclusions).map((ex) => (
                      <span
                        key={ex}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold transition shadow-2xs ${
                          sectionModes.negativeExclusions === 'custom'
                            ? 'border border-[#fecdd3] dark:border-[#521b25] bg-[#fff1f2] dark:bg-[#281014] text-[#9f1239] dark:text-[#fda4af]'
                            : 'border border-[var(--border)] dark:border-[#26262b] bg-[#f8f4ec] dark:bg-[#18181c] text-[#4a453e] dark:text-zinc-400'
                        }`}
                      >
                        <span>{ex}</span>
                        {sectionModes.negativeExclusions === 'custom' && (
                          <button
                            type="button"
                            onClick={() => setCustomNegativeExclusions((p) => p.filter((x) => x !== ex))}
                            className="text-[var(--muted)] dark:text-[#8c8c9a] hover:text-red-600 ml-0.5"
                          >
                            <X size={10} />
                          </button>
                        )}
                      </span>
                    ))}

                    {sectionModes.negativeExclusions === 'custom' && (
                      showAddExclusion ? (
                        <div className="flex items-center gap-1">
                          <input
                            value={newExclusionInput}
                            onChange={(e) => setNewExclusionInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && newExclusionInput.trim()) {
                                setCustomNegativeExclusions((p) => [...new Set([...p, newExclusionInput.trim()])])
                                setNewExclusionInput('')
                                setShowAddExclusion(false)
                              }
                            }}
                            placeholder="e.g. Exclude job hunters"
                            className="rounded-full border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#18181c] px-2.5 py-1 text-xs text-[var(--ink)] dark:text-white outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newExclusionInput.trim()) return
                              setCustomNegativeExclusions((p) => [...new Set([...p, newExclusionInput.trim()])])
                              setNewExclusionInput('')
                              setShowAddExclusion(false)
                            }}
                            className="rounded-full bg-[var(--ink)] dark:bg-white px-2.5 py-1 text-[10px] font-bold text-white dark:text-[#0c0c0e]"
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAddExclusion(false)}
                            className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white px-1"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowAddExclusion(true)}
                          className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#dec9ab] dark:border-[#4a3915] px-2.5 py-1 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:border-[var(--ink)] dark:hover:border-zinc-400 hover:text-[var(--ink)] dark:hover:text-white"
                        >
                          <Plus size={10} /> + Add
                        </button>
                      )
                    )}
                  </div>
                  <p className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] pt-0.5">
                    Profiles matching these rules are marked as <span className="font-semibold text-[#616161] dark:text-[#a1a1aa]">🚫 Excluded</span> in the Member Radar.
                  </p>
                </div>

                {/* 9. POSITIVE CRITERIA (Per-section Tab) */}
                <div className="space-y-2 rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 border-b border-[#f3eee4] dark:border-[#242429] pb-2">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 size={13} className="text-[#1e7e34] dark:text-[#4ade80]" />
                      <h4 className="text-xs font-black text-[var(--ink)] dark:text-white">Positive Criteria</h4>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                          sectionModes.positiveCriteria === 'custom'
                            ? 'bg-[#ffebd9] dark:bg-[#331c10] text-[#c2410c] dark:text-[#fb923c]'
                            : 'bg-[#f0ebd9] dark:bg-[#242429] text-[var(--muted)] dark:text-[#8c8c9a]'
                        }`}
                      >
                        {sectionModes.positiveCriteria === 'custom' ? 'Custom Active' : 'Project Default'}
                      </span>
                    </div>

                    <div className="flex items-center rounded-lg bg-[#efe9dd] dark:bg-[#202028] p-0.5 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, positiveCriteria: 'project' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.positiveCriteria === 'project'
                            ? 'bg-white dark:bg-[#2c2c36] text-[var(--ink)] dark:text-white shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🏢 Project
                      </button>
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, positiveCriteria: 'custom' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.positiveCriteria === 'custom'
                            ? 'bg-[var(--ink)] dark:bg-white text-white dark:text-[#0c0c0e] shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🎯 Custom
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    {(sectionModes.positiveCriteria === 'custom' ? customPositiveCriteria : projectPositiveCriteria).map((crit, idx) => (
                      <div
                        key={idx}
                        className="flex items-start justify-between gap-2 rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-[#fffdf9] dark:bg-[#131316] p-3 text-xs text-[#3b362f] dark:text-zinc-200 shadow-2xs"
                      >
                        <div className="flex items-start gap-2">
                          <span className="text-[#3e8a1d] dark:text-[#4ade80] font-black">✓</span>
                          <p className="leading-snug">{crit}</p>
                        </div>
                        {sectionModes.positiveCriteria === 'custom' && (
                          <button
                            type="button"
                            onClick={() => setCustomPositiveCriteria((p) => p.filter((_, i) => i !== idx))}
                            className="text-[var(--muted)] dark:text-[#8c8c9a] hover:text-red-600 shrink-0"
                          >
                            <X size={11} />
                          </button>
                        )}
                      </div>
                    ))}

                    {sectionModes.positiveCriteria === 'custom' && (
                      showAddCriteria ? (
                        <div className="space-y-1.5 rounded-xl border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#161619] p-3">
                          <textarea
                            value={newCriteriaInput}
                            onChange={(e) => setNewCriteriaInput(e.target.value)}
                            placeholder="e.g. Must manage at least 5 dispatch riders..."
                            rows={2}
                            className="w-full resize-none text-xs outline-none bg-transparent text-[var(--ink)] dark:text-white placeholder:text-[var(--muted)] dark:placeholder:text-[#767682]"
                            autoFocus
                          />
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setShowAddCriteria(false)}
                              className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleAddCriteria}
                              className="rounded-full bg-[var(--ink)] dark:bg-white px-3 py-1 text-[10px] font-bold text-white dark:text-[#0c0c0e]"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowAddCriteria(true)}
                          className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-[#dec9ab] dark:border-[#4a3915] py-2.5 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:border-[var(--ink)] dark:hover:border-zinc-400 hover:text-[var(--ink)] dark:hover:text-white"
                        >
                          <Plus size={11} /> + Add positive criteria
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* 10. EXAMPLE CLIENTS (Per-section Tab) */}
                <div className="space-y-2 rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 border-b border-[#f3eee4] dark:border-[#242429] pb-2">
                    <div className="flex items-center gap-1.5">
                      <Briefcase size={13} className="text-[#855400] dark:text-[#fcd34d]" />
                      <h4 className="text-xs font-black text-[var(--ink)] dark:text-white">Example Clients</h4>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                          sectionModes.exampleClients === 'custom'
                            ? 'bg-[#ffebd9] dark:bg-[#331c10] text-[#c2410c] dark:text-[#fb923c]'
                            : 'bg-[#f0ebd9] dark:bg-[#242429] text-[var(--muted)] dark:text-[#8c8c9a]'
                        }`}
                      >
                        {sectionModes.exampleClients === 'custom' ? 'Custom Active' : 'Project Default'}
                      </span>
                    </div>

                    <div className="flex items-center rounded-lg bg-[#efe9dd] dark:bg-[#202028] p-0.5 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, exampleClients: 'project' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.exampleClients === 'project'
                            ? 'bg-white dark:bg-[#2c2c36] text-[var(--ink)] dark:text-white shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🏢 Project
                      </button>
                      <button
                        type="button"
                        onClick={() => setSectionModes((p) => ({ ...p, exampleClients: 'custom' }))}
                        className={`px-2 py-0.5 rounded-md transition ${
                          sectionModes.exampleClients === 'custom'
                            ? 'bg-[var(--ink)] dark:bg-white text-white dark:text-[#0c0c0e] shadow-2xs font-extrabold'
                            : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                        }`}
                      >
                        🎯 Custom
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {(sectionModes.exampleClients === 'custom' ? customExampleClients : projectExampleClients).map((client) => (
                      <span
                        key={client}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition shadow-2xs ${
                          sectionModes.exampleClients === 'custom'
                            ? 'border border-[#f0cfa0] dark:border-[#523d24] bg-[#fffdfa] dark:bg-[#221c12] text-[var(--ink)] dark:text-zinc-200'
                            : 'border border-[var(--border)] dark:border-[#26262b] bg-[#f8f4ec] dark:bg-[#18181c] text-[#4a453e] dark:text-zinc-400'
                        }`}
                      >
                        <span>{client}</span>
                        {sectionModes.exampleClients === 'custom' && (
                          <button
                            type="button"
                            onClick={() => setCustomExampleClients((p) => p.filter((c) => c !== client))}
                            className="text-[var(--muted)] dark:text-[#8c8c9a] hover:text-red-600"
                          >
                            <X size={10} />
                          </button>
                        )}
                      </span>
                    ))}

                    {sectionModes.exampleClients === 'custom' && (
                      showAddClient ? (
                        <div className="flex items-center gap-1">
                          <input
                            value={newClientInput}
                            onChange={(e) => setNewClientInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleAddClient()
                            }}
                            placeholder="e.g. Chowdeck"
                            className="rounded-full border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#18181c] px-2.5 py-1 text-xs text-[var(--ink)] dark:text-white outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={handleAddClient}
                            className="rounded-full bg-[var(--ink)] dark:bg-white px-2.5 py-1 text-[10px] font-bold text-white dark:text-[#0c0c0e]"
                          >
                            Add
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowAddClient(true)}
                          className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#dec9ab] dark:border-[#4a3915] px-3 py-1 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:border-[var(--ink)] dark:hover:border-zinc-400 hover:text-[var(--ink)] dark:hover:text-white"
                        >
                          <Plus size={11} /> + Add
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: LIVE MEMBER RADAR & AI MIND */}
            {rightSidebarTab === 'radar' && (
              <div className="space-y-4">
                {/* Platform Specific Roster vs Privacy Metadata Banner */}
                {listener.channel === 'whatsapp' ? (
                  <div className="rounded-2xl border border-emerald-200/90 dark:border-emerald-800/40 bg-[#f2fbf5] dark:bg-emerald-950/20 p-3.5 text-xs text-emerald-950 dark:text-emerald-200 flex items-start gap-3 shadow-2xs">
                    <div className="size-8 rounded-xl bg-[#25D366] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                      <WhatsAppIcon className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-black text-emerald-950 dark:text-emerald-200 text-xs tracking-tight">
                          WhatsApp Group Participant Roster
                        </span>
                        <span className="rounded-full bg-emerald-100 dark:bg-emerald-900/60 border border-emerald-300 dark:border-emerald-700 px-2 py-0.5 text-[9px] font-black text-emerald-800 dark:text-emerald-300">
                          248 Verified Numbers In Sync
                        </span>
                      </div>
                      <p className="text-[11px] text-emerald-800/90 dark:text-emerald-400/90 leading-relaxed">
                        Wassender API syncs all 248 group member phone numbers and profile names. Silent members remain visible in the roster, while active chat participants are continuously evaluated by the AI webhook scanner.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-sky-200/90 dark:border-sky-800/40 bg-[#f0f8ff] dark:bg-sky-950/20 p-3.5 text-xs text-sky-950 dark:text-sky-200 flex items-start gap-3 shadow-2xs">
                    <div className="size-8 rounded-xl bg-[#229ED9] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                      <TelegramIcon className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-black text-sky-950 dark:text-sky-200 text-xs tracking-tight">
                          Telegram Privacy-Compliant Feed
                        </span>
                        <span className="rounded-full bg-sky-100 dark:bg-sky-900/60 border border-sky-300 dark:border-sky-700 px-2 py-0.5 text-[9px] font-black text-sky-800 dark:text-sky-300">
                          Group Privacy Active · Ingested on Post
                        </span>
                      </div>
                      <p className="text-[11px] text-sky-800/90 dark:text-sky-400/90 leading-relaxed">
                        Telegram group privacy settings hide silent member numbers. Members are automatically captured, indexed, and evaluated the instant they post a message in the channel.
                      </p>
                    </div>
                  </div>
                )}

                {/* Header & Controls Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-[var(--border)] dark:border-[#222226]">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-black text-[var(--ink)] dark:text-white">
                        Group Member Radar & Mind
                      </h3>
                      <span className="rounded-full bg-[#f48a5b]/15 dark:bg-[#f48a5b]/20 px-2 py-0.5 text-[10px] font-black text-[#c2410c] dark:text-[#f48a5b]">
                        {currentGroupMembers.length} Profiles
                      </span>
                    </div>
                    <p className="text-xs text-[var(--muted)] dark:text-[#8c8c9a] mt-0.5 leading-relaxed">
                      Audit how the AI evaluates every phone number, spots new context, and initiates or pauses outreach.
                    </p>
                  </div>

                  {/* Fullscreen Expand Toggle */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsRadarExpanded(!isRadarExpanded)}
                      className="flex items-center gap-1 rounded-lg border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] px-2.5 py-1 text-[11px] font-bold text-[var(--ink)] dark:text-zinc-200 hover:bg-[#fff9ea] dark:hover:bg-[#1f1f25] transition shadow-2xs"
                      title={isRadarExpanded ? 'Restore split view' : 'Expand view to full screen'}
                    >
                      {isRadarExpanded ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                      <span>{isRadarExpanded ? 'Split View' : 'Full Screen'}</span>
                    </button>
                  </div>
                </div>

                {/* Sub-Tabs Switcher: 1) Group Numbers Roster (Default/First) | 2) AI Mind & Live Insights */}
                <div className="flex items-center rounded-xl bg-[#ece5d8] dark:bg-[#1a1a20] p-1 gap-1 border border-transparent dark:border-[#26262b]">
                  <button
                    type="button"
                    onClick={() => setRadarSubTab('roster')}
                    className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-black transition ${
                      radarSubTab === 'roster'
                        ? 'bg-white dark:bg-[#25252d] text-[var(--ink)] dark:text-white shadow-2xs'
                        : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                    }`}
                  >
                    <Table size={13} />
                    <span>Group Numbers Roster</span>
                    <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-800 px-1.5 py-0.2 text-[9px] font-black text-emerald-800 dark:text-emerald-300">
                      {listener.channel === 'whatsapp' ? '248' : '42'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRadarSubTab('mind')}
                    className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-black transition ${
                      radarSubTab === 'mind'
                        ? 'bg-white dark:bg-[#25252d] text-[var(--ink)] dark:text-white shadow-2xs'
                        : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                    }`}
                  >
                    <Sparkles size={13} className="text-[#f48a5b]" />
                    <span>AI Mind & Insights Feed</span>
                    <span className="rounded-full bg-[#f48a5b] px-1.5 py-0.2 text-[9px] font-black text-white">
                      {currentGroupMembers.length}
                    </span>
                  </button>
                </div>

                {/* ======================================================== */}
                {/* SUB-TAB 1: GROUP NUMBERS ROSTER (PIE CHART + SHORT LABELS TABLE) */}
                {/* ======================================================== */}
                {radarSubTab === 'roster' && (
                  <div className="space-y-4">
                    {/* Pie Chart Distribution Card at Top */}
                    <div className="rounded-2xl border border-[var(--border)] dark:border-[#222226] bg-white dark:bg-[#161619] p-4 shadow-2xs space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0ece3] dark:border-[#222226] pb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="flex size-6 items-center justify-center rounded-lg bg-[#fff1d6] dark:bg-[#f48a5b]/20 text-[#8f5200] dark:text-[#ffc93c]">
                            <PieChart size={13} />
                          </span>
                          <span className="text-xs font-black text-[var(--ink)] dark:text-white">
                            Roster Breakdown & Pipeline
                          </span>
                        </div>

                        {/* Chart Mode Toggle */}
                        <div className="flex items-center rounded-lg bg-[#f0ebd9] dark:bg-[#202026] p-0.5 text-[10px] font-bold">
                          <button
                            type="button"
                            onClick={() => setChartMode('leads')}
                            className={`rounded-md px-2 py-0.5 transition ${
                              chartMode === 'leads'
                                ? 'bg-white dark:bg-[#2c2c36] text-[var(--ink)] dark:text-white shadow-2xs'
                                : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                            }`}
                          >
                            🎯 Active Leads ({memberStats.total})
                          </button>
                          <button
                            type="button"
                            onClick={() => setChartMode('roster')}
                            className={`rounded-md px-2 py-0.5 transition ${
                              chartMode === 'roster'
                                ? 'bg-white dark:bg-[#2c2c36] text-[var(--ink)] dark:text-white shadow-2xs'
                                : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                            }`}
                          >
                            🌐 Total Group ({listener.channel === 'whatsapp' ? 248 : 42})
                          </button>
                        </div>
                      </div>

                      {/* Donut Chart + Interactive Legend */}
                      <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 pt-1">
                        {/* Donut SVG */}
                        <div className="relative size-28 sm:size-32 shrink-0 flex items-center justify-center">
                          <svg viewBox="0 0 120 120" className="size-full transform -rotate-90">
                            {/* Background track circle */}
                            <circle
                              cx="60"
                              cy="60"
                              r="44"
                              fill="transparent"
                              stroke="currentColor"
                              className="text-[#f1ebe1] dark:text-[#25252d]"
                              strokeWidth="15"
                            />
                            {/* Dynamic Slices */}
                            {chartSlices.map((slice, idx) => (
                              <circle
                                key={slice.label + idx}
                                cx="60"
                                cy="60"
                                r="44"
                                fill="transparent"
                                stroke={slice.color}
                                strokeWidth="15"
                                strokeDasharray={`${Math.max(slice.strokeLength - 1, 0.1)} ${circumference}`}
                                strokeDashoffset={-slice.strokeOffset}
                                className="transition-all duration-300 hover:opacity-80 cursor-pointer"
                                onClick={() => setRadarFilter(slice.key as any)}
                              />
                            ))}
                          </svg>

                          {/* Center Total Display */}
                          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                            <span className="text-base font-black text-[var(--ink)] dark:text-white leading-none">
                              {chartMode === 'leads' ? memberStats.total : totalRosterCount}
                            </span>
                            <span className="text-[9px] font-bold text-[var(--muted)] dark:text-[#8c8c9a] mt-0.5">
                              {chartMode === 'leads' ? 'Leads' : 'Members'}
                            </span>
                          </div>
                        </div>

                        {/* Interactive Clickable Legend Grid */}
                        <div className="flex-1 w-full grid grid-cols-2 gap-2 text-xs">
                          {chartSlices.map((slice) => (
                            <button
                              key={slice.label}
                              type="button"
                              onClick={() => setRadarFilter(slice.key as any)}
                              className={`flex items-center justify-between p-2 rounded-xl border text-left transition ${
                                radarFilter === slice.key
                                  ? 'ring-2 ring-[var(--ink)] dark:ring-zinc-300 shadow-xs'
                                  : 'hover:bg-[#fff9eb] dark:hover:bg-[#202028]'
                              } ${slice.bg}`}
                            >
                              <div className="flex items-center gap-1.5 truncate">
                                <span
                                  className="size-2 rounded-full shrink-0"
                                  style={{ backgroundColor: slice.color }}
                                />
                                <span className="font-bold text-[11px] truncate">{slice.label}</span>
                              </div>
                              <span className="font-black text-xs ml-1 shrink-0">{slice.count}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Search & Filter Bar */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] px-3 py-2 shadow-2xs flex-1">
                        <Search size={13} className="text-[var(--muted)] dark:text-[#8c8c9a] shrink-0" />
                        <input
                          value={radarSearch}
                          onChange={(e) => setRadarSearch(e.target.value)}
                          placeholder="Search phone number, name or company..."
                          className="min-w-0 flex-1 text-xs outline-none bg-transparent placeholder:text-[var(--muted)] dark:placeholder:text-[#8c8c9a] text-[var(--ink)] dark:text-white"
                        />
                        {radarSearch && (
                          <button
                            type="button"
                            onClick={() => setRadarSearch('')}
                            className="text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1 overflow-x-auto pb-0.5 custom-scrollbar text-[10px] font-black shrink-0">
                        <button
                          type="button"
                          onClick={() => setRadarFilter('all')}
                          className={`rounded-full px-2.5 py-1 whitespace-nowrap transition ${
                            radarFilter === 'all'
                              ? 'bg-[var(--ink)] text-white dark:bg-white dark:text-black'
                              : 'bg-white dark:bg-[#161619] text-[var(--muted)] dark:text-[#8c8c9a] border border-[var(--border)] dark:border-[#26262b] hover:bg-[#fff9eb] dark:hover:bg-[#1f1f25]'
                          }`}
                        >
                          All ({currentGroupMembers.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setRadarFilter('reached-out')}
                          className={`rounded-full px-2.5 py-1 whitespace-nowrap transition ${
                            radarFilter === 'reached-out'
                              ? 'bg-[#c2410c] text-white'
                              : 'bg-white dark:bg-[#161619] text-[#c2410c] dark:text-orange-400 border border-[#f5dda6] dark:border-orange-900/40 hover:bg-[#fff9ea] dark:hover:bg-orange-950/20'
                          }`}
                        >
                          🔥 In Inbox ({memberStats.reached})
                        </button>
                        <button
                          type="button"
                          onClick={() => setRadarFilter('high-intent')}
                          className={`rounded-full px-2.5 py-1 whitespace-nowrap transition ${
                            radarFilter === 'high-intent'
                              ? 'bg-[#673ab7] text-white'
                              : 'bg-white dark:bg-[#161619] text-[#673ab7] dark:text-purple-400 border border-[#d8c5f8] dark:border-purple-900/40 hover:bg-[#f5f0ff] dark:hover:bg-purple-950/20'
                          }`}
                        >
                          ⚡ High Intent ({memberStats.highIntent})
                        </button>
                        <button
                          type="button"
                          onClick={() => setRadarFilter('evaluating')}
                          className={`rounded-full px-2.5 py-1 whitespace-nowrap transition ${
                            radarFilter === 'evaluating'
                              ? 'bg-[#0277bd] text-white'
                              : 'bg-white dark:bg-[#161619] text-[#0277bd] dark:text-sky-400 border border-[#b3e5fc] dark:border-sky-900/40 hover:bg-[#f0f8fd] dark:hover:bg-sky-950/20'
                          }`}
                        >
                          ⏳ Evaluating ({memberStats.evaluating})
                        </button>
                        <button
                          type="button"
                          onClick={() => setRadarFilter('excluded')}
                          className={`rounded-full px-2.5 py-1 whitespace-nowrap transition ${
                            radarFilter === 'excluded'
                              ? 'bg-[#757575] text-white'
                              : 'bg-white dark:bg-[#161619] text-[#757575] dark:text-zinc-400 border border-[var(--border)] dark:border-[#26262b] hover:bg-[#f5f5f5] dark:hover:bg-zinc-800/40'
                          }`}
                        >
                          🚫 Excluded ({memberStats.excluded})
                        </button>
                      </div>
                    </div>

                    {/* Short Label-Based Table (Fast, clean, no long quote bloat!) */}
                    <div className="rounded-xl border border-[var(--border)] dark:border-[#222226] bg-white dark:bg-[#161619] shadow-2xs overflow-hidden">
                      <div className="overflow-x-auto custom-scrollbar">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-[var(--border)] dark:border-[#222226] bg-[#faf6ee] dark:bg-[#1a1a20] text-[10px] font-black uppercase tracking-wider text-[var(--muted)] dark:text-[#8c8c9a]">
                              <th className="py-2.5 px-3">Phone & Member</th>
                              <th className="py-2.5 px-3">Role & Company</th>
                              <th className="py-2.5 px-3 text-center">Platform</th>
                              <th className="py-2.5 px-3 text-center">Msgs</th>
                              <th className="py-2.5 px-3 text-center">In Roster</th>
                              <th className="py-2.5 px-3 text-center">In Inbox</th>
                              <th className="py-2.5 px-3">AI Status</th>
                              <th className="py-2.5 px-3 text-center">Score</th>
                              <th className="py-2.5 px-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#f0ece3] dark:divide-[#222226]">
                            {filteredMembers.length === 0 ? (
                              <tr>
                                <td colSpan={9} className="py-8 text-center text-xs text-[var(--muted)] dark:text-[#8c8c9a]">
                                  No group members match this filter or search query.
                                </td>
                              </tr>
                            ) : (
                              filteredMembers.map((member) => (
                                <tr
                                  key={member.id}
                                  className={`transition hover:bg-[#fffef8] dark:hover:bg-[#1c1c22] ${
                                    member.status === 'has-new-context'
                                      ? 'bg-amber-50/40 dark:bg-amber-950/20'
                                      : member.status === 'high-intent'
                                      ? 'bg-purple-50/20 dark:bg-purple-950/20'
                                      : member.status === 'excluded'
                                      ? 'bg-gray-50/60 dark:bg-zinc-900/40 opacity-80'
                                      : ''
                                  }`}
                                >
                                  {/* Col 1: Phone & Member */}
                                  <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono text-xs font-black text-[var(--ink)] dark:text-white">
                                        {member.phone}
                                      </span>
                                    </div>
                                    <p className="text-xs font-bold text-[var(--ink)] dark:text-zinc-200">
                                      {member.name}
                                    </p>
                                  </td>

                                  {/* Col 2: Role & Company */}
                                  <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                                    <p className="text-xs font-bold text-[var(--ink)] dark:text-zinc-200">
                                      {member.company}
                                    </p>
                                    <p className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
                                      {member.role || 'Member'}
                                    </p>
                                  </td>

                                  {/* Col 3: Platform */}
                                  <td className="py-2.5 px-3 align-middle text-center whitespace-nowrap">
                                    {listener.channel === 'whatsapp' ? (
                                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/30 px-2 py-0.5 text-[9px] font-black text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40">
                                        <WhatsAppIcon className="size-3 text-[#25D366]" /> WA
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 dark:bg-sky-950/30 px-2 py-0.5 text-[9px] font-black text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800/40">
                                        <TelegramIcon className="size-3 text-[#229ED9]" /> TG
                                      </span>
                                    )}
                                  </td>

                                  {/* Col 4: Messages Count */}
                                  <td className="py-2.5 px-3 align-middle text-center whitespace-nowrap">
                                    <span className="inline-flex items-center justify-center rounded-full bg-[#f3efe4] dark:bg-[#25252d] px-2 py-0.5 text-[10px] font-black text-[var(--ink)] dark:text-white min-w-[28px]">
                                      {member.messagesCount}
                                    </span>
                                  </td>

                                  {/* Col 5: In Roster Boolean */}
                                  <td className="py-2.5 px-3 align-middle text-center whitespace-nowrap">
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 rounded-md px-1.5 py-0.5">
                                      ✓ Synced
                                    </span>
                                  </td>

                                  {/* Col 6: In Inbox Boolean */}
                                  <td className="py-2.5 px-3 align-middle text-center whitespace-nowrap">
                                    {member.status === 'reached-out' || member.status === 'has-new-context' ? (
                                      <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-[#c2410c] dark:text-orange-400 bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800/40 rounded-md px-1.5 py-0.5">
                                        ✓ Active
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-bold text-gray-400 dark:text-zinc-600">—</span>
                                    )}
                                  </td>

                                  {/* Col 7: AI Status Pill */}
                                  <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                                    {member.status === 'has-new-context' ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 px-2 py-0.5 text-[9px] font-black text-amber-900 dark:text-amber-300">
                                        <span className="size-1.5 rounded-full bg-amber-500 animate-pulse" />
                                        🔄 New Context
                                      </span>
                                    ) : member.status === 'reached-out' ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-[#ffe8d9] dark:bg-[#c2410c]/20 border border-transparent dark:border-[#c2410c]/30 px-2 py-0.5 text-[9px] font-black text-[#c2410c] dark:text-[#f48a5b]">
                                        <Flame size={9} /> Reached
                                      </span>
                                    ) : member.status === 'high-intent' ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-[#f1ebff] dark:bg-[#673ab7]/20 border border-transparent dark:border-[#673ab7]/30 px-2 py-0.5 text-[9px] font-black text-[#673ab7] dark:text-purple-300">
                                        <Zap size={9} /> High Intent
                                      </span>
                                    ) : member.status === 'evaluating' ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-[#e1f5fe] dark:bg-sky-950/40 border border-transparent dark:border-sky-800/40 px-2 py-0.5 text-[9px] font-black text-[#0277bd] dark:text-sky-300">
                                        <Clock size={9} /> Evaluating
                                      </span>
                                    ) : member.status === 'excluded' ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-[#eeeeee] dark:bg-zinc-800/50 px-2 py-0.5 text-[9px] font-black text-[#616161] dark:text-zinc-400">
                                        <X size={9} /> Excluded
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center rounded-full bg-slate-100 dark:bg-slate-800/50 px-2 py-0.5 text-[9px] font-bold text-slate-600 dark:text-slate-400">
                                        Passive
                                      </span>
                                    )}
                                  </td>

                                  {/* Col 8: Score */}
                                  <td className="py-2.5 px-3 align-middle text-center whitespace-nowrap font-bold">
                                    {member.intentScore ? (
                                      <span className="text-[10px] font-black text-[#673ab7] dark:text-purple-400">
                                        {member.intentScore}%
                                      </span>
                                    ) : (
                                      <span className="text-[10px] text-gray-400 dark:text-zinc-600">—</span>
                                    )}
                                  </td>

                                  {/* Col 9: Action Buttons */}
                                  <td className="py-2.5 px-3 align-middle text-right whitespace-nowrap">
                                    <div className="flex items-center justify-end gap-1.5">
                                      {member.messages.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => setInspectMember(member)}
                                          className="rounded-lg border border-[var(--border)] dark:border-[#26262b] bg-[#faf6ee] dark:bg-[#202026] px-2 py-1 text-[10px] font-extrabold text-[var(--ink)] dark:text-zinc-200 hover:bg-[#f2ecdc] dark:hover:bg-[#282830] transition"
                                          title="View incoming webhook message history"
                                        >
                                          View ({member.messages.length})
                                        </button>
                                      )}

                                      {member.status === 'has-new-context' && (
                                        <>
                                          {member.threadAdded ? (
                                            <span className="rounded-lg bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700/60 px-2 py-1 text-[10px] font-black text-emerald-800 dark:text-emerald-300">
                                              ✓ Added
                                            </span>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => handleAddToThreadContext(member)}
                                              className="rounded-lg bg-[#f48a5b] hover:bg-[#e47644] px-2 py-1 text-[10px] font-black text-white shadow-2xs transition"
                                            >
                                              + Context
                                            </button>
                                          )}
                                        </>
                                      )}

                                      {member.status === 'reached-out' && (
                                        <Link
                                          href="/inbox"
                                          className="text-[10px] font-extrabold text-[#c2410c] dark:text-orange-400 hover:underline"
                                        >
                                          Inbox →
                                        </Link>
                                      )}

                                      {member.status === 'high-intent' && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleSendPrompt(
                                              `Draft personalized outreach for ${member.name} at ${member.company}`
                                            )
                                          }
                                          className="rounded-lg bg-[#673ab7] hover:bg-[#582ea8] dark:bg-purple-600 dark:hover:bg-purple-700 px-2 py-1 text-[10px] font-black text-white shadow-2xs transition"
                                        >
                                          Draft →
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* ======================================================== */}
                {/* SUB-TAB 2: AI MIND & INSIGHTS FEED (THE BELOVED CARD METHOD) */}
                {/* ======================================================== */}
                {radarSubTab === 'mind' && (
                  <div className="space-y-4">
                    {/* Search & Filter Bar */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] px-3 py-2 shadow-2xs flex-1">
                        <Search size={13} className="text-[var(--muted)] dark:text-[#8c8c9a] shrink-0" />
                        <input
                          value={radarSearch}
                          onChange={(e) => setRadarSearch(e.target.value)}
                          placeholder="Search phone number, name, quote, or AI thought..."
                          className="min-w-0 flex-1 text-xs outline-none bg-transparent placeholder:text-[var(--muted)] dark:placeholder:text-[#8c8c9a] text-[var(--ink)] dark:text-white"
                        />
                        {radarSearch && (
                          <button
                            type="button"
                            onClick={() => setRadarSearch('')}
                            className="text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1 overflow-x-auto pb-0.5 custom-scrollbar text-[10px] font-black shrink-0">
                        <button
                          type="button"
                          onClick={() => setRadarFilter('all')}
                          className={`rounded-full px-2.5 py-1 whitespace-nowrap transition ${
                            radarFilter === 'all'
                              ? 'bg-[var(--ink)] text-white dark:bg-white dark:text-black'
                              : 'bg-white dark:bg-[#161619] text-[var(--muted)] dark:text-[#8c8c9a] border border-[var(--border)] dark:border-[#26262b] hover:bg-[#fff9eb] dark:hover:bg-[#1f1f25]'
                          }`}
                        >
                          All ({currentGroupMembers.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setRadarFilter('has-new-context')}
                          className={`rounded-full px-2.5 py-1 whitespace-nowrap transition ${
                            radarFilter === 'has-new-context'
                              ? 'bg-amber-600 text-white'
                              : 'bg-white dark:bg-[#161619] text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/60 hover:bg-amber-50 dark:hover:bg-amber-950/20'
                          }`}
                        >
                          🔄 New Context ({memberStats.newContext})
                        </button>
                        <button
                          type="button"
                          onClick={() => setRadarFilter('reached-out')}
                          className={`rounded-full px-2.5 py-1 whitespace-nowrap transition ${
                            radarFilter === 'reached-out'
                              ? 'bg-[#c2410c] text-white'
                              : 'bg-white dark:bg-[#161619] text-[#c2410c] dark:text-orange-400 border border-[#f5dda6] dark:border-orange-900/40 hover:bg-[#fff9ea] dark:hover:bg-orange-950/20'
                          }`}
                        >
                          🔥 In Inbox ({memberStats.reached})
                        </button>
                        <button
                          type="button"
                          onClick={() => setRadarFilter('high-intent')}
                          className={`rounded-full px-2.5 py-1 whitespace-nowrap transition ${
                            radarFilter === 'high-intent'
                              ? 'bg-[#673ab7] text-white'
                              : 'bg-white dark:bg-[#161619] text-[#673ab7] dark:text-purple-400 border border-[#d8c5f8] dark:border-purple-900/40 hover:bg-[#f5f0ff] dark:hover:bg-purple-950/20'
                          }`}
                        >
                          ⚡ High Intent ({memberStats.highIntent})
                        </button>
                        <button
                          type="button"
                          onClick={() => setRadarFilter('evaluating')}
                          className={`rounded-full px-2.5 py-1 whitespace-nowrap transition ${
                            radarFilter === 'evaluating'
                              ? 'bg-[#0277bd] text-white'
                              : 'bg-white dark:bg-[#161619] text-[#0277bd] dark:text-sky-400 border border-[#b3e5fc] dark:border-sky-900/40 hover:bg-[#f0f8fd] dark:hover:bg-sky-950/20'
                          }`}
                        >
                          ⏳ Evaluating ({memberStats.evaluating})
                        </button>
                        <button
                          type="button"
                          onClick={() => setRadarFilter('excluded')}
                          className={`rounded-full px-2.5 py-1 whitespace-nowrap transition ${
                            radarFilter === 'excluded'
                              ? 'bg-[#757575] text-white'
                              : 'bg-white dark:bg-[#161619] text-[#757575] dark:text-zinc-400 border border-[var(--border)] dark:border-[#26262b] hover:bg-[#f5f5f5] dark:hover:bg-zinc-800/40'
                          }`}
                        >
                          🚫 Excluded ({memberStats.excluded})
                        </button>
                      </div>
                    </div>

                    {/* The Original Card Stream with Quote Snippets & Sparkles AI Mind Insights */}
                    <div className="space-y-3">
                      {filteredMembers.length === 0 ? (
                        <div className="rounded-xl border border-[var(--border)] dark:border-[#222226] bg-white dark:bg-[#161619] p-6 text-center text-xs text-[var(--muted)] dark:text-[#8c8c9a]">
                          No group members match this filter or search query.
                        </div>
                      ) : (
                        filteredMembers.map((member) => (
                          <div
                            key={member.id}
                            className={`rounded-xl border p-4 space-y-3 bg-white dark:bg-[#161619] shadow-2xs transition hover:shadow-xs ${
                              member.status === 'has-new-context'
                                ? 'border-amber-300 dark:border-amber-700/60 bg-amber-50/30 dark:bg-amber-950/15'
                                : member.status === 'reached-out'
                                ? 'border-[#f5dda6] dark:border-orange-900/40 bg-[#fffdf9] dark:bg-[#181512]'
                                : member.status === 'high-intent'
                                ? 'border-[#d8c5f8] dark:border-purple-900/40 bg-[#fdfcff] dark:bg-[#16141d]'
                                : member.status === 'excluded'
                                ? 'border-[#e0e0e0] dark:border-zinc-800 bg-[#fafafa] dark:bg-[#141416] opacity-75'
                                : 'border-[var(--border)] dark:border-[#222226]'
                            }`}
                          >
                            {/* Member Identity & Status Row */}
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-1.5">
                                  {listener.channel === 'whatsapp' ? (
                                    <WhatsAppIcon className="size-3.5 text-[#25D366] shrink-0" />
                                  ) : (
                                    <TelegramIcon className="size-3.5 text-[#229ED9] shrink-0" />
                                  )}
                                  <span className="font-mono text-xs font-black text-[var(--ink)] dark:text-white">
                                    {member.phone}
                                  </span>
                                  <span className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">·</span>
                                  <span className="text-xs font-bold text-[var(--ink)] dark:text-white">
                                    {member.name}
                                  </span>
                                </div>
                                <p className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] mt-0.5">
                                  {member.role ? `${member.role} · ` : ''}
                                  {member.company} ·{' '}
                                  <span className="font-semibold text-[#1e7e34] dark:text-emerald-400">
                                    {member.messagesCount} msgs posted
                                  </span>{' '}
                                  · {member.lastActive}
                                </p>
                              </div>

                              {/* AI Status Badge */}
                              {member.status === 'has-new-context' ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 px-2 py-0.5 text-[9px] font-black text-amber-900 dark:text-amber-300 shrink-0">
                                  <span className="size-1.5 rounded-full bg-amber-500 animate-pulse" />
                                  🔄 Has New Context
                                </span>
                              ) : member.status === 'reached-out' ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#ffe8d9] dark:bg-[#c2410c]/20 border border-transparent dark:border-[#c2410c]/30 px-2 py-0.5 text-[9px] font-black text-[#c2410c] dark:text-[#f48a5b] shrink-0">
                                  <Flame size={10} /> In Active Outreach
                                </span>
                              ) : member.status === 'high-intent' ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#f1ebff] dark:bg-[#673ab7]/20 border border-transparent dark:border-[#673ab7]/30 px-2 py-0.5 text-[9px] font-black text-[#673ab7] dark:text-purple-300 shrink-0">
                                  <Zap size={10} /> Should Reach Now ({member.intentScore}%)
                                </span>
                              ) : member.status === 'evaluating' ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#e1f5fe] dark:bg-sky-950/40 border border-transparent dark:border-sky-800/40 px-2 py-0.5 text-[9px] font-black text-[#0277bd] dark:text-sky-300 shrink-0">
                                  <Clock size={10} /> Can't Reach Yet
                                </span>
                              ) : member.status === 'excluded' ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#eeeeee] dark:bg-zinc-800/50 px-2 py-0.5 text-[9px] font-black text-[#616161] dark:text-zinc-400 shrink-0">
                                  <X size={10} /> Do Not Reach Out
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-full bg-slate-100 dark:bg-slate-800/50 px-2 py-0.5 text-[9px] font-bold text-slate-600 dark:text-slate-400 shrink-0">
                                  Passive Roster
                                </span>
                              )}
                            </div>

                            {/* Recent Webhook Message Snippet */}
                            {member.lastSnippet && member.lastSnippet !== '(No messages posted yet in Lagos Founders group)' && (
                              <div className="rounded-lg bg-[#fffdf8] dark:bg-[#1a1916] border border-[#f0ebd9] dark:border-[#2f2b23] p-2.5 text-xs italic text-[#4a453e] dark:text-amber-100/80">
                                {member.lastSnippet}
                              </div>
                            )}

                            {/* AI Mind Thought Box with Sparkles */}
                            <div className="rounded-lg bg-[#f8f9fa] dark:bg-[#1c1c22] border border-[#e9ecef] dark:border-[#26262e] p-2.5 space-y-1">
                              <div className="flex items-center gap-1.5 text-[10px] font-black text-[#495057] dark:text-zinc-300">
                                <Sparkles size={11} className="text-[#f5a623]" />
                                <span>AI Mind Analysis:</span>
                              </div>
                              <p className="text-[11px] text-[#495057] dark:text-zinc-300 leading-relaxed">
                                {member.aiMindThought}
                              </p>
                            </div>

                            {/* Action Buttons */}
                            <div className="flex items-center justify-between pt-1">
                              {member.messages.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setInspectMember(member)}
                                  className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0277bd] dark:text-sky-400 hover:underline"
                                >
                                  <Eye size={10} />
                                  <span>Inspect Messages ({member.messages.length})</span>
                                </button>
                              ) : <div />}

                              <div className="flex items-center gap-2">
                                {member.status === 'has-new-context' && (
                                  <>
                                    {member.threadAdded ? (
                                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700/60 px-2.5 py-1 text-[10px] font-black text-emerald-800 dark:text-emerald-300">
                                        <CheckCircle2 size={11} /> In Thread Context
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleAddToThreadContext(member)}
                                        className="inline-flex items-center gap-1 rounded-lg bg-[#f48a5b] hover:bg-[#e47644] px-2.5 py-1 text-[10px] font-black text-white shadow-2xs transition"
                                      >
                                        <Plus size={11} /> + Add to Thread Context
                                      </button>
                                    )}
                                    <Link
                                      href="/inbox"
                                      className="inline-flex items-center gap-1 text-[10px] font-black text-[#c2410c] dark:text-orange-400 hover:underline"
                                    >
                                      <span>Inbox</span>
                                      <ArrowRight size={10} />
                                    </Link>
                                  </>
                                )}

                                {member.status === 'reached-out' && (
                                  <Link
                                    href="/inbox"
                                    className="inline-flex items-center gap-1 text-[10px] font-black text-[#c2410c] dark:text-orange-400 hover:underline"
                                  >
                                    <span>Open Thread in Inbox</span>
                                    <ArrowRight size={10} />
                                  </Link>
                                )}

                                {member.status === 'high-intent' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSendPrompt(
                                        `Draft personalized outreach for ${member.name} at ${member.company}`
                                      )
                                    }
                                    className="inline-flex items-center gap-1 text-[10px] font-black text-[#673ab7] dark:text-purple-400 hover:underline"
                                  >
                                    <span>Draft Outreach Now</span>
                                    <ArrowRight size={10} />
                                  </button>
                                )}

                                {member.status === 'evaluating' && (
                                  <span className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] font-medium">
                                    Waiting for more context…
                                  </span>
                                )}

                                {member.status === 'excluded' && (
                                  <span className="text-[10px] text-[#757575] dark:text-zinc-500 font-medium">
                                    Filtered out by negative rules
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>

      {/* Tool Call Modal (Human-Understandable for Non-Tech Users) */}
      {activeToolModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border)] dark:border-[#26262b] bg-[#fffcf7] dark:bg-[#161619] p-5 sm:p-6 shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--border)] dark:border-[#222226] pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex size-8 items-center justify-center rounded-xl bg-[#eefaf2] dark:bg-emerald-950/40 text-[#1e7e34] dark:text-emerald-400 border border-[#cbe6d2] dark:border-emerald-800/40">
                  <Check size={16} className="text-[#28a745] dark:text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[var(--ink)] dark:text-white">
                    {activeToolModal.friendlyTitle || 'AI Action Completed'}
                  </h3>
                  <p className="text-[10px] font-bold text-[#1e7e34] dark:text-emerald-400 uppercase tracking-wider">
                    Autonomous Execution Verified
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveToolModal(null)
                  setShowRawJson(false)
                }}
                className="flex size-7 items-center justify-center rounded-full hover:bg-[#ede5d6] dark:hover:bg-[#25252d] text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white transition"
              >
                <X size={14} />
              </button>
            </div>

            {/* Non-Tech Human Summary Cards */}
            <div className="mt-4 space-y-3.5 text-xs">
              {/* Card 1: What the AI did */}
              <div className="rounded-xl border border-[#ede5d8] dark:border-[#26262b] bg-white dark:bg-[#1c1c22] p-4 space-y-1.5 shadow-2xs">
                <span className="status-label text-[9px] text-[var(--muted)] dark:text-[#8c8c9a]">What the AI did</span>
                <p className="text-xs leading-relaxed text-[#3b362f] dark:text-zinc-200 font-medium">
                  {activeToolModal.humanSummary}
                </p>
              </div>

              {/* Card 2: Key Details Grid */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl border border-[#ede5d8] dark:border-[#26262b] bg-[#fffdf9] dark:bg-[#1c1c22] p-3 space-y-1">
                  <span className="status-label text-[9px] text-[var(--muted)] dark:text-[#8c8c9a]">Target Community</span>
                  <p className="text-xs font-black text-[var(--ink)] dark:text-white truncate">
                    {listener.name} ({listener.channel === 'whatsapp' ? 'WhatsApp' : 'Telegram'})
                  </p>
                </div>
                <div className="rounded-xl border border-[#ede5d8] dark:border-[#26262b] bg-[#fffdf9] dark:bg-[#1c1c22] p-3 space-y-1">
                  <span className="status-label text-[9px] text-[var(--muted)] dark:text-[#8c8c9a]">Expected Result</span>
                  <p className="text-xs font-black text-[#1e7e34] dark:text-emerald-400 truncate">
                    Active & Attuned in stream
                  </p>
                </div>
              </div>

              {/* Card 3: Operational Impact */}
              {activeToolModal.impact && (
                <div className="rounded-xl border border-[#f5dda6] dark:border-amber-900/50 bg-[#fffbf2] dark:bg-amber-950/20 p-3.5 space-y-1">
                  <span className="status-label text-[9px] text-[#875c0c] dark:text-amber-400">Operational Impact</span>
                  <p className="text-xs text-[#5c3c04] dark:text-amber-200 leading-relaxed">
                    {activeToolModal.impact}
                  </p>
                </div>
              )}

              {/* Collapsible Technical JSON for Developers */}
              <div className="border-t border-[#ede5d8] dark:border-[#26262b] pt-3">
                <button
                  type="button"
                  onClick={() => setShowRawJson((o) => !o)}
                  className="flex items-center justify-between w-full text-[11px] font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white transition"
                >
                  <span className="flex items-center gap-1.5">
                    <Wrench size={12} />
                    <span>Developer Logs (Raw Parameters & Payload)</span>
                  </span>
                  <ChevronDown
                    size={12}
                    className={`transition transform ${showRawJson ? 'rotate-180' : ''}`}
                  />
                </button>

                {showRawJson && (
                  <div className="mt-2 space-y-2 font-mono text-[10px]">
                    <div className="rounded-lg bg-[#232323] dark:bg-[#0c0c0e] border border-transparent dark:border-[#222226] p-2.5 text-[#a5d6a7] overflow-x-auto max-h-32">
                      <p className="text-[9px] text-white/50 mb-1">// Tool Arguments</p>
                      <pre>{JSON.stringify(activeToolModal.params, null, 2)}</pre>
                    </div>
                    <div className="rounded-lg bg-[#232323] dark:bg-[#0c0c0e] border border-transparent dark:border-[#222226] p-2.5 text-[#81d4fa] overflow-x-auto max-h-32">
                      <p className="text-[9px] text-white/50 mb-1">// Execution Result</p>
                      <pre>{JSON.stringify(activeToolModal.result, null, 2)}</pre>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setActiveToolModal(null)
                  setShowRawJson(false)
                }}
                className="rounded-full bg-[var(--ink)] dark:bg-white px-5 py-2 text-xs font-black text-white dark:text-black hover:bg-black dark:hover:bg-zinc-200 transition shadow-xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Historical Chat Export Modal */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl border border-[var(--border)] dark:border-[#26262b] bg-[#fffcf6] dark:bg-[#161619] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[var(--ink)] dark:text-white">
                  Upload Group Chat Export
                </h3>
                <p className="text-xs text-[var(--muted)] dark:text-[#8c8c9a] mt-0.5">
                  Feed Wassender or WhatsApp .txt / .json exports so the AI can learn past member conversations.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="flex size-8 items-center justify-center rounded-full hover:bg-[#ede5d6] dark:hover:bg-[#25252d] text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white transition"
              >
                <X size={15} />
              </button>
            </div>

            <div className="mt-5 space-y-3">
              <div className="rounded-xl border-2 border-dashed border-[#dec9ab] dark:border-[#38332a] p-6 text-center hover:border-[var(--ink)] dark:hover:border-[#ffc93c] transition bg-white/70 dark:bg-[#1c1c22]">
                <UploadCloud size={28} className="mx-auto text-[var(--muted)] dark:text-[#8c8c9a]" />
                <p className="mt-2 text-xs font-bold text-[var(--ink)] dark:text-white">
                  {uploadedFileName || 'Drop WhatsApp export file here (.txt, .json)'}
                </p>
                <p className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] mt-0.5">
                  Extracted with Wassender or exported directly from WhatsApp
                </p>
                <input
                  type="file"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      setUploadedFileName(e.target.files[0].name)
                    }
                  }}
                  className="mt-3 block w-full text-xs text-[var(--muted)] dark:text-[#8c8c9a]"
                />
              </div>

              {uploadSuccess && (
                <div className="rounded-xl bg-[#f0fadf] dark:bg-emerald-950/40 border border-transparent dark:border-emerald-800/40 p-2.5 text-center text-xs font-bold text-[#356e18] dark:text-emerald-300">
                  ✓ Successfully imported! Agent will now process 1,200 messages.
                </div>
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="rounded-full px-4 py-2 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUploadChat}
                disabled={!uploadedFileName}
                className="rounded-full bg-[var(--ink)] dark:bg-white px-5 py-2 text-xs font-extrabold text-white dark:text-black transition hover:bg-black dark:hover:bg-zinc-200 disabled:opacity-40"
              >
                Start AI Analysis
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Member Messages History Inspection Modal */}
      {inspectMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-xl rounded-2xl border border-[var(--border)] dark:border-[#26262b] bg-[#fffcf7] dark:bg-[#161619] p-5 sm:p-6 shadow-2xl flex flex-col max-h-[85vh]">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-[var(--border)] dark:border-[#222226] pb-3.5">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {listener.channel === 'whatsapp' ? (
                    <span className="flex size-6 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-[#25D366]">
                      <WhatsAppIcon className="size-3.5" />
                    </span>
                  ) : (
                    <span className="flex size-6 items-center justify-center rounded-lg bg-sky-100 dark:bg-sky-950/60 text-[#229ED9]">
                      <TelegramIcon className="size-3.5" />
                    </span>
                  )}
                  <span className="font-mono text-xs font-black text-[var(--ink)] dark:text-white">
                    {inspectMember.phone}
                  </span>
                  <span className="text-xs font-extrabold text-[var(--ink)] dark:text-white">
                    · {inspectMember.name}
                  </span>
                </div>
                <p className="text-xs text-[var(--muted)] dark:text-[#8c8c9a]">
                  {inspectMember.role ? `${inspectMember.role} at ` : ''}
                  <span className="font-bold text-[var(--ink)] dark:text-white">{inspectMember.company}</span>
                  {' '}· Ingested from <span className="font-bold text-[var(--ink)] dark:text-white">{listener.name}</span>
                </p>
              </div>

              <div className="flex items-center gap-2">
                {inspectMember.intentScore && (
                  <span className="rounded-full bg-[#f1ebff] dark:bg-purple-950/50 border border-[#d8c5f8] dark:border-purple-800/60 px-2.5 py-0.5 text-[10px] font-black text-[#673ab7] dark:text-purple-300">
                    ⚡ {inspectMember.intentScore}% Intent
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setInspectMember(null)}
                  className="flex size-7 items-center justify-center rounded-full hover:bg-[#ede5d6] dark:hover:bg-[#25252d] text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white transition"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* AI Perception & Insight Summary */}
            <div className="my-3 rounded-xl border border-amber-200/80 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black text-amber-900 dark:text-amber-300">
                <Sparkles size={12} className="text-[#f5a623]" />
                <span>AI Mind Evaluation:</span>
              </div>
              <p className="text-xs text-amber-950 dark:text-amber-200 font-medium leading-relaxed">
                {inspectMember.aiMindThought}
              </p>
            </div>

            {/* Messages Feed */}
            <div className="min-h-0 flex-1 overflow-y-auto space-y-3 p-1 custom-scrollbar">
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[var(--muted)] dark:text-[#8c8c9a] pb-1 border-b border-[#f0ece3] dark:border-[#222226]">
                <span>Webhook Ingestion Log ({inspectMember.messages.length} messages)</span>
                <span>Timestamp</span>
              </div>

              {inspectMember.messages.length === 0 ? (
                <div className="rounded-xl border border-[var(--border)] dark:border-[#222226] bg-white dark:bg-[#1c1c22] p-6 text-center text-xs text-[var(--muted)] dark:text-[#8c8c9a] space-y-1">
                  <p className="font-bold text-[var(--ink)] dark:text-white">Silent WhatsApp Roster Participant</p>
                  <p>
                    Verified in the group participant list via Wassender. No webhook messages posted so far.
                  </p>
                </div>
              ) : (
                inspectMember.messages.map((m, idx) => (
                  <div
                    key={m.id || idx}
                    className={`rounded-xl border p-3 space-y-1.5 shadow-2xs transition ${
                      m.isLeadSignal
                        ? 'border-amber-300 dark:border-amber-700/60 bg-amber-50/50 dark:bg-amber-950/20'
                        : 'border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#1c1c22]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="size-1.5 rounded-full bg-emerald-500" />
                        <span className="text-[10px] font-mono text-[var(--muted)] dark:text-[#8c8c9a]">
                          Msg #{idx + 1}
                        </span>
                        {m.isLeadSignal && (
                          <span className="rounded-full bg-amber-100 dark:bg-amber-900/60 border border-amber-300 dark:border-amber-700 px-1.5 py-0.2 text-[9px] font-black text-amber-800 dark:text-amber-200 flex items-center gap-0.5">
                            <Flame size={9} /> High Intent Signal
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] font-medium">
                        {m.time}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--ink)] dark:text-zinc-200 font-medium leading-relaxed">
                      "{m.text}"
                    </p>

                    {m.notes && (
                      <div className="rounded-md bg-amber-100/60 dark:bg-amber-950/40 px-2 py-1 text-[10px] font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                        <Sparkles size={10} className="text-amber-700 dark:text-amber-400" />
                        <span>AI Note: {m.notes}</span>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Modal Footer Actions */}
            <div className="mt-4 pt-3 border-t border-[var(--border)] dark:border-[#222226] flex items-center justify-between">
              <button
                type="button"
                onClick={() => setInspectMember(null)}
                className="rounded-full px-4 py-1.5 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white transition"
              >
                Close
              </button>

              <div className="flex items-center gap-2">
                {inspectMember.status === 'has-new-context' && (
                  <>
                    {inspectMember.threadAdded ? (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 px-3 py-1.5 text-xs font-black text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 size={13} /> Attached to Thread
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          handleAddToThreadContext(inspectMember)
                          setInspectMember(null)
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#f48a5b] hover:bg-[#e47644] px-3.5 py-1.5 text-xs font-black text-white shadow-2xs transition"
                      >
                        <Plus size={13} />
                        <span>+ Add to Thread Context</span>
                      </button>
                    )}
                    <Link
                      href="/inbox"
                      className="inline-flex items-center gap-1 rounded-xl bg-[var(--ink)] dark:bg-white px-3.5 py-1.5 text-xs font-black text-white dark:text-black hover:bg-black dark:hover:bg-zinc-200 transition shadow-2xs"
                    >
                      <span>Open in Inbox</span>
                      <ArrowRight size={12} />
                    </Link>
                  </>
                )}

                {inspectMember.status === 'reached-out' && (
                  <Link
                    href="/inbox"
                    className="inline-flex items-center gap-1 rounded-xl bg-[#c2410c] px-3.5 py-1.5 text-xs font-black text-white hover:bg-[#a9380a] transition shadow-2xs"
                  >
                    <span>Open in Inbox</span>
                    <ArrowRight size={12} />
                  </Link>
                )}

                {inspectMember.status === 'high-intent' && (
                  <button
                    type="button"
                    onClick={() => {
                      setInspectMember(null)
                      handleSendPrompt(
                        `Draft personalized outreach for ${inspectMember.name} at ${inspectMember.company}`
                      )
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#673ab7] hover:bg-[#582ea8] px-3.5 py-1.5 text-xs font-black text-white shadow-2xs transition"
                  >
                    <span>Draft Outreach Now</span>
                    <ArrowRight size={12} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification for Context Injection */}
      {addedThreadToast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-2xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/90 px-4 py-3 text-xs font-black text-emerald-950 dark:text-emerald-100 shadow-2xl animate-in fade-in slide-in-from-bottom-3">
          <div className="flex size-7 items-center justify-center rounded-full bg-emerald-600 text-white shrink-0">
            <Check size={14} />
          </div>
          <div>
            <p className="font-black text-emerald-950 dark:text-emerald-100">{addedThreadToast}</p>
            <p className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
              Synchronized with 1-on-1 thread & recorded in agent console
            </p>
          </div>
        </div>
      )}
    </Shell>
  )
}
