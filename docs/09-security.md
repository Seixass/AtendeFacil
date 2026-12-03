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

## CSRF
Cookies `SameSite=Lax` impedem envio em POST/DELETE cross-site; o corpo é JSON. Sem token CSRF dedicado no MVP. Reavaliar se o frontend ficar em domínio de site diferente da API.

## Pendente
- RLS (ver `04-multi-tenancy.md`).
- Criptografia AES-256-GCM do token da Meta (FASE 3).
- Validação `X-Hub-Signature-256` (FASE 3).
- `trust proxy` e rate limit distribuído (Redis) para produção atrás de proxy.
- Recuperação de senha e verificação de e-mail.
