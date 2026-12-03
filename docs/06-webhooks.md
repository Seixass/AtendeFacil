# 06 — Webhooks

Planejado: `GET` de verificação (hub.verify_token), `POST` com validação `X-Hub-Signature-256` (HMAC-SHA256 do corpo **bruto** com o App Secret, comparação em tempo constante), persistência em `WebhookEvent` com chave de idempotência, resposta 200 rápida.

> Ainda não implementado.
