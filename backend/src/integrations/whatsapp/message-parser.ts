import { z } from 'zod';

/**
 * Interpretação tolerante do payload de webhook da WhatsApp Cloud API.
 * Estrutura confirmada: entry[].changes[].value.{metadata, contacts, messages, statuses}.
 * Campos de mensagem/status individuais (id, from, timestamp, type, text.body, recipient_id)
 * ainda precisam ser conferidos contra um webhook real — ver docs/05-whatsapp-integration.md.
 */

const inboundMessage = z.looseObject({
  id: z.string().min(1),
  from: z.string().min(1),
  timestamp: z.union([z.string(), z.number()]).optional(),
  type: z.string().default('unknown'),
  text: z.looseObject({ body: z.string() }).optional(),
});

const statusUpdate = z.looseObject({
  id: z.string().min(1),
  status: z.string().min(1),
  timestamp: z.union([z.string(), z.number()]).optional(),
  recipient_id: z.string().optional(),
  errors: z
    .array(
      z.looseObject({
        code: z.union([z.number(), z.string()]).optional(),
        title: z.string().optional(),
        message: z.string().optional(),
      }),
    )
    .optional(),
});

const contact = z.looseObject({
  wa_id: z.string(),
  profile: z.looseObject({ name: z.string().optional() }).optional(),
});

const metadata = z.looseObject({
  phone_number_id: z.string().min(1),
  display_phone_number: z.string().optional(),
});

const envelope = z.looseObject({
  entry: z.array(
    z.looseObject({
      changes: z.array(
        z.looseObject({
          field: z.string().optional(),
          value: z.looseObject({
            metadata,
            contacts: z.array(z.unknown()).optional(),
            messages: z.array(z.unknown()).optional(),
            statuses: z.array(z.unknown()).optional(),
          }),
        }),
      ),
    }),
  ),
});

export type InboundMessage = z.infer<typeof inboundMessage> & {
  phoneNumberId: string;
  contactName?: string;
};
export type StatusUpdate = z.infer<typeof statusUpdate> & { phoneNumberId: string };

export interface ParsedWebhook {
  messages: InboundMessage[];
  statuses: StatusUpdate[];
  /** Itens ignorados por formato inesperado (para log). */
  skipped: number;
}

export function parseWebhookPayload(payload: unknown): ParsedWebhook {
  const parsed = envelope.safeParse(payload);
  const result: ParsedWebhook = { messages: [], statuses: [], skipped: 0 };
  if (!parsed.success) return result;

  for (const entry of parsed.data.entry) {
    for (const change of entry.changes) {
      if (change.field && change.field !== 'messages') continue;
      const { metadata: meta, contacts = [], messages = [], statuses = [] } = change.value;
      const phoneNumberId = meta.phone_number_id;

      const names = new Map<string, string>();
      for (const c of contacts) {
        const ok = contact.safeParse(c);
        if (ok.success && ok.data.profile?.name) names.set(ok.data.wa_id, ok.data.profile.name);
      }

      for (const m of messages) {
        const ok = inboundMessage.safeParse(m);
        if (!ok.success) {
          result.skipped++;
          continue;
        }
        result.messages.push({ ...ok.data, phoneNumberId, contactName: names.get(ok.data.from) });
      }
      for (const s of statuses) {
        const ok = statusUpdate.safeParse(s);
        if (!ok.success) {
          result.skipped++;
          continue;
        }
        result.statuses.push({ ...ok.data, phoneNumberId });
      }
    }
  }
  return result;
}
