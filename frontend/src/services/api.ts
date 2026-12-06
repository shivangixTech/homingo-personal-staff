// HOMINGO AI — API service.
//
// Two adapters behind one interface (see docs/API.md):
//   * MockApiService    — in-browser sample data. Used when VITE_USE_BACKEND !== 'true'.
//   * BackendApiService — talks to the FastAPI backend (main.py) and maps its JSON
//                         to the UI types. Features the backend does not have yet
//                         (profile, settings, threads) fall back to the mock.
//
// Safety rule shared by both adapters (and enforced by the backend):
// paying a bill, sending a mail and booking an event only ever create a
// *pending approval*. Nothing happens until the user approves it.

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
  EmailCategory,
  BackendStatus,
  NewEventInput,
  UrgentAlert,
} from '../types';

import {
  DEMO_TODAY,
  MOCK_USER,
  MOCK_DASHBOARD,
  MOCK_CHAT_MESSAGES,
  MOCK_CHAT_THREADS,
  MOCK_SUGGESTED_PROMPTS,
  MOCK_EMAILS,
  MOCK_CALENDAR_EVENTS,
  MOCK_BILLS,
  MOCK_REFUNDS,
  MOCK_APPROVALS,
  MOCK_ACTIVITY_LOGS,
  MOCK_CONNECTED_ACCOUNTS,
  MOCK_PERMISSIONS,
} from '../data/mockData';

export type ApprovalFilter = 'all' | 'pending' | 'approved' | 'rejected';

export interface IApiService {
  getStatus(): Promise<BackendStatus>;

  // User
  getUserProfile(): Promise<UserProfile>;
  updateUserProfile(profile: Partial<UserProfile>): Promise<UserProfile>;

  // Dashboard
  getDashboardSummary(): Promise<DashboardSummary>;

  // AI Assistant
  getChatThreads(): Promise<ChatThread[]>;
  getChatMessages(threadId?: string): Promise<ChatMessage[]>;
  createThread(title?: string): Promise<ChatThread>;
  getSuggestedPrompts(): Promise<SuggestedPrompt[]>;
  sendMessage(threadId: string, content: string, language?: 'en' | 'hi'): Promise<ChatMessage>;
  transcribeAudio(audio: Blob): Promise<string>;

  // Emails — replies are queued for approval, never sent directly.
  getEmails(category?: EmailCategory): Promise<EmailItem[]>;
  requestEmailReply(emailId: string, replyText: string): Promise<ApprovalItem>;
  markEmailRead(emailId: string): Promise<EmailItem>;

  // Calendar — new events are queued for approval.
  getCalendarEvents(): Promise<CalendarEvent[]>;
  requestCalendarEvent(event: NewEventInput): Promise<ApprovalItem>;

  // Bills & Refunds
  getBills(): Promise<BillItem[]>;
  getRefunds(): Promise<RefundItem[]>;
  requestBillPayment(billId: string): Promise<ApprovalItem>;
  draftRefundFollowUp(refundId: string): Promise<string>;

  // Approvals
  getApprovals(statusFilter?: ApprovalFilter): Promise<ApprovalItem[]>;
  decideApproval(approvalId: string, decision: 'approved' | 'rejected', comment?: string): Promise<ApprovalItem>;

  // Activity Logs
  getActivityLogs(): Promise<ActivityLogItem[]>;

  // Settings
  getConnectedAccounts(): Promise<ConnectedAccount[]>;
  toggleAccountConnection(accountId: string): Promise<ConnectedAccount>;
  getPermissions(): Promise<AutonomousPermissions>;
  updatePermissions(permissions: Partial<AutonomousPermissions>): Promise<AutonomousPermissions>;
}

// -------------------------------------------------------------
// Small helpers
// -------------------------------------------------------------
const nowIso = () => new Date().toISOString();
const uid = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const rupees = (n: number) => `Rs ${n}`;
const capitalise = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function formatDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const month = new Date(Date.UTC(y, m - 1, d)).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
  return `${d} ${month} ${y}`;
}

function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 86_400_000);
}

function hasWord(text: string, words: string[]): boolean {
  return words.some((w) =>
    [...w].every((c) => c.charCodeAt(0) < 128)
      ? new RegExp(`(?<![a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`).test(text)
      : text.includes(w)
  );
}

// -------------------------------------------------------------
// Mock implementation (no backend). Mirrors the backend's behaviour.
// -------------------------------------------------------------
class MockApiService implements IApiService {
  private user: UserProfile = { ...MOCK_USER };
  private threads: ChatThread[] = [...MOCK_CHAT_THREADS];
  private messages: Record<string, ChatMessage[]> = { th_daily_brief: [...MOCK_CHAT_MESSAGES] };
  private emails: EmailItem[] = MOCK_EMAILS.map((e) => ({ ...e }));
  private calendarEvents: CalendarEvent[] = MOCK_CALENDAR_EVENTS.map((e) => ({ ...e }));
  private bills: BillItem[] = MOCK_BILLS.map((b) => ({ ...b }));
  private refunds: RefundItem[] = MOCK_REFUNDS.map((r) => ({ ...r }));
  private approvals: ApprovalItem[] = MOCK_APPROVALS.map((a) => ({ ...a, details: { ...a.details } }));
  // What each approval does when approved (mock "execution").
  private approvalActions: Record<string, () => void> = {
    'APR-1': () => this.markBillPaid('bill-1'),
  };
  private nextApproval = 2;
  private activityLogs: ActivityLogItem[] = [...MOCK_ACTIVITY_LOGS];
  private accounts: ConnectedAccount[] = MOCK_CONNECTED_ACCOUNTS.map((a) => ({ ...a }));
  private permissions: AutonomousPermissions = { ...MOCK_PERMISSIONS };

