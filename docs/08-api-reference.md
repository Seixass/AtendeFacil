# 08 — Referência da API

Formato de erro: `{ "error": { "code", "message", "details?" } }`. Validação inválida → `400 VALIDATION_ERROR`.
Autenticação por cookies `httpOnly` (`af_access`, `af_refresh`) ou `Authorization: Bearer <access>`.

| Método | Rota | Descrição | Auth |
|---|---|---|---|
| GET | `/health` | Status do serviço | pública |
| POST | `/auth/register` | Cria usuário + empresa (OWNER) e inicia sessão. Body: `name, email, password(≥8), companyName` | pública |
| POST | `/auth/login` | Body: `email, password, tenantId?` | pública |
| POST | `/auth/refresh` | Rotaciona o refresh token (cookie) | cookie refresh |
| POST | `/auth/logout` | Revoga o refresh token e limpa cookies | — |
| GET | `/auth/me` | Usuário, empresa e papel atuais | sessão |
| GET | `/tenants/current` | Dados da empresa | sessão |
| PATCH | `/tenants/current` | Renomeia a empresa | OWNER, ADMIN |
| GET | `/users` | Membros da empresa | sessão |
| POST | `/users` | Cria membro. Body: `name, email, password, role(ADMIN\|AGENT)` | OWNER, ADMIN* |
| DELETE | `/users/:id` | Remove membership (`:id` = `membershipId`) | OWNER, ADMIN* |
| GET | `/whatsapp/phone-numbers` | Números da empresa (sem token) | sessão |
| POST | `/whatsapp/accounts` | Cadastra WABA + número. Body: `wabaId, name, accessToken, phoneNumberId, displayPhone` | OWNER, ADMIN |
| POST | `/conversations/:id/messages` | Envia texto na conversa. Body: `text`. 422 `WINDOW_CLOSED` fora das 24h; 502 `WHATSAPP_SEND_FAILED` | sessão |
| GET | `/conversations` | Lista (mais recentes primeiro). Query: `status`, `limit`(≤100), `cursor`. Resposta: `conversations[]` (com `contact`, `assignedTo`, `lastMessage`) e `nextCursor` | sessão |
| GET | `/conversations/:id` | Detalhe | sessão |
| GET | `/conversations/:id/messages` | Histórico em ordem cronológica. Query: `limit`(≤100), `cursor` (mensagens mais antigas) | sessão |
| POST | `/conversations/:id/assign` | Assume a conversa (`WITH_AGENT`). Body opcional `{userId}`; AGENT só para si | sessão |
| POST | `/conversations/:id/release` | Devolve ao automático (`BOT`) | sessão |
| POST | `/conversations/:id/close` | Encerra. Nova mensagem do cliente abre outra conversa | sessão |
| GET | `/contacts` | Query: `search` (nome ou telefone), `limit` | sessão |
| POST | `/contacts` | Body: `waId` (8–15 dígitos, normalizado), `name?` | sessão |
| GET/PATCH | `/contacts/:id` | Consulta / renomeia | sessão |
| GET | `/events` | Server-Sent Events da empresa: `message.created`, `message.updated`, `conversation.updated` | sessão |
| GET | `/automations` | Lista da empresa (por prioridade) | sessão |
| POST | `/automations` | Body: `name, trigger, triggerValue?, priority?, isActive?, actions[]` | OWNER, ADMIN |
| GET | `/automations/:id` | Detalhe | sessão |
| PATCH | `/automations/:id` | Atualiza (ao mudar gatilho, reenviar `trigger` e `triggerValue`) | OWNER, ADMIN |
| DELETE | `/automations/:id` | Remove | OWNER, ADMIN |
| GET | `/automations/executions` | Últimas 50 execuções | sessão |
| GET | `/reports?from=AAAA-MM-DD&to=AAAA-MM-DD` | Relatório avançado (padrão: últimos 30 dias; máx. 92): volume diário, horários de pico, tempo até a 1ª resposta (bot/humana, média e mediana), tempo até encerrar, desempenho por atendente e por automação | OWNER/ADMIN |
| GET | `/reports/export.csv?dataset=daily\|agents\|automations&from=&to=` | Mesmos dados em CSV (UTF-8 com BOM; células com `= + - @` recebem apóstrofo contra injeção de fórmula) | OWNER/ADMIN |
| GET | `/dashboard/metrics` | Métricas dos últimos 7 dias (fuso `America/Sao_Paulo`): conversas por status, mensagens por dia, % enviado por automação, execuções | sessão |
| GET | `/webhooks/whatsapp` | Verificação da Meta (`hub.*`) | token de verificação |
| POST | `/webhooks/whatsapp` | Eventos da Meta (assinatura obrigatória) | `X-Hub-Signature-256` |

\* ADMIN só gerencia AGENT. `/auth/register`, `/login` e `/refresh` têm rate limit (30 req/15 min por IP).
