# 02 — Arquitetura

Monorepo npm workspaces: `backend/`, `frontend/`, `docs/`.

## Backend (planejado por módulos de domínio)
`auth, tenants, users, contacts, conversations, messages, whatsapp, automations, subscriptions`.
Integrações externas ficam em `backend/src/integrations/whatsapp/` (cloud-api, webhook, signature, message-parser) e **não** contêm regra de negócio.

## Camadas
`routes -> controllers -> services -> prisma`. Validação com Zod nas bordas; erros tratados por middleware central; logs estruturados (pino).

## Decisões-chave
Ver `11-decisions-log.md`.

## Estado real
Atualizado a cada etapa em `10-development-roadmap.md`.
