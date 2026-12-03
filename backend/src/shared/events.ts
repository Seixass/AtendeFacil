import { EventEmitter } from 'node:events';

export type TenantEvent =
  | { type: 'message.created'; conversationId: string; messageId: string }
  | { type: 'message.updated'; conversationId: string; messageId: string }
  | { type: 'conversation.updated'; conversationId: string };

/**
 * Barramento em memória, por tenant. Adequado a uma única instância do backend;
 * com várias instâncias, trocar por Redis pub/sub (ver docs/02-architecture.md).
 */
const bus = new EventEmitter();
bus.setMaxListeners(0);

export const publishTenantEvent = (tenantId: string, event: TenantEvent) => {
  bus.emit(tenantId, event);
};

export function subscribeTenantEvents(tenantId: string, listener: (e: TenantEvent) => void) {
  bus.on(tenantId, listener);
  return () => bus.off(tenantId, listener);
}
