export const listeners = [
  {
    slug: 'lagos-founders',
    name: 'Lagos Founders',
    source: 'WhatsApp · 248 members',
    channel: 'whatsapp' as const,
    dot: 'bg-[#8bd450]',
    members: 248,
    activeSignals: 18,
    offer: 'Kilo Business gives Nigerian businesses that run their own dispatch riders — restaurants, retailers, pharmacies, distributors and service brands — one place to assign jobs, track riders live, and confirm drop-offs across every branch.',
    customerProblem: 'Late food deliveries, untracked riders, and customer orders lost across WhatsApp chats.',
    exampleClients: ['Chowdeck', 'Sundry Foods', 'Mama Cass', 'Smokey Jollof', 'Yellow Plate'],
    positiveCriteria: [
      'Runs in-house dispatch riders or an owned bike/van fleet (1-100+ riders)',
      'Single or multi-branch outlets, kitchens, shops or warehouses with daily deliveries',
      'Daily home-delivery orders incl. orders via WhatsApp, phone, Instagram or website',
      'Restaurants, QSRs, cloud/dark kitchens, corporate & school catering',
      'Food & grocery vendors delivering direct to homes or offices in Lagos',
      'Decision-makers: Founder, Managing Director, COO, Head of Operations, Dispatch Lead',
    ],
  },
  {
    slug: 'logistics-nigeria',
    name: 'Logistics Nigeria',
    source: 'Telegram · 1.2k members',
    channel: 'telegram' as const,
    dot: 'bg-[#5bc0eb]',
    members: 1240,
    activeSignals: 42,
    offer: 'Automated haulage and courier dispatch routing for interstate & last-mile operators across Lagos, Abuja, Port Harcourt and Kano.',
    customerProblem: 'Dispatchers miss customer updates, duplicate replies across multiple phone numbers, and lack SLA alerts.',
    exampleClients: ['CourierPlus', 'GIG Logistics', 'Sendly', 'RedStar Express', 'Speedaf'],
    positiveCriteria: [
      'Interstate haulage fleets or city courier operations with 5+ dispatchers',
      'Freight forwarders and last-mile package delivery teams',
      'Needs supervisor visibility and collision detection across chat lines',
      'Decision-makers: General Manager, Fleet Manager, Operations Supervisor',
    ],
  },
  {
    slug: 'ecommerce-africa',
    name: 'Ecommerce Africa',
    source: 'WhatsApp · 86 members',
    channel: 'whatsapp' as const,
    dot: 'bg-[#ffc93c]',
    members: 86,
    activeSignals: 14,
    offer: 'Multi-agent customer support inbox for high-volume wholesale and direct-to-consumer e-commerce merchants.',
    customerProblem: 'High cart abandonment, lost VIP wholesale orders, and lack of customer conversation tagging.',
    exampleClients: ['MarketCart', 'Bazaar', 'FreshDrop', 'Cartly', 'Supermart'],
    positiveCriteria: [
      'Wholesale or retail e-commerce brands with 50+ orders/day',
      'Managing customer service and checkout questions across WhatsApp',
      'Looking for automated cart recovery and VIP customer routing',
      'Decision-makers: Founder, Head of Growth, Customer Success Lead',
    ],
  },
]

export type ThreadLabel =
  | 'Hot'
  | 'Reply scheduled'
  | 'Needs reply'
  | 'Got reply'
  | 'Demo Booked'
  | 'Out of office'
  | 'Not interested'
  | 'Sent'

export type InboxFilterTab = 'needs-reply' | 'got-reply' | 'sent'

export interface ThreadMessage {
  id: string
  sender: 'lead' | 'me' | 'agent' | 'note' | 'system'
  text: string
  time: string
  status?: 'sent' | 'delivered' | 'read'
  authorName?: string
}

export interface LeadNote {
  id: string
  author: string
  text: string
  time: string
}

export interface AiAgentReview {
  id: string
  instruction: string
  response: string
  time: string
  updatedDraft?: string
}

export interface Lead {
  id: string
  name: string
  role: string
  company: string
  bio: string
  source: string
  listener: string
  channel: 'whatsapp' | 'telegram'
  phone: string
  handle: string
  email?: string
  tone: string
  inboxStatus: InboxFilterTab
  threadLabel: ThreadLabel
  flaggedAsHot: boolean
  preview: string
  timeAgo: string
  timestamp: string
  date: string
  unread: boolean
  starred: boolean
  intentScore: number
  dealEstimate: string
  signalQuote: string
  signalContext: string
  reasons: string[]
  // AI Automation & Drafts (like Explee)
  autoReplyScheduled?: {
    scheduled: boolean
    sendIn: string
    draft: string
  }
  currentDraft: string
  messages: ThreadMessage[]
  notes: LeadNote[]
  aiAgentReviews: AiAgentReview[]
}

