# Decisões de implementação

## Fase 0

- O esquema existente fica em `src/database/schema.sql`, a localização já usada pelo projeto. A migração inicial lê esse ficheiro a partir da raiz do projeto.
- A configuração aceita `DATABASE_URL` (contrato novo) e, em desenvolvimento, as variáveis `DB_*` já presentes em `.env.dev`, para permitir a transição sem expor credenciais.
- A validação de ambiente usa Zod, já instalado no projeto. O contexto de pedido usa `nestjs-cls`; pino, throttler e helmet estão ligados à aplicação.
- As entidades refletem colunas e referências do esquema. As constraints e índices são definidos apenas pelo SQL; relações TypeORM não recriam FKs.

## Fase 1

- As senhas usam `bcrypt`, conforme a preferência expressa pelo autor em 12/11/2026, em vez de Argon2 indicado no plano original. A alteração mantém a política de senha, rotação de refresh tokens e restantes requisitos de autenticação.

## Fase 2

- Onboarding incompleto: `POST /escola/onboarding/concluir` devolve 422 com código `ONBOARDING_INCOMPLETO` e `detalhes.faltam` (lista dos passos obrigatórios por concluir). Passos obrigatórios: `DADOS_ESCOLA`, `IDENTIDADE`, `FILIAL`, `CATEGORIAS`; opcionais: `EQUIPA`, `REVISAO`.
- Os endpoints de edição (`PATCH /escola`, `PATCH /filiais/:id`, `PUT /escola/identidade`, `PUT /escola/configuracao`) usam `COALESCE`, pelo que não permitem limpar campos para `NULL`; um campo omitido mantém o valor atual. Segue o padrão das fases anteriores.
- As URLs de ficheiros de identidade (`logo`, `logo-escuro`, `favicon`, `assinatura`, `carimbo`) são geradas por `StoragePort.getSignedUrl` com TTL de 3600 s e devolvidas em `*Url`; as chaves `*_key` nunca são expostas.
- `MemoryStorageAdapter.getSignedUrl` devolve uma URL determinística `memory://escola-conducao/<key>?expires=<epoch>`, sem rota de streaming associada (serve apenas para desenvolvimento/testes).
- A seleção do adaptador de storage é automática: `S3StorageAdapter` quando `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY` e `STORAGE_SECRET_KEY` estão definidos; caso contrário `MemoryStorageAdapter`.
- Upload de imagens de identidade validado por magic bytes (PNG/JPEG/WEBP) com limite de 2 MB via Multer; erros de tamanho/ficheiro devolvem 422 `FICHEIRO_INVALIDO`.
- Desativar uma filial principal (`PATCH /filiais/:id/estado` com `ativa=false`) devolve 409 `FILIAL_PRINCIPAL_ATIVA`.
- `GET /publico/escolas/:slug/identidade` é público e expõe apenas nome, slug, cores, tema, fonte e URLs assinadas; responde 404 para slugs inexistentes ou escolas eliminadas.

## Fase 3

- Módulos: `formacao` (categorias de carta, currículos, módulos, pacotes), `pessoal` (instrutores, funcionários), `frota` (veículos, manutenções, abastecimentos) e `anexos` (apenas tipos de documento). Os endpoints de anexos (`/estudantes/:id/anexos`, `/anexos/:id/validacao`, etc.) ficam para a Fase 4, por dependerem de estudantes e upload de ficheiros.
- Categorias, currículos e pacotes são recursos de escola (não têm `filial_id`): o escopo aplicável é apenas `ESCOLA`. Instrutores, funcionários e veículos têm `filial_id` e respeitam `ESCOLA`/`FILIAL`; instrutores e veículos suportam também `PROPRIO` (instrutor via `utilizador_id`; veículo via `aula_pratica` associada a instrutor do utilizador).
- Soft delete bloqueado quando o registo está em uso: categoria verifica currículos, pacotes, instrutor-categoria, veículos, turmas e matrículas (`CATEGORIA_EM_USO`); currículo verifica matrículas e turmas (`CURRICULO_EM_USO`); pacote verifica matrículas (`PACOTE_EM_USO`). Todos devolvem 409.
- Substituição de módulos (`PUT /curriculos/:id/modulos`) e de categorias do instrutor (`PUT /instrutores/:id/categorias`) apaga e reinsere em transação; a ordem dos módulos é validada pela constraint `uq_modulo_ordem` (409 `MODULO_ORDEM_DUPLICADA`).
- `utilizador_id` opcional em instrutores/funcionários é validado como utilizador da mesma escola e tipo `ESCOLA`; valores de outra escola resultam em 404.
- Documentos (`doc_numero`) normalizados (sem espaços, maiúsculas); matrículas (`placa`) normalizadas (sem espaços, maiúsculas); códigos de tipo de documento normalizados em maiúsculas. As constraints únicas são mapeadas no filtro global (`INSTRUTOR_DOC_DUPLICADO`, `FUNCIONARIO_DOC_DUPLICADO`, `CATEGORIA_CODIGO_DUPLICADO`, `VEICULO_PLACA_DUPLICADA`, `TIPO_DOCUMENTO_DUPLICADO`).
- Valores monetários (`preco`, `custo`, `valor`) e litros são recebidos como string decimal com até 2 casas e devolvidos como string (regra R4), nunca como `number`.
- `GET /instrutores/:id/agenda` não é implementado na Fase 3: depende de `aula_pratica` e é entregue na Fase 5.
- `tipo_documento` não tem `eliminado_em` no esquema; a desativação faz-se via `PATCH` com `ativo=false`, não havendo DELETE.



