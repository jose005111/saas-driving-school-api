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
- Ficam para fases posteriores: `GET /estudantes/exportar`, endpoints de aulas práticas/avaliações/finanças/documentos do estudante e `POST /estudantes/:id/acesso` (501). A elegibilidade de exame foi entregue na fase seguinte.

## Finanças e exames — início

- `GET /matriculas/:id/elegibilidade-exame?tipo=TEORICO|PRATICO` calcula os bloqueios de RN-18 sobre o progresso, os documentos obrigatórios validados e as cobranças em atraso. O exame prático também exige aprovação no teórico. A consulta respeita o escopo de `exame:ver` e devolve 404 para matrículas de outra escola ou filial.
- A inscrição em sessões reutiliza a verificação de elegibilidade na transação de criação.
- As sessões de exame têm listagem, criação, edição, conclusão e cancelamento; as inscrições têm listagem, criação, resultado e cancelamento. A inscrição bloqueia a sessão na transação, verifica vagas, categoria, filial e elegibilidade e regista a tentativa segundo RN-19. Aprovação no prático cria o processo da carta sem substituir um processo existente.
- Quando o pacote não inclui taxas, a inscrição usa o preço do serviço ativo `EXAME_TEORICO` ou `EXAME_PRATICO` e cria a cobrança `TAXA_EXAME` na mesma transação. Sem o serviço configurado, responde 422. Cancelar inscrição ou sessão anula a cobrança apenas se não houver pagamento confirmado; caso contrário devolve 409.
- Sessões de todas as filiais (`filial_id=NULL`) são visíveis a utilizadores com escopo `FILIAL`, mas só podem ser alteradas por concessões de escopo `ESCOLA`. A conclusão da sessão exige que não restem inscrições no estado `INSCRITO`.
- O resultado de exame é derivado da nota: com presença e nota, `APROVADO` quando `nota >= escola_configuracao.nota_minima_aprovacao`, caso contrário `REPROVADO`; sem nota fica `PENDENTE`. A nota respeita `nota_maxima` da configuração. Um `resultado` enviado pelo cliente que contradiga a nota devolve 422. Corrigir uma aprovação no exame prático remove o processo da carta apenas se ainda estiver `EM_PREPARACAO` e não houver outra aprovação prática.
- Nas avaliações, `nota_maxima` e `resultado` vêm de `escola_configuracao`; a API não recebe nenhum dos dois campos. A edição com `nota: null` limpa a nota e o resultado. Registos antigos com outra escala preservam a nota máxima até serem editados.

## Fase 6 — Financeiro

- As cobranças são lidas de `vw_cobranca`; `valor_pago`, `saldo` e `situacao` são sempre calculados pela view. A cobrança avulsa exige matrícula e serviço cadastrado ativo. O valor, tipo e descrição são copiados do catálogo no momento da criação; editar o serviço não altera cobranças anteriores.
- Serviços ativos com `cobrar_na_matricula=true` geram uma cobrança por serviço na mesma transação da matrícula, vencida na data da matrícula. O preço é copiado do catálogo; ativar a opção não cobra matrículas anteriores. Se o pacote inclui taxas de exame, serviços `TAXA_EXAME` são ignorados. A primeira inscrição em cada tipo de exame aproveita a taxa já cobrada na matrícula, sem criar outra cobrança.
- `PACOTE` representa as prestações da matrícula. A quantidade vem de `pacote.prestacoes_max` (apresentada como número de prestações) e o total de `matricula.preco_acordado - desconto`. A matrícula cria automaticamente todas as prestações, com o primeiro vencimento na data da matrícula e periodicidade mensal por padrão; um plano informado só ajusta vencimentos e deve respeitar a mesma quantidade.
- O relatório anual mostra receitas por data de pagamento, despesas por data de despesa, balanço mensal/acumulado e composição por método, categoria e tipo de cobrança. Saldos em aberto e em atraso são a situação atual de cobranças vencidas no ano selecionado. Não há exportação nesta fase.
- O registo de pagamento aceita alocação explícita ou automática por vencimento. Dentro da transação, as cobranças são bloqueadas por `id` antes da leitura do saldo; os valores são calculados em cêntimos inteiros e a soma das alocações tem de coincidir com o valor recebido.
- A chave `Idempotency-Key` é serializada por bloqueio consultivo da escola e chave. Reutilização com estudante, filial, valor, método ou referência diferentes devolve 409. O número `REC-ano-sequência` usa a série documental `RECIBO` e o ano do fuso configurado pela escola.
- Anulações preservam o histórico. Anular pagamento marca o eventual documento emitido de tipo `RECIBO` como anulado; anular cobrança com pagamentos confirmados é bloqueado. Despesas usam eliminação lógica.

## Fase 7 — documentos, relatórios, painel e notificações

- `GET /estudantes/:id/documentos-emitidos` devolve a lista paginada para o separador do estudante. Os sete tipos de documento são gerados em PDF com a identidade da escola, guardados no storage e registados com hash. O recibo é idempotente por pagamento confirmado; depois de anulado não pode ser reemitido para o mesmo pagamento. A anulação conserva o número e o ficheiro para auditoria.
- O comprovativo de pagamento aceita PDF/JPEG/PNG/WEBP até 5 MB, validado pelos bytes do ficheiro. O upload substitui a referência anterior e o download aplica o mesmo escopo do pagamento.
- Os 12 relatórios do catálogo exigem `relatorio:exportar` e a permissão específica, com interseção dos escopos de filial. A exportação XLSX lê linhas por cursor PostgreSQL e escreve o workbook por streaming; a resposta HTTP ainda materializa o ficheiro completo em memória. O limite é 50 000 linhas.
- `GET /dashboard` calcula indicadores, aulas do dia e contadores de atenção para a escola e as filiais permitidas. As notificações internas são listadas apenas pelo destinatário, com marcação individual ou em lote; agendamentos tornam-se disponíveis na consulta do destinatário.
- A CI compila, valida os builders, executa os testes unitários e os testes integrados com PostgreSQL.

## Fase 8 — endurecimento

- A API limita explicitamente corpos JSON e formulários URL encoded a 1 MB; os uploads multipart conservam os limites específicos. As respostas PDF, XLSX e de comprovativos têm esquema binário e tipos MIME documentados no Swagger.
- O painel calcula os limites do dia e do mês no fuso da escola e compara timestamps diretamente, permitindo o uso dos índices sobre `inicio` e `data_pagamento`. O plano de execução ainda precisa de confirmação numa base com volume representativo.
- O lint global e `tsc --noEmit` passaram a ser gates de CI, depois de tipadas as consultas e os mocks que causavam erros. A CI publica o resumo de cobertura, sem impor ainda os 80% previstos na base de conhecimento.
