# 10 — Roadmap e status

| Fase | Status |
|---|---|
| 0 — Auditoria e planejamento | concluída |
| 1 — Fundação | concluída (Docker não validado: ambiente sem Docker) |
| 2 — Auth e multi-tenancy | concluída (RLS adiada — D12) |
| 3 — WhatsApp Cloud API | implementada e testada offline; **não validada com a Meta real** (ver `05`) |
| 4 — Atendimento | concluída. Backend com 61 testes. UI validada manualmente no Chrome: login, lista, chat, mensagem em tempo real via SSE, "Assumir", Contatos e Configurações, sem erros de console. Sem testes automatizados de frontend |
| 5 — Automações | concluída. 81 testes no backend; UI validada no Chrome (criar regra, gatilho por palavra-chave e encaminhamento a atendente na stack real). Envio de mensagens por automação testado só com `fetch` simulado |
| 6 — Finalização da demo | pendente |