  async getStatus(): Promise<BackendStatus> {
    return { mode: 'mock', reachable: true, llm: 'none' };
  }

  // ---- activity --------------------------------------------------------
  protected log(title: string, description: string, category: ActivityLogItem['category'],
    actor: ActivityLogItem['actor'] = 'Autonomous Agent') {
    this.activityLogs.unshift({
      id: uid('act'),
      title,
      description,
      category,
      actor,
      toolUsed: title.toLowerCase().replace(/\s+/g, '_'),
      status: 'completed',
      timestamp: nowIso(),
      durationFormatted: '—',
    });
  }

  // ---- approvals core ----------------------------------------------------
  private createApproval(item: Omit<ApprovalItem, 'id' | 'status' | 'createdAt'>, onApprove: () => void,
    dedupeKey?: string): ApprovalItem {
    if (dedupeKey) {
      const existing = this.approvals.find(
        (a) => a.status === 'pending' && a.details.vendor === dedupeKey && a.category === item.category
      );
      if (existing) return { ...existing };
    }
    const approval: ApprovalItem = {
      ...item,
      id: `APR-${this.nextApproval++}`,
      status: 'pending',
      createdAt: nowIso(),
    };
    this.approvals.unshift(approval);
    this.approvalActions[approval.id] = onApprove;
    this.log('Approval created', `Approval ${approval.id} created for: ${approval.title}`, item.category === 'contract' ? 'system' : item.category);
    return { ...approval };
  }

  private markBillPaid(billId: string) {
    this.bills = this.bills.map((b) => (b.id === billId ? { ...b, status: 'paid' } : b));
  }

  private matchBills(text: string): BillItem[] {
    const keywords: Record<string, string[]> = {
      'bill-1': ['electricity', 'electric', 'power', 'bijli', 'बिजली'],
      'bill-2': ['supplier', 'invoice', 'stock', 'सप्लायर'],
      'bill-3': ['internet', 'wifi', 'broadband', 'इंटरनेट'],
    };
    return this.bills.filter((b) => hasWord(text, keywords[b.id] ?? [b.merchant.toLowerCase()]));
  }

  // ---- user / dashboard --------------------------------------------------
  async getUserProfile(): Promise<UserProfile> {
    return { ...this.user };
  }

  async updateUserProfile(profile: Partial<UserProfile>): Promise<UserProfile> {
    this.user = { ...this.user, ...profile };
    return { ...this.user };
  }

  async getDashboardSummary(): Promise<DashboardSummary> {
    const unpaid = this.bills.filter((b) => b.status !== 'paid');
    const pending = this.approvals.filter((a) => a.status === 'pending').length;
    return {
      ...MOCK_DASHBOARD,
      metrics: {
        ...MOCK_DASHBOARD.metrics,
        pendingApprovalsCount: pending,
      },
      urgentAlerts: MOCK_DASHBOARD.urgentAlerts.filter(
        (a) => !a.id.startsWith('alert_bill-') || unpaid.some((b) => `alert_${b.id}` === a.id)
      ),
    };
  }

  // ---- assistant ---------------------------------------------------------
  async getChatThreads(): Promise<ChatThread[]> {
    return [...this.threads];
  }

  async getChatMessages(threadId = 'th_daily_brief'): Promise<ChatMessage[]> {
    return [...(this.messages[threadId] ?? [])];
  }

  async getSuggestedPrompts(): Promise<SuggestedPrompt[]> {
    return [...MOCK_SUGGESTED_PROMPTS];
  }

  async createThread(title = 'New conversation'): Promise<ChatThread> {
    const thread: ChatThread = { id: uid('th'), title, lastMessageSnippet: 'No messages yet.', updatedAt: nowIso() };
    this.threads.unshift(thread);
    this.messages[thread.id] = [];
    return { ...thread };
  }

  protected touchThread(threadId: string, snippet: string) {
    this.threads = this.threads.map((t) =>
      t.id === threadId
        ? { ...t, lastMessageSnippet: snippet.slice(0, 80), updatedAt: nowIso(), title: t.title === 'New conversation' ? snippet.slice(0, 40) : t.title }
        : t
    );
  }

  async transcribeAudio(): Promise<string> {
    // Same fixed sentence as the backend STT stub.
    return "Please tell me about today's meetings and the electricity bill.";
  }

