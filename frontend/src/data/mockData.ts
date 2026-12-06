// HOMINGO AI — Mock data for "mock mode" (no backend running).
//
// This mirrors backend/integrations/sample_data.py exactly: one small shop
// owner in Bhopal, amounts in rupees, the same 5 mails, 3 events, 3 bills,
// 1 refund and the shop licence renewal. No personal name is used.
// Keep the two files in sync so the demo tells the same story in both modes.

import type {
  UserProfile,
  DashboardSummary,
  ChatMessage,
  ChatThread,
  SuggestedPrompt,
  EmailItem,
  CalendarEvent,
  BillItem,
  RefundItem,
  ApprovalItem,
  ActivityLogItem,
  ConnectedAccount,
  AutonomousPermissions,
} from '../types';

/** "Today" in the sample data. Matches DEMO_TODAY in the backend. */
export const DEMO_TODAY = '2026-11-25';
const IST = '+05:30';

export const MOCK_USER: UserProfile = {
  id: 'usr_shop_owner',
  name: 'Shop Owner',
  email: 'owner@example.com',
  title: 'Owner',
  company: 'General Store, Bhopal',
  avatarUrl: '',
  timezone: 'Asia/Kolkata',
  executiveTone: 'concise',
  vipContacts: ['supplier', 'accountant', 'local office'],
  preferredLanguage: 'hi',
};

export const MOCK_DASHBOARD: DashboardSummary = {
  greeting: {
    salutation: 'Namaste',
    name: 'Shop Owner',
    title: 'Personal Chief of Staff',
    dateFormatted: 'Wednesday, 25 Nov',
    briefSummary:
      'Today: 2 meetings (supplier at 11:00, delivery at 16:00). 3 bills are due, total ₹10,539 — the electricity bill of ₹1,240 is due on 28 Nov. A refund of ₹1,999 has been pending for 7 days. The shop licence renewal still needs address proof.',
  },
  metrics: {
    emailsTriaged: 4,
    meetingsOptimized: 2,
    refundsClaimed: 1999,
    pendingApprovalsCount: 1,
    aiTimeSavedHours: 1.5,
  },
  urgentAlerts: [
    {
      id: 'alert_bill-1',
      level: 'warning',
      title: 'Electricity bill ₹1,240 due on 28 Nov',
      description: 'Payment is prepared and waiting for your approval. Nothing is paid until you approve.',
      actionLabel: 'Review approval',
      actionUrl: '/approvals',
      timestamp: `${DEMO_TODAY}T09:00:00${IST}`,
    },
    {
      id: 'alert_refund-1',
      level: 'info',
      title: 'Refund ₹1,999 pending for 7 days',
      description: 'Order 8891 from the online store. A follow-up draft is ready (not sent).',
      actionLabel: 'View refund',
      actionUrl: '/bills',
      timestamp: `${DEMO_TODAY}T08:30:00${IST}`,
    },
    {
      id: 'alert_form',
      level: 'info',
      title: 'Shop licence renewal: address proof missing',
      description: 'Aadhaar is on file. Submit address proof, then the renewal form can be filed.',
      actionLabel: 'Ask assistant',
      actionUrl: '/assistant',
      timestamp: `${DEMO_TODAY}T08:00:00${IST}`,
    },
  ],
};

export const MOCK_SUGGESTED_PROMPTS: SuggestedPrompt[] = [
  { id: 'sug_today', title: "Today's meetings", prompt: "What are today's meetings?", category: 'calendar' },
  { id: 'sug_mail', title: 'Important mail', prompt: 'Show my important mails', category: 'email' },
  { id: 'sug_bills', title: 'Bills due', prompt: 'Which bills are due?', category: 'finance' },
  { id: 'sug_pay', title: 'Pay electricity bill', prompt: 'Pay the electricity bill', category: 'finance' },
  { id: 'sug_refund', title: 'Refund status', prompt: 'Where is my refund?', category: 'finance' },
  { id: 'sug_licence', title: 'Licence renewal', prompt: 'What is missing for the licence renewal?', category: 'briefing' },
  { id: 'sug_hindi', title: 'बिजली का बिल', prompt: 'बिजली का बिल कितना है?', category: 'finance' },
];

export const MOCK_CHAT_THREADS: ChatThread[] = [
  {
    id: 'th_daily_brief',
    title: 'Daily briefing',
    lastMessageSnippet: 'Meetings, bills, refund and licence for today.',
    updatedAt: `${DEMO_TODAY}T08:16:00${IST}`,
  },
];

