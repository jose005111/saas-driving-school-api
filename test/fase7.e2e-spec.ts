import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import { MemoryStorageAdapter } from '../src/infra/storage/memory-storage.adapter';
import { DashboardService } from '../src/modules/dashboard/dashboard.service';
import { DocumentosService } from '../src/modules/documentos/documentos.service';
import { PdfBuilder } from '../src/modules/documentos/pdf.builder';
import { FinanceiroService } from '../src/modules/financeiro/financeiro.service';
import { NotificacoesService } from '../src/modules/notificacoes/notificacoes.service';
import { RelatoriosService } from '../src/modules/relatorios/relatorios.service';
import type { Concessao } from '../src/modules/acesso/resolver-permissoes';

// Os builders são validados separadamente no runtime Node; este teste verifica
// as consultas e as transações sem depender do resolvedor CommonJS do Jest.
jest.mock('../src/modules/documentos/pdf.builder', () => ({
  PdfBuilder: class {
    gerar() {
      return Promise.resolve(Buffer.from('%PDF-1.4\n%%EOF'));
    }
  },
}));
jest.mock('../src/modules/documentos/excel.builder', () => ({
  ExcelBuilder: class {
    gerar() {
      return Promise.resolve(Buffer.from('PK'));
    }
    async gerarStream(dados: { linhas: AsyncIterable<unknown> }) {
      for await (const _linha of dados.linhas) {
        // Consumir o cursor garante que o PostgreSQL executa a consulta.
        void _linha;
      }
      return Buffer.from('PK');
    }
  },
}));

const dbName = `school_f7_e2e_${process.pid}`;
const connection = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5434),
  user: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD,
};
const grant = (codigo: string): Concessao => ({
  codigo,
  escopo: 'ESCOLA',
  filiais: null,
});

