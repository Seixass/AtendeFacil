# 04 — Multi-tenancy

## Implementado e testado
1. **O `tenantId` vem do contexto autenticado.** O middleware `authenticate` valida o JWT e confere o `Membership (userId, tenantId)` **no banco a cada requisição**; o papel (`role`) também é lido do banco. Remover um usuário da empresa vale imediatamente.
2. **Consultas sempre filtram por `req.auth.tenantId`.** Um `tenantId` enviado no corpo/URL é ignorado (teste `tenantId enviado pelo cliente é ignorado`).
3. **Recurso de outra empresa responde 404**, indistinguível de inexistente (teste `não é possível remover usuário de outra empresa`).
4. **Integridade no banco:** FKs compostas `(id, tenantId)` nas tabelas filhas (ver `03-database-model.md`).
5. Login com `tenantId` de empresa da qual o usuário não faz parte → 403.

Papéis: `OWNER` > `ADMIN` > `AGENT`. Só o OWNER cria/remove ADMIN; ninguém remove o OWNER nem a si mesmo.

## Row Level Security (RLS) — avaliada, NÃO implementada
Decisão D12. Para a RLS valer, a aplicação precisa conectar com um role PostgreSQL **sem** `SUPERUSER`/`BYPASSRLS` e abrir uma transação por requisição com `set_config('app.tenant_id', ..., true)`. Isso exige: role de aplicação separado do role de migração, wrapper transacional em todo acesso ao banco e testes com role restrito. É viável, mas não cabe no MVP de demonstração sem atrasar as fases de produto.

**Risco aceito no MVP:** um bug de filtro numa consulta nova pode vazar dados entre empresas; as FKs compostas só protegem escritas inconsistentes, não leituras.
**Mitigação atual:** filtro obrigatório por `tenantId` do contexto + testes de isolamento por módulo.
**Pré-requisito antes de produção comercial:** implementar RLS (item aberto no roadmap).