export const MOCK_CHAT_MESSAGES: ChatMessage[] = [
  {
    id: 'msg_01',
    role: 'system',
    content: 'Assistant ready. Using sample data (mail, calendar, bills, refunds, licence form).',
    createdAt: `${DEMO_TODAY}T08:00:00${IST}`,
  },
  {
    id: 'msg_02',
    role: 'user',
    content: 'What do I need to take care of today?',
    createdAt: `${DEMO_TODAY}T08:15:00${IST}`,
  },
  {
    id: 'msg_03',
    role: 'assistant',
    content:
      "Calendar for today (25 Nov 2026): 25 Nov 2026 at 11:00: Meeting with supplier; 25 Nov 2026 at 16:00: Delivery at the shop. No clashes.\n\nDue bills: Electricity bill Rs 1240, due 28 Nov 2026 (in 3 days); Supplier bill Rs 8500, due 30 Nov 2026 (in 5 days); Internet bill Rs 799, due 5 Dec 2026 (in 10 days). Total due: Rs 10539.",
    createdAt: `${DEMO_TODAY}T08:16:00${IST}`,
    toolsExecuted: [
      {
        toolName: 'router → calendar, finance',
        status: 'completed',
        input: { message: 'What do I need to take care of today?' },
        output: { intents: ['calendar', 'finance'], needs_approval: false },
        durationMs: 12,
      },
    ],
  },
];

export const MOCK_EMAILS: EmailItem[] = [
  {
    id: 'mail-1',
    senderName: 'Supplier',
    senderEmail: 'supplier',
    subject: 'Supplier invoice for this month',
    snippet: 'The supplier sent the monthly invoice. Amount Rs 8500, due 30 Nov.',
    receivedAt: `${DEMO_TODAY}T07:40:00${IST}`,
    category: 'financial',
    priority: 'high',
    aiSummary: 'Monthly invoice of ₹8,500, due 30 Nov. Matches the supplier bill.',
    suggestedReply: 'Thank you, we received the invoice. Payment will be made before 30 Nov.',
    replyStatus: 'drafted',
    isRead: false,
  },
  {
    id: 'mail-2',
    senderName: 'Online Store',
    senderEmail: 'online store',
    subject: 'Refund update for order 8891',
    snippet: 'The refund of Rs 1999 is still being processed. It has been pending for 7 days.',
    receivedAt: `2026-11-24T18:10:00${IST}`,
    category: 'financial',
    priority: 'high',
    aiSummary: 'Refund of ₹1,999 still processing after 7 days.',
    replyStatus: 'none',
    isRead: false,
  },
  {
    id: 'mail-3',
    senderName: 'Bank',
    senderEmail: 'bank',
    subject: 'Electricity bill reminder',
    snippet: 'The electricity bill of Rs 1240 is due on 28 Nov.',
    receivedAt: `2026-11-24T10:05:00${IST}`,
    category: 'urgent',
    priority: 'high',
    aiSummary: 'Electricity bill ₹1,240 due on 28 Nov.',
    replyStatus: 'none',
    isRead: true,
  },
  {
    id: 'mail-4',
    senderName: 'Customer',
    senderEmail: 'customer',
    subject: 'Question about shop timings',
    snippet: 'A customer asked about the shop opening time.',
    receivedAt: `2026-11-23T16:45:00${IST}`,
    category: 'team',
    priority: 'low',
    aiSummary: 'A customer wants to know when the shop opens.',
    suggestedReply: 'Namaste! The shop is open from 9 am to 9 pm, Monday to Saturday.',
    replyStatus: 'drafted',
    isRead: false,
  },
  {
    id: 'mail-5',
    senderName: 'Local Office',
    senderEmail: 'local office',
    subject: 'Shop licence renewal reminder',
    snippet: 'The shop licence renewal needs address proof. Aadhaar is already on file.',
    receivedAt: `2026-11-22T11:00:00${IST}`,
    category: 'urgent',
    priority: 'high',
    aiSummary: 'Licence renewal needs address proof. Aadhaar is already on file.',
    replyStatus: 'none',
    isRead: true,
  },
];

export const MOCK_CALENDAR_EVENTS: CalendarEvent[] = [
  {
    id: 'event-1',
    title: 'Meeting with supplier',
    startTime: `2026-11-25T11:00:00${IST}`,
    endTime: `2026-11-25T12:00:00${IST}`,
    timeFormatted: '11:00 – 12:00',
    location: 'Shop counter',
    attendees: [{ name: 'Supplier', email: 'supplier' }],
    category: 'meeting',
    conflict: false,
    prepNotes: 'Discuss the monthly stock order.',
  },
  {
    id: 'event-2',
    title: 'Delivery at the shop',
    startTime: `2026-11-25T16:00:00${IST}`,
    endTime: `2026-11-25T16:30:00${IST}`,
    timeFormatted: '16:00 – 16:30',
    location: 'Shop back door',
    attendees: [],
    category: 'personal',
    conflict: false,
    prepNotes: 'Check the goods against the delivery note.',
  },
  {
    id: 'event-3',
    title: 'Call with accountant',
    startTime: `2026-11-26T10:00:00${IST}`,
    endTime: `2026-11-26T10:30:00${IST}`,
    timeFormatted: '10:00 – 10:30',
    location: 'Phone call',
    attendees: [{ name: 'Accountant', email: 'accountant' }],
    category: 'meeting',
    conflict: false,
    prepNotes: "Review this month's bills.",
  },
];