export const leads: Lead[] = [
  {
    id: 'adaeze-nwosu',
    name: 'Adaeze Nwosu',
    role: 'Founder & CEO',
    company: 'QuickChow Foods',
    bio: 'Founder at QuickChow. Building on-demand food delivery & cloud kitchens across Lekki Phase 1, Victoria Island & Ikoyi.',
    source: 'WhatsApp · Lagos Founders',
    listener: 'Lagos Founders',
    channel: 'whatsapp',
    phone: '+234 803 491 8290',
    handle: '@adaeze_quickchow',
    email: 'adaeze@quickchow.ng',
    tone: 'bg-[#ffb6d9]',
    inboxStatus: 'needs-reply',
    threadLabel: 'Hot',
    flaggedAsHot: true,
    preview: 'We are currently losing orders in our DMs. Can this handle multiple dispatchers on one number? Also, do you integrate with bike delivery rider apps?',
    timeAgo: '2m ago',
    timestamp: 'Today, 2:48 PM',
    date: 'Oct 3, 2026',
    unread: true,
    starred: true,
    intentScore: 97,
    dealEstimate: '₦450,000 / mo · 24 riders',
    signalQuote: '“Honestly we are losing so many lunch rush orders because 4 dispatchers are sharing one WhatsApp phone.”',
    signalContext: 'Spotted in Lagos Founders WhatsApp group. Founder actively seeking a multi-agent WhatsApp shared inbox for food ordering and delivery dispatch.',
    reasons: [
      'Founder authority & primary decision maker',
      'Active operational pain with daily revenue loss during lunch rushes',
      'Matches ICP: 24 active dispatch riders across Lekki & VI',
    ],
    autoReplyScheduled: {
      scheduled: true,
      sendIn: '14m',
      draft: 'Hi Adaeze, yes! All 4 dispatchers can reply simultaneously from your single WhatsApp business number with zero collision. Plus, we route orders to the nearest available bike rider automatically.\n\nWould you like to do a quick 10-minute live demo this afternoon? Here is my direct booking link: https://cal.com/kilobusiness/demo',
    },
    currentDraft: 'Hi Adaeze, yes! All 4 dispatchers can reply simultaneously from your single WhatsApp business number with zero collision. Plus, we route orders to the nearest available bike rider automatically.\n\nWould you like to do a quick 10-minute live demo this afternoon? Here is my direct booking link: https://cal.com/kilobusiness/demo',
    messages: [
      {
        id: 'm1',
        sender: 'system',
        text: 'Signal detected & lead approved from Lagos Founders listener',
        time: 'Today, 2:10 PM',
      },
      {
        id: 'm2',
        sender: 'me',
        text: 'Hi Adaeze! Saw your note about dispatch bottlenecks in Lagos Founders. Signalroom gives your team a shared WhatsApp workspace so all 4 dispatchers reply from one phone number without collision.',
        time: 'Today, 2:14 PM',
        status: 'read',
      },
      {
        id: 'm3',
        sender: 'lead',
        text: 'We are currently losing orders in our DMs. Can this handle multiple dispatchers on one number? Also, do you integrate with bike delivery rider apps?',
        time: 'Today, 2:48 PM',
      },
    ],
    notes: [
      {
        id: 'n1',
        author: 'Yusuf Bello',
        text: 'QuickChow is doing ~300 orders/day in Lekki & VI. High willingness to pay if setup takes < 24 hours.',
        time: 'Today, 2:20 PM',
      },
    ],
    aiAgentReviews: [
      {
        id: 'r1',
        instruction: 'Make sure to emphasize our Lekki instant delivery tracking and offer the Cal.com link.',
        response: 'Updated the auto-reply draft to include dispatcher collision prevention, bike rider routing, and our 10-min Cal.com booking link.',
        time: 'Today, 2:50 PM',
      },
    ],
  },
  {
    id: 'emeka-adebayo',
    name: 'Emeka Adebayo',
    role: 'General Manager',
    company: 'SwiftHaul Logistics',
    bio: 'GM at SwiftHaul. Managing 40+ haulage trucks and inter-state cargo dispatch between Lagos, Ibadan, and Benin City.',
    source: 'WhatsApp · Lagos Founders',
    listener: 'Lagos Founders',
    channel: 'whatsapp',
    phone: '+234 812 559 3011',
    handle: '@emeka_swifthaul',
    email: 'emeka@swifthaul.com',
    tone: 'bg-[#b7e58a]',
    inboxStatus: 'needs-reply',
    threadLabel: 'Hot',
    flaggedAsHot: true,
    preview: 'We have three teams replying to the same customers across haulage contracts. Can we set up strict role permissions?',
    timeAgo: '14m ago',
    timestamp: 'Today, 2:36 PM',
    date: 'Oct 3, 2026',
    unread: true,
    starred: false,
    intentScore: 92,
    dealEstimate: '₦800,000 / mo · 12 agents',
    signalQuote: '“We need an enterprise WhatsApp solution for interstate logistics. Customers message 3 different reps for the same cargo.”',
    signalContext: 'General Manager managing 40+ fleet haulage trucks across Southwest corridor. Needs conversation assignment and routing rules.',
    reasons: [
      'High contract value potential (₦800k/mo tier)',
      'Severe customer duplication pain point across 3 divisions',
      'Direct budget owner for logistics software',
    ],
    autoReplyScheduled: {
      scheduled: true,
      sendIn: '28m',
      draft: 'Hi Emeka, our collision detection locks a customer thread the second an agent opens it, completely preventing duplicate replies. You can also assign regional teams (e.g. Lagos vs Ibadan haulage desk) with custom permissions.\n\nHappy to walk you through our enterprise case study: https://cal.com/kilobusiness/demo',
    },
    currentDraft: 'Hi Emeka, our collision detection locks a customer thread the second an agent opens it, completely preventing duplicate replies. You can also assign regional teams (e.g. Lagos vs Ibadan haulage desk) with custom permissions.\n\nHappy to walk you through our enterprise case study: https://cal.com/kilobusiness/demo',
    messages: [
      {
        id: 'm1',
        sender: 'system',
        text: 'Signal detected from Lagos Founders listener',
        time: 'Today, 1:45 PM',
      },
      {
        id: 'm2',
        sender: 'me',
        text: 'Hello Emeka, great seeing SwiftHaul scale. Noticed your comment on haulage customer coordination across teams.',
        time: 'Today, 1:52 PM',
        status: 'read',
      },
      {
        id: 'm3',
        sender: 'lead',
        text: 'We have three teams replying to the same customers across haulage contracts. Can we set up strict role permissions and audit logs?',
        time: 'Today, 2:36 PM',
      },
    ],
    notes: [
      {
        id: 'n1',
        author: 'Yusuf Bello',
        text: 'Wants proof of 99.9% uptime and SLA guarantees before signing. Enterprise prospect.',
        time: 'Today, 2:00 PM',
      },
    ],
    aiAgentReviews: [],
  },
  {
    id: 'chiamaka-okoro',
    name: 'Chiamaka Okoro',
    role: 'Head of Operations',
    company: 'Nosh Delivery',
    bio: 'Head of Operations at Nosh. Coordinating 15 city dispatchers and merchant order pickup across Lagos Mainland.',
    source: 'Telegram · Logistics Nigeria',
    listener: 'Logistics Nigeria',
    channel: 'telegram',
    phone: '+234 901 882 1194',
    handle: '@chiamaka_nosh',
    email: 'chiamaka@noshdelivery.com',
    tone: 'bg-[#9eddf0]',
    inboxStatus: 'needs-reply',
    threadLabel: 'Needs reply',
    flaggedAsHot: false,
    preview: 'Can this route messages to the right dispatcher automatically based on pickup location? And what happens when a dispatcher is on break?',
    timeAgo: '42m ago',
    timestamp: 'Today, 2:08 PM',
    date: 'Oct 3, 2026',
    unread: false,
    starred: true,
    intentScore: 89,
    dealEstimate: '₦320,000 / mo · 15 dispatchers',
    signalQuote: '“Does anyone have a Telegram/WhatsApp bridge that routes messages based on neighborhood keyword?”',
    signalContext: 'Spotted in Logistics Nigeria Telegram channel. Exploring geo-routing for parcel pickup requests.',
    reasons: [
      'Strong operational alignment with dispatcher routing',
      'Evaluating tools for immediate Mainland rollout',
      'Highly responsive on Telegram',
    ],
    autoReplyScheduled: {
      scheduled: true,
      sendIn: '45m',
      draft: 'Hi Chiamaka, yes! You can set keyword and neighborhood rules (e.g. Ikeja, Yaba, Surulere) to route orders to specific desks. If a dispatcher is on break or exceeds 5 tickets, it falls back to the next active rep automatically.\n\nLet’s test this live on a 15-min call: https://cal.com/kilobusiness/demo',
    },
    currentDraft: 'Hi Chiamaka, yes! You can set keyword and neighborhood rules (e.g. Ikeja, Yaba, Surulere) to route orders to specific desks. If a dispatcher is on break or exceeds 5 tickets, it falls back to the next active rep automatically.\n\nLet’s test this live on a 15-min call: https://cal.com/kilobusiness/demo',
    messages: [
      {
        id: 'm1',
        sender: 'system',
        text: 'Signal approved from Logistics Nigeria',
        time: 'Today, 1:15 PM',
      },
      {
        id: 'm2',
        sender: 'me',
        text: 'Hi Chiamaka, saw your question about dispatcher routing on Telegram. Signalroom lets you set geo-rules so Lagos Mainland and Island orders go to respective desks automatically.',
        time: 'Today, 1:30 PM',
        status: 'read',
      },
      {
        id: 'm3',
        sender: 'lead',
        text: 'Can this route messages to the right dispatcher automatically based on pickup location? And what happens when a dispatcher is on break?',
        time: 'Today, 2:08 PM',
      },
    ],
    notes: [],
    aiAgentReviews: [],
  },
  {
    id: 'olu-fashola',
    name: 'Olu Fashola',
    role: 'Operations Lead',
    company: 'Routewise',
    bio: 'Operations Lead at Routewise. Launching 10 new dispatchers next week for same-day package distribution.',
    source: 'Telegram · Logistics Nigeria',
    listener: 'Logistics Nigeria',
    channel: 'telegram',
    phone: '+234 809 331 4452',
    handle: '@olufash_rw',
    email: 'olu@routewise.io',
    tone: 'bg-[#b9eee1]',
    inboxStatus: 'needs-reply',
    threadLabel: 'Reply scheduled',
    flaggedAsHot: false,
    preview: 'How quickly can we get the team set up? We are onboarding 10 new dispatchers next Monday.',
    timeAgo: '1h ago',
    timestamp: 'Today, 1:40 PM',
    date: 'Oct 3, 2026',
    unread: false,
    starred: false,
    intentScore: 86,
    dealEstimate: '₦280,000 / mo · 10 seats',
    signalQuote: '“Scaling our dispatch team next week. Looking for an inbox tool with fast setup and role permissions.”',
    signalContext: 'Operations lead expanding dispatch operations across Ikeja and Surulere.',
    reasons: [
      'Imminent onboarding deadline (next Monday)',
      'Concrete user seat count (10 dispatchers)',
      'Clear buying trigger',
    ],
    autoReplyScheduled: {
      scheduled: true,
      sendIn: '1h 10m',
      draft: 'Hi Olu, setup takes under 15 minutes! We can connect your business Telegram/WhatsApp line and configure the 10 dispatcher accounts with ready-made permissions.\n\nPick a 15-minute onboarding slot before Monday: https://cal.com/kilobusiness/demo',
    },
    currentDraft: 'Hi Olu, setup takes under 15 minutes! We can connect your business Telegram/WhatsApp line and configure the 10 dispatcher accounts with ready-made permissions.\n\nPick a 15-minute onboarding slot before Monday: https://cal.com/kilobusiness/demo',
    messages: [
      {
        id: 'm1',
        sender: 'system',
        text: 'Signal detected from Logistics Nigeria listener',
        time: 'Today, 12:50 PM',
      },
      {
        id: 'm2',
        sender: 'me',
        text: 'Hi Olu, saw your plan to expand dispatch at Routewise. We can help onboard your dispatchers quickly with dedicated role permissions.',
        time: 'Today, 1:12 PM',
        status: 'read',
      },
      {
        id: 'm3',
        sender: 'lead',
        text: 'How quickly can we get the team set up? We are onboarding 10 new dispatchers next Monday.',
        time: 'Today, 1:40 PM',
      },
    ],
    notes: [],
    aiAgentReviews: [],
  },
  {
    id: 'michael-obasi',
    name: 'Michael Obasi',
    role: 'Operations Director',
    company: 'Sendly Africa',
    bio: 'Director at Sendly Africa. Fast courier parcel logistics for cross-border e-commerce.',
    source: 'Telegram · Logistics Nigeria',
    listener: 'Logistics Nigeria',
    channel: 'telegram',
    phone: '+234 814 992 0019',
    handle: '@michael_sendly',
    email: 'michael@sendly.africa',
    tone: 'bg-[#c9b6ff]',
    inboxStatus: 'got-reply',
    threadLabel: 'Demo Booked',
    flaggedAsHot: true,
    preview: 'Booked the demo for Friday at 3 PM on Cal.com. Looking forward to seeing the dispatch workflow.',
    timeAgo: '3h ago',
    timestamp: 'Today, 11:32 AM',
    date: 'Oct 3, 2026',
    unread: false,
    starred: true,
    intentScore: 94,
    dealEstimate: '₦380,000 / mo · 12 seats',
    signalQuote: '“Evaluating new operations software to centralize customer order intake.”',
    signalContext: 'Operations specialist exploring team collaboration features.',
    reasons: ['Product fit for dispatch intake', 'Scheduled demo directly on Cal.com'],
    currentDraft: 'Awesome Michael! Confirmed for Friday at 3 PM. I will prepare a customized Sendly workflow showing multi-agent parcel allocation.',
    messages: [
      {
        id: 'm1',
        sender: 'system',
        text: 'Signal approved from Logistics Nigeria',
        time: 'Yesterday, 4:10 PM',
      },
      {
        id: 'm2',
        sender: 'me',
        text: 'Hi Michael, saw you are looking at centralizing customer order intake for Sendly. We designed our team inbox specifically for multi-seat logistics operations.',
        time: 'Yesterday, 4:45 PM',
        status: 'read',
      },
      {
        id: 'm3',
        sender: 'lead',
        text: 'How does the team inbox work for dispatch? Can dispatchers assign chats to each other internally?',
        time: 'Today, 11:20 AM',
      },
      {
        id: 'm4',
        sender: 'me',
        text: 'Yes! You can assign chats with one click, add internal notes, and tag dispatchers. You can pick a quick demo slot here: https://cal.com/kilobusiness/demo',
        time: 'Today, 11:28 AM',
        status: 'read',
      },
      {
        id: 'm5',
        sender: 'lead',
        text: 'Booked the demo for Friday at 3 PM on Cal.com. Looking forward to seeing the dispatch workflow.',
        time: 'Today, 11:32 AM',
      },
    ],
    notes: [
      {
        id: 'n1',
        author: 'Yusuf Bello',
        text: 'Meeting confirmed on Google Meet via Cal.com for Friday 3 PM.',
        time: 'Today, 11:35 AM',
      },
    ],
    aiAgentReviews: [],
  },
  {
    id: 'ngozi-eze',
    name: 'Ngozi Eze',
    role: 'Director of Customer Experience',
    company: 'MarketCart',
    bio: 'Director at MarketCart wholesale marketplace. Managing VIP customer accounts and multi-rep support desks.',
    source: 'WhatsApp · Ecommerce Africa',
    listener: 'Ecommerce Africa',
    channel: 'whatsapp',
    phone: '+234 802 771 6320',
    handle: '@ngozieze_mc',
    email: 'ngozi@marketcart.com',
    tone: 'bg-[#d8c9ff]',
    inboxStatus: 'got-reply',
    threadLabel: 'Hot',
    flaggedAsHot: true,
    preview: 'That sounds useful for our support team. Can we import our existing customer tags from Shopify?',
    timeAgo: '4h ago',
    timestamp: 'Today, 10:15 AM',
    date: 'Oct 3, 2026',
    unread: false,
    starred: true,
    intentScore: 91,
    dealEstimate: '₦400,000 / mo · 18 seats',
    signalQuote: '“Customer support is struggling to prioritize VIP customers when wholesale inquiries flood in.”',
    signalContext: 'Director overseeing customer experience for fast-growing wholesale e-commerce marketplace.',
    reasons: [
      'Wholesale volume scaling rapidly',
      'VIP customer tagging required',
      'High willingness to adopt modern chat CRM',
    ],
    autoReplyScheduled: {
      scheduled: true,
      sendIn: '3h 12m',
      draft: 'Hi Ngozi, absolutely! Our Shopify sync pulls tags, lifetime spend, and last order status into the chat sidebar. VIP tags automatically bump conversations to the top of your queue.\n\nLet’s test your tag sync on a 15-min call: https://cal.com/kilobusiness/demo',
    },
    currentDraft: 'Hi Ngozi, absolutely! Our Shopify sync pulls tags, lifetime spend, and last order status into the chat sidebar. VIP tags automatically bump conversations to the top of your queue.\n\nLet’s test your tag sync on a 15-min call: https://cal.com/kilobusiness/demo',
    messages: [
      {
        id: 'm1',
        sender: 'system',
        text: 'Signal detected from Ecommerce Africa listener',
        time: 'Yesterday, 2:00 PM',
      },
      {
        id: 'm2',
        sender: 'me',
        text: 'Hi Ngozi, following up on your question about VIP customer tagging in Ecommerce Africa. Signalroom lets you tag and automatically prioritize high-value wholesale buyers.',
        time: 'Yesterday, 3:15 PM',
        status: 'read',
      },
      {
        id: 'm3',
        sender: 'lead',
        text: 'That sounds useful for our support team. Can we import our existing customer tags from Shopify?',
        time: 'Today, 10:15 AM',
      },
    ],
    notes: [],
    aiAgentReviews: [],
  },
  {
    id: 'sarah-kalu',
    name: 'Sarah Kalu',
    role: 'Co-founder',
    company: 'Bazaar Online',
    bio: 'Co-founder at Bazaar. Retail quick-checkout brand delivering lifestyle & home goods.',
    source: 'WhatsApp · Ecommerce Africa',
    listener: 'Ecommerce Africa',
    channel: 'whatsapp',
    phone: '+234 816 882 0491',
    handle: '@sarah_bazaar',
    email: 'sarah@bazaaronline.ng',
    tone: 'bg-[#ffc93c]',
    inboxStatus: 'sent',
    threadLabel: 'Hot',
    flaggedAsHot: false,
    preview: 'Anyone using a better way to follow up with abandoned carts on WhatsApp?',
    timeAgo: '1d ago',
    timestamp: 'Yesterday, 4:15 PM',
    date: 'Oct 2, 2026',
    unread: false,
    starred: false,
    intentScore: 78,
    dealEstimate: '₦200,000 / mo · 5 seats',
    signalQuote: '“Abandoned cart recovery on WhatsApp is manual for our team right now.”',
    signalContext: 'Spotted looking for automated cart recovery follow-ups.',
    reasons: ['Abandoned cart pain point', 'Potential automated trigger use case'],
    currentDraft: 'Hi Sarah, checking in to see if you had a chance to test our 30-min WhatsApp cart abandonment automation! Happy to set up a test sandbox: https://cal.com/kilobusiness/demo',
    messages: [
      {
        id: 'm1',
        sender: 'system',
        text: 'Signal approved from Ecommerce Africa',
        time: 'Yesterday, 3:30 PM',
      },
      {
        id: 'm2',
        sender: 'me',
        text: 'Hi Sarah, saw your question about WhatsApp abandoned cart recovery in Ecommerce Africa. Signalroom automates tailored follow-ups without being spammy.',
        time: 'Yesterday, 4:15 PM',
        status: 'delivered',
      },
    ],
    notes: [],
    aiAgentReviews: [],
  },
  {
    id: 'tunde-balogun',
    name: 'Tunde Balogun',
    role: 'Founder & CEO',
    company: 'ParcelPilot',
    bio: 'Founder at ParcelPilot. Fast on-demand intra-city logistics in Ikeja.',
    source: 'WhatsApp · Lagos Founders',
    listener: 'Lagos Founders',
    channel: 'whatsapp',
    phone: '+234 803 779 1234',
    handle: '@tunde_parcelpilot',
    email: 'tunde@parcelpilot.ng',
    tone: 'bg-[#ffd39b]',
    inboxStatus: 'sent',
    threadLabel: 'Sent',
    flaggedAsHot: false,
    preview: 'Send over the details when you can.',
    timeAgo: '1d ago',
    timestamp: 'Yesterday, 2:30 PM',
    date: 'Oct 2, 2026',
    unread: false,
    starred: false,
    intentScore: 75,
    dealEstimate: '₦250,000 / mo · 6 seats',
    signalQuote: '“Interested in tools that bridge dispatch teams with riders.”',
    signalContext: 'Founder exploring tools for courier operations.',
    reasons: ['Founder at active logistics startup', 'Open to exploring solutions'],
    currentDraft: 'Hi Tunde, sent over our courier operations brief! Let me know if you would like a brief walkthrough: https://cal.com/kilobusiness/demo',
    messages: [
      {
        id: 'm1',
        sender: 'system',
        text: 'Signal detected from Lagos Founders',
        time: 'Yesterday, 1:40 PM',
      },
      {
        id: 'm2',
        sender: 'me',
        text: 'Hi Tunde, reaching out from Signalroom. We help dispatch companies streamline rider coordination on WhatsApp.',
        time: 'Yesterday, 2:30 PM',
        status: 'delivered',
      },
    ],
    notes: [],
    aiAgentReviews: [],
  },
  {
    id: 'ifeoma-nnamdi',
    name: 'Ifeoma Nnamdi',
    role: 'Founder',
    company: 'FreshDrop Organics',
    bio: 'Founder at FreshDrop. Same-day farm produce delivery across Lagos.',
    source: 'WhatsApp · Ecommerce Africa',
    listener: 'Ecommerce Africa',
    channel: 'whatsapp',
    phone: '+234 810 551 9090',
    handle: '@ifeoma_freshdrop',
    email: 'ifeoma@freshdrop.ng',
    tone: 'bg-[#ffc1a8]',
    inboxStatus: 'sent',
    threadLabel: 'Out of office',
    flaggedAsHot: false,
    preview: 'Thanks, I am out of office until Monday. I will take a look then.',
    timeAgo: '2d ago',
    timestamp: 'Oct 1, 5:20 PM',
    date: 'Oct 1, 2026',
    unread: false,
    starred: false,
    intentScore: 72,
    dealEstimate: '₦180,000 / mo · 4 seats',
    signalQuote: '“Farm-fresh produce orders require immediate response to guarantee same-day delivery.”',
    signalContext: 'Founder delivering fresh groceries direct to consumers in Lagos.',
    reasons: ['Same-day delivery communication need', 'Follow up scheduled for Monday'],
    currentDraft: 'Hi Ifeoma, hope you had a restful weekend! Checking in regarding the same-day delivery response times workflow for FreshDrop.',
    messages: [
      {
        id: 'm1',
        sender: 'system',
        text: 'Signal approved from Ecommerce Africa',
        time: 'Oct 1, 4:00 PM',
      },
      {
        id: 'm2',
        sender: 'me',
        text: 'Hi Ifeoma, hope you are having a productive week! Sharing how FreshDrop can guarantee sub-2-minute WhatsApp response times for same-day delivery orders.',
        time: 'Oct 1, 5:20 PM',
        status: 'read',
      },
      {
        id: 'm3',
        sender: 'lead',
        text: 'Thanks, I am out of office until Monday. I will take a look then.',
        time: 'Oct 1, 5:35 PM',
      },
    ],
    notes: [],
    aiAgentReviews: [],
  },
]

