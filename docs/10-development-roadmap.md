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
Embedded Signup, onboarding comercial, múltiplos números por empresa, planos e pagamentos, IA, base de conhecimento, relatórios avançados.
