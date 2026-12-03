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