export interface ProjectDocsData {
  company: {
    name: string
    website: string
    location: string
    industry: string
    description: string
    competitors: string[]
  }
  replyFacts: {
    pricing: string
    capabilities: string
    proof: string
    calendarLink: string
  }
  documents: Array<{
    id: string
    title: string
    summary: string
    tags: string[]
    lastUpdated: string
  }>
}

export const defaultProjectDocs: ProjectDocsData = {
  company: {
    name: 'Kilo Business',
    website: 'business.kiloapp.org',
    location: 'Lagos, Nigeria',
    industry: 'Logistics Software / Courier Management',
    description:
      'A B2B logistics platform designed for Nigerian courier companies to manage riders, claim high-value deliveries, and track operations in real-time. The platform combines intelligent dispatch tools with fleet monitoring and advanced analytics for courier fleet management.',
    competitors: ['vecility.com', 'oskurier.pl', 'spedisci.online'],
  },
  replyFacts: {
    pricing:
      'Kilo Business is a monthly subscription for courier and logistics fleets. Starter tier is ₦150,000/month (up to 10 riders), Growth tier is ₦350,000/month (up to 35 riders), and Enterprise tier is ₦750,000/month (unlimited dispatchers and custom SLA).',
    capabilities:
      'Multi-agent WhatsApp/Telegram shared inbox, automated dispatcher ticket routing, geo-based rider matching, delivery photo/OTP proof, real-time supervisor collision lock, and Shopify/WooCommerce webhooks.',
    proof:
      'Kilo Business is built by KILO MOBILITY SYSTEMS LIMITED (Lagos, Nigeria) for courier fleets that outgrew WhatsApp personal chats and manual spreadsheets. Powering over 450,000 package deliveries with 99.8% on-time dispatch rate across Lagos, Abuja, and Port Harcourt.',
    calendarLink: 'https://cal.com/kilobusiness/demo',
  },
  documents: [
    {
      id: 'doc-1',
      title: 'Kilo Business — reply rules, objections, and Grabbit proof',
      summary:
        'Always position Kilo Business as fleet software for courier/logistics companies, not a consumer delivery app. When founders mention losing orders in DMs, offer our 15-minute dispatch walkthrough.',
      tags: ['Reply rules', 'Objections', 'ICP'],
      lastUpdated: 'Oct 1, 2026',
    },
    {
      id: 'doc-2',
      title: 'WhatsApp multi-agent dispatcher collision guidelines',
      summary:
        'Technical specifications on how the WhatsApp Business API bridge synchronizes message receipts and prevents duplicate dispatcher replies.',
      tags: ['WhatsApp', 'Architecture'],
      lastUpdated: 'Sep 28, 2026',
    },
    {
      id: 'doc-3',
      title: 'Nigerian logistics market benchmarks & pricing objection handling',
      summary:
        'Data on delivery rider churn, average cost per dispatch in Lagos, and how ₦150k/mo pays for itself by saving 2 lost orders per day.',
      tags: ['Sales', 'Pricing'],
      lastUpdated: 'Sep 25, 2026',
    },
  ],
}

