/**
 * Payloads no formato dos EXEMPLOS OFICIAIS da documentação da Meta
 * (webhooks/reference/messages/text e /status, lidos em 2026-12-03).
 * Os IDs e o timestamp são parametrizados para os testes.
 */
const BSUID = 'US.13491208655302741918';

// `value` é mutável nos testes (ex.: remover campos); tipo solto de propósito.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ChangeValue = Record<string, any>;
export interface DocPayload {
  object: string;
  entry: { id: string; changes: { value: ChangeValue; field: string }[] }[];
}

const wrap = (pnid: string, value: ChangeValue): DocPayload => ({
  object: 'whatsapp_business_account',
  entry: [
    {
      id: '102290129340398',
      changes: [
        {
          value: {
            messaging_product: 'whatsapp',
            metadata: { display_phone_number: '15550783881', phone_number_id: pnid },
            ...value,
          },
          field: 'messages',
        },
      ],
    },
  ],
});

const nowSeconds = () => String(Math.floor(Date.now() / 1000));

/** "Mensagem de texto" — usuário com telefone e BSUID. */
export const textWithPhone = (
  pnid: string,
  wamid: string,
  body = 'Does it come in another color?',
) =>
  wrap(pnid, {
    contacts: [{ profile: { name: 'Sheena Nelson' }, wa_id: '16505551234', user_id: BSUID }],
    messages: [
      {
        from: '16505551234',
        from_user_id: BSUID,
        id: wamid,
        timestamp: nowSeconds(),
        type: 'text',
        text: { body },
      },
    ],
  });

/** "Mensagem de texto de um usuário com um nome de usuário" — `from` e `wa_id` OMITIDOS. */
export const textWithUsernameOnly = (pnid: string, wamid: string, bsuid = BSUID, body = 'Olá!') =>
  wrap(pnid, {
    contacts: [
      { profile: { name: 'Sheena Nelson', username: 'realsheenanelson' }, user_id: bsuid },
    ],
    messages: [
      { from_user_id: bsuid, id: wamid, timestamp: nowSeconds(), type: 'text', text: { body } },
    ],
  });

/** Texto encaminhado e vindo de anúncio (Click to WhatsApp): campos extras devem ser tolerados. */
export const textWithContextAndReferral = (pnid: string, wamid: string) =>
  wrap(pnid, {
    contacts: [{ profile: { name: 'Sheena Nelson' }, wa_id: '16505551234', user_id: BSUID }],
    messages: [
      {
        context: { forwarded: true },
        referral: {
          source_url: 'https://fb.me/3cr4Wqqkv',
          source_id: '120226305854810726',
          source_type: 'ad',
          body: 'Summer Succulents are here!',
          headline: 'Chat with us',
          media_type: 'image',
          ctwa_clid: 'Aff-n8ZTODiE79d22',
          welcome_message: { text: 'Hi there! Let us know how we can help!' },
        },
        from: '16505551234',
        from_user_id: BSUID,
        id: wamid,
        timestamp: nowSeconds(),
        type: 'text',
        text: { body: 'Oi, vim pelo anúncio' },
      },
    ],
  });

/** Status "sent" com `conversation` e `pricing` (exemplo de mensagem de marketing). */
export const statusSentWithPricing = (pnid: string, wamid: string) =>
  wrap(pnid, {
    contacts: [{ profile: { name: 'Pablo M.' }, wa_id: '16505551234', user_id: BSUID }],
    statuses: [
      {
        id: wamid,
        status: 'sent',
        timestamp: '1750030073',
        recipient_id: '16505551234',
        recipient_user_id: BSUID,
        conversation: {
          id: '72b14d6bd5407799e66f64d1b338e567',
          expiration_timestamp: '1750116480',
          origin: { type: 'marketing' },
        },
        pricing: { billable: true, pricing_model: 'PMP', type: 'regular', category: 'marketing' },
      },
    ],
  });

/** Status "delivered" para BSUID sem telefone: `wa_id` e `recipient_id` omitidos. */
export const statusDeliveredBsuidOnly = (pnid: string, wamid: string) =>
  wrap(pnid, {
    contacts: [{ profile: { name: 'Pablo M.', username: 'pablomorales' }, user_id: BSUID }],
    statuses: [
      { id: wamid, status: 'delivered', timestamp: '1750030073', recipient_user_id: BSUID },
    ],
  });

/** Status "failed" (exemplo oficial: código 131049). */
export const statusFailed = (pnid: string, wamid: string) =>
  wrap(pnid, {
    statuses: [
      {
        id: wamid,
        status: 'failed',
        timestamp: '1751142888',
        recipient_id: '16505551234',
        errors: [
          {
            code: 131049,
            title: 'This message was not delivered to maintain healthy ecosystem engagement.',
            message: 'This message was not delivered to maintain healthy ecosystem engagement.',
            error_data: {
              details:
                'In order to maintain a healthy ecosystem engagement, the message failed to be delivered.',
            },
            href: '/documentation/business-messaging/whatsapp/support/error-codes',
          },
        ],
      },
    ],
  });

export const statusPlayed = (pnid: string, wamid: string) =>
  wrap(pnid, {
    statuses: [
      { id: wamid, status: 'played', timestamp: '1750030073', recipient_id: '16505551234' },
    ],
  });

export { BSUID };