## Fase 4

- Módulos: `estudantes` (CRUD, pesquisa, resumo, foto, matrículas e progresso), `matriculas` (criação, edição, transições, progresso e processo da carta) e a camada de ficheiros de `anexos` (estudante/instrutor/veículo). `EstudantesModule` importa `MatriculasModule` para criar a matrícula inicial dentro da mesma transação do `POST /estudantes`.
- Número de estudante (`fn_proximo_numero` com série `ESTUDANTE`) e código de matrícula (`MAT-<ano>-<sequência de 6>`, série `MATRICULA` do ano de `data_matricula`) são gerados dentro da transação; se a transação falhar o número não é consumido.
- A matrícula aninhada no `POST /estudantes` exige apenas `estudante:criar`; `POST /matriculas` exige `matricula:criar`. Em ambos os casos, preço diferente do pacote ou desconto superior a zero exigem `desconto:aplicar` (403 `SEM_PERMISSAO`).
- Plano de prestações calculado em cêntimos (inteiros): cada prestação recebe a parte inteira e a **última** absorve o arredondamento; são criadas cobranças `PACOTE` com `numero_prestacao`/`total_prestacoes`. `mensal=true` usa meses de calendário (dia ajustado ao último dia do mês) e `intervaloDias` usa dias corridos.
- Turma opcional na criação: valida categoria, estado (`PLANEADA`/`ABERTA`/`EM_CURSO`) e vagas com `FOR UPDATE` na turma (409 `TURMA_SEM_VAGAS`/`TURMA_ESTADO_INVALIDO`, 422 `CATEGORIA_INCOMPATIVEL`). A inscrição fica em `matricula_turma`.
- Transições de matrícula seguem RN-06 (`PENDENTE→ATIVA|CANCELADA`, `ATIVA→SUSPENSA|CONCLUIDA|CANCELADA|DESISTENTE|TRANSFERIDA`, `SUSPENSA→ATIVA|CANCELADA|DESISTENTE`); inválidas devolvem 409 `MATRICULA_ESTADO_INVALIDO`. `ativar` exige `matricula:editar`; `reativar`, `suspender` e `cancelar` usam as permissões próprias.
- Ao entrar num estado final: fecha `matricula_turma` atual (`saida_em`, `motivo_saida`), cancela aulas práticas `AGENDADA` futuras com motivo automático e grava `motivo_encerramento`; cobranças e pagamentos não são alterados. Ao concluir, se não restar matrícula viva, o estudante passa a `CONCLUIDO` (RN-08).
- Processo da carta entregue (`estado=ENTREGUE`) força a matrícula para `CONCLUIDA` mesmo que esteja `PENDENTE`/`SUSPENSA` (RN-20), aplicando o encerramento de turma/aulas e a regra do estudante.
- Alterar preço, desconto ou pacote depois de existirem pagamentos confirmados devolve 409 `MATRICULA_COM_PAGAMENTOS`; eliminar estudante com pagamentos confirmados devolve 409 `ESTUDANTE_COM_PAGAMENTOS` (soft delete).
- Anexos validados por magic bytes (PDF/JPEG/PNG/WEBP), limite de 5 MB, chave `escolas/<escolaId>/anexos/<uuid>.<ext>`; a foto do estudante aceita apenas imagens até 2 MB em `escolas/<escolaId>/estudantes/<uuid>.<ext>` (a chave anterior é apagada após sucesso).
- Checklist do estudante lista os tipos ativos com o anexo mais recente, calculando `expirado` por `f_hoje()`; tipos sensíveis sem `anexo_sensivel:ver` devolvem metadados mascarados (`mascarado=true`) e o download responde 403 `SEM_PERMISSAO`.
- Anexos de instrutor/veículo respeitam `ESCOLA`/`FILIAL`; o escopo `PROPRIO` de anexos fica reservado ao portal do estudante (`estudante.utilizador_id`), conforme a tabela de escopos do KB. A validação do tipo exige `aplica_a` compatível com o dono e `validade` quando `tem_validade=true`.
- Ficam para fases posteriores: `GET /estudantes/exportar`, endpoints de aulas práticas/avaliações/finanças/documentos do estudante, `POST /estudantes/:id/acesso` (501) e `GET /matriculas/:id/elegibilidade-exame` (Fase 6).