  /** A tiny keyword agent that mirrors backend/agents for demo purposes. */
  async sendMessage(threadId: string, content: string): Promise<ChatMessage> {
    const started = performance.now();
    const thread = (this.messages[threadId] ??= []);
    thread.push({ id: uid('msg'), role: 'user', content, createdAt: nowIso() });

    const text = content.toLowerCase();
    const intents: string[] = [];
    const parts: string[] = [];
    const approvalIds: string[] = [];

    if (hasWord(text, ['mail', 'mails', 'email', 'emails', 'inbox', 'मेल'])) {
      intents.push('email');
      const important = this.emails.filter((e) => e.priority === 'high');
      parts.push(`${important.length} important mails: ` + important.map((e) => `${e.subject} - ${e.snippet}`).join('; '));
    }
    if (hasWord(text, ['meeting', 'meetings', 'calendar', 'appointment', 'schedule', 'मीटिंग'])) {
      intents.push('calendar');
      const todayOnly = hasWord(text, ['today', "today's", 'aaj', 'आज']);
      const events = this.calendarEvents
        .filter((e) => !todayOnly || e.startTime.startsWith(DEMO_TODAY))
        .sort((a, b) => a.startTime.localeCompare(b.startTime));
      parts.push(
        (todayOnly ? `Calendar for today (${formatDay(DEMO_TODAY)}): ` : 'Calendar: ') +
          (events.map((e) => `${formatDay(e.startTime.slice(0, 10))} at ${e.startTime.slice(11, 16)}: ${e.title}`).join('; ') ||
            'nothing is planned') + '.'
      );
    }
    const payRequest =
      hasWord(text, ['pay', 'payment', 'bhugtan', 'भुगतान']) &&
      !hasWord(text, ["don't", 'dont', 'do not', 'never', 'mat', 'मत', 'नहीं']) &&
      !/^(when|how much|what|which|should|kab|kitna)\b/.test(text);
    if (payRequest || hasWord(text, ['bill', 'bills', 'due', 'electricity', 'bijli', 'बिल', 'बिजली'])) {
      intents.push('finance');
      const unpaid = this.bills.filter((b) => b.status !== 'paid');
      if (payRequest) {
        const matched = this.matchBills(text);
        const target = matched.length === 1 ? matched[0] : !matched.length && unpaid.length === 1 ? unpaid[0] : null;
        if (!target) {
          parts.push(
            unpaid.length
              ? 'Which bill should I pay? Unpaid bills: ' + unpaid.map((b) => `${b.merchant} (${rupees(b.amount)})`).join(', ') + '.'
              : 'All bills are already paid. There is nothing to pay.'
          );
        } else if (target.status === 'paid') {
          parts.push(`The ${target.merchant} is already paid. Nothing to do.`);
        } else {
          const approval = await this.requestBillPayment(target.id);
          approvalIds.push(approval.id);
          parts.push(`I have prepared the payment of the ${target.merchant}: ${rupees(target.amount)}, due ${formatDay(target.dueDate)}.`);
        }
      } else if (unpaid.length) {
        parts.push(
          'Due bills: ' +
            unpaid.map((b) => `${b.merchant} ${rupees(b.amount)}, due ${formatDay(b.dueDate)}`).join('; ') +
            `. Total due: ${rupees(unpaid.reduce((s, b) => s + b.amount, 0))}.`
        );
      } else {
        parts.push('All bills are paid. Nothing is due.');
      }
    }
    if (hasWord(text, ['refund', 'refunds', 'रिफंड'])) {
      intents.push('refund');
      const r = this.refunds[0];
      parts.push(`Refund of ${rupees(r.claimAmount)} for ${r.trackingId.toLowerCase()} from the ${r.merchant.toLowerCase()} has been pending for ${daysBetween(r.dateInitiated, DEMO_TODAY)} days.`);
    }
    if (hasWord(text, ['licence', 'license', 'form', 'renewal', 'aadhaar', 'लाइसेंस'])) {
      intents.push('task');
      parts.push('Shop licence renewal: present: Aadhaar. Missing: Address proof. Next step: Submit address proof, then the renewal form can be filed.');
    }
    if (approvalIds.length) {
      parts.push(`This needs your approval before I do it. Approval id: ${approvalIds.join(', ')}. Approve to continue, or reject to cancel. Nothing has been done yet.`);
    }
    if (!parts.length) {
      parts.push(
        'Sorry, this is outside what I can do, so I am leaving it to you. I can help with mail, meetings, bills, refunds, and the shop licence renewal form.'
      );
    }

    const reply: ChatMessage = {
      id: uid('msg'),
      role: 'assistant',
      content: parts.join('\n\n'),
      createdAt: nowIso(),
      toolsExecuted: [
        {
          toolName: `router → ${intents.join(', ') || 'none'}`,
          status: 'completed',
          input: { message: content },
          output: { intents, needs_approval: approvalIds.length > 0, approval_ids: approvalIds },
          durationMs: Math.max(1, Math.round(performance.now() - started)),
        },
      ],
    };
    thread.push(reply);
    this.touchThread(threadId, content);
    this.log('Message received', `Message received: ${content.slice(0, 80)}`, 'assistant', 'Executive Command');
    return reply;
  }

