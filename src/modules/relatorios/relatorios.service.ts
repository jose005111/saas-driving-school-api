import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { filtroFilial } from '../../common/db/consulta';
import type { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { STORAGE_PORT } from '../../infra/storage/storage.port';
import type { StoragePort } from '../../infra/storage/storage.port';
import type { Concessao } from '../acesso/resolver-permissoes';
import { ExcelBuilder } from '../documentos/excel.builder';
import { PdfBuilder, normalizarLogo } from '../documentos/pdf.builder';
import type { ExportarRelatorioQueryDto } from './relatorios.controller';

type Linha = Record<string, string | number | Date | null>;
type Actor = UtilizadorAutenticado;
type Definicao = {
  codigo: string;
  nome: string;
  permissao: string;
  parametros: string[];
  colunas: [string, string][];
};

const definicoes: Definicao[] = [
  {
    codigo: 'ESTUDANTES_LISTAGEM',
    nome: 'Listagem de estudantes',
    permissao: 'estudante:exportar',
    parametros: [
      'search',
      'estado',
      'filialId',
      'categoriaId',
      'turmaId',
      'turmaAno',
      'emAtraso',
    ],
    colunas: [
      ['numero', 'Número'],
      ['nome', 'Estudante'],
      ['documento', 'Documento'],
      ['telefone', 'Telefone'],
      ['estado', 'Estado'],
      ['matricula', 'Matrícula'],
      ['categoria', 'Categoria'],
    ],
  },
  {
    codigo: 'TURMAS_LISTAGEM',
    nome: 'Listagem de turmas',
    permissao: 'turma:exportar',
    parametros: [
      'ano',
      'filialId',
      'categoriaId',
      'estado',
      'turno',
      'instrutorId',
      'comVagas',
      'dataInicioDe',
      'dataInicioAte',
      'dataFimPrevistaDe',
      'dataFimPrevistaAte',
      'minVagasLivres',
      'diaSemana',
      'semInstrutor',
      'search',
    ],
    colunas: [
      ['codigo', 'Código'],
      ['nome', 'Turma'],
      ['ano', 'Ano'],
      ['estado', 'Estado'],
      ['vagas', 'Vagas'],
      ['ocupadas', 'Ocupadas'],
      ['inicio', 'Início'],
    ],
  },
  {
    codigo: 'TURMA_LISTA_ESTUDANTES',
    nome: 'Lista de estudantes da turma',
    permissao: 'turma:exportar',
    parametros: ['turmaId'],
    colunas: [
      ['numero', 'Número'],
      ['nome', 'Estudante'],
      ['documento', 'Documento'],
      ['matricula', 'Matrícula'],
      ['entrada', 'Entrada'],
    ],
  },
  {
    codigo: 'TURMA_PRESENCAS',
    nome: 'Mapa de presenças da turma',
    permissao: 'presenca:ver',
    parametros: ['turmaId'],
    colunas: [
      ['data', 'Data'],
      ['tema', 'Aula'],
      ['numero', 'Número'],
      ['nome', 'Estudante'],
      ['estado', 'Presença'],
    ],
  },
  {
    codigo: 'AULAS_PRATICAS_PERIODO',
    nome: 'Aulas práticas do período',
    permissao: 'aula_pratica:ver',
    parametros: ['de', 'ate', 'instrutorId', 'veiculoId', 'filialId'],
    colunas: [
      ['inicio', 'Início'],
      ['estudante', 'Estudante'],
      ['instrutor', 'Instrutor'],
      ['veiculo', 'Veículo'],
      ['estado', 'Estado'],
    ],
  },
  {
    codigo: 'INSTRUTORES_CARGA',
    nome: 'Carga horária dos instrutores',
    permissao: 'instrutor:ver',
    parametros: ['de', 'ate', 'filialId'],
    colunas: [
      ['instrutor', 'Instrutor'],
      ['aulasTeoricas', 'Aulas teóricas'],
      ['aulasPraticas', 'Aulas práticas'],
      ['horasPraticas', 'Horas práticas'],
    ],
  },
  {
    codigo: 'EXAMES_RESULTADOS',
    nome: 'Resultados de exames',
    permissao: 'exame:ver',
    parametros: ['de', 'ate', 'tipo', 'filialId'],
    colunas: [
      ['data', 'Data'],
      ['tipo', 'Tipo'],
      ['estudante', 'Estudante'],
      ['categoria', 'Categoria'],
      ['resultado', 'Resultado'],
      ['nota', 'Nota'],
    ],
  },
  {
    codigo: 'FROTA_MANUTENCOES',
    nome: 'Manutenções da frota',
    permissao: 'manutencao:ver',
    parametros: ['de', 'ate', 'veiculoId', 'filialId'],
    colunas: [
      ['data', 'Data'],
      ['placa', 'Veículo'],
      ['tipo', 'Tipo'],
      ['descricao', 'Descrição'],
      ['custo', 'Custo'],
    ],
  },
  {
    codigo: 'FINANCEIRO_RECEBIMENTOS',
    nome: 'Recebimentos',
    permissao: 'financeiro_relatorio:ver',
    parametros: ['de', 'ate', 'metodo', 'filialId'],
    colunas: [
      ['data', 'Data'],
      ['numero', 'Recibo'],
      ['estudante', 'Estudante'],
      ['metodo', 'Método'],
      ['valor', 'Valor'],
    ],
  },
  {
    codigo: 'FINANCEIRO_EM_ATRASO',
    nome: 'Cobranças em atraso',
    permissao: 'financeiro_relatorio:ver',
    parametros: ['ate', 'filialId'],
    colunas: [
      ['vencimento', 'Vencimento'],
      ['estudante', 'Estudante'],
      ['descricao', 'Descrição'],
      ['valor', 'Valor'],
      ['saldo', 'Saldo'],
    ],
  },
  {
    codigo: 'FINANCEIRO_DESPESAS',
    nome: 'Despesas',
    permissao: 'financeiro_relatorio:ver',
    parametros: ['de', 'ate', 'categoria', 'filialId'],
    colunas: [
      ['data', 'Data'],
      ['categoria', 'Categoria'],
      ['descricao', 'Descrição'],
      ['fornecedor', 'Fornecedor'],
      ['valor', 'Valor'],
    ],
  },
  {
    codigo: 'FINANCEIRO_RESUMO',
    nome: 'Resumo financeiro',
    permissao: 'financeiro_relatorio:ver',
    parametros: ['de', 'ate', 'filialId'],
    colunas: [
      ['receitas', 'Receitas'],
      ['despesas', 'Despesas'],
      ['emAberto', 'Em aberto'],
      ['emAtraso', 'Em atraso'],
      ['saldo', 'Saldo'],
    ],
  },
];

function validarData(valor?: string) {
  if (!valor) return;
  const data = new Date(`${valor}T00:00:00Z`);
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== valor)
    throw new UnprocessableEntityException({
      codigo: 'VALIDACAO',
      message: 'Data inválida',
    });
}

