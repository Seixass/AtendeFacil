# AtendeFácil

Plataforma SaaS multiempresa de atendimento e automação pelo WhatsApp, usando exclusivamente a **WhatsApp Cloud API oficial** da Meta.

> Estado: MVP em desenvolvimento. Consulte `docs/10-development-roadmap.md` para saber o que já existe.

## Estrutura

```
backend/   API Node.js + Express + Prisma
frontend/  Next.js + Tailwind
docs/      documentação técnica (reflete o estado real)
```

## Começando

```bash
cp .env.example .env
npm install
```

Veja `docs/` para arquitetura, segurança e fluxo de Git.

## Desenvolvimento local

```bash
npm run db:dev -w backend      # PostgreSQL embarcado (sem Docker); ou: docker compose up -d postgres
npm run dev:backend            # http://localhost:3001
npm run dev:frontend           # http://localhost:3000
npm test                       # testes do backend (sobem Postgres temporário próprio)
```
