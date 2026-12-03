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

## Estado real (FASE 1)
- `backend/`: Express 5 + TS (CommonJS), env validado com Zod, pino, handler central de erros, Prisma 7 com adapter `pg`. Endpoint: `GET /health`.
- `frontend/`: Next.js 16 (App Router) + Tailwind 4; página inicial consulta `/health`.
- Docker: `docker-compose.yml` (PostgreSQL 17 + perfil `app`) e Dockerfiles — **não validados** (sem Docker no ambiente).
