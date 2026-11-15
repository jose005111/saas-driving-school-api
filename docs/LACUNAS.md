# Lacunas

- Nenhuma tabela ou coluna em falta identificada no `schema.sql` durante a Fase 0.
- A migração ainda precisa de execução numa base PostgreSQL vazia. `npm run migration:run` falha com `EPERM` na ligação a `127.0.0.1:5432`; o daemon Docker recusa acesso ao socket, e a política de aprovação do ambiente rejeita execução elevada.
- As dependências `joi`, `helmet`, `nestjs-pino`, `pino-http`, `@nestjs/throttler` e `nestjs-cls` ainda não puderam ser instaladas: a registry npm falha com `EAI_AGAIN` e não há cache offline. A validação e o contexto de pedido funcionam, por enquanto, com Zod e `AsyncLocalStorage` do Node; logging pino, helmet e throttler continuam por integrar.
- O `compose.yml` e `.env.dev` foram alinhados e validados com `docker compose config`. O utilizador confirmou que o container está ativo; esta sessão ainda não consegue consultar o estado do serviço por falta de acesso a `/var/run/docker.sock` nem inspecionar o volume.
- Os testes e2e da Fase 1 (RBAC/isolamento) e da Fase 2 (onboarding completo de escola nova) continuam sem poder ser executados por falta de acesso ao PostgreSQL real. A Fase 2 fica validada por build, lint e testes unitários de lógica pura (deteção de imagem, passos de onboarding e `MemoryStorageAdapter`).
- A Fase 3 não tem testes e2e pelo mesmo motivo. A validação fica por build, lint e pelos testes unitários existentes. Os endpoints de anexos, a agenda de instrutor e o upload da foto de instrutor ficam para fases posteriores (Fase 4/5); nesta fase `foto_key` não é editável pela API e a `fotoUrl` é apenas de leitura.

- A Fase 4 também não tem testes e2e por falta de PostgreSQL real; a validação fica por build, lint e testes unitários (`detectarAnexo`). Foram adiados `GET /estudantes/exportar`, endpoints financeiros/agenda/avaliações/documentos do estudante, `POST /estudantes/:id/acesso` (501) e `GET /matriculas/:id/elegibilidade-exame` (Fase 6).