  // ---- email ---------------------------------------------------------------
  async getEmails(category?: EmailCategory): Promise<EmailItem[]> {
    if (!category || category === 'all') return [...this.emails];
    return this.emails.filter((e) => e.category === category);
  }

  async requestEmailReply(emailId: string, replyText: string): Promise<ApprovalItem> {
    const email = this.emails.find((e) => e.id === emailId);
    if (!email) throw new Error('Email not found');
    if (!replyText.trim()) throw new Error('Reply text is empty');
    const approval = this.createApproval(
      {
        title: `Send reply to ${email.senderName}`,
        category: 'email',
        urgency: 'medium',
        aiReasoning: `Re: ${email.subject} — "${replyText}"`,
        details: { recipient: email.senderName, impactSummary: 'Nothing is sent until you approve.' },
      },
      () => {
        this.emails = this.emails.map((e) =>
          e.id === emailId ? { ...e, replyStatus: 'sent', suggestedReply: replyText, isRead: true } : e
        );
      }
    );
    this.emails = this.emails.map((e) =>
      e.id === emailId ? { ...e, replyStatus: 'pending_approval', suggestedReply: replyText } : e
    );
    return approval;
  }

  async markEmailRead(emailId: string): Promise<EmailItem> {
    const index = this.emails.findIndex((e) => e.id === emailId);
    if (index === -1) throw new Error('Email not found');
    this.emails[index] = { ...this.emails[index], isRead: true };
    return { ...this.emails[index] };
  }

  // ---- calendar --------------------------------------------------------------
  async getCalendarEvents(): Promise<CalendarEvent[]> {
    return [...this.calendarEvents];
  }

  async requestCalendarEvent(input: NewEventInput): Promise<ApprovalItem> {
    const start = new Date(`${input.date}T${input.time}:00+05:30`);
    if (Number.isNaN(start.getTime())) throw new Error('Invalid date or time');
    const end = new Date(start.getTime() + input.durationMinutes * 60_000);
    const clash = this.calendarEvents.find(
      (e) => Date.parse(e.startTime) < end.getTime() && Date.parse(e.endTime) > start.getTime()
    );
    return this.createApproval(
      {
        title: `Book '${input.title}'`,
        category: 'calendar',
        urgency: clash ? 'high' : 'medium',
        aiReasoning: `${input.title} on ${formatDay(input.date)} at ${input.time} (${input.durationMinutes} min).` +
          (clash ? ` Warning: clashes with '${clash.title}'.` : ''),
        details: { scheduledTime: `${formatDay(input.date)} ${input.time}`, impactSummary: 'Nothing is booked until you approve.' },
      },
      () => {
        this.calendarEvents.push({
          id: uid('cal'),
          title: input.title,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          timeFormatted: `${input.time} (${input.durationMinutes} min)`,
          location: '',
          attendees: [],
          category: 'meeting',
          conflict: Boolean(clash),
          conflictDetails: clash ? `Overlaps '${clash.title}'` : undefined,
          prepNotes: input.notes,
        });
      }
    );
  }

  // ---- bills & refunds ---------------------------------------------------------
  async getBills(): Promise<BillItem[]> {
    return [...this.bills];
  }

  async getRefunds(): Promise<RefundItem[]> {
    return [...this.refunds];
  }

  async requestBillPayment(billId: string): Promise<ApprovalItem> {
    const bill = this.bills.find((b) => b.id === billId);
    if (!bill) throw new Error('Bill not found');
    if (bill.status === 'paid') throw new Error(`${bill.merchant} is already paid`);
    // Re-use the seeded APR-1 for the electricity bill if it is still pending.
    const seeded = this.approvals.find((a) => a.status === 'pending' && a.details.vendor === bill.merchant);
    if (seeded) return { ...seeded };
    return this.createApproval(
      {
        title: `Pay ${bill.merchant.toLowerCase()}`,
        category: 'financial',
        urgency: 'high',
        aiReasoning: `${bill.merchant}, ${rupees(bill.amount)}, due ${formatDay(bill.dueDate)}. Simulated payment only.`,
        details: {
          vendor: bill.merchant,
          amount: bill.amount,
          scheduledTime: `Due ${formatDay(bill.dueDate)}`,
          impactSummary: 'Nothing is paid until you approve. Approving marks the bill as paid (simulated).',
        },
      },
      () => this.markBillPaid(billId),
      bill.merchant
    );
  }

  async draftRefundFollowUp(refundId: string): Promise<string> {
    const refund = this.refunds.find((r) => r.id === refundId);
    if (!refund) throw new Error('Refund not found');
    const days = daysBetween(refund.dateInitiated, DEMO_TODAY);
    return `Hello, my refund for ${refund.trackingId.toLowerCase()} (${rupees(refund.claimAmount)}) has been pending for ${days} days. Please share the status.`;
  }

  // ---- approvals -----------------------------------------------------------------
  async getApprovals(statusFilter?: ApprovalFilter): Promise<ApprovalItem[]> {
    const items = this.approvals.map((a) => ({ ...a }));
    if (!statusFilter || statusFilter === 'all') return items;
    return items.filter((a) => a.status === statusFilter);
  }