function subtrairDinheiro(a: string, b: string): string {
  const centimos = (valor: string) => {
    const [inteiro, decimal = ''] = valor.split('.');
    return BigInt(inteiro) * 100n + BigInt(decimal.padEnd(2, '0'));
  };
  const resultado = centimos(a) - centimos(b);
  const absoluto = resultado < 0n ? -resultado : resultado;
  return `${resultado < 0n ? '-' : ''}${absoluto / 100n}.${String(absoluto % 100n).padStart(2, '0')}`;
}

@Injectable()
export class RelatoriosService {
  constructor(
    private readonly db: DataSource,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  catalogo(concessoes: Map<string, Concessao>) {
    const exportar = concessoes.get('relatorio:exportar');
    return definicoes.filter(
      (x) =>
        !!exportar &&
        exportar.escopo !== 'PROPRIO' &&
        concessoes.has(x.permissao) &&
        concessoes.get(x.permissao)?.escopo !== 'PROPRIO',
    );
  }

  async exportar(
    codigo: string,
    q: ExportarRelatorioQueryDto,
    actor: Actor,
    concessoes: Map<string, Concessao>,
  ) {
    const definicao = definicoes.find((x) => x.codigo === codigo);
    if (!definicao) throw new NotFoundException('Relatório não encontrado');
    const concessao = concessoes.get(definicao.permissao);
    const concessaoExportar = concessoes.get('relatorio:exportar');
    if (!concessao)
      throw new ForbiddenException({
        codigo: 'SEM_PERMISSAO',
        message: 'Sem permissão para este relatório',
      });
    if (
      !concessaoExportar ||
      concessao.escopo === 'PROPRIO' ||
      concessaoExportar.escopo === 'PROPRIO'
    )
      throw new ForbiddenException({
        codigo: 'SEM_PERMISSAO',
        message: 'Relatório indisponível neste escopo',
      });
    const escopoEfetivo: Concessao =
      concessao.escopo === 'ESCOLA'
        ? concessaoExportar
        : concessaoExportar.escopo === 'ESCOLA'
          ? concessao
          : {
              ...concessao,
              filiais: (concessao.filiais ?? []).filter((id) =>
                concessaoExportar.filiais?.includes(id),
              ),
            };
    const campos = Object.entries(q).filter(
      ([chave, valor]) => valor !== undefined && chave !== 'formato',
    );
    const desconhecido = campos.find(
      ([chave]) => !definicao.parametros.includes(chave),
    );
    if (desconhecido)
      throw new UnprocessableEntityException({
        codigo: 'VALIDACAO',
        message: `Filtro ${desconhecido[0]} não é válido para este relatório`,
      });
    for (const campo of [
      'de',
      'ate',
      'dataInicioDe',
      'dataInicioAte',
      'dataFimPrevistaDe',
      'dataFimPrevistaAte',
    ] as const)
      validarData(q[campo]);
    if (q.de && q.ate && q.de > q.ate)
      throw new UnprocessableEntityException('Período inválido');
    if (q.dataInicioDe && q.dataInicioAte && q.dataInicioDe > q.dataInicioAte)
      throw new UnprocessableEntityException('Período inválido');
    if (
      q.dataFimPrevistaDe &&
      q.dataFimPrevistaAte &&
      q.dataFimPrevistaDe > q.dataFimPrevistaAte
    )
      throw new UnprocessableEntityException('Período inválido');
    if (
      ['TURMA_LISTA_ESTUDANTES', 'TURMA_PRESENCAS'].includes(codigo) &&
      !q.turmaId
    )
      throw new UnprocessableEntityException('A turma é obrigatória');
    if (
      [
        'AULAS_PRATICAS_PERIODO',
        'INSTRUTORES_CARGA',
        'EXAMES_RESULTADOS',
        'FROTA_MANUTENCOES',
        'FINANCEIRO_RECEBIMENTOS',
        'FINANCEIRO_DESPESAS',
        'FINANCEIRO_RESUMO',
      ].includes(codigo) &&
      (!q.de || !q.ate)
    )
      throw new UnprocessableEntityException('O período é obrigatório');
    const consulta = await this.consulta(codigo, q, actor, escopoEfetivo);
    const [identidade] = await this.db.query<
      {
        nome: string;
        nif: string | null;
        endereco: string | null;
        corPrimaria: string | null;
        cabecalho: string | null;
        rodape: string | null;
        logoKey: string | null;
      }[]
    >(
      `SELECT e.nome,e.nif,e.endereco,i.cor_primaria AS "corPrimaria",i.cabecalho_documentos AS cabecalho,i.rodape_documentos AS rodape,i.logo_key AS "logoKey" FROM escola e LEFT JOIN escola_identidade i ON i.escola_id=e.id WHERE e.id=$1 AND e.eliminado_em IS NULL`,
      [actor.escolaId],
    );
    if (!identidade) throw new NotFoundException('Escola não encontrada');
    const [utilizador] = await this.db.query<{ nome: string }[]>(
      `SELECT nome FROM utilizador WHERE id=$1`,
      [actor.id],
    );
    const logo = identidade.logoKey
      ? await this.storage
          .getBuffer(identidade.logoKey)
          .then(normalizarLogo)
          .catch(() => null)
      : null;
    const escola = { ...identidade, logo };
    const converter = (valor: string | number | Date | null) =>
      valor instanceof Date
        ? new Intl.DateTimeFormat('pt-AO', {
            dateStyle: 'short',
            timeStyle: 'short',
            timeZone: 'Africa/Luanda',
          }).format(valor)
        : valor;
    const matriz = (linha: Linha) =>
      definicao.colunas.map(([chave]) => linha[chave] ?? null);
    const filtros = campos
      .map(([chave, valor]) => `${chave}: ${valor}`)
      .join(' · ');
    let buffer: Buffer;
    if (q.formato === 'xlsx' && consulta.sql) {
      const runner = this.db.createQueryRunner();
      try {
        const stream = await runner.stream(consulta.sql, consulta.params);
        const iterador = async function* () {
          for await (const linha of stream) yield matriz(linha as Linha);
        };
        buffer = await new ExcelBuilder().gerarStream({
          escola,
          titulo: definicao.nome,
          colunas: definicao.colunas.map(([, titulo]) => titulo),
          linhas: iterador(),
          filtros,
          emitente: utilizador?.nome ?? 'Sistema',
        });
      } catch (erro) {
        if (
          erro instanceof Error &&
          erro.message === 'EXPORTACAO_DEMASIADO_GRANDE'
        )
          throw new UnprocessableEntityException({
            codigo: 'EXPORTACAO_DEMASIADO_GRANDE',
            message: 'A exportação excede 50 000 linhas',
          });
        throw erro;
      } finally {
        await runner.release();
      }
    } else {
      const linhas =
        consulta.linhas ??
        (await this.db.query<Linha[]>(consulta.sql!, consulta.params));
      if (linhas.length > 50_000)
        throw new UnprocessableEntityException({
          codigo: 'EXPORTACAO_DEMASIADO_GRANDE',
          message: 'A exportação excede 50 000 linhas',
        });
      const tabela = linhas.map(matriz);
      buffer =
        q.formato === 'pdf'
          ? await new PdfBuilder().gerar({
              escola,
              titulo: definicao.nome,
              linhas: [filtros],
              tabela: {
                colunas: definicao.colunas.map(([, titulo]) => titulo),
                linhas: tabela.map((valores) =>
                  valores.map((x) => String(converter(x) ?? '')),
                ),
              },
              emitente: utilizador?.nome ?? 'Sistema',
            })
          : await new ExcelBuilder().gerar({
              escola,
              titulo: definicao.nome,
              colunas: definicao.colunas.map(([, titulo]) => titulo),
              linhas: tabela,
              filtros,
              emitente: utilizador?.nome ?? 'Sistema',
            });
    }
    return {
      buffer,
      contentType:
        q.formato === 'pdf'
          ? 'application/pdf'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      nome: `${codigo.toLowerCase()}.${q.formato}`,
    };
  }

  private async consulta(
    codigo: string,
    q: ExportarRelatorioQueryDto,
    actor: Actor,
    concessao: Concessao,
  ): Promise<{ sql?: string; params?: unknown[]; linhas?: Linha[] }> {
    const p: unknown[] = [actor.escolaId];
    const parametro = (valor: unknown) => {
      p.push(valor);
      return `$${p.length}`;
    };
    const filial = (coluna: string) => filtroFilial(p, concessao, coluna);
    const filtro = (coluna: string, valor: unknown) =>
      valor === undefined ? '' : ` AND ${coluna}=${parametro(valor)}`;
    const intervalo = (coluna: string, de?: string, ate?: string) =>
      `${de ? ` AND ${coluna}>=${parametro(de)}::date` : ''}${ate ? ` AND ${coluna}<${parametro(ate)}::date + interval '1 day'` : ''}`;
    let sql: string;
    switch (codigo) {
      case 'ESTUDANTES_LISTAGEM':
        sql = `SELECT e.numero,e.nome_completo AS nome,e.doc_numero AS documento,e.telefone,e.estado,m.codigo AS matricula,c.codigo AS categoria FROM estudante e LEFT JOIN LATERAL (SELECT id,codigo,categoria_id FROM matricula WHERE estudante_id=e.id AND eliminado_em IS NULL ORDER BY data_matricula DESC LIMIT 1) m ON true LEFT JOIN categoria_carta c ON c.id=m.categoria_id WHERE e.escola_id=$1 AND e.eliminado_em IS NULL${filial('e.filial_id')}${filtro('e.filial_id', q.filialId)}${filtro('e.estado', q.estado)}${filtro('m.categoria_id', q.categoriaId)}${q.turmaId ? ` AND EXISTS (SELECT 1 FROM matricula_turma mt WHERE mt.matricula_id=m.id AND mt.turma_id=${parametro(q.turmaId)} AND mt.saida_em IS NULL)` : ''}${q.turmaAno ? ` AND EXISTS (SELECT 1 FROM matricula_turma mt JOIN turma t ON t.id=mt.turma_id WHERE mt.matricula_id=m.id AND t.ano=${parametro(q.turmaAno)} AND mt.saida_em IS NULL)` : ''}${q.emAtraso ? ` AND ${q.emAtraso === 'true' ? '' : 'NOT '}EXISTS (SELECT 1 FROM vw_cobranca vc WHERE vc.estudante_id=e.id AND vc.situacao='EM_ATRASO')` : ''}${q.search ? ` AND (e.nome_completo ILIKE ${parametro('%' + q.search + '%')} OR e.doc_numero ILIKE ${parametro('%' + q.search + '%')} OR e.numero::text=${parametro(q.search)})` : ''} ORDER BY e.nome_completo,e.id`;
        break;
      case 'TURMAS_LISTAGEM':
        sql = `SELECT t.codigo,t.nome,t.ano,t.estado,t.vagas,r.vagas_ocupadas AS ocupadas,t.data_inicio AS inicio FROM turma t JOIN vw_turma_resumo r ON r.turma_id=t.id WHERE t.escola_id=$1 AND t.eliminado_em IS NULL${filial('t.filial_id')}${filtro('t.filial_id', q.filialId)}${filtro('t.ano', q.ano)}${filtro('t.estado', q.estado)}${filtro('t.categoria_id', q.categoriaId)}${filtro('t.turno', q.turno)}${filtro('t.instrutor_responsavel_id', q.instrutorId)}${q.comVagas ? ` AND r.vagas_livres${q.comVagas === 'true' ? '>' : '<='}0` : ''}${q.semInstrutor ? ` AND t.instrutor_responsavel_id IS ${q.semInstrutor === 'true' ? '' : 'NOT '}NULL` : ''}${q.minVagasLivres !== undefined ? ` AND r.vagas_livres>=${parametro(q.minVagasLivres)}` : ''}${q.diaSemana ? ` AND ${parametro(q.diaSemana)}=ANY(t.dias_semana)` : ''}${intervalo('t.data_inicio', q.dataInicioDe, q.dataInicioAte)}${intervalo('t.data_fim_prevista', q.dataFimPrevistaDe, q.dataFimPrevistaAte)}${q.search ? ` AND (t.codigo ILIKE ${parametro('%' + q.search + '%')} OR t.nome ILIKE ${parametro('%' + q.search + '%')})` : ''} ORDER BY t.ano DESC,t.codigo,t.id`;
        break;
      case 'TURMA_LISTA_ESTUDANTES':
        sql = `SELECT e.numero,e.nome_completo AS nome,e.doc_numero AS documento,m.codigo AS matricula,mt.entrada_em AS entrada FROM turma t JOIN matricula_turma mt ON mt.turma_id=t.id AND mt.saida_em IS NULL JOIN matricula m ON m.id=mt.matricula_id AND m.eliminado_em IS NULL JOIN estudante e ON e.id=m.estudante_id AND e.eliminado_em IS NULL WHERE t.escola_id=$1 AND t.eliminado_em IS NULL${filial('t.filial_id')}${filtro('t.id', q.turmaId)} ORDER BY e.nome_completo,e.id`;
        break;
      case 'TURMA_PRESENCAS':
        sql = `SELECT a.data,a.tema,e.numero,e.nome_completo AS nome,COALESCE(p.estado,'SEM_REGISTO') AS estado FROM turma t JOIN aula_teorica a ON a.turma_id=t.id AND a.estado<>'CANCELADA' JOIN matricula_turma mt ON mt.turma_id=t.id JOIN matricula m ON m.id=mt.matricula_id AND m.eliminado_em IS NULL JOIN estudante e ON e.id=m.estudante_id AND e.eliminado_em IS NULL LEFT JOIN presenca p ON p.aula_teorica_id=a.id AND p.matricula_id=m.id WHERE t.escola_id=$1 AND t.eliminado_em IS NULL${filial('t.filial_id')}${filtro('t.id', q.turmaId)} AND mt.entrada_em<=a.data AND (mt.saida_em IS NULL OR mt.saida_em>=a.data) ORDER BY a.data,e.nome_completo`;
        break;
      case 'AULAS_PRATICAS_PERIODO':
        sql = `SELECT a.inicio,e.nome_completo AS estudante,i.nome_completo AS instrutor,v.placa AS veiculo,a.estado FROM aula_pratica a JOIN matricula m ON m.id=a.matricula_id JOIN estudante e ON e.id=m.estudante_id JOIN instrutor i ON i.id=a.instrutor_id JOIN veiculo v ON v.id=a.veiculo_id WHERE a.escola_id=$1${filial('a.filial_id')}${filtro('a.filial_id', q.filialId)}${filtro('a.instrutor_id', q.instrutorId)}${filtro('a.veiculo_id', q.veiculoId)}${intervalo('a.inicio', q.de, q.ate)} ORDER BY a.inicio,a.id`;
        break;
      case 'INSTRUTORES_CARGA':
        sql = `SELECT i.nome_completo AS instrutor,(SELECT count(*)::int FROM aula_teorica at JOIN turma t ON t.id=at.turma_id WHERE at.instrutor_id=i.id AND at.estado='REALIZADA'${intervalo('at.data', q.de, q.ate)}) AS "aulasTeoricas",(SELECT count(*)::int FROM aula_pratica ap WHERE ap.instrutor_id=i.id AND ap.estado='REALIZADA'${intervalo('ap.inicio', q.de, q.ate)}) AS "aulasPraticas",(SELECT COALESCE(round(extract(epoch FROM sum(ap.fim-ap.inicio))/3600,2),0)::numeric(10,2) FROM aula_pratica ap WHERE ap.instrutor_id=i.id AND ap.estado='REALIZADA'${intervalo('ap.inicio', q.de, q.ate)}) AS "horasPraticas" FROM instrutor i WHERE i.escola_id=$1 AND i.eliminado_em IS NULL${filial('i.filial_id')}${filtro('i.filial_id', q.filialId)} ORDER BY i.nome_completo,i.id`;
        break;
      case 'EXAMES_RESULTADOS':
        sql = `SELECT s.data_exame AS data,s.tipo,e.nome_completo AS estudante,c.codigo AS categoria,ix.resultado,ix.nota FROM inscricao_exame ix JOIN sessao_exame s ON s.id=ix.sessao_exame_id JOIN matricula m ON m.id=ix.matricula_id JOIN estudante e ON e.id=m.estudante_id JOIN categoria_carta c ON c.id=m.categoria_id WHERE ix.escola_id=$1 AND ix.estado<>'CANCELADO'${filial('m.filial_id')}${filtro('m.filial_id', q.filialId)}${filtro('s.tipo', q.tipo)}${intervalo('s.data_exame', q.de, q.ate)} ORDER BY s.data_exame DESC,e.nome_completo`;
        break;
      case 'FROTA_MANUTENCOES':
        sql = `SELECT vm.data_manutencao AS data,v.placa,vm.tipo,vm.descricao,vm.custo FROM veiculo_manutencao vm JOIN veiculo v ON v.id=vm.veiculo_id AND v.escola_id=vm.escola_id WHERE vm.escola_id=$1${filial('v.filial_id')}${filtro('v.filial_id', q.filialId)}${filtro('vm.veiculo_id', q.veiculoId)}${intervalo('vm.data_manutencao', q.de, q.ate)} ORDER BY vm.data_manutencao DESC,vm.id`;
        break;
      case 'FINANCEIRO_RECEBIMENTOS':
        sql = `SELECT p.data_pagamento AS data,p.numero,e.nome_completo AS estudante,p.metodo,p.valor_total AS valor FROM pagamento p JOIN estudante e ON e.id=p.estudante_id WHERE p.escola_id=$1 AND p.estado='CONFIRMADO'${filial('p.filial_id')}${filtro('p.filial_id', q.filialId)}${filtro('p.metodo', q.metodo)}${intervalo('p.data_pagamento', q.de, q.ate)} ORDER BY p.data_pagamento DESC,p.id`;
        break;
      case 'FINANCEIRO_EM_ATRASO':
        sql = `SELECT c.data_vencimento AS vencimento,e.nome_completo AS estudante,c.descricao,c.valor,c.saldo FROM vw_cobranca c JOIN estudante e ON e.id=c.estudante_id WHERE c.escola_id=$1 AND c.situacao='EM_ATRASO'${filial('c.filial_id')}${filtro('c.filial_id', q.filialId)}${q.ate ? ` AND c.data_vencimento<=${parametro(q.ate)}::date` : ''} ORDER BY c.data_vencimento,c.id`;
        break;
      case 'FINANCEIRO_DESPESAS':
        sql = `SELECT d.data_despesa AS data,d.categoria,d.descricao,d.fornecedor,d.valor FROM despesa d WHERE d.escola_id=$1 AND d.eliminado_em IS NULL${filial('d.filial_id')}${filtro('d.filial_id', q.filialId)}${filtro('d.categoria', q.categoria)}${intervalo('d.data_despesa', q.de, q.ate)} ORDER BY d.data_despesa DESC,d.id`;
        break;
      case 'FINANCEIRO_RESUMO': {
        const escopo = filial('p.filial_id');
        const escolhido = filtro('p.filial_id', q.filialId);
        const periodo = intervalo('p.data_pagamento', q.de, q.ate);
        const pagamentos = await this.db.query<{ total: string }[]>(
          `SELECT COALESCE(sum(p.valor_total),0)::numeric(14,2) AS total FROM pagamento p WHERE p.escola_id=$1 AND p.estado='CONFIRMADO'${escopo}${escolhido}${periodo}`,
          p,
        );
        const dp: unknown[] = [actor.escolaId];
        let sc = filtroFilial(dp, concessao, 'd.filial_id');
        if (q.filialId) {
          dp.push(q.filialId);
          sc += ` AND d.filial_id=$${dp.length}`;
        }
        if (q.de) {
          dp.push(q.de);
          sc += ` AND d.data_despesa >= $${dp.length}::date`;
        }
        if (q.ate) {
          dp.push(q.ate);
          sc += ` AND d.data_despesa <= $${dp.length}::date`;
        }
        const despesas = await this.db.query<{ total: string }[]>(
          `SELECT COALESCE(sum(d.valor),0)::numeric(14,2) AS total FROM despesa d WHERE d.escola_id=$1 AND d.eliminado_em IS NULL${sc}`,
          dp,
        );
        const cp: unknown[] = [actor.escolaId];
        let cs = filtroFilial(cp, concessao, 'c.filial_id');
        if (q.filialId) {
          cp.push(q.filialId);
          cs += ` AND c.filial_id=$${cp.length}`;
        }
        if (q.de) {
          cp.push(q.de);
          cs += ` AND c.data_vencimento >= $${cp.length}::date`;
        }
        if (q.ate) {
          cp.push(q.ate);
          cs += ` AND c.data_vencimento <= $${cp.length}::date`;
        }
        const cobrancas = await this.db.query<
          { aberto: string; atraso: string }[]
        >(
          `SELECT COALESCE(sum(c.saldo) FILTER (WHERE c.estado='ABERTA'),0)::numeric(14,2) AS aberto,COALESCE(sum(c.saldo) FILTER (WHERE c.situacao='EM_ATRASO'),0)::numeric(14,2) AS atraso FROM vw_cobranca c WHERE c.escola_id=$1${cs}`,
          cp,
        );
        const receitas = pagamentos[0].total,
          gastos = despesas[0].total;
        return {
          linhas: [
            {
              receitas,
              despesas: gastos,
              emAberto: cobrancas[0].aberto,
              emAtraso: cobrancas[0].atraso,
              saldo: subtrairDinheiro(receitas, gastos),
            },
          ],
        };
      }
      default:
        throw new NotFoundException('Relatório não encontrado');
    }
    return { sql: `${sql} LIMIT 50001`, params: p };
  }
}
