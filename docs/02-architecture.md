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

## Tempo real (FASE 4)
SSE em `/events` (D4). O barramento é um `EventEmitter` em memória por tenant (`shared/events.ts`): funciona com **uma única instância** do backend. Para várias instâncias, trocar por Redis pub/sub. A autenticação é verificada na abertura da conexão (cookie `af_access`, 15 min); o cliente deve reconectar.

## Paginação
Cursor opaco `(data, id)` (`shared/cursor.ts`) — estável mesmo com datas iguais.

## Frontend (FASE 4)
Rotas: `/login`, `/register`, `/dashboard`, `/inbox` (lista + chat + ações de encaminhamento, atualizado por SSE), `/automations`, `/contacts`, `/settings` (número WhatsApp e equipe). Sessão por cookies httpOnly; o cliente (`lib/api.ts`) renova a sessão automaticamente em 401 (uma única renovação para requisições simultâneas). Validado manualmente no navegador (ver `10`); sem testes automatizados de frontend ainda.
