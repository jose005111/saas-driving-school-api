import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { Concessao } from '../acesso/resolver-permissoes';
import { garantirEscopoEscrita } from '../../common/tenant/aplicar-escopo';
import {
  estudanteProprio,
  sqlEstudanteProprio,
} from '../../common/tenant/propriedade';
import { filtroFilial, metaPaginacao } from '../../common/db/consulta';
import {
  AtualizarMatriculaDto,
  CancelarMatriculaDto,
  CriarMatriculaDto,
  MatriculasQueryDto,
  ProcessoCartaDto,
  SuspenderMatriculaDto,
} from './dto/matriculas.dto';

type Actor = UtilizadorAutenticado;

interface MatriculaRow {
  id: string;
  filialId: string;
  estudanteId: string;
  estado: string;
  precoAcordado: string;
  desconto: string;
  categoriaId: string;
  pacoteId: string | null;
}

const TRANSICOES: Record<string, string[]> = {
  PENDENTE: ['ATIVA', 'CANCELADA'],
  ATIVA: ['SUSPENSA', 'CONCLUIDA', 'CANCELADA', 'DESISTENTE', 'TRANSFERIDA'],
  SUSPENSA: ['ATIVA', 'CANCELADA', 'DESISTENTE'],
  CONCLUIDA: [],
  CANCELADA: [],
  DESISTENTE: [],
  TRANSFERIDA: [],
};

const FINAIS = ['CONCLUIDA', 'CANCELADA', 'DESISTENTE', 'TRANSFERIDA'];

function centavos(valor: string): number {
  const [inteiro, decimal = ''] = valor.trim().split('.');
  return Number(inteiro) * 100 + Number((decimal + '00').slice(0, 2));
}

function dinheiro(cents: number): string {
  return (cents / 100).toFixed(2);
}

function formatarData(data: Date): string {
  return data.toISOString().slice(0, 10);
}

function adicionarDias(iso: string, dias: number): string {
  const [ano, mes, dia] = iso.split('-').map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia + dias));
  return formatarData(data);
}