export function getListener(slug: string) {
  return listeners.find((listener) => listener.slug === slug) ?? listeners[0]
}

export const navItems = [
  ['Dashboard', '/dashboard'],
  ['Inbox', '/inbox'],
  ['Schedule', '/schedule'],
  ['Docs', '/docs'],
] as const

export const classNames = (...values: Array<string | false | null | undefined>) =>
  values.filter(Boolean).join(' ')

export const INBOX_TAB_EVENT = 'signalroom:inbox-tab'

export function emitInboxTab(tab: InboxFilterTab) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(INBOX_TAB_EVENT, { detail: tab }))
  }
}

export interface TargetingDimension {
  selected: string[]
  description: string
  suggestions: string[]
}

export interface TargetingScope {
  id: string
  name: string
  isDefault: boolean
  listenerSlug?: string
  channel?: 'whatsapp' | 'telegram'
  groupName?: string
  bookingLink?: string
  offer?: string
  customerProblem?: string
  exampleClients?: string[]
  positiveCriteria?: string[]
  geography: TargetingDimension
  companySize: TargetingDimension
  decisionMakers: TargetingDimension
  painTriggers: TargetingDimension
  negativeExclusions: TargetingDimension
}

export const defaultTargetingScopes: TargetingScope[] = [
  {
    id: 'project-defaults',
    name: 'Project defaults',
    isDefault: true,
    bookingLink: 'https://cal.com/kilobusiness/demo',
    offer:
      'Kilo Business gives Nigerian businesses that run their own dispatch riders — restaurants, retailers, pharmacies, distributors and service brands — one place to assign jobs, track riders live, and confirm drop-offs across every branch.',
    customerProblem:
      'Late food deliveries, untracked riders, and customer orders lost across WhatsApp chats.',
    exampleClients: ['Chowdeck', 'Sundry Foods', 'Mama Cass', 'Smokey Jollof', 'Yellow Plate'],
    positiveCriteria: [
      'Runs in-house dispatch riders or an owned bike/van fleet (1–100+ riders)',
      'Single or multi-branch outlets, kitchens, shops or warehouses with daily deliveries',
      'Daily home-delivery orders incl. orders via WhatsApp, phone, Instagram or website',
      'Restaurants, QSRs, cloud/dark kitchens, corporate & school catering',
      'Food & grocery vendors delivering direct to homes or offices in Lagos',
      'Decision-makers: Founder, Managing Director, COO, Head of Operations, Dispatch Lead',
    ],
    geography: {
      selected: ['Nigeria', 'Lagos Metro', 'Abuja FCT', 'Port Harcourt'],
      description: 'Smallest area we can target is a company’s city. Group members are matched by operational territory.',
      suggestions: ['+ United States', '+ English-speaking Africa', '+ West Africa', '+ GCC / UAE', '+ Kenya & Ghana'],
    },
    companySize: {
      selected: [
        'Micro fleets (1–10 riders)',
        'Growing fleets (11–50 riders)',
        'Enterprise fleets (50+ riders)',
        'High-volume (100–500 daily deliveries)',
      ],
      description: 'Fleet size, owned vehicle count, and daily package volumes in group discussions.',
      suggestions: ['+ 1–10 riders', '+ 11–50 riders', '+ 50+ fleet', '+ 500+ daily orders', '+ exclude solopreneurs without riders'],
    },
    decisionMakers: {
      selected: [
        'Founder & CEO',
        'Managing Director',
        'Head of Operations',
        'Dispatch Lead',
        'General Manager',
      ],
      description: 'Organizational seniority and authority within group threads.',
      suggestions: ['+ Founder / CEO', '+ COO / Head of Ops', '+ Dispatch Supervisor', '+ Fleet Manager', '+ Business Owner'],
    },
    painTriggers: {
      selected: [
        'Orders lost in WhatsApp chats',
        'Dispatchers colliding on single phone',
        'Untracked riders and delayed drops',
        'Manual spreadsheet dispatching',
      ],
      description: 'Exact operational problems and complaints the AI listener prioritizes.',
      suggestions: ['+ Rider cash theft', '+ WhatsApp DM chaos', '+ Peak rush bottlenecks', '+ Customer delivery complaints', '+ Lack of rider app'],
    },
    negativeExclusions: {
      selected: [
        'Consumer individual package senders',
        'Job seekers looking for dispatch jobs',
        'Ride-hailing passenger drivers (Bolt/Uber)',
        'Cryptocurrency/forex spam',
      ],
      description: 'Noise patterns and non-decision-maker profiles the AI immediately ignores.',
      suggestions: ['+ Exclude job applicants', '+ Exclude car hire/taxi', '+ Exclude food buyers', '+ Exclude dropshipping spam'],
    },
  },
  {
    id: 'lagos-founders',
    name: 'Lagos Founders',
    isDefault: false,
    listenerSlug: 'lagos-founders',
    channel: 'whatsapp',
    groupName: 'Lagos Founders (WhatsApp · 248 members)',
    bookingLink: 'https://cal.com/kilobusiness/lagos-demo',
    offer:
      'Multi-agent WhatsApp dispatch operations for Lagos food, QSR, and quick-commerce brands running 1–25 in-house bike messengers.',
    customerProblem:
      '4 dispatchers sharing one WhatsApp phone, dropping orders during lunch peak hours in Lekki and Victoria Island.',
    exampleClients: ['Chowdeck', 'Sundry Foods', 'Mama Cass', 'Smokey Jollof', 'Yellow Plate'],
    positiveCriteria: [
      'Runs in-house bike dispatchers in Lekki, VI, Ikoyi, or Ikeja',
      'Food delivery or cloud kitchen brand doing 50+ orders/day',
      'Losing lunch rush orders due to phone collision',
      'Decision-makers: Founder, Managing Partner, Head of Delivery',
    ],
    geography: {
      selected: ['Lagos Island', 'Lekki Phase 1', 'Victoria Island', 'Ikoyi', 'Ikeja Mainland'],
      description: 'Dense culinary and high-density restaurant corridors in Lagos with in-house bike messengers.',
      suggestions: ['+ Lekki-Epe Expressway', '+ Yaba Tech Hub', '+ Surulere', '+ Ikeja GRA', '+ Maryland'],
    },
    companySize: {
      selected: [
        'Restaurants & Cloud Kitchens (1–20 riders)',
        'Food & Grocery Vendors (50–300 orders/day)',
        'Multi-branch QSRs',
      ],
      description: 'Fast-frequency food delivery operations that manage an owned delivery team.',
      suggestions: ['+ 1–5 bike riders', '+ 6–15 bike riders', '+ Multi-kitchen brand', '+ Fast food chains', '+ Bakery & pastry fleets'],
    },
    decisionMakers: {
      selected: [
        'Founder & CEO',
        'Restaurant Managing Partner',
        'Kitchen Operations Manager',
        'Head of Delivery',
      ],
      description: 'Founders and kitchen managers who experience daily dispatch bottlenecks.',
      suggestions: ['+ Restaurant Founder', '+ Cloud Kitchen Lead', '+ Operations Director', '+ Franchisee Owner'],
    },
    painTriggers: {
      selected: [
        'Lunch rush order drops',
        '4 dispatchers sharing one WhatsApp phone',
        'Food arriving cold due to delayed rider assignment',
        'Customers shouting in WhatsApp DMs',
      ],
      description: 'Pain triggers tailored to Lagos restaurant and cloud kitchen delivery rush hours.',
      suggestions: ['+ Sunday jollof rush', '+ Delivery rider delay', '+ Phone busy during lunch', '+ Missing customer address'],
    },
    negativeExclusions: {
      selected: [
        'Consumer lunch orders',
        'Waiters/cooks seeking employment',
        'Food bloggers & influencers',
        'General business advice talk',
      ],
      description: 'Filter out casual consumer food orders, recipe discussions, and staff job requests.',
      suggestions: ['+ Exclude retail shoppers', '+ Exclude job hunters', '+ Exclude event promotions'],
    },
  },
  {
    id: 'logistics-nigeria',
    name: 'Logistics Nigeria',
    isDefault: false,
    listenerSlug: 'logistics-nigeria',
    channel: 'telegram',
    groupName: 'Logistics Nigeria (Telegram · 1.2k members)',
    bookingLink: 'https://cal.com/kilobusiness/logistics-demo',
    offer:
      'Automated haulage and courier dispatch routing for interstate & last-mile operators across Lagos, Abuja, Port Harcourt and Kano.',
    customerProblem:
      'Dispatchers miss customer updates, duplicate replies across multiple phone numbers, and lack SLA alerts.',
    exampleClients: ['CourierPlus', 'GIG Logistics', 'Sendly', 'RedStar Express', 'Speedaf'],
    positiveCriteria: [
      'Interstate haulage fleets or city courier operations with 5+ dispatchers',
      'Freight forwarders and last-mile package delivery teams',
      'Needs supervisor visibility and collision detection across chat lines',
      'Decision-makers: General Manager, Fleet Manager, Operations Supervisor',
    ],
    geography: {
      selected: ['Lagos to Abuja corridor', 'Port Harcourt', 'Kano', 'Interstate Nigeria Haulage'],
      description: 'Long-haul freight, interstate hauliers, and regional courier sorting hubs.',
      suggestions: ['+ Onitsha Commercial Hub', '+ Benin Bypass', '+ Ibadan Distribution', '+ Kaduna Hub'],
    },
    companySize: {
      selected: [
        'Interstate hauliers (5–50 vans/trucks)',
        'Courier & Package 3PLs (15+ dispatchers)',
        'Freight Forwarders',
      ],
      description: 'Mid-market freight and parcel distribution companies.',
      suggestions: ['+ 10–30 trucks', '+ 50+ interstate vans', '+ Regional 3PL', '+ Cold-chain carriers'],
    },
    decisionMakers: {
      selected: [
        'General Manager',
        'Fleet Director',
        'Logistics Operations Supervisor',
        'Transport Manager',
      ],
      description: 'Logistics executives and transport supervisors with fleet authority.',
      suggestions: ['+ Haulage GM', '+ Chief Operating Officer', '+ Regional Dispatch Lead'],
    },
    painTriggers: {
      selected: [
        'Duplicate dispatcher replies across phone lines',
        'Waybill tracking blindspots',
        'Lack of supervisor collision lock',
        'Delayed transit updates to corporate clients',
      ],
      description: 'Pain triggers in interstate freight and commercial parcel routing.',
      suggestions: ['+ Waybill missing', '+ Driver breakdown communication', '+ Customer SLA breach', '+ Fuel receipt tracking'],
    },
    negativeExclusions: {
      selected: [
        'Drivers looking for truck driver jobs',
        'Single-bike personal dispatchers',
        'One-time car tow requests',
      ],
      description: 'Filter out individual truck drivers seeking employment and one-off car tow requests.',
      suggestions: ['+ Exclude individual drivers', '+ Exclude spare parts sales', '+ Exclude mechanic ads'],
    },
  },
  {
    id: 'ecommerce-africa',
    name: 'Ecommerce Africa',
    isDefault: false,
    listenerSlug: 'ecommerce-africa',
    channel: 'whatsapp',
    groupName: 'Ecommerce Africa (WhatsApp · 86 members)',
    bookingLink: 'https://cal.com/kilobusiness/ecommerce-demo',
    offer:
      'Multi-agent customer support inbox for high-volume wholesale and direct-to-consumer e-commerce merchants.',
    customerProblem:
      'High cart abandonment, lost VIP wholesale orders, and lack of customer conversation tagging.',
    exampleClients: ['MarketCart', 'Bazaar', 'FreshDrop', 'Cartly', 'Supermart'],
    positiveCriteria: [
      'Wholesale or retail e-commerce brands with 50+ orders/day',
      'Managing customer service and checkout questions across WhatsApp',
      'Looking for automated cart recovery and VIP customer routing',
      'Decision-makers: Founder, Head of Growth, Customer Success Lead',
    ],
    geography: {
      selected: ['Nigeria', 'Kenya (Nairobi)', 'Ghana (Accra)', 'Cross-border West Africa'],
      description: 'DTC and wholesale commerce hubs with international or regional fulfillment.',
      suggestions: ['+ East Africa', '+ South Africa', '+ Francophone Africa'],
    },
    companySize: {
      selected: [
        'DTC Brands (50–500 orders/day)',
        'Wholesale merchants with WhatsApp catalogs',
        'Social commerce teams (3+ support agents)',
      ],
      description: 'Fast-moving e-commerce merchants scaling through conversational messaging.',
      suggestions: ['+ 100+ daily orders', '+ Multi-agent WhatsApp support', '+ Shopify/WooCommerce merchants'],
    },
    decisionMakers: {
      selected: ['Founder & Head of Growth', 'E-commerce Director', 'Customer Experience Lead'],
      description: 'Brand founders and digital commerce leads.',
      suggestions: ['+ Brand Founder', '+ Head of E-commerce', '+ Customer Success Manager'],
    },
    painTriggers: {
      selected: [
        'Abandoned carts in WhatsApp chats',
        'Lost high-value wholesale inquiries',
        'Multiple agents answering the same buyer concurrently',
      ],
      description: 'Checkout friction and conversational commerce drop-offs.',
      suggestions: ['+ Payment confirmation delay', '+ Catalog sync errors', '+ VIP buyer neglected'],
    },
    negativeExclusions: {
      selected: [
        'Dropshipping course sellers',
        'Retail shoppers asking price',
        'Affiliate link spammers',
      ],
      description: 'Filter out promo courses, affiliate links, and casual consumer price checkers.',
      suggestions: ['+ Exclude course spam', '+ Exclude retail questions', '+ Exclude affiliate links'],
    },
  },
]

