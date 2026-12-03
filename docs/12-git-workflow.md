# 12 — Fluxo de Git

- Branch `main`; remoto `origin` = https://github.com/Seixass/AtendeFacil.git
- Um commit por etapa lógica, mensagens `tipo(escopo): descrição` (Conventional Commits, PT-BR).
- Testes devem passar antes do commit.
- Nunca commitar `.env`, tokens ou credenciais.
- Sem `reset --hard`, `clean` ou reescrita de histórico sem autorização.

## Docker
`docker-compose.yml` e `backend/Dockerfile` foram escritos mas **não validados**: o ambiente de desenvolvimento atual não tem Docker. Validar com `docker compose config` e `docker compose --profile app up --build` onde houver Docker.