  async decideApproval(approvalId: string, decision: 'approved' | 'rejected', comment?: string): Promise<ApprovalItem> {
    const index = this.approvals.findIndex((a) => a.id === approvalId);
    if (index === -1) throw new Error('Approval not found');
    const current = this.approvals[index];
    if (current.status !== 'pending') throw new Error(`Approval is already ${current.status}`);
    if (decision === 'approved') this.approvalActions[approvalId]?.();
    const updated: ApprovalItem = { ...current, status: decision };
    this.approvals[index] = updated;
    this.log(
      decision === 'approved' ? 'Approval approved' : 'Approval rejected',
      `${approvalId}: ${updated.title}${comment ? ` — note: "${comment}"` : ''}` +
        (decision === 'approved' ? ' (executed, simulated)' : ' (nothing executed)'),
      updated.category === 'contract' ? 'system' : updated.category,
      'User Approved'
    );
    return { ...updated };
  }

  // ---- activity / settings -------------------------------------------------------
  async getActivityLogs(): Promise<ActivityLogItem[]> {
    return [...this.activityLogs];
  }

  async getConnectedAccounts(): Promise<ConnectedAccount[]> {
    return [...this.accounts];
  }

  async toggleAccountConnection(accountId: string): Promise<ConnectedAccount> {
    const index = this.accounts.findIndex((a) => a.id === accountId);
    if (index === -1) throw new Error('Account not found');
    const current = this.accounts[index];
    const updated: ConnectedAccount = {
      ...current,
      connected: !current.connected,
      lastSyncedAt: !current.connected ? nowIso() : undefined,
    };
    this.accounts[index] = updated;
    return updated;
  }

  async getPermissions(): Promise<AutonomousPermissions> {
    return { ...this.permissions };
  }

  async updatePermissions(perms: Partial<AutonomousPermissions>): Promise<AutonomousPermissions> {
    this.permissions = { ...this.permissions, ...perms };
    return { ...this.permissions };
  }
}

// -------------------------------------------------------------
// Backend implementation: FastAPI in main.py
// -------------------------------------------------------------
interface BackendBill { id: string; name: string; amount: number; currency: string; due_date: string; status: string }
interface BackendRefund { id: string; order_id: string; amount: number; currency: string; status: string; days_pending: number; seller: string; initiated_on?: string }
interface BackendEvent { id: string; title: string; date: string; time: string; duration_minutes?: number; location?: string; note?: string }
interface BackendMail { id: string; from: string; subject: string; summary: string; important: boolean; replied?: boolean; reply_text?: string }
interface BackendApproval {
  approval_id: string; kind: string; target_id: string; action: string; amount: number | null;
  currency: string; detail: string; status: string; created_at: string; result: string | null;
}
interface BackendAudit { id: number; time: string; event: string; actor: string; detail: string }
interface BackendSummary {
  today: string; meetings_today: number; important_mails: number; bills_due: number; total_due: number;
  bills: BackendBill[]; refunds_pending: number; refunds: BackendRefund[]; pending_approvals: number;
  events: BackendEvent[]; events_today: BackendEvent[]; clashes: [string, string][];
  government_form: { service: string; documents_missing: string[]; next_step: string };
}
interface BackendChat { reply: string; needs_approval: boolean; approval_id: string | null; approval_ids: string[]; intents: string[]; rewritten_by_llm: boolean }

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const IST_OFFSET = '+05:30';

function mapBill(b: BackendBill, today: string): BillItem {
  const overdue = b.status !== 'paid' && b.due_date < today;
  return {
    id: b.id,
    merchant: b.name,
    serviceCategory: /supplier/i.test(b.name) ? 'Stock purchase' : 'Utility',
    amount: b.amount,
    currency: 'INR',
    dueDate: b.due_date,
    status: b.status === 'paid' ? 'paid' : overdue ? 'overdue' : 'scheduled',
    hasAnomaly: false,
    autoPayEnabled: false,
  };
}

function mapRefund(r: BackendRefund): RefundItem {
  return {
    id: r.id,
    merchant: capitalise(r.seller),
    trackingId: `Order ${r.order_id}`,
    claimAmount: r.amount,
    currency: 'INR',
    dateInitiated: r.initiated_on ?? '',
    status: r.status === 'refunded' ? 'refunded' : 'under_review',
    negotiationStep: `Pending for ${r.days_pending} days.`,
  };
}

function mapEvent(e: BackendEvent, clashIds: Set<string>): CalendarEvent {
  const start = `${e.date}T${e.time}:00${IST_OFFSET}`;
  const minutes = e.duration_minutes ?? 30;
  const end = new Date(Date.parse(start) + minutes * 60_000).toISOString();
  return {
    id: e.id,
    title: e.title,
    startTime: start,
    endTime: end,
    timeFormatted: `${e.time} (${minutes} min)`,
    location: e.location ?? '',
    attendees: [],
    category: /meeting|call/i.test(e.title) ? 'meeting' : 'personal',
    conflict: clashIds.has(e.id),
    conflictDetails: clashIds.has(e.id) ? 'Overlaps another event' : undefined,
    prepNotes: e.note,
  };
}

