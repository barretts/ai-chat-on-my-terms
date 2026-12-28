# Hosted API service (archived 2026-12-27)

The optional Fastify service and the packages only it used: hosted search, the code sandbox client, lock recovery, and its Docker Compose file. Its entry point registered one route, `GET /health`; the feature folders were never mounted and the app never called it. Left the workspace at commit `70cb7bb`; nothing here is built, typechecked or tested any more.

- `services-api` was `services/api`
- `tools-hosted-search` was `packages/tools/hosted-search`
- `tools-sandbox` was `packages/tools/sandbox`
- `security-recovery` was `packages/security/recovery`
- `infra-docker` was `infra/docker`
