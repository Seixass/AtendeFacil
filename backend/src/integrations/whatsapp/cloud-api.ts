import { z } from 'zod';
import { getEnv } from '../../config/env';

export class WhatsAppApiError extends Error {
  constructor(
    message: string,
    public readonly httpStatus: number | null,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'WhatsAppApiError';
  }
}

const successResponse = z.looseObject({
  messages: z.array(z.looseObject({ id: z.string() })).min(1),
});

// Formato de erro (webhook de status): code inteiro, title, message, error_data.details. Leitura tolerante.
const errorResponse = z.looseObject({
  error: z
    .looseObject({
      message: z.string().optional(),
      code: z.union([z.number(), z.string()]).optional(),
    })
    .optional(),
});

export interface SendTextParams {
  phoneNumberId: string;
  accessToken: string;
  /** Destinatário: telefone (`to`) ou, sem telefone, o BSUID (`recipient`). Informe um dos dois. */
  to?: string;
  recipient?: string;
  body: string;
  timeoutMs?: number;
}

/** Envia mensagem de texto livre (só permitido dentro da janela de atendimento). */
export async function sendTextMessage(params: SendTextParams): Promise<{ waMessageId: string }> {
  if (!params.to && !params.recipient) {
    throw new WhatsAppApiError('Destinatário ausente (to ou recipient)', null);
  }
  const version = getEnv().META_GRAPH_API_VERSION;
  const url = `https://graph.facebook.com/${version}/${encodeURIComponent(params.phoneNumberId)}/messages`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        // Documentação: para BSUID, troca-se `to` por `recipient` (se ambos, `to` prevalece).
        ...(params.to ? { to: params.to } : { recipient: params.recipient }),
        type: 'text',
        text: { body: params.body },
      }),
      signal: AbortSignal.timeout(params.timeoutMs ?? 10_000),
    });
  } catch (err) {
    throw new WhatsAppApiError(`Falha de rede ao chamar a Cloud API: ${(err as Error).name}`, null);
  }

  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const parsed = errorResponse.safeParse(json);
    const e = parsed.success ? parsed.data.error : undefined;
    throw new WhatsAppApiError(
      e?.message ?? `Cloud API respondeu ${res.status}`,
      res.status,
      e?.code === undefined ? undefined : String(e.code),
    );
  }
  const ok = successResponse.safeParse(json);
  if (!ok.success) throw new WhatsAppApiError('Resposta inesperada da Cloud API', res.status);
  return { waMessageId: ok.data.messages[0]!.id };
}
