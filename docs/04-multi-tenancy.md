# 04 — Multi-tenancy

Princípios:
- O `tenantId` vem do contexto autenticado (token + Membership), **nunca** do corpo/URL livre do cliente.
- Toda tabela de negócio tem `tenantId` + FK + índice.
- Defesa em profundidade: filtro na aplicação + PostgreSQL Row Level Security (planejado na FASE 2).

> Ainda não implementado.
