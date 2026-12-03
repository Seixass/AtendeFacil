# AtendeFácil

Plataforma SaaS **multiempresa** de atendimento e automação de conversas pelo WhatsApp, usando exclusivamente a **WhatsApp Cloud API oficial** da Meta. Cada empresa tem usuários, número, contatos, conversas, mensagens e automações isolados.

> **Estado: MVP de demonstração.** Fases 0 a 6 concluídas. A integração com a Meta foi testada **apenas offline** (payloads assinados localmente e `fetch` simulado); ela ainda **não foi validada com a Meta real** (os formatos foram conferidos na documentação oficial). Detalhes e limitações em [`docs/05-whatsapp-integration.md`](docs/05-whatsapp-integration.md) e [`docs/10-development-roadmap.md`](docs/10-development-roadmap.md).

## O que existe
- Cadastro de empresa, login, sessões com refresh rotativo, papéis (proprietário / administrador / atendente).
- Conexão do número de WhatsApp da empresa (token da Meta criptografado).
- Webhook oficial com verificação e assinatura `X-Hub-Signature-256`, idempotência e identificação da empresa pelo `phone_number_id`.
- Caixa de atendimento em tempo real (SSE): conversas, histórico, resposta, assumir / devolver / encerrar, janela de 24h.
- Contatos.
- Automações por regras (primeira mensagem, palavra-chave, qualquer mensagem → mensagem, opções, encaminhar, encerrar). **Sem IA.**
- Painel com métricas dos últimos 7 dias; interface responsiva.
- Relatórios avançados (dono/admin): período livre, tempos de resposta, desempenho por atendente e automação, exportação CSV.

## Estrutura
```
backend/   API Node.js + Express 5 + Prisma 7 + PostgreSQL
frontend/  Next.js 16 + React 19 + Tailwind 4
docs/      documentação técnica (reflete o estado real)
```

## Rodando localmente
Requisitos: Node 22+. PostgreSQL via Docker **ou** o PostgreSQL embarcado do projeto.

```bash
cp .env.example .env            # preencha os segredos (comandos de geração no próprio arquivo)
npm install

# banco (escolha um)
docker compose up -d postgres   # ambiente com Docker
npm run db:dev -w backend       # sem Docker: PostgreSQL embarcado em .pgdata/ + migrations

npm run dev:backend             # http://localhost:3001
npm run dev:frontend            # http://localhost:3000
```

Segredos necessários no `.env`: `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (≥ 32 caracteres), `ENCRYPTION_KEY` (32 bytes em base64), `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`. O `.env` nunca vai para o Git.

## Testes e verificações
```bash
npm test                 # 113 testes (Vitest + Supertest) contra um PostgreSQL temporário real
npm run typecheck        # backend e frontend
```
Os testes cobrem autenticação, isolamento entre empresas, integridade do banco, webhook, envio, atendimento, automações e métricas. **Não há testes automatizados de frontend**; a interface foi validada manualmente no Chrome.

## Demonstração (sem credenciais da Meta)
1. Crie a conta em `/register` e abra **Configurações** → conecte um número (valores fictícios servem para a demo local).
2. Em **Automações**, crie regras (ex.: primeira mensagem → opções; palavra‑chave "humano" → encaminhar).
3. Simule o cliente enviando um webhook assinado com o `META_APP_SECRET` (veja o exemplo em [`docs/06-webhooks.md`](docs/06-webhooks.md)) e acompanhe a conversa em **Atendimento** e as métricas em **Painel**.

Com credenciais reais da Meta, aponte o webhook para `https://<sua-url-https>/webhooks/whatsapp` e use o número de teste (somente destinatários verificados).

## Documentação
Índice em [`docs/`](docs/): visão geral, arquitetura, modelo de dados, multi-tenancy, integração WhatsApp, webhooks, automações, API, segurança, roadmap, decisões e fluxo de Git.
