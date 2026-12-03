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
6. Mensagem: upsert do contato, reutiliza conversa não encerrada ou cria (status `BOT`), grava `Message` (único por `waMessageId`) e atualiza a conversa. `Message.createdAt`/`lastMessageAt` = hora de recebimento no servidor (o timestamp da Meta tem precisão de segundos e gera empates); `lastInboundAt` = horário da Meta (base da janela de 24h) e **nunca regride**.
7. Status: só avança (`SENT < DELIVERED < READ`), `FAILED` grava código/título do erro; sempre filtrado pelo tenant do número.
8. Responde 200 (erros internos são registrados no `WebhookEvent`, não devolvidos à Meta).

## Decisões e limites
- Processamento **síncrono** antes do 200 (MVP). Se ficar lento, migrar para fila (BullMQ) — D3.
- Duas mensagens simultâneas de um contato novo podem criar duas conversas (risco baixo, aceito no MVP).
- Listener `setInboundListener` já existe como gancho para o motor de automação (FASE 5).
