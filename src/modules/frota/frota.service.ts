import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { Concessao } from '../acesso/resolver-permissoes';
import { garantirEscopoEscrita } from '../../common/tenant/aplicar-escopo';
import {
  filtroFilial,
  filtroProprio,
  metaPaginacao,
} from '../../common/db/consulta';
import { PaginacaoQueryDto } from '../../common/dto/paginacao-query.dto';
import { STORAGE_PORT } from '../../infra/storage/storage.port';
import type { StoragePort } from '../../infra/storage/storage.port';
import {
  AtualizarVeiculoDto,
  CriarAbastecimentoDto,
  CriarManutencaoDto,
  CriarVeiculoDto,
  VeiculosQueryDto,
} from './dto/frota.dto';

type Actor = UtilizadorAutenticado;

@Injectable()
export class FrotaService {
  constructor(
    private readonly db: DataSource,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  private fotoUrl(key: string | null): Promise<string | null> {
    return key ? this.storage.getSignedUrl(key, 3600) : Promise.resolve(null);
  }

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

  private async ownFilial(
    id: string,
    actor: Actor,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<{ id: string }[]>(
      'SELECT id FROM filial WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL',
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
  }

  private async ownCategoria(
    id: string,
    actor: Actor,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<{ id: string }[]>(
      'SELECT id FROM categoria_carta WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL',
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
  }

  private async proprioVeiculo(
    id: string,
    actor: Actor,
    m: DataSource | EntityManager = this.db,
  ): Promise<boolean> {
    const rows = await m.query<{ x: number }[]>(
      `SELECT 1 AS x FROM aula_pratica ap JOIN instrutor i ON i.id=ap.instrutor_id
       WHERE ap.veiculo_id=$1 AND i.utilizador_id=$2 LIMIT 1`,
      [id, actor.id],
    );
    return rows.length > 0;
  }

  private async ownVeiculo(
    id: string,
    actor: Actor,
    concessao?: Concessao,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<{ id: string; filialId: string }[]>(
      `SELECT id,filial_id AS "filialId" FROM veiculo
       WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
    const row = rows[0];
    if (concessao) {
      let proprio = false;
      if (concessao.escopo === 'PROPRIO')
        proprio = await this.proprioVeiculo(id, actor, m);
      garantirEscopoEscrita(concessao, row.filialId, proprio);
    }
    return row;
  }

  private normalizarPlaca(placa: string): string {
    return placa.replace(/\s+/g, '').toUpperCase();
  }

  async veiculos(q: VeiculosQueryDto, actor: Actor, concessao?: Concessao) {
    if (q.filialId) await this.ownFilial(q.filialId, actor);
    if (q.categoriaId) await this.ownCategoria(q.categoriaId, actor);
    const params: unknown[] = [actor.escolaId];
    let where = 'v.escola_id=$1 AND v.eliminado_em IS NULL';
    where += filtroFilial(params, concessao, 'v.filial_id');
    where += filtroProprio(
      params,
      concessao,
      (indice) =>
        `EXISTS (SELECT 1 FROM aula_pratica ap JOIN instrutor i ON i.id=ap.instrutor_id WHERE ap.veiculo_id=v.id AND i.utilizador_id=$${indice})`,
      actor.id,
    );
    if (q.search) {
      params.push(`%${q.search}%`);
      where += ` AND (v.placa ILIKE $${params.length} OR v.marca ILIKE $${params.length} OR v.modelo ILIKE $${params.length})`;
    }
    if (q.estado) {
      params.push(q.estado);
      where += ` AND v.estado=$${params.length}`;
    }
    if (q.categoriaId) {
      params.push(q.categoriaId);
      where += ` AND v.categoria_id=$${params.length}`;
    }
    if (q.filialId) {
      params.push(q.filialId);
      where += ` AND v.filial_id=$${params.length}`;
    }
    for (const [coluna, valor] of [
      ['combustivel', q.combustivel],
      ['transmissao', q.transmissao],
    ] as const) {
      if (valor) {
        params.push(valor);
        where += ` AND v.${coluna}=$${params.length}`;
      }
    }
    if (q.duplaComando !== undefined) {
      params.push(q.duplaComando === 'true');
      where += ` AND v.dupla_comando=$${params.length}`;
    }
    const [data, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT v.id,v.filial_id AS "filialId",v.categoria_id AS "categoriaId",
                v.placa,v.marca,v.modelo,v.ano_fabrico AS "anoFabrico",v.cor,
                v.combustivel,v.transmissao,v.dupla_comando AS "duplaComando",
                v.chassi,v.quilometragem_atual AS "quilometragemAtual",
                v.data_aquisicao AS "dataAquisicao",v.estado,v.observacoes,v.foto_key AS "fotoKey",
                v.criado_em AS "criadoEm"
         FROM veiculo v WHERE ${where} ORDER BY v.placa
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM veiculo v WHERE ${where}`,
        params,
      ),
    ]);
    const rows = await Promise.all(
      data.map(async ({ fotoKey, ...rest }) => ({
        ...rest,
        fotoUrl: await this.fotoUrl(fotoKey as string | null),
      })),
    );
    return {
      data: rows,
      meta: metaPaginacao(q.page, q.limit, Number(count[0].total)),
    };
  }

  async veiculo(id: string, actor: Actor, concessao?: Concessao) {
    await this.ownVeiculo(id, actor, concessao);
    const rows = await this.db.query<
      (Record<string, unknown> & { fotoKey: string | null })[]
    >(
      `SELECT id,filial_id AS "filialId",categoria_id AS "categoriaId",placa,
              marca,modelo,ano_fabrico AS "anoFabrico",cor,combustivel,
              transmissao,dupla_comando AS "duplaComando",chassi,
              quilometragem_atual AS "quilometragemAtual",
              data_aquisicao AS "dataAquisicao",estado,observacoes,foto_key AS "fotoKey",
              criado_em AS "criadoEm",atualizado_em AS "atualizadoEm"
       FROM veiculo WHERE id=$1`,
      [id],
    );
    const { fotoKey, ...rest } = rows[0];
    return { ...rest, fotoUrl: await this.fotoUrl(fotoKey) };
  }

  async criarVeiculo(
    dto: CriarVeiculoDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownFilial(dto.filialId, actor);
    if (concessao) garantirEscopoEscrita(concessao, dto.filialId, false);
    if (dto.categoriaId) await this.ownCategoria(dto.categoriaId, actor);
    const id = await this.db.transaction(async (m) => {
      const rows = await m.query<{ id: string }[]>(
        `INSERT INTO veiculo (escola_id,filial_id,categoria_id,placa,marca,modelo,
           ano_fabrico,cor,combustivel,transmissao,dupla_comando,chassi,
           quilometragem_atual,data_aquisicao,estado,observacoes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,
           COALESCE($15,'DISPONIVEL'),$16) RETURNING id`,
        [
          actor.escolaId,
          dto.filialId,
          dto.categoriaId ?? null,
          this.normalizarPlaca(dto.placa),
          dto.marca,
          dto.modelo,
          dto.anoFabrico ?? null,
          dto.cor ?? null,
          dto.combustivel ?? null,
          dto.transmissao ?? null,
          dto.duplaComando ?? false,
          dto.chassi ?? null,
          dto.quilometragemAtual ?? 0,
          dto.dataAquisicao ?? null,
          dto.estado ?? null,
          dto.observacoes ?? null,
        ],
      );
      await this.audit(m, actor, 'veiculo.criado', 'veiculo', rows[0].id, dto);
      return rows[0].id;
    });
    return this.veiculo(id, actor, concessao);
  }

  async editarVeiculo(
    id: string,
    dto: AtualizarVeiculoDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownVeiculo(id, actor, concessao);
    if (dto.categoriaId) await this.ownCategoria(dto.categoriaId, actor);
    await this.db.transaction(async (m) => {
      await m.query(
        `UPDATE veiculo SET categoria_id=COALESCE($2,categoria_id),
           placa=COALESCE($3,placa),marca=COALESCE($4,marca),
           modelo=COALESCE($5,modelo),ano_fabrico=COALESCE($6,ano_fabrico),
           cor=COALESCE($7,cor),combustivel=COALESCE($8,combustivel),
           transmissao=COALESCE($9,transmissao),
           dupla_comando=COALESCE($10,dupla_comando),chassi=COALESCE($11,chassi),
           quilometragem_atual=COALESCE($12,quilometragem_atual),
           data_aquisicao=COALESCE($13,data_aquisicao),
           observacoes=COALESCE($14,observacoes)
         WHERE id=$1`,
        [
          id,
          dto.categoriaId ?? null,
          dto.placa ? this.normalizarPlaca(dto.placa) : null,
          dto.marca ?? null,
          dto.modelo ?? null,
          dto.anoFabrico ?? null,
          dto.cor ?? null,
          dto.combustivel ?? null,
          dto.transmissao ?? null,
          dto.duplaComando ?? null,
          dto.chassi ?? null,
          dto.quilometragemAtual ?? null,
          dto.dataAquisicao ?? null,
          dto.observacoes ?? null,
        ],
      );
      await this.audit(m, actor, 'veiculo.editado', 'veiculo', id, dto);
    });
    return this.veiculo(id, actor, concessao);
  }

  async estadoVeiculo(
    id: string,
    estado: string,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownVeiculo(id, actor, concessao);
    await this.db.transaction(async (m) => {
      await m.query('UPDATE veiculo SET estado=$2 WHERE id=$1', [id, estado]);
      await this.audit(m, actor, 'veiculo.estado', 'veiculo', id, { estado });
    });
    return this.veiculo(id, actor, concessao);
  }

  async manutencoes(
    veiculoId: string,
    q: PaginacaoQueryDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownVeiculo(veiculoId, actor, concessao);
    const [data, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT id,tipo,descricao,data_manutencao AS "dataManutencao",custo,
                quilometragem,oficina,proxima_data AS "proximaData",
                proxima_quilometragem AS "proximaQuilometragem",
                criado_por AS "criadoPor",criado_em AS "criadoEm"
         FROM veiculo_manutencao WHERE escola_id=$1 AND veiculo_id=$2
         ORDER BY data_manutencao DESC,criado_em DESC LIMIT $3 OFFSET $4`,
        [actor.escolaId, veiculoId, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM veiculo_manutencao WHERE escola_id=$1 AND veiculo_id=$2`,
        [actor.escolaId, veiculoId],
      ),
    ]);
    return {
      data,
      meta: metaPaginacao(q.page, q.limit, Number(count[0].total)),
    };
  }

  async criarManutencao(
    veiculoId: string,
    dto: CriarManutencaoDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownVeiculo(veiculoId, actor, concessao);
    const id = await this.db.transaction(async (m) => {
      const rows = await m.query<{ id: string }[]>(
        `INSERT INTO veiculo_manutencao (escola_id,veiculo_id,tipo,descricao,
           data_manutencao,custo,quilometragem,oficina,proxima_data,
           proxima_quilometragem,criado_por)
         VALUES ($1,$2,$3,$4,COALESCE($5,CURRENT_DATE),COALESCE($6,0),$7,$8,$9,$10,$11)
         RETURNING id`,
        [
          actor.escolaId,
          veiculoId,
          dto.tipo,
          dto.descricao,
          dto.dataManutencao ?? null,
          dto.custo ?? null,
          dto.quilometragem ?? null,
          dto.oficina ?? null,
          dto.proximaData ?? null,
          dto.proximaQuilometragem ?? null,
          actor.id,
        ],
      );
      await this.audit(
        m,
        actor,
        'veiculo.manutencao_registada',
        'veiculo_manutencao',
        rows[0].id,
        dto,
      );
      return rows[0].id;
    });
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT id,veiculo_id AS "veiculoId",tipo,descricao,
              data_manutencao AS "dataManutencao",custo,quilometragem,oficina,
              proxima_data AS "proximaData",
              proxima_quilometragem AS "proximaQuilometragem",
              criado_por AS "criadoPor",criado_em AS "criadoEm"
       FROM veiculo_manutencao WHERE id=$1`,
      [id],
    );
    return rows[0];
  }

  async abastecimentos(
    veiculoId: string,
    q: PaginacaoQueryDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownVeiculo(veiculoId, actor, concessao);
    const [data, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT id,data_abastecimento AS "dataAbastecimento",litros,valor,
                quilometragem,posto,criado_por AS "criadoPor",
                criado_em AS "criadoEm"
         FROM veiculo_abastecimento WHERE escola_id=$1 AND veiculo_id=$2
         ORDER BY data_abastecimento DESC,criado_em DESC LIMIT $3 OFFSET $4`,
        [actor.escolaId, veiculoId, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM veiculo_abastecimento WHERE escola_id=$1 AND veiculo_id=$2`,
        [actor.escolaId, veiculoId],
      ),
    ]);
    return {
      data,
      meta: metaPaginacao(q.page, q.limit, Number(count[0].total)),
    };
  }

  async criarAbastecimento(
    veiculoId: string,
    dto: CriarAbastecimentoDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownVeiculo(veiculoId, actor, concessao);
    const id = await this.db.transaction(async (m) => {
      const rows = await m.query<{ id: string }[]>(
        `INSERT INTO veiculo_abastecimento (escola_id,veiculo_id,
           data_abastecimento,litros,valor,quilometragem,posto,criado_por)
         VALUES ($1,$2,COALESCE($3,CURRENT_DATE),$4,COALESCE($5,0),$6,$7,$8)
         RETURNING id`,
        [
          actor.escolaId,
          veiculoId,
          dto.dataAbastecimento ?? null,
          dto.litros,
          dto.valor ?? null,
          dto.quilometragem ?? null,
          dto.posto ?? null,
          actor.id,
        ],
      );
      await this.audit(
        m,
        actor,
        'veiculo.abastecimento_registado',
        'veiculo_abastecimento',
        rows[0].id,
        dto,
      );
      return rows[0].id;
    });
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT id,veiculo_id AS "veiculoId",
              data_abastecimento AS "dataAbastecimento",litros,valor,
              quilometragem,posto,criado_por AS "criadoPor",
              criado_em AS "criadoEm"
       FROM veiculo_abastecimento WHERE id=$1`,
      [id],
    );
    return rows[0];
  }
}