export interface GroupMessageHistoryItem {
  id: string
  text: string
  time: string
  direction: 'received'
  isLeadSignal?: boolean
  notes?: string
}

export interface GroupMemberSignal {
  id: string
  listenerSlug: string
  phone: string
  name: string
  company: string
  role?: string
  messagesCount: number
  lastActive: string
  status: 'reached-out' | 'has-new-context' | 'high-intent' | 'evaluating' | 'excluded' | 'passive'
  aiMindCategory: 'already-reached' | 'has-new-context' | 'should-reach' | 'cant-reach-yet' | 'excluded' | 'passive'
  aiMindThought: string
  lastSnippet: string
  reasoning: string
  intentScore?: number
  inboxLeadId?: string
  newContextSnippet?: string
  threadAdded?: boolean
  messages: GroupMessageHistoryItem[]
}

export const groupMembersData: GroupMemberSignal[] = [
  // Lagos Founders (WhatsApp · 248 members visible via Wassender group roster)
  {
    id: 'mem-1',
    listenerSlug: 'lagos-founders',
    phone: '+234 803 491 8290',
    name: 'Adaeze Nwosu',
    company: 'QuickChow Foods',
    role: 'Founder & CEO',
    messagesCount: 18,
    lastActive: '2m ago',
    status: 'has-new-context',
    aiMindCategory: 'has-new-context',
    aiMindThought:
      'We already reached out to this person and conversation is active in our Inbox. This new message has information that might be needed for additional context in our ongoing sales thread: "Just ordered 5 new Yamaha delivery bikes for our Lekki branch".',
    lastSnippet:
      '“Just ordered 5 new Yamaha delivery bikes for our Lekki Phase 1 branch to handle lunch rush.”',
    newContextSnippet:
      'Just ordered 5 new Yamaha delivery bikes for our Lekki Phase 1 branch to handle lunch rush.',
    reasoning:
      'Existing qualified lead in Inbox. New group message signals fleet expansion (5 new bikes added). Useful context to reference in follow-up.',
    intentScore: 97,
    inboxLeadId: 'adaeze-nwosu',
    messages: [
      {
        id: 'gm-1-1',
        text: 'Honestly we are losing so many lunch rush orders because 4 dispatchers are sharing one WhatsApp phone.',
        time: '12:40 PM',
        direction: 'received',
        isLeadSignal: true,
        notes: 'Initial high-intent pain point trigger',
      },
      {
        id: 'gm-1-2',
        text: 'Can anyone recommend an order management system that connects with WhatsApp and assigns bikes automatically?',
        time: '1:10 PM',
        direction: 'received',
        isLeadSignal: true,
      },
      {
        id: 'gm-1-3',
        text: 'Just ordered 5 new Yamaha delivery bikes for our Lekki Phase 1 branch to handle lunch rush.',
        time: '2m ago',
        direction: 'received',
        isLeadSignal: true,
        notes: 'Fleet expansion — valuable context for ongoing thread',
      },
    ],
  },
  {
    id: 'mem-2',
    listenerSlug: 'lagos-founders',
    phone: '+234 802 319 4410',
    name: 'Emeka Adebayo',
    company: 'SwiftHaul Logistics',
    role: 'General Manager',
    messagesCount: 14,
    lastActive: '14m ago',
    status: 'high-intent',
    aiMindCategory: 'should-reach',
    aiMindThought:
      'I think I should reach out now. Emeka operates multi-branch logistics teams with 14 messages in the group. He explicitly asked how to set collision locks per department. Intent score: 92%.',
    lastSnippet:
      '“We have three teams replying to the same customers across haulage contracts. Can we set collision locks per department?”',
    reasoning:
      'Matches positive criteria: General Manager authority, managing multiple teams, suffering dispatcher collision chaos.',
    intentScore: 92,
    inboxLeadId: 'emeka-adebayo',
    messages: [
      {
        id: 'gm-2-1',
        text: 'Our dispatchers in Ikeja keep stepping on each other’s toes when answering corporate haulage accounts.',
        time: '11:15 AM',
        direction: 'received',
      },
      {
        id: 'gm-2-2',
        text: 'We have three teams replying to the same customers across haulage contracts. Can we set collision locks per department?',
        time: '14m ago',
        direction: 'received',
        isLeadSignal: true,
      },
    ],
  },
  {
    id: 'mem-3',
    listenerSlug: 'lagos-founders',
    phone: '+234 814 772 1039',
    name: 'Chiamaka Okoro',
    company: 'Nosh Delivery',
    role: 'Head of Operations',
    messagesCount: 6,
    lastActive: '42m ago',
    status: 'evaluating',
    aiMindCategory: 'cant-reach-yet',
    aiMindThought:
      'I still can’t reach out to this person yet. Only 6 messages posted; asked about routing and onboarding time, but hasn’t confirmed if their riders are in-house or outsourced 3PL. Waiting for more messages.',
    lastSnippet:
      '“Can this route messages to the right dispatcher automatically based on pickup location? And what is setup time?”',
    reasoning:
      'Relevant inquiry on routing, but need to confirm owned fleet size (10+ riders) before consuming automated outreach credits.',
    intentScore: 78,
    messages: [
      {
        id: 'gm-3-1',
        text: 'Following this discussion on rider dispatch speed.',
        time: 'Yesterday',
        direction: 'received',
      },
      {
        id: 'gm-3-2',
        text: 'Can this route messages to the right dispatcher automatically based on pickup location? And what is setup time?',
        time: '42m ago',
        direction: 'received',
        isLeadSignal: true,
      },
    ],
  },
  {
    id: 'mem-4',
    listenerSlug: 'lagos-founders',
    phone: '+234 805 661 2289',
    name: 'Babatunde Alabi',
    company: 'FarmFresh Express',
    role: 'Co-founder',
    messagesCount: 4,
    lastActive: '1h ago',
    status: 'evaluating',
    aiMindCategory: 'cant-reach-yet',
    aiMindThought:
      'I still can’t reach out to this person yet. Only 4 messages sent; asked about underground rider GPS in VI, but company fleet size is still unknown. Listening for more context.',
    lastSnippet:
      '“Does anyone have a reliable rider GPS that stays active when bikes enter underground parking in VI?”',
    reasoning:
      'Has rider GPS pain, but insufficient evidence of fleet volume or decision-maker urgency. Waiting for next message.',
    intentScore: 68,
    messages: [
      {
        id: 'gm-4-1',
        text: 'Does anyone have a reliable rider GPS that stays active when bikes enter underground parking in VI?',
        time: '1h ago',
        direction: 'received',
      },
    ],
  },
  {
    id: 'mem-5',
    listenerSlug: 'lagos-founders',
    phone: '+234 818 900 3341',
    name: 'Folashade Coker',
    company: 'Lekki Gourmet Catering',
    role: 'Catering Operations Lead',
    messagesCount: 9,
    lastActive: '3h ago',
    status: 'high-intent',
    aiMindCategory: 'should-reach',
    aiMindThought:
      'I think I should reach out now. Catering lead confirmed weekend lunch rush dispatch chaos because supervisors couldn’t track rider trays. High buying readiness (89%).',
    lastSnippet:
      '“Our Saturday event catering was chaotic because the supervisor couldn’t tell which dispatch rider took which order tray.”',
    reasoning:
      'Confirmed commercial kitchen with in-house dispatch team and order confusion. High match with restaurant/catering ICP.',
    intentScore: 89,
    messages: [
      {
        id: 'gm-5-1',
        text: 'Saturday food drops were delayed by 45 minutes because dispatch orders were unorganized.',
        time: 'Yesterday',
        direction: 'received',
      },
      {
        id: 'gm-5-2',
        text: 'Our Saturday event catering was chaotic because the supervisor couldn’t tell which dispatch rider took which order tray.',
        time: '3h ago',
        direction: 'received',
        isLeadSignal: true,
      },
    ],
  },
  {
    id: 'mem-6',
    listenerSlug: 'lagos-founders',
    phone: '+234 803 779 1234',
    name: 'Tunde Balogun',
    company: 'ParcelPilot',
    role: 'Founder & CEO',
    messagesCount: 8,
    lastActive: 'Yesterday',
    status: 'reached-out',
    aiMindCategory: 'already-reached',
    aiMindThought:
      'We already reached out to this person. Thread is active in your Inbox. Current status: Sent / Waiting for reply.',
    lastSnippet: '“Send over the details when you can.”',
    reasoning:
      'Outreach was sent yesterday via WhatsApp. Follow-up timer is running in Inbox.',
    intentScore: 82,
    inboxLeadId: 'tunde-balogun',
    messages: [
      {
        id: 'gm-6-1',
        text: 'Anyone tried a multi-user WhatsApp inbox for dispatch?',
        time: '2 days ago',
        direction: 'received',
      },
      {
        id: 'gm-6-2',
        text: 'Send over the details when you can.',
        time: 'Yesterday',
        direction: 'received',
      },
    ],
  },
  {
    id: 'mem-7',
    listenerSlug: 'lagos-founders',
    phone: '+234 806 771 9902',
    name: 'Damilola Ajayi',
    company: 'BiteBox Kitchens',
    role: 'Co-founder & Head of Growth',
    messagesCount: 7,
    lastActive: '35m ago',
    status: 'high-intent',
    aiMindCategory: 'should-reach',
    aiMindThought:
      'I think I should reach out now. Expanding to 3 cloud kitchen locations on Lagos Mainland. Mentioned needing a centralized system for 12 delivery bikes.',
    lastSnippet:
      '“We are launching our Yaba and Surulere branches next month and need to manage 12 bikes across both locations from one WhatsApp number.”',
    reasoning:
      'Strong expansion signal: 12 delivery bikes across 2 branches. High fit for Kilo Business multi-branch fleet dispatch.',
    intentScore: 94,
    messages: [
      {
        id: 'gm-7-1',
        text: 'We are launching our Yaba and Surulere branches next month and need to manage 12 bikes across both locations from one WhatsApp number.',
        time: '35m ago',
        direction: 'received',
        isLeadSignal: true,
      },
    ],
  },
  {
    id: 'mem-8',
    listenerSlug: 'lagos-founders',
    phone: '+234 901 229 0184',
    name: 'Ibrahim Bello',
    company: 'Individual Rider',
    role: 'Job Seeker',
    messagesCount: 2,
    lastActive: '4h ago',
    status: 'excluded',
    aiMindCategory: 'excluded',
    aiMindThought:
      'Do not reach out. Filtered out by negative exclusions: individual driver looking for dispatch employment. No B2B fleet buying decision power.',
    lastSnippet:
      '“Good day sirs, please I am an experienced bike rider with clean driver license looking for dispatch company in Lekki.”',
    reasoning:
      'Job seeker exclusion rule triggered. Profile automatically blocked from outreach pipeline to preserve sending quota.',
    messages: [
      {
        id: 'gm-8-1',
        text: 'Good day sirs, please I am an experienced bike rider with clean driver license looking for dispatch company in Lekki.',
        time: '4h ago',
        direction: 'received',
      },
    ],
  },
  {
    id: 'mem-9',
    listenerSlug: 'lagos-founders',
    phone: '+234 809 111 4455',
    name: 'Crypto_VIP_Bot',
    company: 'Promoter',
    messagesCount: 1,
    lastActive: 'Yesterday',
    status: 'excluded',
    aiMindCategory: 'excluded',
    aiMindThought:
      'Do not reach out. Automated spam/crypto channel promoter automatically blocked by negative keywords.',
    lastSnippet:
      '“Join our daily VIP crypto signals channel! 95% guaranteed returns on automated trades…”',
    reasoning:
      'Spam exclusion rule triggered. Permanently blacklisted.',
    messages: [
      {
        id: 'gm-9-1',
        text: 'Join our daily VIP crypto signals channel! 95% guaranteed returns on automated trades…',
        time: 'Yesterday',
        direction: 'received',
      },
    ],
  },
  {
    id: 'mem-10',
    listenerSlug: 'lagos-founders',
    phone: '+234 807 442 8810',
    name: 'Kolawole Sanusi',
    company: 'Sanusi Stores',
    messagesCount: 1,
    lastActive: '2 days ago',
    status: 'passive',
    aiMindCategory: 'passive',
    aiMindThought:
      'Found in WhatsApp group roster (+234 807 442 8810). Only 1 generic message posted. No operational dispatch pain indicated. Standing by.',
    lastSnippet: '“Following this thread.”',
    reasoning:
      'Only 1 passive message logged. Waiting for operational dispatch signals before evaluating.',
    messages: [
      {
        id: 'gm-10-1',
        text: 'Following this thread.',
        time: '2 days ago',
        direction: 'received',
      },
    ],
  },
  {
    id: 'mem-11',
    listenerSlug: 'lagos-founders',
    phone: '+234 802 889 1002',
    name: '+234 802 889 1002 (WhatsApp Roster)',
    company: 'Verified WhatsApp Participant',
    messagesCount: 0,
    lastActive: 'In Roster',
    status: 'passive',
    aiMindCategory: 'passive',
    aiMindThought:
      'In WhatsApp group participant list (248 total). Silent member — 0 messages posted so far. Standing by for first message via webhook.',
    lastSnippet: '(No messages posted yet in Lagos Founders group)',
    reasoning:
      'Detected via WhatsApp group member list pulled by Wassender. No webhook messages ingested yet.',
    messages: [],
  },
  {
    id: 'mem-12',
    listenerSlug: 'lagos-founders',
    phone: '+234 814 330 8821',
    name: '+234 814 330 8821 (WhatsApp Roster)',
    company: 'Verified WhatsApp Participant',
    messagesCount: 0,
    lastActive: 'In Roster',
    status: 'passive',
    aiMindCategory: 'passive',
    aiMindThought:
      'In WhatsApp group participant list. Has not posted in this group. Monitored for future activity.',
    lastSnippet: '(No messages posted yet in Lagos Founders group)',
    reasoning:
      'Detected via WhatsApp group roster. Zero messages sent.',
    messages: [],
  },

  // Logistics Nigeria (Telegram · 1.2k members, privacy hides silent participants)
  {
    id: 'mem-13',
    listenerSlug: 'logistics-nigeria',
    phone: '+234 803 112 9001',
    name: 'Olu Fashola',
    company: 'Routewise Logistics',
    role: 'Head of Operations',
    messagesCount: 16,
    lastActive: '1h ago',
    status: 'reached-out',
    aiMindCategory: 'already-reached',
    aiMindThought:
      'We already reached out to Olu. Conversation is active in our Inbox. Lead booked demo on Cal.com for next week.',
    lastSnippet:
      '“How quickly can we get the team set up? We are onboarding 10 new dispatchers next Monday.”',
    reasoning:
      'Approved lead from Logistics Nigeria. Meeting confirmed on Cal.com.',
    intentScore: 94,
    inboxLeadId: 'olu-fashola',
    messages: [
      {
        id: 'gm-13-1',
        text: 'Evaluating dispatch management platforms for regional parcel sorting.',
        time: 'Yesterday',
        direction: 'received',
      },
      {
        id: 'gm-13-2',
        text: 'How quickly can we get the team set up? We are onboarding 10 new dispatchers next Monday.',
        time: '1h ago',
        direction: 'received',
        isLeadSignal: true,
      },
    ],
  },
  {
    id: 'mem-14',
    listenerSlug: 'logistics-nigeria',
    phone: '+234 813 445 6780',
    name: 'Alhaji Bashir',
    company: 'Kano-Lagos Haulage',
    role: 'Managing Director',
    messagesCount: 8,
    lastActive: '3h ago',
    status: 'high-intent',
    aiMindCategory: 'should-reach',
    aiMindThought:
      'I think I should reach out now. High-value fleet owner with 40 trailers. Expressed frustration with 5 dispatchers answering the same container query.',
    lastSnippet:
      '“We run 40 trailers between Kano and Apapa. Customers keep calling 5 dispatchers for the same container status.”',
    reasoning:
      'High-value freight fleet with 40 trucks. In-house dispatcher collision pain confirmed.',
    intentScore: 96,
    messages: [
      {
        id: 'gm-14-1',
        text: 'We run 40 trailers between Kano and Apapa. Customers keep calling 5 dispatchers for the same container status.',
        time: '3h ago',
        direction: 'received',
        isLeadSignal: true,
      },
    ],
  },
  {
    id: 'mem-15',
    listenerSlug: 'logistics-nigeria',
    phone: '+234 701 992 3344',
    name: 'Peter Okon',
    company: 'Calabar Express Cargo',
    role: 'Operations Supervisor',
    messagesCount: 5,
    lastActive: '5h ago',
    status: 'evaluating',
    aiMindCategory: 'cant-reach-yet',
    aiMindThought:
      'I still can’t reach out to this person yet. Only 5 messages posted; inquiring about automated OTP SMS delivery confirmation. Verifying monthly package volume before generating draft.',
    lastSnippet:
      '“Do you integrate with SMS or WhatsApp for automated OTP delivery confirmation?”',
    reasoning:
      'Relevant inquiry. Verifying monthly package volume before generating draft.',
    intentScore: 75,
    messages: [
      {
        id: 'gm-15-1',
        text: 'Do you integrate with SMS or WhatsApp for automated OTP delivery confirmation?',
        time: '5h ago',
        direction: 'received',
      },
    ],
  },
  {
    id: 'mem-16',
    listenerSlug: 'logistics-nigeria',
    phone: '+234 802 770 1199',
    name: 'Usman Garba',
    company: 'Independent Trucker',
    messagesCount: 1,
    lastActive: 'Yesterday',
    status: 'excluded',
    aiMindCategory: 'excluded',
    aiMindThought:
      'Do not reach out. Filtered out by negative exclusions: independent flatbed driver looking for return load. Not a fleet business owner.',
    lastSnippet:
      '“Available 30-ton flatbed trailer currently in Kaduna looking for return load to Lagos.”',
    reasoning:
      'Individual truck driver looking for freight. Filtered out by negative exclusions.',
    messages: [
      {
        id: 'gm-16-1',
        text: 'Available 30-ton flatbed trailer currently in Kaduna looking for return load to Lagos.',
        time: 'Yesterday',
        direction: 'received',
      },
    ],
  },

  // Ecommerce Africa (WhatsApp · 86 members)
  {
    id: 'mem-17',
    listenerSlug: 'ecommerce-africa',
    phone: '+234 809 332 1100',
    name: 'Zainab Mohammed',
    company: 'GlowOrganics',
    role: 'Founder & CEO',
    messagesCount: 11,
    lastActive: '30m ago',
    status: 'high-intent',
    aiMindCategory: 'should-reach',
    aiMindThought:
      'I think I should reach out now. DTC brand doing 200+ orders on weekend drops, bottlenecked by two support staff manually confirming bank transfers.',
    lastSnippet:
      '“We get over 200 orders on Friday night sales, but our two support girls can’t keep up with confirming bank transfers.”',
    reasoning:
      'E-commerce DTC brand with high order volume and manual WhatsApp payment verification bottleneck.',
    intentScore: 91,
    messages: [
      {
        id: 'gm-17-1',
        text: 'We get over 200 orders on Friday night sales, but our two support girls can’t keep up with confirming bank transfers.',
        time: '30m ago',
        direction: 'received',
        isLeadSignal: true,
      },
    ],
  },
  {
    id: 'mem-18',
    listenerSlug: 'ecommerce-africa',
    phone: '+254 712 345 678',
    name: 'Kiprono Koech',
    company: 'Nairobi Fresh Drops',
    role: 'Head of Growth',
    messagesCount: 7,
    lastActive: '2h ago',
    status: 'evaluating',
    aiMindCategory: 'cant-reach-yet',
    aiMindThought:
      'I still can’t reach out to this person yet. Only 7 messages sent; inquiring about M-Pesa webhook integration in WhatsApp. Need to assess Kenya expansion fit.',
    lastSnippet:
      '“Do you support M-Pesa automated payment verification webhook inside WhatsApp?”',
    reasoning:
      'Assessing integration capabilities for Kenya market.',
    intentScore: 80,
    messages: [
      {
        id: 'gm-18-1',
        text: 'Do you support M-Pesa automated payment verification webhook inside WhatsApp?',
        time: '2h ago',
        direction: 'received',
      },
    ],
  },
]

