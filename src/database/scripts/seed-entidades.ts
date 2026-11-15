import { config } from 'dotenv';
import { createHash, randomUUID } from 'node:crypto';
import source from '../database-source';
import { LocalStorageAdapter } from '../../infra/storage/local-storage.adapter';

config({ path: '.env.dev' });

// Dados fictícios, exclusivos da escola criada por `npm run seed`.
const slug = 'autoescola-exemplo';
const marker = 'SEED-ENTIDADES-2026';
const anexoKey = 'seed/estudante/documento-exemplo.pdf';
const documentoKey = 'seed/documentos/declaracao-exemplo.pdf';

function pdfExemplo(): Buffer {
  const conteudo = 'BT /F1 16 Tf 50 780 Td (Documento de demonstracao) Tj ET';
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(conteudo)} >>\nstream\n${conteudo}\nendstream`,
  ];
  let corpo = '%PDF-1.4\n';
  const posicoes = [0];
  for (const [indice, objeto] of objetos.entries()) {
    posicoes.push(Buffer.byteLength(corpo));
    corpo += `${indice + 1} 0 obj\n${objeto}\nendobj\n`;
  }
  const xref = Buffer.byteLength(corpo);
  corpo += `xref\n0 ${posicoes.length}\n0000000000 65535 f \n`;
  corpo += posicoes
    .slice(1)
    .map((posicao) => `${String(posicao).padStart(10, '0')} 00000 n \n`)
    .join('');
  corpo += `trailer\n<< /Size ${posicoes.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(corpo);
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Esta seed de demonstração não pode ser executada em produção',
    );
  }
  if (process.env.STORAGE_ENDPOINT) {
    throw new Error('Esta seed de ficheiros requer armazenamento local');
  }
  const pdf = pdfExemplo();
  const storage = new LocalStorageAdapter(
    process.env.STORAGE_LOCAL_DIR ?? './storage-data',
  );
  await storage.put(anexoKey, pdf, { contentType: 'application/pdf' });
  await storage.put(documentoKey, pdf, { contentType: 'application/pdf' });
  await source.initialize();
  try {
    await source.transaction(async (db) => {
      type Row = { id: string };
      const one = async (sql: string, params: unknown[] = []) =>
        (await db.query<Row[]>(sql, params))[0]?.id;
      const ensure = async (
        table: string,
        key: Record<string, unknown>,
        values: Record<string, unknown>,
      ) => {
        const entries = Object.entries(key);
        const where = entries
          .map(([name], i) => `${name}=$${i + 1}`)
          .join(' AND ');
        const existing = await one(
          `SELECT id FROM ${table} WHERE ${where} LIMIT 1`,
          entries.map(([, value]) => value),
        );
        if (existing) return existing;
        const columns = Object.keys(values);
        return one(
          `INSERT INTO ${table} (${columns.join(',')}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id`,
          Object.values(values),
        );
      };
      const insertOnce = async (
        table: string,
        key: Record<string, unknown>,
        values: Record<string, unknown>,
      ) => {
        const entries = Object.entries(key);
        const columns = Object.keys(values);
        await db.query(
          `INSERT INTO ${table} (${columns.join(',')}) SELECT ${columns.map((_, i) => `$${i + 1}`).join(',')} WHERE NOT EXISTS (SELECT 1 FROM ${table} WHERE ${entries.map(([name], i) => `${name}=$${columns.length + i + 1}`).join(' AND ')})`,
          [...Object.values(values), ...entries.map(([, value]) => value)],
        );
      };

      const escola = await one(
        'SELECT id FROM escola WHERE slug=$1 AND eliminado_em IS NULL',
        [slug],
      );
      if (!escola)
        throw new Error(
          'Execute primeiro npm run seed para criar a escola de exemplo',
        );
      const filial = await one(
        'SELECT id FROM filial WHERE escola_id=$1 AND codigo=$2 AND eliminado_em IS NULL',
        [escola, 'SEDE'],
      );
      const admin = await one(
        'SELECT id FROM utilizador WHERE escola_id=$1 AND email=$2 AND eliminado_em IS NULL',
        [escola, 'admin@autoescola-exemplo.test'],
      );
      const instrutor = await one(
        'SELECT id FROM instrutor WHERE escola_id=$1 AND doc_numero=$2 AND eliminado_em IS NULL',
        [escola, 'EXEMPLO-001'],
      );
      if (!filial || !admin || !instrutor)
        throw new Error('A seed base está incompleta');

      await insertOnce(
        'janela_aula_pratica',
        { escola_id: escola, dia_semana: 1, hora_inicio: '08:00' },
        {
          escola_id: escola,
          dia_semana: 1,
          hora_inicio: '08:00',
          hora_fim: '18:00',
        },
      );
      const permissao = await one(
        'SELECT id FROM permissao ORDER BY codigo LIMIT 1',
      );
      if (!permissao) throw new Error('Catálogo de permissões não encontrado');
      await insertOnce(
        'utilizador_permissao',
        { utilizador_id: admin, permissao_id: permissao },
        {
          utilizador_id: admin,
          permissao_id: permissao,
          efeito: 'ALLOW',
          escopo: 'ESCOLA',
          motivo: marker,
          criado_por: admin,
        },
      );
      const tokenHash = createHash('sha256').update(marker).digest('hex');
      await insertOnce(
        'sessao_refresh_token',
        { token_hash: tokenHash },
        {
          utilizador_id: admin,
          familia_id: randomUUID(),
          token_hash: tokenHash,
          expira_em: '2020-01-01',
          revogado_em: '2020-01-01',
        },
      );
      await insertOnce(
        'auditoria',
        { escola_id: escola, acao: marker },
        {
          escola_id: escola,
          utilizador_id: admin,
          acao: marker,
          entidade: 'escola',
          entidade_id: escola,
        },
      );

      const categoria = await ensure(
        'categoria_carta',
        { escola_id: escola, codigo: 'B' },
        { escola_id: escola, codigo: 'B', nome: 'Ligeiros', descricao: marker },
      );
      const curriculo = await ensure(
        'curriculo',
        { escola_id: escola, nome: 'Currículo B de demonstração' },
        {
          escola_id: escola,
          categoria_id: categoria,
          nome: 'Currículo B de demonstração',
          aulas_teoricas_minimas: 20,
          aulas_praticas_minimas: 10,
        },
      );
      const modulo = await ensure(
        'curriculo_modulo',
        { curriculo_id: curriculo, ordem: 1 },
        {
          escola_id: escola,
          curriculo_id: curriculo,
          ordem: 1,
          nome: 'Código da estrada',
          tipo: 'TEORICO',
          aulas_previstas: 20,
        },
      );
      await ensure(
        'curriculo_modulo',
        { curriculo_id: curriculo, ordem: 2 },
        {
          escola_id: escola,
          curriculo_id: curriculo,
          ordem: 2,
          nome: 'Condução urbana',
          tipo: 'PRATICO',
          aulas_previstas: 10,
        },
      );
      const pacote = await ensure(
        'pacote',
        { escola_id: escola, nome: 'Pacote B de demonstração' },
        {
          escola_id: escola,
          categoria_id: categoria,
          nome: 'Pacote B de demonstração',
          preco: 120000,
          aulas_teoricas_incluidas: 20,
          aulas_praticas_incluidas: 10,
          prestacoes_max: 3,
        },
      );
      await insertOnce(
        'instrutor_categoria',
        { instrutor_id: instrutor, categoria_id: categoria },
        { instrutor_id: instrutor, categoria_id: categoria },
      );
      const funcionario = await ensure(
        'funcionario',
        { escola_id: escola, doc_numero: 'SEED-FUNC-001' },
        {
          escola_id: escola,
          filial_id: filial,
          nome_completo: 'Eva Ferreira',
          cargo: 'Recepcionista',
          doc_tipo: 'OUTRO',
          doc_numero: 'SEED-FUNC-001',
          email: 'eva@autoescola-exemplo.test',
        },
      );
      void funcionario;
      const veiculo = await ensure(
        'veiculo',
        { escola_id: escola, placa: 'SEED-01-26' },
        {
          escola_id: escola,
          filial_id: filial,
          categoria_id: categoria,
          placa: 'SEED-01-26',
          marca: 'Toyota',
          modelo: 'Yaris',
          ano_fabrico: 2023,
          combustivel: 'GASOLINA',
          transmissao: 'MANUAL',
          dupla_comando: true,
          quilometragem_atual: 12000,
        },
      );
      await ensure(
        'veiculo_manutencao',
        { veiculo_id: veiculo, descricao: marker },
        {
          escola_id: escola,
          veiculo_id: veiculo,
          tipo: 'PREVENTIVA',
          descricao: marker,
          custo: 8000,
          quilometragem: 12000,
          criado_por: admin,
        },
      );
      await ensure(
        'veiculo_abastecimento',
        { veiculo_id: veiculo, posto: marker },
        {
          escola_id: escola,
          veiculo_id: veiculo,
          litros: 30,
          valor: 9000,
          quilometragem: 12000,
          posto: marker,
          criado_por: admin,
        },
      );

      let estudante = await one(
        'SELECT id FROM estudante WHERE escola_id=$1 AND doc_numero=$2 AND eliminado_em IS NULL',
        [escola, 'SEED-EST-001'],
      );
      if (!estudante) {
        const [{ numero }] = await db.query<{ numero: number }[]>(
          'SELECT fn_proximo_numero($1,$2) AS numero',
          [escola, 'ESTUDANTE'],
        );
        estudante = await one(
          'INSERT INTO estudante (escola_id,filial_id,numero,nome_completo,data_nascimento,doc_tipo,doc_numero,email,telefone,criado_por) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id',
          [
            escola,
            filial,
            numero,
            'Joana Manuel',
            '2002-04-12',
            'OUTRO',
            'SEED-EST-001',
            'joana@autoescola-exemplo.test',
            '900000001',
            admin,
          ],
        );
      }
      const tipoDocumento = await ensure(
        'tipo_documento',
        { escola_id: escola, aplica_a: 'ESTUDANTE', codigo: 'BI_SEED' },
        {
          escola_id: escola,
          aplica_a: 'ESTUDANTE',
          codigo: 'BI_SEED',
          nome: 'Documento de identificação',
          obrigatorio: true,
        },
      );
      await ensure(
        'anexo',
        {
          escola_id: escola,
          ficheiro_key: 'seed/estudante/documento-exemplo.pdf',
        },
        {
          escola_id: escola,
          tipo_documento_id: tipoDocumento,
          estudante_id: estudante,
          ficheiro_key: 'seed/estudante/documento-exemplo.pdf',
          nome_original: 'documento-exemplo.pdf',
          mime_type: 'application/pdf',
          estado: 'PENDENTE',
          carregado_por: admin,
        },
      );
      const turma = await ensure(
        'turma',
        { escola_id: escola, codigo: 'SEED-B-2026' },
        {
          escola_id: escola,
          filial_id: filial,
          categoria_id: categoria,
          curriculo_id: curriculo,
          instrutor_responsavel_id: instrutor,
          codigo: 'SEED-B-2026',
          nome: 'Turma B de demonstração',
          ano: 2026,
          turno: 'MANHA',
          data_inicio: '2026-11-02',
          data_fim_prevista: '2027-02-28',
          vagas: 20,
          dias_semana: [1, 3, 5],
          hora_inicio: '08:00',
          hora_fim: '10:00',
          estado: 'EM_CURSO',
          criado_por: admin,
        },
      );
      const matricula = await ensure(
        'matricula',
        { escola_id: escola, codigo: 'SEED-MAT-001' },
        {
          escola_id: escola,
          filial_id: filial,
          estudante_id: estudante,
          categoria_id: categoria,
          curriculo_id: curriculo,
          pacote_id: pacote,
          codigo: 'SEED-MAT-001',
          estado: 'ATIVA',
          data_matricula: '2026-11-02',
          preco_acordado: 120000,
          criado_por: admin,
        },
      );
      await ensure(
        'matricula_turma',
        { matricula_id: matricula, turma_id: turma },
        {
          escola_id: escola,
          matricula_id: matricula,
          turma_id: turma,
          entrada_em: '2026-11-02',
          criado_por: admin,
        },
      );
      const aulaTeorica = await ensure(
        'aula_teorica',
        { turma_id: turma, data: '2026-11-09', hora_inicio: '08:00' },
        {
          escola_id: escola,
          turma_id: turma,
          instrutor_id: instrutor,
          modulo_id: modulo,
          data: '2026-11-09',
          hora_inicio: '08:00',
          hora_fim: '09:00',
          tema: 'Sinais de trânsito',
          estado: 'REALIZADA',
          criado_por: admin,
        },
      );
      await ensure(
        'presenca',
        { aula_teorica_id: aulaTeorica, matricula_id: matricula },
        {
          escola_id: escola,
          aula_teorica_id: aulaTeorica,
          matricula_id: matricula,
          estado: 'PRESENTE',
          registado_por: admin,
        },
      );
      const aulaPratica = await ensure(
        'aula_pratica',
        { matricula_id: matricula, inicio: '2026-11-12T08:00:00+01:00' },
        {
          escola_id: escola,
          filial_id: filial,
          matricula_id: matricula,
          instrutor_id: instrutor,
          veiculo_id: veiculo,
          inicio: '2026-11-12T08:00:00+01:00',
          fim: '2026-11-12T08:50:00+01:00',
          estado: 'REALIZADA',
          km_inicial: 12000,
          km_final: 12012,
          criado_por: admin,
        },
      );
      await ensure(
        'avaliacao',
        { matricula_id: matricula, aula_pratica_id: aulaPratica },
        {
          escola_id: escola,
          matricula_id: matricula,
          aula_pratica_id: aulaPratica,
          avaliador_id: instrutor,
          tipo: 'AULA_PRATICA',
          data_avaliacao: '2026-11-12',
          nota: 16,
          nota_maxima: 20,
          resultado: 'APTO',
          criado_por: admin,
        },
      );
      const cobranca = await ensure(
        'cobranca',
        { matricula_id: matricula, tipo: 'PACOTE', numero_prestacao: 1 },
        {
          escola_id: escola,
          filial_id: filial,
          estudante_id: estudante,
          matricula_id: matricula,
          tipo: 'PACOTE',
          descricao: 'Primeira prestação do pacote B',
          numero_prestacao: 1,
          total_prestacoes: 3,
          valor: 40000,
          data_vencimento: '2026-11-15',
          criado_por: admin,
        },
      );
      const pagamento = await ensure(
        'pagamento',
        { escola_id: escola, numero: 'SEED-REC-001' },
        {
          escola_id: escola,
          filial_id: filial,
          estudante_id: estudante,
          numero: 'SEED-REC-001',
          valor_total: 40000,
          metodo: 'NUMERARIO',
          recebido_por: admin,
          idempotency_key: marker,
        },
      );
      await ensure(
        'pagamento_alocacao',
        { pagamento_id: pagamento, cobranca_id: cobranca },
        {
          escola_id: escola,
          pagamento_id: pagamento,
          cobranca_id: cobranca,
          valor: 40000,
        },
      );
      await ensure(
        'despesa',
        { escola_id: escola, descricao: marker },
        {
          escola_id: escola,
          filial_id: filial,
          veiculo_id: veiculo,
          categoria: 'COMBUSTIVEL',
          descricao: marker,
          valor: 9000,
          data_despesa: '2026-11-12',
          criado_por: admin,
        },
      );
      const exame = await ensure(
        'sessao_exame',
        { escola_id: escola, local: marker },
        {
          escola_id: escola,
          filial_id: filial,
          categoria_id: categoria,
          tipo: 'TEORICO',
          data_exame: '2026-12-15',
          hora: '09:00',
          local: marker,
          vagas: 20,
          criado_por: admin,
        },
      );
      await ensure(
        'inscricao_exame',
        { sessao_exame_id: exame, matricula_id: matricula },
        {
          escola_id: escola,
          sessao_exame_id: exame,
          matricula_id: matricula,
          tentativa: 1,
          taxa_valor: 0,
          registado_por: admin,
        },
      );
      await ensure(
        'processo_carta',
        { matricula_id: matricula },
        {
          escola_id: escola,
          matricula_id: matricula,
          estado: 'EM_PREPARACAO',
          observacoes: marker,
          atualizado_por: admin,
        },
      );
      await insertOnce(
        'serie_documental',
        { escola_id: escola, tipo: 'DECLARACAO', ano: 2026 },
        { escola_id: escola, tipo: 'DECLARACAO', ano: 2026, prefixo: 'SEED' },
      );
      await ensure(
        'documento_emitido',
        {
          escola_id: escola,
          tipo: 'DECLARACAO_MATRICULA',
          numero: 'SEED-DOC-001',
        },
        {
          escola_id: escola,
          tipo: 'DECLARACAO_MATRICULA',
          numero: 'SEED-DOC-001',
          estudante_id: estudante,
          matricula_id: matricula,
          ficheiro_key: 'seed/documentos/declaracao-exemplo.pdf',
          hash_sha256: createHash('sha256').update(pdf).digest('hex'),
          gerado_por: admin,
        },
      );
      await db.query(
        'UPDATE documento_emitido SET hash_sha256=$1 WHERE escola_id=$2 AND tipo=$3 AND numero=$4 AND ficheiro_key=$5 AND hash_sha256<>$1',
        [
          createHash('sha256').update(pdf).digest('hex'),
          escola,
          'DECLARACAO_MATRICULA',
          'SEED-DOC-001',
          documentoKey,
        ],
      );
      await ensure(
        'notificacao',
        { escola_id: escola, assunto: marker },
        {
          escola_id: escola,
          utilizador_id: admin,
          canal: 'INTERNA',
          assunto: marker,
          mensagem: 'Dados de demonstração disponíveis.',
          estado: 'LIDA',
          lida_em: '2026-11-14T09:00:00+01:00',
          criado_por: admin,
        },
      );
    });
    process.stdout.write(
      'Dados de demonstração criados para todas as entidades.\n',
    );
  } finally {
    await source.destroy();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(String(error) + '\n');
  process.exitCode = 1;
});
