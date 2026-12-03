# 07 — Motor de automação

Código: `backend/src/modules/automations/`. Baseado em regras, **sem IA**. Cada empresa tem as suas.

## Fluxo
1. O webhook grava a mensagem recebida (idempotente) e chama o gancho `setInboundListener` → `handleInboundMessage`.
2. Só atua se a conversa está em **`BOT`**. Com humano (`WITH_AGENT`), aguardando (`WAITING_AGENT`) ou `CLOSED`, as regras não interferem.
3. Carrega as automações **ativas do tenant**, escolhe **uma**: menor `priority` numérica; empate pela mais antiga.
4. Executa as ações em sequência; se uma falhar, interrompe e registra `FAILED`.
5. Grava `AutomationExecution` (`SUCCESS` / `FAILED` / `SKIPPED`).

## Gatilhos
| Gatilho | Dispara quando |
|---|---|
| `FIRST_MESSAGE` | primeira mensagem do contato numa conversa nova |
| `KEYWORD` | texto contém alguma palavra-chave (`triggerValue`, separadas por vírgula) como **palavra/frase inteira**, ignorando acentos, caixa e pontuação |
| `ANY_MESSAGE` | qualquer mensagem |

Mensagens que não são texto (imagem, áudio…) só disparam gatilhos sem palavra-chave.

## Ações (`actions`, validadas com Zod, 1 a 10)
| `type` | Efeito |
|---|---|
| `send_message` | envia `text` |
| `send_options` | envia `text` + lista numerada `1) …`. O cliente responde com o número; use gatilhos `KEYWORD` (`"1"`, `"2"`) para tratar a resposta. **Não usa botões interativos da Meta** (formato não verificado) |
| `handoff` | aviso opcional + conversa vai para `WAITING_AGENT` |
| `close` | despedida opcional + conversa `CLOSED` |

"Consultar informações" é coberto por `send_message` com texto fixo; consultas dinâmicas a sistemas externos **não** estão implementadas.

## Proteções
- Limite de **20 execuções por conversa por hora** (excedente vira `SKIPPED`), contra abuso/custos.
- Sem laço: o gancho só recebe mensagens de **entrada**; o que a automação envia (`sender = AUTOMATION`) não a dispara de novo.
- Reentrega do webhook não reexecuta (evento já `PROCESSED`).
- Envio respeita a janela de 24h (a mensagem recebida acabou de abri-la).

## Limitações
- A execução é **síncrona** dentro da requisição do webhook (D16): chamadas lentas à Meta atrasam a resposta 200 (timeout de envio de 10 s). Mover para fila (BullMQ) se isso virar problema.
- Não há agendamento, atrasos entre ações, condições compostas ou horário comercial.
- Testado com `fetch` simulado; não validado com a Meta real.
