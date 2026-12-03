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

Versão da Graph API: `META_GRAPH_API_VERSION` (padrão `v26.0`).

## Verificação contra a documentação oficial — LIMITAÇÕES
Na consulta feita nesta etapa, a leitura direta das páginas da Meta foi parcial (a página de referência de `messages` abriu; as de webhook foram bloqueadas por política de rede). Resultado:

**Confirmado:** endpoint `POST /{Version}/{Phone-Number-ID}/messages`; cabeçalho `Authorization: Bearer`; campos base `messaging_product`, `recipient_type`, `to`, `type`; resposta com `contacts[]` e `messages[].id`; estrutura de webhook `entry[].changes[].value.{metadata,contacts,messages,statuses}`; `phone_number_id` em `metadata`; assinatura `sha256=<hex>`; Graph API v26.0 existe (lançada em 2026-07-29).

**NÃO confirmado (implementado de forma defensiva — conferir com o número de teste real):**
1. Corpo `text: { body }` do envio e uso de `preview_url`.
2. Formato exato do erro da API (`error.message`, `error.code`) — lido de forma tolerante.
3. Campos exatos de mensagem recebida (`id`, `from`, `timestamp`, `type`, `text.body`) e de status (`id`, `status`, `recipient_id`, `errors[]`) — parser tolerante; itens fora do formato são descartados e logados.
4. Regra da janela de 24h: implementada como "24h após a última mensagem recebida do contato" (conhecimento geral, não lido na doc nesta etapa). Fora da janela só seria possível enviar **template aprovado — não implementado**.
5. Se existe versão da Graph API mais nova que v26.0 (há indício de uma versão de 2026-11-04 sem número lido).
6. Docs da Meta sugerem validar a assinatura sobre o payload; guias de terceiros indicam o corpo bruto. Usamos o corpo bruto; **confirmar com uma entrega real**.

**Testes:** todos offline — payloads assinados com HMAC calculado localmente e `fetch` simulado. Nenhuma chamada real à Meta foi feita (sem credenciais).

## Não implementado
Envio de templates, mídia, mensagens interativas, Embedded Signup, múltiplos números por onboarding automatizado.