export const MOCK_BILLS: BillItem[] = [
  {
    id: 'bill-1',
    merchant: 'Electricity bill',
    serviceCategory: 'Utility',
    amount: 1240,
    currency: 'INR',
    dueDate: '2026-11-28',
    status: 'scheduled',
    hasAnomaly: false,
    autoPayEnabled: false,
  },
  {
    id: 'bill-2',
    merchant: 'Supplier bill',
    serviceCategory: 'Stock purchase',
    amount: 8500,
    currency: 'INR',
    dueDate: '2026-11-30',
    status: 'scheduled',
    hasAnomaly: false,
    autoPayEnabled: false,
  },
  {
    id: 'bill-3',
    merchant: 'Internet bill',
    serviceCategory: 'Utility',
    amount: 799,
    currency: 'INR',
    dueDate: '2026-12-05',
    status: 'scheduled',
    hasAnomaly: false,
    autoPayEnabled: false,
  },
];

export const MOCK_REFUNDS: RefundItem[] = [
  {
    id: 'refund-1',
    merchant: 'Online store',
    trackingId: 'Order 8891',
    claimAmount: 1999,
    currency: 'INR',
    dateInitiated: '2026-11-18',
    status: 'under_review',
    negotiationStep: 'Pending for 7 days. Follow-up draft ready (not sent).',
  },
];

export const MOCK_APPROVALS: ApprovalItem[] = [
  {
    id: 'APR-1',
    title: 'Pay electricity bill',
    category: 'financial',
    urgency: 'high',
    status: 'pending',
    aiReasoning: 'Electricity bill, ₹1,240, due 28 Nov 2026. Simulated payment only.',
    details: {
      vendor: 'Electricity bill',
      amount: 1240,
      scheduledTime: 'Due 28 Nov 2026',
      impactSummary: 'Nothing is paid until you approve. Approving marks the bill as paid (simulated).',
    },
    createdAt: `${DEMO_TODAY}T08:20:00${IST}`,
  },
];

export const MOCK_ACTIVITY_LOGS: ActivityLogItem[] = [
  {
    id: 'act_3',
    title: 'Approval created',
    description: 'Approval APR-1 created for: pay electricity bill Rs 1240',
    category: 'financial',
    actor: 'Autonomous Agent',
    toolUsed: 'approval_created',
    status: 'completed',
    timestamp: `${DEMO_TODAY}T08:20:00${IST}`,
    durationFormatted: '—',
  },
  {
    id: 'act_2',
    title: 'Router decision',
    description: 'Intents decided: calendar, finance',
    category: 'assistant',
    actor: 'Autonomous Agent',
    toolUsed: 'router_decision',
    status: 'completed',
    timestamp: `${DEMO_TODAY}T08:15:30${IST}`,
    durationFormatted: '—',
  },
  {
    id: 'act_1',
    title: 'Message received',
    description: 'Message received: What do I need to take care of today?',
    category: 'assistant',
    actor: 'Executive Command',
    toolUsed: 'chat_received',
    status: 'completed',
    timestamp: `${DEMO_TODAY}T08:15:00${IST}`,
    durationFormatted: '—',
  },
];

export const MOCK_CONNECTED_ACCOUNTS: ConnectedAccount[] = [
  {
    id: 'acc_gmail',
    name: 'Gmail (sample data)',
    provider: 'google',
    icon: 'mail',
    connected: false,
    scopes: ['gmail.readonly'],
  },
  {
    id: 'acc_calendar',
    name: 'Google Calendar (sample data)',
    provider: 'google',
    icon: 'calendar',
    connected: false,
    scopes: ['calendar.readonly'],
  },
];

export const MOCK_PERMISSIONS: AutonomousPermissions = {
  // 0 = every payment needs approval. The backend enforces this too.
  autoApproveExpensesUnder: 0,
  requireApprovalForExternalEmails: true,
  allowAutoRescheduleMeetings: false,
  allowRefundDisputeAutonomousClaims: false,
  dailyExecutiveBriefingTime: '08:00',
  dataSharingForAiFineTuning: false,
};
