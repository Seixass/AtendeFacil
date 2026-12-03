# 08 — Referência da API

Formato de erro: `{ "error": { "code", "message", "details?" } }`. Validação inválida → `400 VALIDATION_ERROR`.
Autenticação por cookies `httpOnly` (`af_access`, `af_refresh`) ou `Authorization: Bearer <access>`.

| Método | Rota | Descrição | Auth |
|---|---|---|---|
| GET | `/health` | Status do serviço | pública |
| POST | `/auth/register` | Cria usuário + empresa (OWNER) e inicia sessão. Body: `name, email, password(≥8), companyName` | pública |
| POST | `/auth/login` | Body: `email, password, tenantId?` | pública |
| POST | `/auth/refresh` | Rotaciona o refresh token (cookie) | cookie refresh |
| POST | `/auth/logout` | Revoga o refresh token e limpa cookies | — |
| GET | `/auth/me` | Usuário, empresa e papel atuais | sessão |
| GET | `/tenants/current` | Dados da empresa | sessão |
| PATCH | `/tenants/current` | Renomeia a empresa | OWNER, ADMIN |
| GET | `/users` | Membros da empresa | sessão |
| POST | `/users` | Cria membro. Body: `name, email, password, role(ADMIN\|AGENT)` | OWNER, ADMIN* |
| DELETE | `/users/:id` | Remove membership (`:id` = `membershipId`) | OWNER, ADMIN* |
| GET | `/whatsapp/phone-numbers` | Números da empresa (sem token) | sessão |
| POST | `/whatsapp/accounts` | Cadastra WABA + número. Body: `wabaId, name, accessToken, phoneNumberId, displayPhone` | OWNER, ADMIN |
| POST | `/conversations/:id/messages` | Envia texto na conversa. Body: `text`. 422 `WINDOW_CLOSED` fora das 24h; 502 `WHATSAPP_SEND_FAILED` | sessão |
| GET | `/webhooks/whatsapp` | Verificação da Meta (`hub.*`) | token de verificação |
| POST | `/webhooks/whatsapp` | Eventos da Meta (assinatura obrigatória) | `X-Hub-Signature-256` |

\* ADMIN só gerencia AGENT. `/auth/register`, `/login` e `/refresh` têm rate limit (30 req/15 min por IP).