function mapMail(m: BackendMail, pendingMailIds: Set<string>, today: string): EmailItem {
  const money = /rs\s?\d|bill|invoice|refund/i.test(`${m.subject} ${m.summary}`);
  return {
    id: m.id,
    senderName: capitalise(m.from),
    senderEmail: m.from,
    subject: m.subject,
    snippet: m.summary,
    receivedAt: `${today}T09:00:00${IST_OFFSET}`,
    category: money ? 'financial' : m.from === 'local office' ? 'urgent' : 'team',
    priority: m.important ? 'high' : 'low',
    aiSummary: m.summary,
    suggestedReply: m.reply_text,
    replyStatus: m.replied ? 'sent' : pendingMailIds.has(m.id) ? 'pending_approval' : 'none',
    isRead: Boolean(m.replied),
  };
}

const KIND_TO_CATEGORY: Record<string, ApprovalItem['category']> = {
  pay_bill: 'financial',
  send_mail: 'email',
  book_event: 'calendar',
};

function mapApproval(a: BackendApproval): ApprovalItem {
  const failed = a.status === 'failed';
  return {
    id: a.approval_id,
    title: capitalise(a.action),
    category: KIND_TO_CATEGORY[a.kind] ?? 'contract',
    urgency: a.kind === 'pay_bill' ? 'high' : 'medium',
    status: failed ? 'rejected' : (a.status as ApprovalItem['status']),
    aiReasoning: a.detail,
    details: {
      vendor: a.kind === 'pay_bill' ? capitalise(a.action.replace(/^pay /, '')) : undefined,
      amount: a.amount ?? undefined,
      impactSummary:
        a.result ??
        (a.kind === 'pay_bill'
          ? 'Nothing is paid until you approve. Approving marks the bill as paid (simulated).'
          : 'Nothing happens until you approve.'),
    },
    createdAt: a.created_at,
  };
}

const EVENT_CATEGORY: Record<string, ActivityLogItem['category']> = {
  approval_created: 'financial',
  approval_approved: 'financial',
  approval_rejected: 'financial',
  approval_failed: 'financial',
  voice_transcribe: 'assistant',
  chat_received: 'assistant',
  chat_answered: 'assistant',
  router_decision: 'assistant',
  data_read: 'email',
};

function mapAudit(entry: BackendAudit): ActivityLogItem {
  return {
    id: `audit_${entry.id}`,
    title: capitalise(entry.event.replace(/_/g, ' ')),
    description: entry.detail,
    category: EVENT_CATEGORY[entry.event] ?? 'system',
    actor: entry.actor === 'user' ? (entry.event.startsWith('approval') ? 'User Approved' : 'Executive Command') : 'Autonomous Agent',
    toolUsed: entry.event,
    status: entry.event === 'approval_failed' ? 'failed' : 'completed',
    timestamp: entry.time,
    durationFormatted: '—',
  };
}

