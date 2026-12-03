# 03 — Modelo de dados

PostgreSQL + Prisma 7 (`backend/prisma/schema.prisma`). Migration inicial: `20261203000000_init`.

## Entidades (implementadas)
| Entidade | Papel |
|---|---|
| Tenant | Empresa |
| User | Usuário global (e-mail único, `passwordHash`) |
| Membership | Vínculo User↔Tenant com `Role` (OWNER/ADMIN/AGENT) |
| WhatsAppAccount | WABA do tenant; token da Meta em `accessTokenCipher` (criptografado) |
| PhoneNumber | Número do tenant; `metaPhoneNumberId` é **globalmente único** (chave para achar o tenant no webhook) |
| Contact | Cliente final. `waId` (telefone) **ou** `bsuid` (ID no escopo da empresa, para quem usa nome de usuário); ao menos um é obrigatório (CHECK). Único por `(tenantId, waId)` e por `(tenantId, bsuid)` |
| Conversation | Atendimento; status BOT / WAITING_AGENT / WITH_AGENT / CLOSED; `lastInboundAt` = base da janela de 24h; `closedAt` = quando encerrou (relatórios; nulo em conversas encerradas antes do campo existir) |
| Message | Mensagem; `waMessageId` único (idempotência); `sentById` = atendente que enviou (relatórios; nulo em mensagens antigas e nas do bot) |
| Automation | Regra por tenant (gatilho + ações em JSON) |
| AutomationExecution | Registro de execução |
| WebhookEvent | Evento bruto da Meta; `idempotencyKey` único |

## Integridade entre tenants
Tabelas filhas usam **FK composta `(pai_id, tenantId)`** para o pai (que tem `@@unique([id, tenantId])`). O banco rejeita, por exemplo, uma `Message` de um tenant apontando para `Conversation` de outro. Verificado em `backend/tests/database.test.ts` contra PostgreSQL real.

## Exclusão
Excluir um Tenant remove seus dados em cascata (testado). `PhoneNumber` com conversas usa `Restrict`.

## Pendente
- Row Level Security (FASE 2).
- Tabela de refresh tokens (FASE 2).
- Índice parcial "uma conversa aberta por contato/número" (a avaliar na FASE 3/4).

## Ambiente de desenvolvimento
Sem Docker: `npm run db:dev -w backend` sobe um PostgreSQL embarcado (dados em `.pgdata/`). Os testes sobem um Postgres temporário próprio (porta 54329).
