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
| D15 | Graph API configurável por env, padrão v26.0 | Versão não pôde ser confirmada como a mais recente; troca sem deploy de código |
| D16 | Webhook processa de forma síncrona antes do 200 | Simplicidade e testabilidade no MVP; fila (BullMQ) quando necessário |
| D17 | Parser de webhook tolerante (Zod loose) | Campos individuais não confirmados na doc; descarta e loga o que não reconhece |
| D18 | Fora da janela de 24h o envio é bloqueado (422) | Templates ainda não implementados; evita violar a política da Meta |
| D19 | Ordenação por hora de recebimento; `lastInboundAt` monotônico | Timestamp da Meta tem precisão de segundos; evita empates e extensão indevida da janela por reentregas |
| D20 | Paginação por cursor composto (data, id) | `lt` simples perde itens com datas iguais (bug encontrado em teste) |
| D21 | Uma automação por mensagem (primeira por prioridade) | Previsível e simples; evita respostas duplicadas |
| D22 | Opções como lista numerada em texto, não botões interativos | Formato de mensagens interativas não verificado na documentação |
| D23 | Limite de 20 execuções/conversa/hora | Proteção contra abuso e custo |
| D24 | Contato identificado por telefone **ou** BSUID | A Meta torna o BSUID obrigatório; com nome de usuário o telefone não vem no webhook |
| D26 | Relatórios restritos a OWNER/ADMIN | Expõem desempenho individual de atendentes |
| D27 | Relatórios calculados sob demanda por SQL, sem tabelas de agregação | Volume do MVP não justifica pré-agregação; revisar se as consultas ficarem lentas |
| D28 | Tempo de resposta = 1ª mensagem do cliente → 1ª saída (média e mediana, só conversas respondidas) | Mediana evita distorção por casos extremos; conversas sem resposta ficam fora e aparecem no tamanho da amostra |
| D25 | Retry da transação de entrada em violação de unicidade | Corrida na criação de contato/conversa não pode descartar mensagem |
| D29 | Tokens CSS + Tailwind `@theme`, tema escuro padrão | Consistência e troca de tema sem reescrever telas |
| D30 | Uma conexão SSE compartilhada (`RealtimeProvider`) | Banner de reconexão em qualquer tela e sem várias conexões abertas |
| D31 | Modal/gaveta sobre `<dialog>` nativo | Foco preso, Esc e retorno de foco sem biblioteca |