describe('Fase 7: documentos, relatórios, painel e notificações (PostgreSQL real)', () => {
  let admin: Client;
  let adminConnected = false;
  let db: DataSource;
  let escolaId: string;
  let filialId: string;
  let utilizadorId: string;
  let estudanteId: string;
  const storage = new MemoryStorageAdapter();
  const actor = () => ({
    id: utilizadorId,
    escolaId,
    tipo: 'ESCOLA' as const,
    permVersion: 1,
  });

  beforeAll(async () => {
    admin = new Client({ ...connection, database: 'postgres' });
    await admin.connect();
    adminConnected = true;
    await admin.query(`CREATE DATABASE ${dbName}`);
    const schema = new Client({ ...connection, database: dbName });
    await schema.connect();
    try {
      await schema.query(
        readFileSync(join(process.cwd(), 'src/database/schema.sql'), 'utf8'),
      );
    } finally {
      await schema.end();
    }
    db = new DataSource({
      type: 'postgres',
      host: connection.host,
      port: connection.port,
      username: connection.user,
      password: connection.password,
      database: dbName,
    });
    await db.initialize();
    const [escola] = await db.query<Array<{ id: string }>>(
      `INSERT INTO escola (nome,slug,estado) VALUES ('Escola F7','escola-f7','ATIVA') RETURNING id`,
    );
    escolaId = escola.id;
    await db.query(`INSERT INTO escola_identidade (escola_id) VALUES ($1)`, [
      escolaId,
    ]);
    const [filial] = await db.query<Array<{ id: string }>>(
      `INSERT INTO filial (escola_id,codigo,nome,principal) VALUES ($1,'SEDE','Sede',true) RETURNING id`,
      [escolaId],
    );
    filialId = filial.id;
    const [utilizador] = await db.query<Array<{ id: string }>>(
      `INSERT INTO utilizador (escola_id,nome,email,senha_hash) VALUES ($1,'Operador F7','f7@example.test','teste') RETURNING id`,
      [escolaId],
    );
    utilizadorId = utilizador.id;
    const [estudante] = await db.query<Array<{ id: string }>>(
      `INSERT INTO estudante (escola_id,filial_id,numero,nome_completo,doc_tipo,doc_numero)
       VALUES ($1,$2,1,'Estudante Teste','BI','000000000LA000') RETURNING id`,
      [escolaId, filialId],
    );
    estudanteId = estudante.id;
  }, 60_000);

  afterAll(async () => {
    if (db?.isInitialized) await db.destroy();
    if (adminConnected) {
      await admin.query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1`,
        [dbName],
      );
      await admin.query(`DROP DATABASE IF EXISTS ${dbName}`);
      await admin.end();
    }
  });

  it('consulta indicadores sem sair da escola', async () => {
    const painel = await new DashboardService(db).obter(
      actor(),
      grant('dashboard:ver'),
    );
    expect(painel.indicadores.estudantesAtivos).toBe(1);
    expect(painel.hoje).toEqual([]);
  });

  it('gera, descarrega e anula uma ficha PDF', async () => {
    const service = new DocumentosService(db, storage, new PdfBuilder());
    const gerado = await service.gerar(
      { tipo: 'FICHA_ESTUDANTE', estudanteId },
      actor(),
      grant('documento:gerar'),
    );
    expect(gerado.ficheiro.subarray(0, 5).toString()).toBe('%PDF-');
    const descarregado = await service.ficheiro(
      gerado.id,
      actor(),
      grant('documento:ver'),
    );
    expect(descarregado.ficheiro.equals(gerado.ficheiro)).toBe(true);
    expect(
      await service.anular(
        gerado.id,
        'Teste',
        actor(),
        grant('documento:anular'),
      ),
    ).toEqual({ id: gerado.id, estado: 'ANULADO' });
  });

  it('guarda e lê um comprovativo de pagamento', async () => {
    const [pagamento] = await db.query<Array<{ id: string }>>(
      `INSERT INTO pagamento (escola_id,filial_id,estudante_id,numero,valor_total,metodo,recebido_por)
       VALUES ($1,$2,$3,'REC-2026-000001',100,'NUMERARIO',$4) RETURNING id`,
      [escolaId, filialId, estudanteId, utilizadorId],
    );
    const service = new FinanceiroService(db, storage);
    const ficheiro = Buffer.from('%PDF-1.4\n%%EOF');
    const carregado = await service.carregarComprovativo(
      pagamento.id,
      {
        buffer: ficheiro,
        size: ficheiro.length,
        originalname: 'teste.pdf',
      } as Express.Multer.File,
      actor(),
      grant('pagamento:registar'),
    );
    expect(carregado.temComprovativo).toBe(true);
    const lido = await service.ficheiroComprovativo(
      pagamento.id,
      actor(),
      grant('pagamento:ver'),
    );
    expect(lido.ficheiro.equals(ficheiro)).toBe(true);
  });

  it('envia e marca notificações internas de um utilizador', async () => {
    const service = new NotificacoesService(db);
    const enviada = await service.enviar(
      { canal: 'INTERNA', utilizadorId, mensagem: 'Teste interno' },
      actor(),
      grant('notificacao:enviar'),
    );
    const lista = await service.listar(
      { page: 1, limit: 10, ordem: 'desc', naoLidas: 'true' },
      actor(),
    );
    expect(lista.data.some((item) => item.id === enviada.id)).toBe(true);
    await service.marcarLida(String(enviada.id), actor());
    expect(
      (
        await service.listar(
          { page: 1, limit: 10, ordem: 'desc', naoLidas: 'true' },
          actor(),
        )
      ).meta.total,
    ).toBe(0);
  });

  it('executa as 12 consultas e entrega o resultado ao builder XLSX', async () => {
    const service = new RelatoriosService(db, storage);
    const concessoes = new Map<string, Concessao>();
    for (const codigo of [
      'relatorio:exportar',
      'financeiro_relatorio:ver',
      'estudante:exportar',
      'turma:exportar',
      'presenca:ver',
      'aula_pratica:ver',
      'instrutor:ver',
      'exame:ver',
      'manutencao:ver',
    ])
      concessoes.set(codigo, grant(codigo));
    const catalogo = service.catalogo(concessoes);
    expect(catalogo).toHaveLength(12);
    for (const relatorio of catalogo) {
      const q = {
        formato: 'xlsx' as const,
        ...(relatorio.parametros.includes('turmaId')
          ? { turmaId: '00000000-0000-4000-8000-000000000001' }
          : {}),
        ...(relatorio.parametros.includes('de') ? { de: '2026-01-01' } : {}),
        ...(relatorio.parametros.includes('ate') ? { ate: '2026-12-31' } : {}),
      };
      const saida = await service.exportar(
        relatorio.codigo,
        q,
        actor(),
        concessoes,
      );
      expect(saida.buffer.subarray(0, 2).toString()).toBe('PK');
    }
  }, 60_000);
});
