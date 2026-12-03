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
  assignedTo: { id: string; name: string } | null;
  contact: { id: string; waId: string; name: string | null };
  lastMessage?: Message | null;
}

export interface Contact {
  id: string;
  waId: string;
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