function adicionarMeses(iso: string, meses: number): string {
  const [ano, mes, dia] = iso.split('-').map(Number);
  const primeiro = new Date(Date.UTC(ano, mes - 1 + meses, 1));
  const ultimoDia = new Date(
    Date.UTC(primeiro.getUTCFullYear(), primeiro.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const alvo = new Date(
    Date.UTC(
      primeiro.getUTCFullYear(),
      primeiro.getUTCMonth(),
      Math.min(dia, ultimoDia),
    ),
  );
  return formatarData(alvo);
}

@Injectable()
export class MatriculasService {
  constructor(private readonly db: DataSource) {}

  private async audit(
    m: EntityManager,
    actor: Actor,
    acao: string,
    entidade: string,
    id: string,
    dados: object,
  ): Promise<void> {
    await m.query(
      `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id,dados_depois)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [actor.escolaId, actor.id, acao, entidade, id, JSON.stringify(dados)],
    );
  }

  private async ownMatricula(
    id: string,
    actor: Actor,
    concessao?: Concessao,
    m: DataSource | EntityManager = this.db,
  ): Promise<MatriculaRow> {
    const rows = await m.query<MatriculaRow[]>(
      `SELECT id,filial_id AS "filialId",estudante_id AS "estudanteId",estado,
              preco_acordado AS "precoAcordado",desconto,
              categoria_id AS "categoriaId",pacote_id AS "pacoteId"
       FROM matricula
       WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
    const row = rows[0];
    if (concessao) {
      let proprio = false;
      if (concessao.escopo === 'PROPRIO')
        proprio = await estudanteProprio(m, row.estudanteId, actor.id);
      garantirEscopoEscrita(concessao, row.filialId, proprio);
    }
    return row;
  }

  private async resolverCurriculo(
    m: EntityManager,
    escolaId: string | null,
    categoriaId: string,
    curriculoId?: string,
  ): Promise<string> {
    if (curriculoId) {
      const rows = await m.query<{ id: string }[]>(
        `SELECT id FROM curriculo WHERE id=$1 AND escola_id=$2
         AND categoria_id=$3 AND eliminado_em IS NULL`,
        [curriculoId, escolaId, categoriaId],
      );
      if (!rows.length) throw new NotFoundException();
      return rows[0].id;
    }
    const rows = await m.query<{ id: string }[]>(
      `SELECT id FROM curriculo WHERE escola_id=$1 AND categoria_id=$2
       AND eliminado_em IS NULL AND ativo=true AND vigente_desde <= CURRENT_DATE
       AND (vigente_ate IS NULL OR vigente_ate >= CURRENT_DATE)
       ORDER BY vigente_desde DESC, criado_em DESC LIMIT 1`,
      [escolaId, categoriaId],
    );
    if (!rows.length)
      throw new UnprocessableEntityException({
        codigo: 'CURRICULO_INDISPONIVEL',
        message: 'Não existe currículo vigente para a categoria',
      });
    return rows[0].id;
  }

  private async criarCobrancas(
    m: EntityManager,
    actor: Actor,
    matriculaId: string,
    estudanteId: string,
    filialId: string,
    valorLiquidoCents: number,
    plano: NonNullable<CriarMatriculaDto['planoPagamento']>,
  ): Promise<void> {
    if (!plano.intervaloDias && !plano.mensal)
      throw new UnprocessableEntityException({
        codigo: 'PLANO_PAGAMENTO_INVALIDO',
        message: 'Indique intervaloDias ou mensal=true',
      });
    if (valorLiquidoCents < plano.prestacoes)
      throw new UnprocessableEntityException({
        codigo: 'PLANO_PAGAMENTO_INVALIDO',
        message: 'Valor líquido insuficiente para o número de prestações',
      });
    const base = Math.floor(valorLiquidoCents / plano.prestacoes);
    for (let i = 1; i <= plano.prestacoes; i++) {
      const valor =
        i === plano.prestacoes
          ? valorLiquidoCents - base * (plano.prestacoes - 1)
          : base;
      const vencimento = plano.mensal
        ? adicionarMeses(plano.primeiroVencimento, i - 1)
        : adicionarDias(
            plano.primeiroVencimento,
            (plano.intervaloDias ?? 30) * (i - 1),
          );
      await m.query(
        `INSERT INTO cobranca (escola_id,filial_id,estudante_id,matricula_id,
           origem,tipo,descricao,numero_prestacao,total_prestacoes,valor,
           data_vencimento,criado_por)
         VALUES ($1,$2,$3,$4,'PACOTE','PACOTE',$5,$6,$7,$8,$9,$10)`,
        [
          actor.escolaId,
          filialId,
          estudanteId,
          matriculaId,
          `Pacote — prestação ${i}/${plano.prestacoes}`,
          i,
          plano.prestacoes,
          dinheiro(valor),
          vencimento,
          actor.id,
        ],
      );
    }
  }

  private async criarCobrancasServicos(
    m: EntityManager,
    actor: Actor,
    matriculaId: string,
    estudanteId: string,
    filialId: string,
    vencimento: string,
    incluiTaxasExame: boolean,
  ): Promise<void> {
    const servicos = await m.query<
      { id: string; nome: string; tipo: string; valor: string }[]
    >(
      `SELECT id,nome,tipo,valor FROM servico_cobravel WHERE escola_id=$1 AND ativo=true AND cobrar_na_matricula=true AND eliminado_em IS NULL ORDER BY id FOR SHARE`,
      [actor.escolaId],
    );
    for (const servico of servicos) {
      if (incluiTaxasExame && servico.tipo === 'TAXA_EXAME') continue;
      await m.query(
        `INSERT INTO cobranca (escola_id,filial_id,estudante_id,matricula_id,servico_id,origem,tipo,descricao,valor,data_vencimento,criado_por) VALUES ($1,$2,$3,$4,$5,'MATRICULA',$6,$7,$8,$9,$10)`,
        [
          actor.escolaId,
          filialId,
          estudanteId,
          matriculaId,
          servico.id,
          servico.tipo,
          servico.nome,
          servico.valor,
          vencimento,
          actor.id,
        ],
      );
    }
  }

  private async inscreverTurma(
    m: EntityManager,
    actor: Actor,
    turmaId: string,
    matriculaId: string,
    categoriaId: string,
  ): Promise<void> {
    const turmas = await m.query<
      { id: string; categoriaId: string; estado: string; vagas: number }[]
    >(
      `SELECT id,categoria_id AS "categoriaId",estado,vagas FROM turma
       WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL FOR UPDATE`,
      [turmaId, actor.escolaId],
    );
    if (!turmas.length) throw new NotFoundException();
    const turma = turmas[0];
    if (!['PLANEADA', 'ABERTA', 'EM_CURSO'].includes(turma.estado))
      throw new ConflictException({
        codigo: 'TURMA_ESTADO_INVALIDO',
        message: 'Turma não aceita inscrições no estado atual',
      });
    if (turma.categoriaId !== categoriaId)
      throw new UnprocessableEntityException({
        codigo: 'CATEGORIA_INCOMPATIVEL',
        message: 'A turma pertence a outra categoria',
      });
    const ocupadas = await m.query<{ total: string }[]>(
      `SELECT count(*) AS total FROM matricula_turma
       WHERE turma_id=$1 AND saida_em IS NULL`,
      [turmaId],
    );
    if (Number(ocupadas[0].total) >= turma.vagas)
      throw new ConflictException({
        codigo: 'TURMA_SEM_VAGAS',
        message: 'A turma não tem vagas disponíveis',
      });
    await m.query(
      `INSERT INTO matricula_turma (escola_id,matricula_id,turma_id,criado_por)
       VALUES ($1,$2,$3,$4)`,
      [actor.escolaId, matriculaId, turmaId, actor.id],
    );
  }

  async criarComManager(
    m: EntityManager,
    dto: CriarMatriculaDto,
    actor: Actor,
    concessao?: Concessao,
    podeDesconto = false,
  ): Promise<string> {
    const alunos = await m.query<
      {
        id: string;
        filialId: string;
        estado: string;
        idade: number | null;
      }[]
    >(
      `SELECT id,filial_id AS "filialId",estado,
              (CASE WHEN data_nascimento IS NULL THEN NULL
                ELSE date_part('year',age(CURRENT_DATE,data_nascimento))::int END) AS idade
       FROM estudante WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
      [dto.estudanteId, actor.escolaId],
    );
    if (!alunos.length) throw new NotFoundException();
    const aluno = alunos[0];
    if (aluno.estado !== 'ATIVO')
      throw new UnprocessableEntityException({
        codigo: 'ESTUDANTE_INATIVO',
        message: 'O estudante não está ativo',
      });
    if (concessao) {
      const proprio =
        concessao.escopo === 'PROPRIO'
          ? await estudanteProprio(m, aluno.id, actor.id)
          : false;
      garantirEscopoEscrita(concessao, aluno.filialId, proprio);
    }

    const categorias = await m.query<
      { id: string; idadeMinima: number; ativa: boolean }[]
    >(
      `SELECT id,idade_minima AS "idadeMinima",ativa FROM categoria_carta
       WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
      [dto.categoriaId, actor.escolaId],
    );
    if (!categorias.length) throw new NotFoundException();
    const categoria = categorias[0];
    if (!categoria.ativa)
      throw new UnprocessableEntityException({
        codigo: 'CATEGORIA_INATIVA',
        message: 'A categoria está inativa',
      });
    if (aluno.idade != null && aluno.idade < categoria.idadeMinima)
      throw new UnprocessableEntityException({
        codigo: 'IDADE_MINIMA',
        message: `Idade mínima para a categoria: ${categoria.idadeMinima} anos`,
      });

    const curriculoId = await this.resolverCurriculo(
      m,
      actor.escolaId,
      dto.categoriaId,
      dto.curriculoId,
    );

    let precoPacote: number | null = null;
    let prestacoesPacote: number | null = null;
    let incluiTaxasExame = false;
    if (dto.pacoteId) {
      const pacotes = await m.query<
        { preco: string; prestacoesMax: number; incluiTaxasExame: boolean }[]
      >(
        `SELECT preco,prestacoes_max AS "prestacoesMax",inclui_taxas_exame AS "incluiTaxasExame" FROM pacote WHERE id=$1 AND escola_id=$2
         AND categoria_id=$3 AND eliminado_em IS NULL`,
        [dto.pacoteId, actor.escolaId, dto.categoriaId],
      );
      if (!pacotes.length) throw new NotFoundException();
      precoPacote = centavos(pacotes[0].preco);
      prestacoesPacote = pacotes[0].prestacoesMax;
      incluiTaxasExame = pacotes[0].incluiTaxasExame;
    }

    const vivas = await m.query<{ id: string }[]>(
      `SELECT id FROM matricula WHERE estudante_id=$1 AND categoria_id=$2
       AND eliminado_em IS NULL AND estado IN ('PENDENTE','ATIVA','SUSPENSA')`,
      [dto.estudanteId, dto.categoriaId],
    );
    if (vivas.length)
      throw new ConflictException({
        codigo: 'MATRICULA_JA_EXISTE',
        message: 'Já existe uma matrícula viva nesta categoria',
      });

    const precoInformado = dto.precoAcordado
      ? centavos(dto.precoAcordado)
      : null;
    if (
      precoInformado != null &&
      !podeDesconto &&
      precoInformado !== precoPacote
    )
      throw new ForbiddenException({
        codigo: 'SEM_PERMISSAO',
        message: 'Indicar um preço diferente exige desconto:aplicar',
      });
    const preco = precoInformado ?? precoPacote;
    if (preco == null)
      throw new UnprocessableEntityException({
        codigo: 'PRECO_OBRIGATORIO',
        message: 'Indique precoAcordado ou pacoteId',
      });
    const desconto = dto.desconto ? centavos(dto.desconto) : 0;
    if (desconto > 0 && !podeDesconto)
      throw new ForbiddenException({
        codigo: 'SEM_PERMISSAO',
        message: 'Aplicar desconto exige desconto:aplicar',
      });
    if (desconto > preco)
      throw new UnprocessableEntityException({
        codigo: 'VALIDACAO',
        message: 'O desconto não pode exceder o preço acordado',
      });

    const infos = await m.query<{ data: string; ano: number }[]>(
      `SELECT to_char(COALESCE($1::date,CURRENT_DATE),'YYYY-MM-DD') AS data,
              EXTRACT(YEAR FROM COALESCE($1::date,CURRENT_DATE))::int AS ano`,
      [dto.dataMatricula ?? null],
    );
    const ano = infos[0].ano;
    const seq = await m.query<{ numero: number }[]>(
      `SELECT fn_proximo_numero($1,'MATRICULA',$2) AS numero`,
      [actor.escolaId, ano],
    );
    const codigo = `MAT-${ano}-${String(seq[0].numero).padStart(6, '0')}`;
    const estado = dto.criarComo === 'PENDENTE' ? 'PENDENTE' : 'ATIVA';

    const inseridas = await m.query<{ id: string }[]>(
      `INSERT INTO matricula (escola_id,filial_id,estudante_id,categoria_id,
         curriculo_id,pacote_id,codigo,estado,data_matricula,preco_acordado,
         desconto,desconto_motivo,criado_por)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($9::date,CURRENT_DATE),
         $10,$11,$12,$13) RETURNING id`,
      [
        actor.escolaId,
        aluno.filialId,
        dto.estudanteId,
        dto.categoriaId,
        curriculoId,
        dto.pacoteId ?? null,
        codigo,
        estado,
        dto.dataMatricula ?? null,
        dinheiro(preco),
        dinheiro(desconto),
        dto.descontoMotivo ?? null,
        actor.id,
      ],
    );
    const id = inseridas[0].id;

    if (dto.turmaId)
      await this.inscreverTurma(m, actor, dto.turmaId, id, dto.categoriaId);
    if (
      prestacoesPacote &&
      dto.planoPagamento &&
      dto.planoPagamento.prestacoes !== prestacoesPacote
    )
      throw new UnprocessableEntityException({
        codigo: 'PRESTACOES_PACOTE',
        message: 'O número de prestações é definido pelo pacote',
      });
    const planoPagamento =
      dto.planoPagamento ??
      (prestacoesPacote && preco - desconto > 0
        ? {
            prestacoes: prestacoesPacote,
            primeiroVencimento: dto.dataMatricula ?? infos[0].data,
            mensal: true,
          }
        : null);
    if (planoPagamento)
      await this.criarCobrancas(
        m,
        actor,
        id,
        dto.estudanteId,
        aluno.filialId,
        preco - desconto,
        planoPagamento,
      );
    await this.criarCobrancasServicos(
      m,
      actor,
      id,
      dto.estudanteId,
      aluno.filialId,
      dto.dataMatricula ?? infos[0].data,
      incluiTaxasExame,
    );

    await this.audit(m, actor, 'matricula.criada', 'matricula', id, {
      ...dto,
      codigo,
    });
    return id;
  }

  async criar(
    dto: CriarMatriculaDto,
    actor: Actor,
    concessao?: Concessao,
    podeDesconto = false,
  ) {
    const id = await this.db.transaction((m) =>
      this.criarComManager(m, dto, actor, concessao, podeDesconto),
    );
    return this.detalhe(id, actor, concessao);
  }

  async listar(q: MatriculasQueryDto, actor: Actor, concessao?: Concessao) {
    if (q.estudanteId) await this.ownEstudanteBasico(q.estudanteId, actor);
    const params: unknown[] = [actor.escolaId];
    let where = 'm.escola_id=$1 AND m.eliminado_em IS NULL';
    where += filtroFilial(params, concessao, 'm.filial_id');
    if (concessao?.escopo === 'PROPRIO') {
      params.push(actor.id);
      where += ` AND ${sqlEstudanteProprio('e', params.length)}`;
    }
    if (q.estudanteId) {
      params.push(q.estudanteId);
      where += ` AND m.estudante_id=$${params.length}`;
    }
    if (q.categoriaId) {
      params.push(q.categoriaId);
      where += ` AND m.categoria_id=$${params.length}`;
    }
    if (q.estado) {
      params.push(q.estado);
      where += ` AND m.estado=$${params.length}`;
    }
    if (q.filialId) {
      params.push(q.filialId);
      where += ` AND m.filial_id=$${params.length}`;
    }
    if (q.turmaId) {
      params.push(q.turmaId);
      where += ` AND mt.turma_id=$${params.length}`;
    }
    if (q.semTurma === 'true') where += ' AND mt.id IS NULL';
    if (q.semTurma === 'false') where += ' AND mt.id IS NOT NULL';
    if (q.search && q.search.trim().length >= 2) {
      const termo = q.search.trim();
      const escaped = termo.replace(/[\\%_]/g, '\\$&');
      params.push(escaped);
      const i = params.length;
      params.push(`%${escaped}%`);
      const j = params.length;
      where += ` AND (m.codigo ILIKE $${i}||'%' OR f_unaccent(lower(e.nome_completo)) LIKE '%'||f_unaccent(lower($${j}))||'%')`;
    }
    const [data, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT m.id,m.codigo,m.estado,m.data_matricula AS "dataMatricula",
                m.data_conclusao AS "dataConclusao",
                m.preco_acordado AS "precoAcordado",m.desconto,
                m.desconto_motivo AS "descontoMotivo",
                (m.preco_acordado - m.desconto)::numeric(14,2) AS "valorLiquido",
                m.observacoes,
                e.id AS "estudanteId",e.nome_completo AS "estudanteNome",
                e.numero AS "estudanteNumero",
                c.id AS "categoriaId",c.codigo AS "categoriaCodigo",
                c.nome AS "categoriaNome",
                t.id AS "turmaId",t.codigo AS "turmaCodigo",t.ano AS "turmaAno"
         FROM matricula m
         JOIN estudante e ON e.id=m.estudante_id
         JOIN categoria_carta c ON c.id=m.categoria_id
         LEFT JOIN matricula_turma mt ON mt.matricula_id=m.id AND mt.saida_em IS NULL
         LEFT JOIN turma t ON t.id=mt.turma_id
         WHERE ${where}
         ORDER BY m.data_matricula DESC,m.criado_em DESC,m.id
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM matricula m
         JOIN estudante e ON e.id=m.estudante_id
         LEFT JOIN matricula_turma mt ON mt.matricula_id=m.id AND mt.saida_em IS NULL
         WHERE ${where}`,
        params,
      ),
    ]);
    return {
      data,
      meta: metaPaginacao(q.page, q.limit, Number(count[0].total)),
    };
  }

  private async ownEstudanteBasico(
    id: string,
    actor: Actor,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<{ id: string }[]>(
      'SELECT id FROM estudante WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL',
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
  }

  async detalhe(id: string, actor: Actor, concessao?: Concessao) {
    await this.ownMatricula(id, actor, concessao);
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT m.id,m.codigo,m.estado,m.data_matricula AS "dataMatricula",
              m.data_conclusao AS "dataConclusao",
              m.preco_acordado AS "precoAcordado",m.desconto,
              m.desconto_motivo AS "descontoMotivo",
              (m.preco_acordado - m.desconto)::numeric(14,2) AS "valorLiquido",
              m.motivo_encerramento AS "motivoEncerramento",m.observacoes,
              m.criado_em AS "criadoEm",
              e.id AS "estudanteId",e.numero AS "estudanteNumero",
              e.nome_completo AS "estudanteNome",
              cc.id AS "categoriaId",cc.codigo AS "categoriaCodigo",
              cc.nome AS "categoriaNome",
              cu.id AS "curriculoId",cu.nome AS "curriculoNome",
              p.id AS "pacoteId",p.nome AS "pacoteNome",
              t.id AS "turmaId",t.codigo AS "turmaCodigo",t.ano AS "turmaAno"
       FROM matricula m
       JOIN estudante e ON e.id=m.estudante_id
       JOIN categoria_carta cc ON cc.id=m.categoria_id
       JOIN curriculo cu ON cu.id=m.curriculo_id
       LEFT JOIN pacote p ON p.id=m.pacote_id
       LEFT JOIN matricula_turma mt ON mt.matricula_id=m.id AND mt.saida_em IS NULL
       LEFT JOIN turma t ON t.id=mt.turma_id
       WHERE m.id=$1`,
      [id],
    );
    const r = rows[0];
    return {
      id: r.id,
      codigo: r.codigo,
      estado: r.estado,
      dataMatricula: r.dataMatricula,
      dataConclusao: r.dataConclusao,
      precoAcordado: r.precoAcordado,
      desconto: r.desconto,
      descontoMotivo: r.descontoMotivo,
      valorLiquido: r.valorLiquido,
      motivoEncerramento: r.motivoEncerramento,
      observacoes: r.observacoes,
      criadoEm: r.criadoEm,
      estudante: {
        id: r.estudanteId,
        numero: r.estudanteNumero,
        nomeCompleto: r.estudanteNome,
      },
      categoria: {
        id: r.categoriaId,
        codigo: r.categoriaCodigo,
        nome: r.categoriaNome,
      },
      curriculo: { id: r.curriculoId, nome: r.curriculoNome },
      pacote: r.pacoteId ? { id: r.pacoteId, nome: r.pacoteNome } : null,
      turma: r.turmaId
        ? { id: r.turmaId, codigo: r.turmaCodigo, ano: r.turmaAno }
        : null,
    };
  }

  async editar(
    id: string,
    dto: AtualizarMatriculaDto,
    actor: Actor,
    concessao?: Concessao,
    podeDesconto = false,
  ) {
    const atual = await this.ownMatricula(id, actor, concessao);
    let preco = centavos(atual.precoAcordado);
    if (dto.precoAcordado) preco = centavos(dto.precoAcordado);
    if (dto.pacoteId && !dto.precoAcordado) {
      const pacotes = await this.db.query<{ preco: string }[]>(
        `SELECT preco FROM pacote WHERE id=$1 AND escola_id=$2
         AND categoria_id=$3 AND eliminado_em IS NULL`,
        [dto.pacoteId, actor.escolaId, atual.categoriaId],
      );
      if (!pacotes.length) throw new NotFoundException();
      preco = centavos(pacotes[0].preco);
    }
    const desconto = dto.desconto
      ? centavos(dto.desconto)
      : centavos(atual.desconto);
    const mudaValores =
      dto.precoAcordado != null || dto.desconto != null || dto.pacoteId != null;
    if (mudaValores) {
      const pagos = await this.db.query<{ x: number }[]>(
        `SELECT 1 AS x FROM pagamento p
         JOIN pagamento_alocacao a ON a.pagamento_id=p.id
         JOIN cobranca c ON c.id=a.cobranca_id
         WHERE c.matricula_id=$1 AND p.estado='CONFIRMADO' LIMIT 1`,
        [id],
      );
      if (pagos.length)
        throw new ConflictException({
          codigo: 'MATRICULA_COM_PAGAMENTOS',
          message: 'Não é possível alterar preço/desconto após pagamentos',
        });
    }
    if (desconto > 0 && !podeDesconto)
      throw new ForbiddenException({
        codigo: 'SEM_PERMISSAO',
        message: 'Aplicar desconto exige desconto:aplicar',
      });
    if (desconto > preco)
      throw new UnprocessableEntityException({
        codigo: 'VALIDACAO',
        message: 'O desconto não pode exceder o preço acordado',
      });
    await this.db.transaction(async (m) => {
      await m.query(
        `UPDATE matricula SET pacote_id=COALESCE($2,pacote_id),
           preco_acordado=COALESCE($3,preco_acordado),
           desconto=COALESCE($4,desconto),
           desconto_motivo=COALESCE($5,desconto_motivo),
           observacoes=COALESCE($6,observacoes)
         WHERE id=$1`,
        [
          id,
          dto.pacoteId ?? null,
          dto.precoAcordado ? dinheiro(preco) : null,
          dto.desconto ? dinheiro(desconto) : null,
          dto.descontoMotivo ?? null,
          dto.observacoes ?? null,
        ],
      );
      await this.audit(m, actor, 'matricula.editada', 'matricula', id, dto);
    });
    return this.detalhe(id, actor, concessao);
  }

  private async transitarComManager(
    m: EntityManager,
    row: MatriculaRow,
    novo: string,
    actor: Actor,
    motivo?: string,
    forcar = false,
  ) {
    const permitidos = TRANSICOES[row.estado] ?? [];
    if (!forcar && !permitidos.includes(novo))
      throw new ConflictException({
        codigo: 'MATRICULA_ESTADO_INVALIDO',
        message: `Transição inválida: ${row.estado} → ${novo}`,
      });
    await m.query(
      `UPDATE matricula SET estado=$2,
         data_conclusao=CASE WHEN $2='CONCLUIDA' THEN CURRENT_DATE ELSE data_conclusao END,
         motivo_encerramento=COALESCE($3,motivo_encerramento)
       WHERE id=$1`,
      [row.id, novo, motivo ?? null],
    );
    if (FINAIS.includes(novo)) {
      const motivoSaida = motivo ?? 'MATRICULA_ENCERRADA';
      await m.query(
        `UPDATE matricula_turma SET saida_em=CURRENT_DATE,motivo_saida=$2
         WHERE matricula_id=$1 AND saida_em IS NULL`,
        [row.id, motivoSaida],
      );
      await m.query(
        `UPDATE aula_pratica SET estado='CANCELADA',cancelado_em=now(),
           cancelado_por=$2,motivo_cancelamento=$3
         WHERE matricula_id=$1 AND estado='AGENDADA' AND inicio > now()`,
        [row.id, actor.id, 'Matrícula encerrada automaticamente'],
      );
    }
    if (novo === 'CONCLUIDA') {
      const vivas = await m.query<{ x: number }[]>(
        `SELECT 1 AS x FROM matricula WHERE estudante_id=$1
         AND eliminado_em IS NULL AND estado IN ('PENDENTE','ATIVA','SUSPENSA')
         LIMIT 1`,
        [row.estudanteId],
      );
      if (!vivas.length)
        await m.query(
          `UPDATE estudante SET estado='CONCLUIDO' WHERE id=$1 AND estado='ATIVO'`,
          [row.estudanteId],
        );
    }
    await this.audit(
      m,
      actor,
      `matricula.${novo.toLowerCase()}`,
      'matricula',
      row.id,
      {
        estadoAnterior: row.estado,
        estado: novo,
        motivo: motivo ?? null,
      },
    );
  }

  private async transitar(
    id: string,
    novo: string,
    actor: Actor,
    concessao?: Concessao,
    motivo?: string,
  ) {
    const row = await this.ownMatricula(id, actor, concessao);
    await this.db.transaction((m) =>
      this.transitarComManager(m, row, novo, actor, motivo),
    );
    return this.detalhe(id, actor, concessao);
  }

  ativar(id: string, actor: Actor, concessao?: Concessao) {
    return this.transitar(id, 'ATIVA', actor, concessao);
  }

  reativar(id: string, actor: Actor, concessao?: Concessao) {
    return this.transitar(id, 'ATIVA', actor, concessao);
  }

  suspender(
    id: string,
    dto: SuspenderMatriculaDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    return this.transitar(id, 'SUSPENSA', actor, concessao, dto.motivo);
  }

  concluir(id: string, actor: Actor, concessao?: Concessao) {
    return this.transitar(id, 'CONCLUIDA', actor, concessao);
  }

  cancelar(
    id: string,
    dto: CancelarMatriculaDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    return this.transitar(id, dto.tipo, actor, concessao, dto.motivo);
  }

  async progresso(
    id: string,
    actor: Actor,
    concessao?: Concessao,
  ): Promise<Record<string, unknown> | null> {
    await this.ownMatricula(id, actor, concessao);
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT matricula_id AS "matriculaId",estudante_id AS "estudanteId",
              categoria_id AS "categoriaId",estado,
              aulas_teoricas_minimas AS "aulasTeoricasMinimas",
              aulas_praticas_minimas AS "aulasPraticasMinimas",
              aulas_teoricas_frequentadas AS "aulasTeoricasFrequentadas",
              aulas_praticas_realizadas AS "aulasPraticasRealizadas",
              aulas_praticas_agendadas AS "aulasPraticasAgendadas",
              percentual_teorico AS "percentualTeorico",
              percentual_pratico AS "percentualPratico",
              media_notas AS "mediaNotas",
              exame_teorico_aprovado AS "exameTeoricoAprovado",
              exame_pratico_aprovado AS "examePraticoAprovado",
              processo_carta_estado AS "processoCartaEstado",
              valor_liquido AS "valorLiquido",valor_pago AS "valorPago",
              valor_em_aberto AS "valorEmAberto",
              valor_em_atraso AS "valorEmAtraso"
       FROM vw_progresso_matricula WHERE matricula_id=$1`,
      [id],
    );
    return rows[0] ?? null;
  }

  async processo(id: string, actor: Actor, concessao?: Concessao) {
    await this.ownMatricula(id, actor, concessao);
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT id,estado,numero_processo AS "numeroProcesso",
              data_submissao AS "dataSubmissao",data_emissao AS "dataEmissao",
              data_entrega AS "dataEntrega",observacoes,
              criado_em AS "criadoEm",atualizado_em AS "atualizadoEm"
       FROM processo_carta WHERE matricula_id=$1`,
      [id],
    );
    return rows[0] ?? null;
  }

  async guardarProcesso(
    id: string,
    dto: ProcessoCartaDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    const row = await this.ownMatricula(id, actor, concessao);
    await this.db.transaction(async (m) => {
      await m.query(
        `INSERT INTO processo_carta (escola_id,matricula_id,estado,
           numero_processo,data_submissao,data_emissao,data_entrega,
           observacoes,atualizado_por)
         VALUES ($1,$2,$3,$4,$5,$6,
           COALESCE($7::date,CASE WHEN $3='ENTREGUE' THEN CURRENT_DATE END),
           $8,$9)
         ON CONFLICT (matricula_id) DO UPDATE SET
           estado=EXCLUDED.estado,
           numero_processo=COALESCE(EXCLUDED.numero_processo,processo_carta.numero_processo),
           data_submissao=COALESCE(EXCLUDED.data_submissao,processo_carta.data_submissao),
           data_emissao=COALESCE(EXCLUDED.data_emissao,processo_carta.data_emissao),
           data_entrega=COALESCE(EXCLUDED.data_entrega,processo_carta.data_entrega),
           observacoes=COALESCE(EXCLUDED.observacoes,processo_carta.observacoes),
           atualizado_por=EXCLUDED.atualizado_por`,
        [
          actor.escolaId,
          id,
          dto.estado,
          dto.numeroProcesso ?? null,
          dto.dataSubmissao ?? null,
          dto.dataEmissao ?? null,
          dto.dataEntrega ?? null,
          dto.observacoes ?? null,
          actor.id,
        ],
      );
      await this.audit(
        m,
        actor,
        'processo_carta.atualizado',
        'processo_carta',
        id,
        dto,
      );
      if (dto.estado === 'ENTREGUE' && !FINAIS.includes(row.estado))
        await this.transitarComManager(
          m,
          row,
          'CONCLUIDA',
          actor,
          'Processo da carta entregue',
          true,
        );
    });
    return this.processo(id, actor, concessao);
  }
}
