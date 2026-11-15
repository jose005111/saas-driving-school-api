import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import {
  AtivoQueryDto,
  CategoriasQueryDto,
  AtualizarCategoriaDto,
  AtualizarCurriculoDto,
  AtualizarPacoteDto,
  CriarCategoriaDto,
  CriarCurriculoDto,
  CriarPacoteDto,
  CurriculosQueryDto,
  ModuloDto,
  PacotesQueryDto,
} from './dto/formacao.dto';
import { metaPaginacao } from '../../common/db/consulta';

type Actor = UtilizadorAutenticado;

@Injectable()
export class FormacaoService {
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

  private async ownCategoria(
    id: string,
    actor: Actor,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<{ id: string }[]>(
      `SELECT id FROM categoria_carta WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
    return rows[0];
  }

  private async ownCurriculo(
    id: string,
    actor: Actor,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<{ id: string }[]>(
      `SELECT id FROM curriculo WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
    return rows[0];
  }

  private async ownPacote(
    id: string,
    actor: Actor,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<{ id: string }[]>(
      `SELECT id FROM pacote WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
    return rows[0];
  }

  async categorias(q: CategoriasQueryDto, actor: Actor) {
    if (
      q.idadeMinimaDe !== undefined &&
      q.idadeMinimaAte !== undefined &&
      q.idadeMinimaDe > q.idadeMinimaAte
    )
      throw new UnprocessableEntityException(
        'Intervalo de idade mínima inválido',
      );
    const params: unknown[] = [actor.escolaId];
    let where = 'escola_id=$1 AND eliminado_em IS NULL';
    if (q.search) {
      params.push(`%${q.search}%`);
      where += ` AND (nome ILIKE $${params.length} OR codigo ILIKE $${params.length})`;
    }
    if (q.ativo !== undefined) {
      params.push(q.ativo === 'true');
      where += ` AND ativa=$${params.length}`;
    }
    if (q.idadeMinimaDe !== undefined) {
      params.push(q.idadeMinimaDe);
      where += ` AND idade_minima >= $${params.length}`;
    }
    if (q.idadeMinimaAte !== undefined) {
      params.push(q.idadeMinimaAte);
      where += ` AND idade_minima <= $${params.length}`;
    }
    const [data, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT id,codigo,nome,descricao,idade_minima AS "idadeMinima",ativa,
                criado_em AS "criadoEm"
         FROM categoria_carta WHERE ${where} ORDER BY nome
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM categoria_carta WHERE ${where}`,
        params,
      ),
    ]);
    return {
      data,
      meta: metaPaginacao(q.page, q.limit, Number(count[0].total)),
    };
  }

  async categoria(id: string, actor: Actor) {
    await this.ownCategoria(id, actor);
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT id,codigo,nome,descricao,idade_minima AS "idadeMinima",ativa,
              criado_em AS "criadoEm",atualizado_em AS "atualizadoEm"
       FROM categoria_carta WHERE id=$1`,
      [id],
    );
    return rows[0];
  }

  async criarCategoria(dto: CriarCategoriaDto, actor: Actor) {
    const id = await this.db.transaction(async (m) => {
      const rows = await m.query<{ id: string }[]>(
        `INSERT INTO categoria_carta (escola_id,codigo,nome,descricao,idade_minima,ativa)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [
          actor.escolaId,
          dto.codigo,
          dto.nome,
          dto.descricao ?? null,
          dto.idadeMinima ?? 18,
          dto.ativa ?? true,
        ],
      );
      await this.audit(
        m,
        actor,
        'categoria.criada',
        'categoria_carta',
        rows[0].id,
        dto,
      );
      return rows[0].id;
    });
    return this.categoria(id, actor);
  }

  async editarCategoria(id: string, dto: AtualizarCategoriaDto, actor: Actor) {
    await this.ownCategoria(id, actor);
    await this.db.transaction(async (m) => {
      await m.query(
        `UPDATE categoria_carta SET codigo=COALESCE($2,codigo),
           nome=COALESCE($3,nome),descricao=COALESCE($4,descricao),
           idade_minima=COALESCE($5,idade_minima),ativa=COALESCE($6,ativa)
         WHERE id=$1`,
        [
          id,
          dto.codigo ?? null,
          dto.nome ?? null,
          dto.descricao ?? null,
          dto.idadeMinima ?? null,
          dto.ativa ?? null,
        ],
      );
      await this.audit(
        m,
        actor,
        'categoria.editada',
        'categoria_carta',
        id,
        dto,
      );
    });
    return this.categoria(id, actor);
  }

  async eliminarCategoria(id: string, actor: Actor) {
    await this.ownCategoria(id, actor);
    await this.db.transaction(async (m) => {
      const usada = await m.query<{ x: number }[]>(
        `SELECT 1 AS x FROM curriculo WHERE categoria_id=$1 AND eliminado_em IS NULL
         UNION ALL SELECT 1 FROM pacote WHERE categoria_id=$1 AND eliminado_em IS NULL
         UNION ALL SELECT 1 FROM instrutor_categoria WHERE categoria_id=$1
         UNION ALL SELECT 1 FROM veiculo WHERE categoria_id=$1 AND eliminado_em IS NULL
         UNION ALL SELECT 1 FROM turma WHERE categoria_id=$1 AND eliminado_em IS NULL
         UNION ALL SELECT 1 FROM matricula WHERE categoria_id=$1 AND eliminado_em IS NULL
         LIMIT 1`,
        [id],
      );
      if (usada.length)
        throw new ConflictException({
          codigo: 'CATEGORIA_EM_USO',
          message: 'Categoria em uso e não pode ser eliminada',
        });
      await m.query(
        'UPDATE categoria_carta SET eliminado_em=now(),ativa=false WHERE id=$1',
        [id],
      );
      await this.audit(
        m,
        actor,
        'categoria.eliminada',
        'categoria_carta',
        id,
        {},
      );
    });
  }

  async curriculos(q: CurriculosQueryDto, actor: Actor) {
    const params: unknown[] = [actor.escolaId];
    let where = 'c.escola_id=$1 AND c.eliminado_em IS NULL';
    if (q.search) {
      params.push(`%${q.search}%`);
      where += ` AND c.nome ILIKE $${params.length}`;
    }
    if (q.categoriaId) {
      await this.ownCategoria(q.categoriaId, actor);
      params.push(q.categoriaId);
      where += ` AND c.categoria_id=$${params.length}`;
    }
    if (q.ativo !== undefined) {
      params.push(q.ativo === 'true');
      where += ` AND c.ativo=$${params.length}`;
    }
    if (q.vigente !== undefined) {
      const condicao =
        '(c.vigente_desde <= CURRENT_DATE AND (c.vigente_ate IS NULL OR c.vigente_ate >= CURRENT_DATE))';
      where +=
        q.vigente === 'true' ? ` AND ${condicao}` : ` AND NOT ${condicao}`;
    }
    if (q.minAulasTeoricas !== undefined) {
      params.push(q.minAulasTeoricas);
      where += ` AND c.aulas_teoricas_minimas >= $${params.length}`;
    }
    if (q.minAulasPraticas !== undefined) {
      params.push(q.minAulasPraticas);
      where += ` AND c.aulas_praticas_minimas >= $${params.length}`;
    }
    const [data, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT c.id,c.categoria_id AS "categoriaId",cat.codigo AS "categoriaCodigo",
                cat.nome AS "categoriaNome",c.nome,
                c.aulas_teoricas_minimas AS "aulasTeoricasMinimas",
                c.aulas_praticas_minimas AS "aulasPraticasMinimas",
                c.vigente_desde AS "vigenteDesde",c.vigente_ate AS "vigenteAte",
                c.ativo,c.criado_em AS "criadoEm"
         FROM curriculo c JOIN categoria_carta cat ON cat.id=c.categoria_id
         WHERE ${where} ORDER BY c.nome
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM curriculo c WHERE ${where}`,
        params,
      ),
    ]);
    return {
      data,
      meta: metaPaginacao(q.page, q.limit, Number(count[0].total)),
    };
  }

  async curriculo(id: string, actor: Actor) {
    await this.ownCurriculo(id, actor);
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT c.id,c.categoria_id AS "categoriaId",cat.codigo AS "categoriaCodigo",
              cat.nome AS "categoriaNome",c.nome,
              c.aulas_teoricas_minimas AS "aulasTeoricasMinimas",
              c.aulas_praticas_minimas AS "aulasPraticasMinimas",
              c.vigente_desde AS "vigenteDesde",c.vigente_ate AS "vigenteAte",
              c.ativo,c.criado_em AS "criadoEm",c.atualizado_em AS "atualizadoEm"
       FROM curriculo c JOIN categoria_carta cat ON cat.id=c.categoria_id
       WHERE c.id=$1`,
      [id],
    );
    const modulos = await this.db.query<Record<string, unknown>[]>(
      `SELECT id,ordem,nome,tipo,aulas_previstas AS "aulasPrevistas",descricao
       FROM curriculo_modulo WHERE curriculo_id=$1 ORDER BY ordem`,
      [id],
    );
    return { ...rows[0], modulos };
  }

  async criarCurriculo(dto: CriarCurriculoDto, actor: Actor) {
    await this.ownCategoria(dto.categoriaId, actor);
    const id = await this.db.transaction(async (m) => {
      const rows = await m.query<{ id: string }[]>(
        `INSERT INTO curriculo (escola_id,categoria_id,nome,aulas_teoricas_minimas,
           aulas_praticas_minimas,vigente_desde,vigente_ate,ativo)
         VALUES ($1,$2,$3,$4,$5,COALESCE($6,CURRENT_DATE),$7,$8) RETURNING id`,
        [
          actor.escolaId,
          dto.categoriaId,
          dto.nome,
          dto.aulasTeoricasMinimas ?? 0,
          dto.aulasPraticasMinimas ?? 0,
          dto.vigenteDesde ?? null,
          dto.vigenteAte ?? null,
          dto.ativo ?? true,
        ],
      );
      await this.audit(
        m,
        actor,
        'curriculo.criado',
        'curriculo',
        rows[0].id,
        dto,
      );
      return rows[0].id;
    });
    return this.curriculo(id, actor);
  }

  async editarCurriculo(id: string, dto: AtualizarCurriculoDto, actor: Actor) {
    await this.ownCurriculo(id, actor);
    if (dto.categoriaId) await this.ownCategoria(dto.categoriaId, actor);
    await this.db.transaction(async (m) => {
      await m.query(
        `UPDATE curriculo SET categoria_id=COALESCE($2,categoria_id),
           nome=COALESCE($3,nome),
           aulas_teoricas_minimas=COALESCE($4,aulas_teoricas_minimas),
           aulas_praticas_minimas=COALESCE($5,aulas_praticas_minimas),
           vigente_desde=COALESCE($6,vigente_desde),
           vigente_ate=COALESCE($7,vigente_ate),ativo=COALESCE($8,ativo)
         WHERE id=$1`,
        [
          id,
          dto.categoriaId ?? null,
          dto.nome ?? null,
          dto.aulasTeoricasMinimas ?? null,
          dto.aulasPraticasMinimas ?? null,
          dto.vigenteDesde ?? null,
          dto.vigenteAte ?? null,
          dto.ativo ?? null,
        ],
      );
      await this.audit(m, actor, 'curriculo.editado', 'curriculo', id, dto);
    });
    return this.curriculo(id, actor);
  }

  async eliminarCurriculo(id: string, actor: Actor) {
    await this.ownCurriculo(id, actor);
    await this.db.transaction(async (m) => {
      const usada = await m.query<{ x: number }[]>(
        `SELECT 1 AS x FROM matricula WHERE curriculo_id=$1 AND eliminado_em IS NULL
         UNION ALL SELECT 1 FROM turma WHERE curriculo_id=$1 AND eliminado_em IS NULL
         LIMIT 1`,
        [id],
      );
      if (usada.length)
        throw new ConflictException({
          codigo: 'CURRICULO_EM_USO',
          message: 'Currículo em uso e não pode ser eliminado',
        });
      await m.query(
        'UPDATE curriculo SET eliminado_em=now(),ativo=false WHERE id=$1',
        [id],
      );
      await this.audit(m, actor, 'curriculo.eliminado', 'curriculo', id, {});
    });
  }

  async modulos(curriculoId: string, q: AtivoQueryDto, actor: Actor) {
    await this.ownCurriculo(curriculoId, actor);
    const [data, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT id,ordem,nome,tipo,aulas_previstas AS "aulasPrevistas",descricao
         FROM curriculo_modulo WHERE escola_id=$1 AND curriculo_id=$2
         ORDER BY ordem LIMIT $3 OFFSET $4`,
        [actor.escolaId, curriculoId, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM curriculo_modulo WHERE escola_id=$1 AND curriculo_id=$2`,
        [actor.escolaId, curriculoId],
      ),
    ]);
    return {
      data,
      meta: metaPaginacao(q.page, q.limit, Number(count[0].total)),
    };
  }

  async substituirModulos(
    curriculoId: string,
    modulos: ModuloDto[],
    actor: Actor,
  ) {
    await this.ownCurriculo(curriculoId, actor);
    await this.db.transaction(async (m) => {
      await m.query('DELETE FROM curriculo_modulo WHERE curriculo_id=$1', [
        curriculoId,
      ]);
      for (const modulo of modulos)
        await m.query(
          `INSERT INTO curriculo_modulo (escola_id,curriculo_id,ordem,nome,tipo,aulas_previstas,descricao)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [
            actor.escolaId,
            curriculoId,
            modulo.ordem,
            modulo.nome,
            modulo.tipo,
            modulo.aulasPrevistas,
            modulo.descricao ?? null,
          ],
        );
      await this.audit(
        m,
        actor,
        'curriculo.modulos_substituidos',
        'curriculo',
        curriculoId,
        { total: modulos.length },
      );
    });
    return this.curriculo(curriculoId, actor);
  }

  async pacotes(q: PacotesQueryDto, actor: Actor) {
    if (
      q.precoMin !== undefined &&
      q.precoMax !== undefined &&
      Number(q.precoMin) > Number(q.precoMax)
    )
      throw new UnprocessableEntityException('Intervalo de preço inválido');
    const params: unknown[] = [actor.escolaId];
    let where = 'p.escola_id=$1 AND p.eliminado_em IS NULL';
    if (q.search) {
      params.push(`%${q.search}%`);
      where += ` AND p.nome ILIKE $${params.length}`;
    }
    if (q.categoriaId) {
      await this.ownCategoria(q.categoriaId, actor);
      params.push(q.categoriaId);
      where += ` AND p.categoria_id=$${params.length}`;
    }
    if (q.ativo !== undefined) {
      params.push(q.ativo === 'true');
      where += ` AND p.ativo=$${params.length}`;
    }
    if (q.precoMin !== undefined) {
      params.push(q.precoMin);
      where += ` AND p.preco >= $${params.length}::numeric`;
    }
    if (q.precoMax !== undefined) {
      params.push(q.precoMax);
      where += ` AND p.preco <= $${params.length}::numeric`;
    }
    if (q.incluiTaxasExame !== undefined) {
      params.push(q.incluiTaxasExame === 'true');
      where += ` AND p.inclui_taxas_exame=$${params.length}`;
    }
    const [data, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT p.id,p.categoria_id AS "categoriaId",cat.codigo AS "categoriaCodigo",
                cat.nome AS "categoriaNome",p.nome,p.descricao,p.preco,
                p.aulas_teoricas_incluidas AS "aulasTeoricasIncluidas",
                p.aulas_praticas_incluidas AS "aulasPraticasIncluidas",
                p.inclui_taxas_exame AS "incluiTaxasExame",
                p.prestacoes_max AS "prestacoesMax",p.ativo,
                p.criado_em AS "criadoEm"
         FROM pacote p JOIN categoria_carta cat ON cat.id=p.categoria_id
         WHERE ${where} ORDER BY p.nome
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM pacote p WHERE ${where}`,
        params,
      ),
    ]);
    return {
      data,
      meta: metaPaginacao(q.page, q.limit, Number(count[0].total)),
    };
  }

  async pacote(id: string, actor: Actor) {
    await this.ownPacote(id, actor);
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT p.id,p.categoria_id AS "categoriaId",cat.codigo AS "categoriaCodigo",
              cat.nome AS "categoriaNome",p.nome,p.descricao,p.preco,
              p.aulas_teoricas_incluidas AS "aulasTeoricasIncluidas",
              p.aulas_praticas_incluidas AS "aulasPraticasIncluidas",
              p.inclui_taxas_exame AS "incluiTaxasExame",
              p.prestacoes_max AS "prestacoesMax",p.ativo,
              p.criado_em AS "criadoEm",p.atualizado_em AS "atualizadoEm"
       FROM pacote p JOIN categoria_carta cat ON cat.id=p.categoria_id
       WHERE p.id=$1`,
      [id],
    );
    return rows[0];
  }

  async criarPacote(dto: CriarPacoteDto, actor: Actor) {
    await this.ownCategoria(dto.categoriaId, actor);
    const id = await this.db.transaction(async (m) => {
      const rows = await m.query<{ id: string }[]>(
        `INSERT INTO pacote (escola_id,categoria_id,nome,descricao,preco,
           aulas_teoricas_incluidas,aulas_praticas_incluidas,inclui_taxas_exame,
           prestacoes_max,ativo)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [
          actor.escolaId,
          dto.categoriaId,
          dto.nome,
          dto.descricao ?? null,
          dto.preco,
          dto.aulasTeoricasIncluidas ?? 0,
          dto.aulasPraticasIncluidas ?? 0,
          dto.incluiTaxasExame ?? false,
          dto.prestacoesMax ?? 1,
          dto.ativo ?? true,
        ],
      );
      await this.audit(m, actor, 'pacote.criado', 'pacote', rows[0].id, dto);
      return rows[0].id;
    });
    return this.pacote(id, actor);
  }

  async editarPacote(id: string, dto: AtualizarPacoteDto, actor: Actor) {
    await this.ownPacote(id, actor);
    if (dto.categoriaId) await this.ownCategoria(dto.categoriaId, actor);
    await this.db.transaction(async (m) => {
      await m.query(
        `UPDATE pacote SET categoria_id=COALESCE($2,categoria_id),
           nome=COALESCE($3,nome),descricao=COALESCE($4,descricao),
           preco=COALESCE($5,preco),
           aulas_teoricas_incluidas=COALESCE($6,aulas_teoricas_incluidas),
           aulas_praticas_incluidas=COALESCE($7,aulas_praticas_incluidas),
           inclui_taxas_exame=COALESCE($8,inclui_taxas_exame),
           prestacoes_max=COALESCE($9,prestacoes_max),ativo=COALESCE($10,ativo)
         WHERE id=$1`,
        [
          id,
          dto.categoriaId ?? null,
          dto.nome ?? null,
          dto.descricao ?? null,
          dto.preco ?? null,
          dto.aulasTeoricasIncluidas ?? null,
          dto.aulasPraticasIncluidas ?? null,
          dto.incluiTaxasExame ?? null,
          dto.prestacoesMax ?? null,
          dto.ativo ?? null,
        ],
      );
      await this.audit(m, actor, 'pacote.editado', 'pacote', id, dto);
    });
    return this.pacote(id, actor);
  }

  async eliminarPacote(id: string, actor: Actor) {
    await this.ownPacote(id, actor);
    await this.db.transaction(async (m) => {
      const usada = await m.query<{ x: number }[]>(
        `SELECT 1 AS x FROM matricula WHERE pacote_id=$1 AND eliminado_em IS NULL LIMIT 1`,
        [id],
      );
      if (usada.length)
        throw new ConflictException({
          codigo: 'PACOTE_EM_USO',
          message: 'Pacote em uso e não pode ser eliminado',
        });
      await m.query(
        'UPDATE pacote SET eliminado_em=now(),ativo=false WHERE id=$1',
        [id],
      );
      await this.audit(m, actor, 'pacote.eliminado', 'pacote', id, {});
    });
  }
}
