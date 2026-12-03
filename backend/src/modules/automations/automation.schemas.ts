import { z } from 'zod';

const text = z.string().trim().min(1).max(1000);

export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('send_message'), text }),
  z.object({
    type: z.literal('send_options'),
    text,
    options: z.array(z.string().trim().min(1).max(60)).min(2).max(10),
  }),
  /** Encaminha para atendente humano (status WAITING_AGENT), com aviso opcional ao cliente. */
  z.object({ type: z.literal('handoff'), text: text.optional() }),
  /** Encerra o atendimento, com mensagem de despedida opcional. */
  z.object({ type: z.literal('close'), text: text.optional() }),
]);

export const actionsSchema = z.array(actionSchema).min(1).max(10);
export type Action = z.infer<typeof actionSchema>;

const base = {
  name: z.string().trim().min(2).max(100),
  isActive: z.boolean().default(true),
  trigger: z.enum(['FIRST_MESSAGE', 'KEYWORD', 'ANY_MESSAGE']),
  /** Palavras-chave separadas por vírgula (apenas para KEYWORD). */
  triggerValue: z.string().trim().max(300).optional(),
  priority: z.number().int().min(1).max(10_000).default(100),
  actions: actionsSchema,
};

function checkTrigger(
  v: { trigger: string; triggerValue?: string | undefined },
  ctx: z.RefinementCtx,
) {
  const hasKeywords = (v.triggerValue ?? '').split(',').some((k) => k.trim());
  if (v.trigger === 'KEYWORD' && !hasKeywords) {
    ctx.addIssue({
      code: 'custom',
      path: ['triggerValue'],
      message: 'Informe ao menos uma palavra-chave',
    });
  }
  if (v.trigger !== 'KEYWORD' && v.triggerValue) {
    ctx.addIssue({
      code: 'custom',
      path: ['triggerValue'],
      message: 'Só é usado no gatilho de palavra-chave',
    });
  }
}

export const createAutomationSchema = z.object(base).superRefine(checkTrigger);
// No PATCH, trigger e triggerValue sempre são reenviados juntos para validar a combinação.
export const updateAutomationSchema = z
  .object(base)
  .partial()
  .superRefine((v, ctx) => {
    if (v.trigger !== undefined)
      checkTrigger({ trigger: v.trigger, triggerValue: v.triggerValue }, ctx);
    else if (v.triggerValue !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['trigger'],
        message: 'Envie o trigger junto com triggerValue',
      });
    }
  });