function salutationFor(date = new Date()): string {
  const hour = date.getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

class BackendApiService implements IApiService {
  // Features the backend does not have yet are served by the mock.
  private fallback = new MockApiService();
  private messages: Record<string, ChatMessage[]> = {};
  private readonly userId = 'web-user';
  private today = DEMO_TODAY;

  private readonly baseUrl: string;
  private readonly token?: string;

  constructor(baseUrl: string, token?: string) {
    this.baseUrl = baseUrl;
    this.token = token;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const headers: Record<string, string> = { ...(init?.headers as Record<string, string>) };
    if (init?.body && !(init.body instanceof FormData)) headers['Content-Type'] = 'application/json';
    // NOTE: a token in a browser bundle is visible to anyone who loads the
    // page. It is fine for a demo; use a real login for production.
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const response = await fetch(`${this.baseUrl}${path}`, { ...init, headers });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const detail = body?.detail;
      const message = typeof detail === 'string' ? detail : detail?.message ?? `HTTP ${response.status}`;
      throw new ApiError(message, response.status);
    }
    return response.json() as Promise<T>;
  }

  async getStatus(): Promise<BackendStatus> {
    try {
      const health = await this.request<{ status: string; mode: string; version: string }>('/health');
      return { mode: 'backend', reachable: health.status === 'ok', llm: health.mode === 'gemini' ? 'gemini' : 'sample-data', version: health.version };
    } catch {
      return { mode: 'backend', reachable: false, llm: 'none' };
    }
  }

  // ---- not in the backend yet → mock ----------------------------------------
  getUserProfile() { return this.fallback.getUserProfile(); }
  updateUserProfile(p: Partial<UserProfile>) { return this.fallback.updateUserProfile(p); }
  getSuggestedPrompts() { return this.fallback.getSuggestedPrompts(); }
  getConnectedAccounts() { return this.fallback.getConnectedAccounts(); }
  toggleAccountConnection(id: string) { return this.fallback.toggleAccountConnection(id); }
  getPermissions() { return this.fallback.getPermissions(); }
  updatePermissions(p: Partial<AutonomousPermissions>) { return this.fallback.updatePermissions(p); }

  async markEmailRead(emailId: string): Promise<EmailItem> {
    const email = (await this.getEmails()).find((e) => e.id === emailId);
    if (!email) throw new ApiError('Email not found', 404);
    return { ...email, isRead: true };
  }

  // ---- dashboard -----------------------------------------------------------------
  async getDashboardSummary(): Promise<DashboardSummary> {
    const s = await this.request<BackendSummary>('/dashboard/summary');
    this.today = s.today;
    const alerts: UrgentAlert[] = [];
    for (const [a, b] of s.clashes) {
      alerts.push({ id: `clash_${a}_${b}`, level: 'critical', title: 'Calendar clash', description: `${a} overlaps ${b}.`, actionLabel: 'Open calendar', actionUrl: '/calendar', timestamp: `${s.today}T08:00:00${IST_OFFSET}` });
    }
    for (const bill of s.bills) {
      const days = daysBetween(s.today, bill.due_date);
      if (days <= 3) {
        alerts.push({ id: `alert_${bill.id}`, level: days < 0 ? 'critical' : 'warning', title: `${bill.name} ${rupees(bill.amount)} due ${formatDay(bill.due_date)}`, description: 'Ask the assistant to prepare the payment. Nothing is paid without your approval.', actionLabel: 'Open bills', actionUrl: '/bills', timestamp: `${s.today}T08:00:00${IST_OFFSET}` });
      }
    }
    for (const r of s.refunds) {
      if (r.days_pending >= 5) {
        alerts.push({ id: `alert_${r.id}`, level: 'info', title: `Refund ${rupees(r.amount)} pending for ${r.days_pending} days`, description: `Order ${r.order_id} from the ${r.seller}. A follow-up draft is ready.`, actionLabel: 'View refund', actionUrl: '/bills', timestamp: `${s.today}T08:00:00${IST_OFFSET}` });
      }
    }
    if (s.government_form.documents_missing.length) {
      alerts.push({ id: 'alert_form', level: 'info', title: `${s.government_form.service}: ${s.government_form.documents_missing.join(', ')} missing`, description: s.government_form.next_step, actionLabel: 'Ask assistant', actionUrl: '/assistant', timestamp: `${s.today}T08:00:00${IST_OFFSET}` });
    }
    const todayList = s.events_today.map((e) => `${e.title} at ${e.time}`).join(', ');
    return {
      greeting: {
        salutation: salutationFor(),
        name: 'Shop Owner',
        title: 'Personal Chief of Staff',
        dateFormatted: formatDay(s.today),
        briefSummary:
          `Today: ${s.meetings_today} meeting${s.meetings_today === 1 ? '' : 's'}${todayList ? ` (${todayList})` : ''}. ` +
          `${s.bills_due} bills due, total ${rupees(s.total_due)}. ${s.refunds_pending} refund pending. ` +
          `${s.pending_approvals} action${s.pending_approvals === 1 ? '' : 's'} waiting for your approval.`,
      },
      metrics: {
        emailsTriaged: s.important_mails,
        meetingsOptimized: s.meetings_today,
        refundsClaimed: s.refunds.reduce((sum, r) => sum + r.amount, 0),
        pendingApprovalsCount: s.pending_approvals,
        aiTimeSavedHours: 0,
      },
      urgentAlerts: alerts,
    };
  }

  // ---- assistant ---------------------------------------------------------------------
  private threads: ChatThread[] = [
    { id: 'th_daily_brief', title: 'Assistant', lastMessageSnippet: 'Connected to the backend.', updatedAt: nowIso() },
  ];

  async getChatThreads(): Promise<ChatThread[]> {
    return [...this.threads];
  }

  async createThread(title = 'New conversation'): Promise<ChatThread> {
    const thread: ChatThread = { id: uid('th'), title, lastMessageSnippet: 'No messages yet.', updatedAt: nowIso() };
    this.threads.unshift(thread);
    this.messages[thread.id] = [];
    return { ...thread };
  }

  async getChatMessages(threadId = 'th_daily_brief'): Promise<ChatMessage[]> {
    const thread = (this.messages[threadId] ??= [
      { id: uid('msg'), role: 'system', content: 'Connected to the Personal Staff backend.', createdAt: nowIso() },
    ]);
    return [...thread];
  }

  async sendMessage(threadId: string, content: string, language: 'en' | 'hi' = 'en'): Promise<ChatMessage> {
    const thread = (this.messages[threadId] ??= []);
    thread.push({ id: uid('msg'), role: 'user', content, createdAt: nowIso() });
    const started = performance.now();
    const res = await this.request<BackendChat>('/chat', {
      method: 'POST',
      // One backend memory thread per conversation (user_id must match ^[A-Za-z0-9_-]{1,64}$).
      body: JSON.stringify({
        message: content,
        user_id: `${this.userId}-${threadId}`.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64),
        language,
      }),
    });
    const reply: ChatMessage = {
      id: uid('msg'),
      role: 'assistant',
      content: res.reply,
      createdAt: nowIso(),
      toolsExecuted: [
        {
          toolName: `router → ${res.intents.join(', ') || 'none'}`,
          status: 'completed',
          input: { message: content, language },
          output: { intents: res.intents, needs_approval: res.needs_approval, approval_ids: res.approval_ids, rewritten_by_llm: res.rewritten_by_llm },
          durationMs: Math.round(performance.now() - started),
        },
      ],
    };
    thread.push(reply);
    this.threads = this.threads.map((t) =>
      t.id === threadId
        ? { ...t, lastMessageSnippet: content.slice(0, 80), updatedAt: nowIso(), title: t.title === 'New conversation' ? content.slice(0, 40) : t.title }
        : t
    );
    return reply;
  }

  async transcribeAudio(audio: Blob): Promise<string> {
    const form = new FormData();
    form.append('file', audio, 'voice.webm');
    const res = await this.request<{ text: string }>('/voice/transcribe', { method: 'POST', body: form });
    return res.text;
  }

  // ---- data ---------------------------------------------------------------------------
  async getEmails(category?: EmailCategory): Promise<EmailItem[]> {
    const [{ items }, pending] = await Promise.all([
      this.request<{ items: BackendMail[] }>('/mails'),
      this.request<{ items: BackendApproval[] }>('/approvals?status=pending'),
    ]);
    const pendingMailIds = new Set(pending.items.filter((a) => a.kind === 'send_mail').map((a) => a.target_id));
    const mails = items.map((m) => mapMail(m, pendingMailIds, this.today));
    return !category || category === 'all' ? mails : mails.filter((m) => m.category === category);
  }

  async requestEmailReply(emailId: string, replyText: string): Promise<ApprovalItem> {
    const a = await this.request<BackendApproval>(`/mails/${encodeURIComponent(emailId)}/reply`, {
      method: 'POST',
      body: JSON.stringify({ text: replyText, user_id: this.userId }),
    });
    return mapApproval(a);
  }

  async getCalendarEvents(): Promise<CalendarEvent[]> {
    const [{ items }, summary] = await Promise.all([
      this.request<{ items: BackendEvent[] }>('/events'),
      this.request<BackendSummary>('/dashboard/summary'),
    ]);
    const clashIds = new Set(summary.clashes.flat());
    return items.map((e) => mapEvent(e, clashIds));
  }

  async requestCalendarEvent(event: NewEventInput): Promise<ApprovalItem> {
    const a = await this.request<BackendApproval>('/events', {
      method: 'POST',
      body: JSON.stringify({
        title: event.title,
        date: event.date,
        time: event.time,
        duration_minutes: event.durationMinutes,
        note: event.notes ?? '',
        user_id: this.userId,
      }),
    });
    return mapApproval(a);
  }

  async getBills(): Promise<BillItem[]> {
    const { items } = await this.request<{ items: BackendBill[] }>('/bills');
    return items.map((b) => mapBill(b, this.today));
  }

  async getRefunds(): Promise<RefundItem[]> {
    const { items } = await this.request<{ items: BackendRefund[] }>('/refunds');
    return items.map(mapRefund);
  }

  async requestBillPayment(billId: string): Promise<ApprovalItem> {
    const a = await this.request<BackendApproval>(`/bills/${encodeURIComponent(billId)}/pay`, {
      method: 'POST',
      body: JSON.stringify({ user_id: this.userId }),
    });
    return mapApproval(a);
  }

  async draftRefundFollowUp(refundId: string): Promise<string> {
    const res = await this.request<{ draft: string }>(`/refunds/${encodeURIComponent(refundId)}/draft`, { method: 'POST' });
    return res.draft;
  }

  async getApprovals(statusFilter?: ApprovalFilter): Promise<ApprovalItem[]> {
    const q = statusFilter && statusFilter !== 'all' ? `?status=${statusFilter}` : '';
    const { items } = await this.request<{ items: BackendApproval[] }>(`/approvals${q}`);
    return items.map(mapApproval);
  }

  async decideApproval(approvalId: string, decision: 'approved' | 'rejected'): Promise<ApprovalItem> {
    const verb = decision === 'approved' ? 'approve' : 'reject';
    const a = await this.request<BackendApproval>(`/approvals/${encodeURIComponent(approvalId)}/${verb}`, { method: 'POST' });
    if (a.status === 'failed') throw new ApiError(a.result ?? 'Action failed', 500);
    return mapApproval(a);
  }

  async getActivityLogs(): Promise<ActivityLogItem[]> {
    const { entries } = await this.request<{ entries: BackendAudit[] }>('/audit-log?newest_first=true&limit=200');
    return entries.map(mapAudit);
  }
}

// -------------------------------------------------------------
// Factory: VITE_USE_BACKEND=true switches to the real backend.
// -------------------------------------------------------------
export const USE_REAL_BACKEND = import.meta.env.VITE_USE_BACKEND === 'true';
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const apiService: IApiService = USE_REAL_BACKEND
  ? new BackendApiService(API_BASE_URL, import.meta.env.VITE_API_TOKEN || undefined)
  : new MockApiService();
