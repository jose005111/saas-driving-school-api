import {
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import { STORAGE_PORT } from '../../infra/storage/storage.port';
import type { StoragePort } from '../../infra/storage/storage.port';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import {
  IMAGEM_CONTENT_TYPE,
  IMAGEM_EXTENSAO,
  detectarImagem,
} from '../../common/utils/imagem';
import {
  AtualizarConfiguracaoDto,
  AtualizarEscolaDto,
  AtualizarIdentidadeDto,
  JanelaDto,
} from './dto/escolas.dto';
import { passoValido, passosEmFalta, horaValida } from './onboarding';

const COLUNAS_IDENTIDADE: Record<string, string> = {
  logo: 'logo_key',
  'logo-escuro': 'logo_escuro_key',
  favicon: 'favicon_key',
  assinatura: 'assinatura_key',
  carimbo: 'carimbo_key',
};

interface IdentidadeRow {
  corPrimaria: string;
  corSecundaria: string | null;
  corDestaque: string | null;
  temaPadrao: string;
  fonte: string;
  cabecalhoDocumentos: string | null;
  rodapeDocumentos: string | null;
  moeda: string;
  fusoHorario: string;
  idioma: string;
  logoKey: string | null;
  logoEscuroKey: string | null;
  faviconKey: string | null;
  assinaturaKey: string | null;
  carimboKey: string | null;
}

type Actor = UtilizadorAutenticado;

@Injectable()
export class EscolasService {
  constructor(
    private readonly db: DataSource,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  private escolaId(actor: Actor): string {
    if (!actor.escolaId) throw new NotFoundException();
    return actor.escolaId;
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

  private async url(key: string | null): Promise<string | null> {
    return key ? this.storage.getSignedUrl(key, 3600) : null;
  }

  private async imagemGuardada(chave: string): Promise<{
    stream: Readable;
    contentType: string;
  }> {
    const extensao = chave.split('.').pop()?.toLowerCase();
    const contentType =
      extensao === 'png'
        ? 'image/png'
        : extensao === 'jpg' || extensao === 'jpeg'
          ? 'image/jpeg'
          : extensao === 'webp'
            ? 'image/webp'
            : 'application/octet-stream';
    return { stream: await this.storage.getStream(chave), contentType };
  }

  async ficheiroIdentidade(tipo: string, actor: Actor) {
    const coluna = COLUNAS_IDENTIDADE[tipo];
    if (!coluna) throw new NotFoundException();
    const rows = await this.db.query<{ chave: string | null }[]>(
      `SELECT ${coluna} AS "chave" FROM escola_identidade WHERE escola_id=$1`,
      [this.escolaId(actor)],
    );
    const chave = rows[0]?.chave;
    if (!chave) throw new NotFoundException();
    return this.imagemGuardada(chave);
  }

  async ficheiroIdentidadePublica(slug: string, tipo: string) {
    if (!['logo', 'logo-escuro', 'favicon'].includes(tipo))
      throw new NotFoundException();
    const coluna = COLUNAS_IDENTIDADE[tipo];
    const rows = await this.db.query<{ chave: string | null }[]>(
      `SELECT i.${coluna} AS "chave" FROM escola e
       JOIN escola_identidade i ON i.escola_id=e.id
       WHERE e.slug=$1 AND e.eliminado_em IS NULL
         AND e.estado IN ('ATIVA','PENDENTE')`,
      [slug],
    );
    const chave = rows[0]?.chave;
    if (!chave) throw new NotFoundException();
    return this.imagemGuardada(chave);
  }

  async obter(actor: Actor) {
    const escolaId = this.escolaId(actor);
    const rows = await this.db.query<
      {
        id: string;
        nome: string;
        nomeCurto: string | null;
        slug: string;
        nif: string | null;
        email: string | null;
        telefone: string | null;
        website: string | null;
        endereco: string | null;
        provincia: string | null;
        municipio: string | null;
        alvaraNumero: string | null;
        alvaraValidade: string | null;
        estado: string;
        onboardingPassos: string[];
        onboardingConcluidoEm: Date | null;
      }[]
    >(
      `SELECT id,nome,nome_curto AS "nomeCurto",slug,nif,email,telefone,website,
              endereco,provincia,municipio,alvara_numero AS "alvaraNumero",
              alvara_validade AS "alvaraValidade",estado,
              onboarding_passos AS "onboardingPassos",
              onboarding_concluido_em AS "onboardingConcluidoEm"
       FROM escola WHERE id=$1 AND eliminado_em IS NULL`,
      [escolaId],
    );
    const escola = rows[0];
    if (!escola) throw new NotFoundException();
    const [identidade, configuracao] = await Promise.all([
      this.identidade(escolaId),
      this.configuracao(escolaId),
    ]);
    return {
      id: escola.id,
      nome: escola.nome,
      nomeCurto: escola.nomeCurto,
      slug: escola.slug,
      nif: escola.nif,
      email: escola.email,
      telefone: escola.telefone,
      website: escola.website,
      endereco: escola.endereco,
      provincia: escola.provincia,
      municipio: escola.municipio,
      alvaraNumero: escola.alvaraNumero,
      alvaraValidade: escola.alvaraValidade,
      estado: escola.estado,
      onboarding: {
        concluido: escola.onboardingConcluidoEm !== null,
        passos: escola.onboardingPassos,
        concluidoEm: escola.onboardingConcluidoEm,
      },
      identidade,
      configuracao,
    };
  }

  async identidade(escolaId: string) {
    const rows = await this.db.query<IdentidadeRow[]>(
      `SELECT cor_primaria AS "corPrimaria",cor_secundaria AS "corSecundaria",
              cor_destaque AS "corDestaque",tema_padrao AS "temaPadrao",fonte,
              cabecalho_documentos AS "cabecalhoDocumentos",
              rodape_documentos AS "rodapeDocumentos",moeda,
              fuso_horario AS "fusoHorario",idioma,
              logo_key AS "logoKey",logo_escuro_key AS "logoEscuroKey",
              favicon_key AS "faviconKey",assinatura_key AS "assinaturaKey",
              carimbo_key AS "carimboKey"
       FROM escola_identidade WHERE escola_id=$1`,
      [escolaId],
    );
    const i = rows[0];
    if (!i) throw new NotFoundException();
    return {
      corPrimaria: i.corPrimaria,
      corSecundaria: i.corSecundaria,
      corDestaque: i.corDestaque,
      temaPadrao: i.temaPadrao,
      fonte: i.fonte,
      cabecalhoDocumentos: i.cabecalhoDocumentos,
      rodapeDocumentos: i.rodapeDocumentos,
      moeda: i.moeda,
      fusoHorario: i.fusoHorario,
      idioma: i.idioma,
      logoUrl: await this.url(i.logoKey),
      logoEscuroUrl: await this.url(i.logoEscuroKey),
      faviconUrl: await this.url(i.faviconKey),
      assinaturaUrl: await this.url(i.assinaturaKey),
      carimboUrl: await this.url(i.carimboKey),
    };
  }

  async atualizar(dto: AtualizarEscolaDto, actor: Actor) {
    const escolaId = this.escolaId(actor);
    await this.db.transaction(async (m) => {
      const rows = await m.query<{ id: string }[]>(
        `UPDATE escola SET
           nome=COALESCE($2,nome),nome_curto=COALESCE($3,nome_curto),
           slug=COALESCE($4,slug),nif=COALESCE($5,nif),email=COALESCE($6,email),
           telefone=COALESCE($7,telefone),website=COALESCE($8,website),
           endereco=COALESCE($9,endereco),provincia=COALESCE($10,provincia),
           municipio=COALESCE($11,municipio),
           alvara_numero=COALESCE($12,alvara_numero),
           alvara_validade=COALESCE($13,alvara_validade)
         WHERE id=$1 AND eliminado_em IS NULL RETURNING id`,
        [
          escolaId,
          dto.nome ?? null,
          dto.nomeCurto ?? null,
          dto.slug ?? null,
          dto.nif ?? null,
          dto.email?.toLowerCase() ?? null,
          dto.telefone ?? null,
          dto.website ?? null,
          dto.endereco ?? null,
          dto.provincia ?? null,
          dto.municipio ?? null,
          dto.alvaraNumero ?? null,
          dto.alvaraValidade ?? null,
        ],
      );
      if (!rows.length) throw new NotFoundException();
      await this.audit(m, actor, 'escola.editada', 'escola', escolaId, dto);
    });
    return this.obter(actor);
  }

  async atualizarIdentidade(dto: AtualizarIdentidadeDto, actor: Actor) {
    const escolaId = this.escolaId(actor);
    await this.db.transaction(async (m) => {
      await m.query(
        `INSERT INTO escola_identidade (escola_id) VALUES ($1) ON CONFLICT (escola_id) DO NOTHING`,
        [escolaId],
      );
      await m.query(
        `UPDATE escola_identidade SET
           cor_primaria=COALESCE($2,cor_primaria),
           cor_secundaria=COALESCE($3,cor_secundaria),
           cor_destaque=COALESCE($4,cor_destaque),
           tema_padrao=COALESCE($5,tema_padrao),
           fonte=COALESCE($6,fonte),
           cabecalho_documentos=COALESCE($7,cabecalho_documentos),
           rodape_documentos=COALESCE($8,rodape_documentos)
         WHERE escola_id=$1`,
        [
          escolaId,
          dto.corPrimaria ?? null,
          dto.corSecundaria ?? null,
          dto.corDestaque ?? null,
          dto.temaPadrao ?? null,
          dto.fonte ?? null,
          dto.cabecalhoDocumentos ?? null,
          dto.rodapeDocumentos ?? null,
        ],
      );
      await this.audit(
        m,
        actor,
        'escola.identidade_editada',
        'escola_identidade',
        escolaId,
        dto,
      );
    });
    return this.identidade(escolaId);
  }

  async guardarFicheiroIdentidade(
    tipo: string,
    ficheiro: Express.Multer.File | undefined,
    actor: Actor,
  ) {
    const escolaId = this.escolaId(actor);
    const coluna = COLUNAS_IDENTIDADE[tipo];
    if (!coluna)
      throw new UnprocessableEntityException({
        codigo: 'PARAMETRO_INVALIDO',
        message: 'Tipo de ficheiro de identidade inválido',
      });
    if (!ficheiro?.buffer)
      throw new UnprocessableEntityException({
        codigo: 'FICHEIRO_INVALIDO',
        message: 'Ficheiro não enviado',
      });
    const formato = detectarImagem(ficheiro.buffer);
    if (!formato)
      throw new UnprocessableEntityException({
        codigo: 'FICHEIRO_INVALIDO',
        message: 'Formato de imagem inválido (use PNG, JPEG ou WEBP)',
      });
    const chave = `escolas/${escolaId}/identidade/${randomUUID()}.${IMAGEM_EXTENSAO[formato]}`;
    await this.storage.put(chave, ficheiro.buffer, {
      contentType: IMAGEM_CONTENT_TYPE[formato],
    });
    const anteriores = await this.db.query<{ key: string | null }[]>(
      `SELECT ${coluna} AS key FROM escola_identidade WHERE escola_id=$1`,
      [escolaId],
    );
    await this.db.transaction(async (m) => {
      await m.query(
        `INSERT INTO escola_identidade (escola_id, ${coluna}) VALUES ($1,$2)
         ON CONFLICT (escola_id) DO UPDATE SET ${coluna}=EXCLUDED.${coluna}`,
        [escolaId, chave],
      );
      await this.audit(
        m,
        actor,
        'escola.identidade_ficheiro',
        'escola_identidade',
        escolaId,
        { tipo },
      );
    });
    const anterior = anteriores[0]?.key;
    if (anterior) await this.storage.delete(anterior).catch(() => undefined);
    return this.identidade(escolaId);
  }

  async removerFicheiroIdentidade(tipo: string, actor: Actor) {
    const escolaId = this.escolaId(actor);
    const coluna = COLUNAS_IDENTIDADE[tipo];
    if (!coluna)
      throw new UnprocessableEntityException({
        codigo: 'PARAMETRO_INVALIDO',
        message: 'Tipo de ficheiro de identidade inválido',
      });
    const anteriores = await this.db.query<{ key: string | null }[]>(
      `SELECT ${coluna} AS key FROM escola_identidade WHERE escola_id=$1`,
      [escolaId],
    );
    if (!anteriores.length) throw new NotFoundException();
    await this.db.transaction(async (m) => {
      await m.query(
        `UPDATE escola_identidade SET ${coluna}=NULL WHERE escola_id=$1`,
        [escolaId],
      );
      await this.audit(
        m,
        actor,
        'escola.identidade_ficheiro_removido',
        'escola_identidade',
        escolaId,
        { tipo },
      );
    });
    const anterior = anteriores[0]?.key;
    if (anterior) await this.storage.delete(anterior).catch(() => undefined);
    return this.identidade(escolaId);
  }

  async configuracao(escolaId: string) {
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT duracao_aula_pratica_min AS "duracaoAulaPraticaMin",
              duracao_aula_teorica_min AS "duracaoAulaTeoricaMin",
              antecedencia_cancelamento_horas AS "antecedenciaCancelamentoHoras",
              agendar_sem_pagamento_em_dia AS "agendarSemPagamentoEmDia",
              nota_maxima AS "notaMaxima",
              nota_minima_aprovacao AS "notaMinimaAprovacao"
       FROM escola_configuracao WHERE escola_id=$1`,
      [escolaId],
    );
    if (!rows.length) throw new NotFoundException();
    return rows[0];
  }

  async atualizarConfiguracao(dto: AtualizarConfiguracaoDto, actor: Actor) {
    const escolaId = this.escolaId(actor);
    await this.db.transaction(async (m) => {
      await m.query(
        `INSERT INTO escola_configuracao (escola_id) VALUES ($1) ON CONFLICT (escola_id) DO NOTHING`,
        [escolaId],
      );
      await m.query(
        `UPDATE escola_configuracao SET
           duracao_aula_pratica_min=COALESCE($2,duracao_aula_pratica_min),
           duracao_aula_teorica_min=COALESCE($3,duracao_aula_teorica_min),
           antecedencia_cancelamento_horas=COALESCE($4,antecedencia_cancelamento_horas),
           agendar_sem_pagamento_em_dia=COALESCE($5,agendar_sem_pagamento_em_dia),
           nota_maxima=COALESCE($6,nota_maxima),
           nota_minima_aprovacao=COALESCE($7,nota_minima_aprovacao)
         WHERE escola_id=$1`,
        [
          escolaId,
          dto.duracaoAulaPraticaMin ?? null,
          dto.duracaoAulaTeoricaMin ?? null,
          dto.antecedenciaCancelamentoHoras ?? null,
          dto.agendarSemPagamentoEmDia ?? null,
          dto.notaMaxima ?? null,
          dto.notaMinimaAprovacao ?? null,
        ],
      );
      await this.audit(
        m,
        actor,
        'escola.configuracao_editada',
        'escola_configuracao',
        escolaId,
        dto,
      );
    });
    return this.configuracao(escolaId);
  }

  async janelas(actor: Actor) {
    const escolaId = this.escolaId(actor);
    return this.db.query<Record<string, unknown>[]>(
      `SELECT id,dia_semana AS "diaSemana",
              to_char(hora_inicio,'HH24:MI') AS "horaInicio",
              to_char(hora_fim,'HH24:MI') AS "horaFim"
       FROM janela_aula_pratica WHERE escola_id=$1
       ORDER BY dia_semana,hora_inicio`,
      [escolaId],
    );
  }

  async substituirJanelas(janelas: JanelaDto[], actor: Actor) {
    const escolaId = this.escolaId(actor);
    for (const janela of janelas)
      if (!horaValida(janela.horaInicio, janela.horaFim))
        throw new UnprocessableEntityException({
          codigo: 'VALIDACAO',
          message: 'A hora de fim deve ser posterior à hora de início',
          detalhes: {
            campos: [{ campo: 'horaFim', mensagem: 'Intervalo inválido' }],
          },
        });
    await this.db.transaction(async (m) => {
      await m.query('DELETE FROM janela_aula_pratica WHERE escola_id=$1', [
        escolaId,
      ]);
      for (const janela of janelas)
        await m.query(
          `INSERT INTO janela_aula_pratica (escola_id,dia_semana,hora_inicio,hora_fim)
           VALUES ($1,$2,$3,$4)`,
          [escolaId, janela.diaSemana, janela.horaInicio, janela.horaFim],
        );
      await this.audit(
        m,
        actor,
        'escola.janelas_substituidas',
        'janela_aula_pratica',
        escolaId,
        { total: janelas.length },
      );
    });
    return this.janelas(actor);
  }

  async concluirPasso(passo: string, actor: Actor) {
    if (!passoValido(passo))
      throw new UnprocessableEntityException({
        codigo: 'PARAMETRO_INVALIDO',
        message: 'Passo de onboarding inválido',
      });
    const escolaId = this.escolaId(actor);
    const rows = await this.db.transaction(async (m) => {
      const updated = await m.query<{ passos: string[] }[]>(
        `UPDATE escola SET onboarding_passos =
           CASE WHEN $2 = ANY(onboarding_passos) THEN onboarding_passos
                ELSE array_append(onboarding_passos,$2) END
         WHERE id=$1 AND eliminado_em IS NULL RETURNING onboarding_passos AS passos`,
        [escolaId, passo],
      );
      if (!updated.length) throw new NotFoundException();
      await this.audit(
        m,
        actor,
        'escola.onboarding_passo',
        'escola',
        escolaId,
        { passo },
      );
      return updated[0].passos;
    });
    return { passos: rows };
  }

  async concluirOnboarding(actor: Actor) {
    const escolaId = this.escolaId(actor);
    const atual = await this.db.query<{ passos: string[] }[]>(
      'SELECT onboarding_passos AS passos FROM escola WHERE id=$1 AND eliminado_em IS NULL',
      [escolaId],
    );
    if (!atual.length) throw new NotFoundException();
    const faltam = passosEmFalta(atual[0].passos);
    if (faltam.length)
      throw new UnprocessableEntityException({
        codigo: 'ONBOARDING_INCOMPLETO',
        message: 'Conclua os passos obrigatórios antes de terminar',
        detalhes: { faltam },
      });
    const rows = await this.db.transaction(async (m) => {
      const updated = await m.query<
        { estado: string; onboardingConcluidoEm: Date; passos: string[] }[]
      >(
        `UPDATE escola SET estado='ATIVA',
           onboarding_concluido_em=COALESCE(onboarding_concluido_em,now())
         WHERE id=$1 AND eliminado_em IS NULL
         RETURNING estado,onboarding_concluido_em AS "onboardingConcluidoEm",
                   onboarding_passos AS passos`,
        [escolaId],
      );
      await this.audit(
        m,
        actor,
        'escola.onboarding_concluido',
        'escola',
        escolaId,
        {},
      );
      return updated[0];
    });
    return {
      estado: rows.estado,
      onboardingConcluidoEm: rows.onboardingConcluidoEm,
      passos: rows.passos,
    };
  }

  async subscricao(actor: Actor) {
    const escolaId = this.escolaId(actor);
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT s.id,s.estado,s.inicio,s.fim,s.proxima_cobranca AS "proximaCobranca",
              p.id AS "planoId",p.codigo AS "planoCodigo",p.nome AS "planoNome",
              p.preco_mensal AS "precoMensal",p.limite_estudantes AS "limiteEstudantes",
              p.limite_utilizadores AS "limiteUtilizadores",p.limite_filiais AS "limiteFiliais"
       FROM subscricao s JOIN plano p ON p.id=s.plano_id
       WHERE s.escola_id=$1 AND s.estado IN ('TESTE','ATIVA','EM_ATRASO')
       ORDER BY s.criado_em DESC LIMIT 1`,
      [escolaId],
    );
    return rows[0] ?? null;
  }

  async identidadePublica(slug: string) {
    const rows = await this.db.query<
      {
        nome: string;
        slug: string;
        corPrimaria: string;
        corSecundaria: string | null;
        corDestaque: string | null;
        temaPadrao: string;
        fonte: string;
        logoKey: string | null;
        logoEscuroKey: string | null;
        faviconKey: string | null;
      }[]
    >(
      `SELECT e.nome,e.slug,i.cor_primaria AS "corPrimaria",
              i.cor_secundaria AS "corSecundaria",i.cor_destaque AS "corDestaque",
              i.tema_padrao AS "temaPadrao",i.fonte,
              i.logo_key AS "logoKey",i.logo_escuro_key AS "logoEscuroKey",
              i.favicon_key AS "faviconKey"
       FROM escola e JOIN escola_identidade i ON i.escola_id=e.id
       WHERE e.slug=$1 AND e.eliminado_em IS NULL
         AND e.estado IN ('ATIVA','PENDENTE')`,
      [slug],
    );
    const e = rows[0];
    if (!e) throw new NotFoundException();
    return {
      nome: e.nome,
      slug: e.slug,
      corPrimaria: e.corPrimaria,
      corSecundaria: e.corSecundaria,
      corDestaque: e.corDestaque,
      temaPadrao: e.temaPadrao,
      fonte: e.fonte,
      logoUrl: await this.url(e.logoKey),
      logoEscuroUrl: await this.url(e.logoEscuroKey),
      faviconUrl: await this.url(e.faviconKey),
    };
  }
}
