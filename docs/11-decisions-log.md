# 11 — Registro de decisões

| # | Decisão | Justificativa |
|---|---|---|
| D1 | npm workspaces | Já instalado; sem dependência extra |
| D2 | Prisma 7.10.1 (estável) | `latest` no npm é RC; evitar pré-lançamento |
| D3 | Redis/BullMQ adiados | Sem necessidade no MVP; webhook persiste evento e processa |
| D4 | SSE para tempo real | Mais simples que WebSocket para notificações unidirecionais |
| D5 | JWT em cookie httpOnly + refresh com rotação | Evita XSS via localStorage |
| D6 | argon2id para senhas | Recomendação OWASP |
| D7 | Postgres embarcado em dev/teste | Ambiente sem Docker/sudo; Compose mantido para uso normal |
| D8 | Docs em PT-BR; código em inglês | Alinhamento com a equipe |
| D9 | FK composta (id, tenantId) nas tabelas filhas | Garante isolamento entre tenants no próprio banco |
| D10 | Não aplicar `npm audit fix --force` | O alerta (`effect`, ReDoS) afeta só a CLI do Prisma em dev; o fix forçado faria downgrade para Prisma 6 |
| D11 | Backend em CommonJS (`module: node16`) | Evita extensões `.js` nos imports; pacotes ESM-only (ex.: embedded-postgres) via `import()` dinâmico |
| D12 | RLS adiada (avaliada) | Exige role sem BYPASSRLS + transação por requisição; risco e mitigação em `04-multi-tenancy.md` |
| D13 | Papel lido do banco a cada requisição | Revogação imediata; custo: 1 query indexada |
| D14 | Cadastro com e-mail existente retorna 409 | Simplicidade no MVP; implica enumeração de e-mails no registro |
