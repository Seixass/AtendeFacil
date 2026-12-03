# 05 — Integração WhatsApp (Cloud API)

Somente API oficial (Graph API). Código em `backend/src/integrations/whatsapp/` (sem regra de negócio) e `backend/src/modules/{whatsapp,messages}/` (regras do AtendeFácil).

## Implementado
| Parte | Arquivo |
|---|---|
| Envio de texto | `integrations/whatsapp/cloud-api.ts` → `POST https://graph.facebook.com/{versão}/{phone_number_id}/messages` com `Authorization: Bearer` |
| Assinatura `X-Hub-Signature-256` | `signature.ts` (HMAC-SHA256 do corpo **bruto**, tempo constante) |
| Parser tolerante do webhook | `message-parser.ts` |
| Cadastro de conta/número da empresa | `POST /whatsapp/accounts` (token criptografado com AES-256-GCM) |
| Envio com janela de 24h | `modules/messages/messages.service.ts` |
| Processamento de entrada/status | `modules/whatsapp/inbound.service.ts` |

Versão da Graph API: `META_GRAPH_API_VERSION` (padrão `v26.0`, a mais recente da lista oficial).

## Verificação contra a documentação oficial
Páginas oficiais da Meta lidas em 2026-12-03 (abertas no Chrome do desenvolvedor):

| Página | Verificado |
|---|---|
| `webhooks/reference/messages/text` | Formato do webhook de mensagem recebida (`entry[].changes[].value`, `metadata.phone_number_id`, `messages[].from/id/timestamp/type/text.body`, `contacts[].profile.name/wa_id`); campos extras `context` e `referral` |
| `webhooks/reference/messages/status` | Status `sent`, `delivered`, `read`, `failed`, `played`; `errors[]` com `code` (inteiro), `title`, `message`, `error_data.details`, `href`; `recipient_id` pode faltar |
| `webhooks/create-webhook-endpoint` | Handshake GET (`hub.mode/challenge/verify_token`), HMAC-SHA256 em `X-Hub-Signature-256`, resposta 200, reentrega por até 7 dias (deduplicação é do servidor), lotes de até 1000 itens, TLS válido obrigatório |
| `messages/text-messages` | Corpo de envio (`messaging_product`, `recipient_type`, `to`, `type`, `text.body` ≤ 4096, `preview_url` opcional) e resposta (`contacts[]`, `messages[].id`); envio a BSUID com `recipient` no lugar de `to` |
| `messages/send-messages` | Janela de atendimento de 24h: abre com mensagem **ou ligação** do usuário e reinicia a cada novo contato; fora dela só template; só enviar a quem aceitou receber |
| `business-scoped-user-ids` | **BSUID obrigatório**: com nome de usuário, `from`/`wa_id` são omitidos e o telefone só aparece se houve interação nos últimos 30 dias |
| `docs/graph-api/changelog/versions` | Última versão da Graph API: **v26.0** (2026-07-29). O `v27.0` visto num exemplo de página **não** consta na lista oficial |

### Correção feita a partir dessa leitura
Contatos agora podem existir **só com BSUID** (`Contact.bsuid`, `waId` opcional, CHECK de ao menos um identificador). O webhook usa `from`/`from_user_id`, completa o telefone quando ele aparecer depois e responde com `recipient` quando não há telefone. Antes, essas mensagens eram descartadas.

### Ainda NÃO verificado
1. **Nenhuma chamada real** foi feita à Meta (sem credenciais): toda validação é offline, com fixtures copiadas dos exemplos oficiais.
2. A assinatura é calculada sobre o **corpo bruto** (a doc diz "carga JSON"); é o comportamento padrão, mas só uma entrega real confirma.
3. Webhooks de outros tipos de mensagem (imagem, áudio, interativa, reação, sistema) não foram lidos: são gravados com tipo e sem texto.
4. Mensagens interativas (botões de resposta, listas) **existem** como mensagens de serviço, mas não foram implementadas; as opções das automações seguem como lista numerada em texto.
5. Preços/cobrança (`pricing`) e qualidade do número: lidos de relance, não usados.

## Não implementado
Envio de templates, mídia, mensagens interativas, Embedded Signup, múltiplos números por onboarding automatizado.
