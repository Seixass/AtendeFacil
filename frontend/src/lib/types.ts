export type Role = 'OWNER' | 'ADMIN' | 'AGENT';
export type ConversationStatus = 'BOT' | 'WAITING_AGENT' | 'WITH_AGENT' | 'CLOSED';
export type MessageStatus = 'RECEIVED' | 'QUEUED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';

export interface Session {
  user: { id: string; name: string; email: string };
  tenant: { id: string; name: string; slug: string };
  role: Role;
}

export interface Message {
  id: string;
  direction: 'INBOUND' | 'OUTBOUND';
  sender: 'CONTACT' | 'AGENT' | 'AUTOMATION';
  type: string;
  body: string | null;
  status: MessageStatus;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface Conversation {
  id: string;
  status: ConversationStatus;
  lastMessageAt: string;
  lastInboundAt: string | null;
  createdAt: string;
  assignedTo: { id: string; name: string } | null;
  contact: { id: string; waId: string | null; bsuid: string | null; name: string | null };
  lastMessage?: Message | null;
}

export interface Contact {
  id: string;
  /** Telefone. Ausente quando o cliente usa nome de usuário no WhatsApp (só BSUID). */
  waId: string | null;
  bsuid: string | null;
  name: string | null;
  createdAt: string;
}

export interface PhoneNumber {
  id: string;
  metaPhoneNumberId: string;
  displayPhone: string;
  isActive: boolean;
  whatsappAccount: { id: string; name: string; wabaId: string };
}

export interface Member {
  membershipId: string;
  id: string;
  name: string;
  email: string;
  role: Role;
}

export type AutomationTrigger = 'FIRST_MESSAGE' | 'KEYWORD' | 'ANY_MESSAGE';

export type AutomationAction =
  | { type: 'send_message'; text: string }
  | { type: 'send_options'; text: string; options: string[] }
  | { type: 'handoff'; text?: string }
  | { type: 'close'; text?: string };

export interface Automation {
  id: string;
  name: string;
  isActive: boolean;
  trigger: AutomationTrigger;
  triggerValue: string | null;
  priority: number;
  actions: AutomationAction[];
}

export interface AutomationExecution {
  id: string;
  status: 'SUCCESS' | 'FAILED' | 'SKIPPED';
  error: string | null;
  createdAt: string;
  automation: { id: string; name: string };
}

export interface DashboardMetrics {
  timezone: string;
  periodDays: number;
  conversations: {
    byStatus: Record<ConversationStatus, number>;
    open: number;
    newInPeriod: number;
  };
  contacts: number;
  messages: {
    totals: { inbound: number; outbound: number };
    series: { day: string; inbound: number; outbound: number }[];
    outboundBySender: { AGENT: number; AUTOMATION: number };
    automationShare: number;
  };
  automations: { executions: { SUCCESS: number; FAILED: number; SKIPPED: number } };
}

export interface DurationStat {
  sampleSize: number;
  averageSeconds: number | null;
  medianSeconds: number | null;
}

export interface ReportData {
  timezone: string;
  range: { from: string; to: string };
  summary: {
    newConversations: number;
    closedConversations: number;
    inbound: number;
    outbound: number;
    firstResponse: DurationStat;
    firstHumanResponse: DurationStat;
    resolution: DurationStat;
  };
  series: {
    day: string;
    newConversations: number;
    closedConversations: number;
    inbound: number;
    outbound: number;
  }[];
  byHour: { hour: number; inbound: number }[];
  agents: { id: string; name: string; messages: number; conversations: number }[];
  automations: { id: string; name: string; success: number; failed: number; skipped: number }[];
}
