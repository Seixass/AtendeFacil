# 06 — Webhooks

Rota: `/webhooks/whatsapp` (`backend/src/integrations/whatsapp/webhook.ts`).

## GET — verificação
Responde `hub.challenge` (text/plain) só se `hub.mode=subscribe` e `hub.verify_token` == `META_WEBHOOK_VERIFY_TOKEN` (tempo constante). Caso contrário 403.

## POST — eventos
1. Falha fechada: sem `META_APP_SECRET` → 503.
2. Valida `X-Hub-Signature-256` sobre o corpo bruto (`req.rawBody`) → senão 401.
3. Parser tolerante (`message-parser.ts`).
4. Para cada mensagem/status: grava `WebhookEvent` com `idempotencyKey` único (`msg:<wamid>` / `status:<wamid>:<status>`).
   - Reentrega de evento `PROCESSED`/`IGNORED` é descartada; eventos `FAILED` são reprocessados.
5. Identifica o tenant por `phone_number_id` → `PhoneNumber.metaPhoneNumberId` (único global). Número desconhecido/inativo → evento `IGNORED`.
6. Mensagem: resolve o contato por telefone (`from`) e/ou BSUID (`from_user_id`) — completa o identificador que faltava —, reutiliza conversa não encerrada ou cria (status `BOT`), grava `Message` (único por `waMessageId`) e atualiza a conversa. `Message.createdAt`/`lastMessageAt` = hora de recebimento no servidor (o timestamp da Meta tem precisão de segundos e gera empates); `lastInboundAt` = horário da Meta (base da janela de 24h) e **nunca regride**.
7. Status: só avança (`SENT < DELIVERED < READ`), `FAILED` grava código/título do erro; sempre filtrado pelo tenant do número.
8. Responde 200 (erros internos são registrados no `WebhookEvent`, não devolvidos à Meta).

## Comportamentos exigidos pela Meta (conferidos na doc)
- Verificação GET responde 200 + `hub.challenge`; inválida → não 200.
- POST inválido → não 200 (usamos 401); válido → 200.
- A Meta reentrega por até 7 dias após falha e pode agrupar até 1000 itens por POST: deduplicamos por evento e processamos item a item.
- O endpoint precisa de HTTPS com certificado válido (não autoassinado).
- `delivered` pode não ser enviado (entregue e lida ao mesmo tempo): o status aceita `sent → read` direto.

## Decisões e limites
- Processamento **síncrono** antes do 200 (MVP). Se ficar lento, migrar para fila (BullMQ) — D3.
- Duas mensagens simultâneas de um contato novo podem criar duas conversas (risco baixo, aceito no MVP).
- Listener `setInboundListener` já existe como gancho para o motor de automação (FASE 5).

## Exemplo para simular um evento (desenvolvimento)
```bash
BODY='{"object":"whatsapp_business_account","entry":[{"id":"W","changes":[{"field":"messages","value":{"metadata":{"phone_number_id":"<ID_DO_NUMERO_CADASTRADO>"},"contacts":[{"wa_id":"5511999990000","profile":{"name":"Cliente"}}],"messages":[{"id":"wamid.TESTE1","from":"5511999990000","timestamp":"'$(date +%s)'","type":"text","text":{"body":"Olá"}}]}}]}]}'
SIG="sha256=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$META_APP_SECRET" -hex | sed 's/^.* //')"
curl -H 'Content-Type: application/json' -H "X-Hub-Signature-256: $SIG" -d "$BODY" http://localhost:3001/webhooks/whatsapp
```
Este payload segue o formato **indicado na documentação lida**, mas não é uma captura de um evento real da Meta.
