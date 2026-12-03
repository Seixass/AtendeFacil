# 09 — Segurança

## Implementado e testado
- Senhas com **argon2id**; mensagem e tempo de resposta equivalentes para e-mail inexistente e senha errada.
- Access token JWT (HS256, 15 min) + refresh token **opaco** (7 dias), armazenado só como hash SHA-256.
- **Rotação** do refresh a cada uso; **reuso de token revogado revoga todas as sessões** do usuário; revogação atômica contra corrida.
- Cookies `httpOnly`, `SameSite=Lax`, `Secure` em produção; refresh restrito a `Path=/auth`.
- Validação de entrada com Zod; erros centralizados sem vazar detalhes internos.
- `helmet`, CORS restrito a `FRONTEND_URL`, rate limit nas rotas de auth.
- Logs com redação de `authorization`, `cookie`, `password`, `accessToken`.
- Autorização por papel verificada no banco a cada requisição.
- Token da Meta criptografado em repouso (AES-256-GCM, `ENCRYPTION_KEY`), nunca devolvido pela API nem logado.
- Webhook: assinatura HMAC validada sobre o corpo bruto em tempo constante; falha fechada sem `META_APP_SECRET`; verify token comparado em tempo constante.
- Idempotência de eventos (`WebhookEvent.idempotencyKey`, `Message.waMessageId`).

## CSRF
Cookies `SameSite=Lax` impedem envio em POST/DELETE cross-site; o corpo é JSON. Sem token CSRF dedicado no MVP. Reavaliar se o frontend ficar em domínio de site diferente da API.

## Pendente
- RLS (ver `04-multi-tenancy.md`).
- Rotação de `ENCRYPTION_KEY` (formato `v1:` já prevê versionamento).
- Conferir a assinatura com uma entrega real da Meta (ver `05`).
- `trust proxy` e rate limit distribuído (Redis) para produção atrás de proxy.
- Recuperação de senha e verificação de e-mail.
