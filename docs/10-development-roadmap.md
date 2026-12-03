# 10 — Roadmap e status

| Fase | Status |
|---|---|
| 0 — Auditoria e planejamento | concluída |
| 1 — Fundação | concluída (Docker não validado: ambiente sem Docker) |
| 2 — Auth e multi-tenancy | concluída (RLS adiada — D12) |
| 3 — WhatsApp Cloud API | implementada e testada offline; **não validada com a Meta real** (ver `05`) |
| 4 — Atendimento | concluída. Backend com 61 testes. UI validada manualmente no Chrome: login, lista, chat, mensagem em tempo real via SSE, "Assumir", Contatos e Configurações, sem erros de console. Sem testes automatizados de frontend |
| 5 — Automações | concluída. 81 testes no backend; UI validada no Chrome (criar regra, gatilho por palavra-chave e encaminhamento a atendente na stack real). Envio de mensagens por automação testado só com `fetch` simulado |
| 6 — Finalização da demo | concluída: painel de métricas, interface responsiva (validada no Chrome a 568 px e desktop), páginas de erro, 86 testes, documentação. **Pendências conhecidas abaixo** |

## Pendências conhecidas (honestas)
- **Meta real não validada:** formatos conferidos nas páginas oficiais e testados offline com os exemplos da doc, mas nenhuma chamada real foi feita (`05`).
- **Docker não validado:** `docker-compose.yml` e Dockerfiles escritos sem Docker disponível.
- **RLS do PostgreSQL adiada** (D12) — pré-requisito antes de produção comercial.
- **Templates de mensagem** (fora da janela de 24h): não implementados.
- **Sem testes automatizados de frontend** e sem CI configurado.
- Processamento do webhook **síncrono**; fila (BullMQ) só se necessário (D16).
- SSE em memória: uma única instância do backend (`02`).
- Recuperação de senha, verificação de e-mail e `trust proxy`/rate limit distribuído para produção (`09`).
- `npm audit`: alerta na CLI do Prisma (dev), não afeta o runtime (D10).

## Fases futuras (não iniciadas)
Embedded Signup, onboarding comercial, múltiplos números por empresa, planos e pagamentos, IA, base de conhecimento.

## Relatórios avançados (implementado em 2026-12-03)
Tela **Relatórios** (`/reports`), restrita a proprietário/administrador: período livre (até 92 dias), volume diário, horários de pico, tempos de 1ª resposta e de encerramento, desempenho por atendente e por automação, exportação CSV.

Limites conhecidos:
- Mensagens e encerramentos **anteriores** à migration `reporting_fields` não têm autoria nem `closedAt`; ficam fora dessas métricas (sem backfill).
- Horário de Brasília fixo (UTC-3, sem horário de verão); não há seletor de fuso.
- Não há tempo "dentro do horário comercial", satisfação do cliente (CSAT) nem filtro por atendente/automação.
- Consultas calculadas na hora; sem cache nem agregação prévia.

## Redesenho do front-end (branch `feat/frontend-ds`, 2026-12-03)
Feito: tokens de design (tema escuro padrão, claro opcional), primitivos em `frontend/src/components/ui`, catálogo em `/dev/ui` (só em desenvolvimento), layout com barra lateral recolhível, atendimento em 3 colunas, Configurações com abas, estados de carregamento/erro/vazio/sem permissão e banner de tempo real. Textos centralizados em `frontend/src/lib/i18n.ts` (migradas: layout, atendimento, Configurações parcialmente).

**Divergências do pedido original, por limites do backend (que não foi alterado):**
- Modos: o sistema tem `BOT`, `WAITING_AGENT`, `WITH_AGENT`, `CLOSED`. HUMAN = `WITH_AGENT`. **PAUSED e "Pausar automações" não existem**; com humano na conversa as automações já ficam bloqueadas (a tela avisa).
- **Notas internas, contador de não lidas, troca de empresa, convite por e-mail e troca de papel não existem** no backend. "Nova" é um indicador local (por navegador), não uma contagem.
- Filtros por responsável e busca valem só para as conversas **já carregadas** (o servidor filtra apenas por situação).
- Estado da conexão WhatsApp mostra só "cadastrado e ativo": não há verificação do token com a Meta.
- O painel não mostra tempo de resposta (só nos Relatórios, restritos a dono/admin).

**Pendente:** Automações ainda usam `select`/`textarea` crus (já com tokens, sem os primitivos); textos de Automações, Contatos, Painel e Relatórios ainda fora do `i18n.ts`; sem lint (o front não tem ESLint configurado); Lighthouse e leitor de tela não foram medidos; visão de celular não foi verificada visualmente (a extensão não redimensionou a área visível). A fonte Inter vem do Google Fonts no build (`next/font/google`): o build precisa de rede ou de cache.
