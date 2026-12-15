import { Client } from 'pg';
import { config } from 'dotenv';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn, ChildProcess } from 'node:child_process';
import { hash } from 'bcrypt';
import request from 'supertest';

interface TokenResponse {
  accessToken: string;
}
interface ProvisionResponse {
  id: string;
  filialId: string;
  administradorId: string;
  senhaTemporaria: string;
}
interface MeResponse {
  escola: { id: string };
  permissoes: unknown[];
}
interface ProfilesResponse {
  data: { id: string; chave: string }[];
}
interface UsersResponse {
  data: { id: string }[];
}
interface CreatedUserResponse {
  id: string;
  senhaTemporaria: string;
}
interface ErrorResponse {
  codigo: string;
}
function jsonBody<T>(response: request.Response): T {
  return response.body as T;
}
function cookieValue(response: request.Response): string {
  const raw: unknown = response.headers['set-cookie'];
  const first: unknown = Array.isArray(raw) ? raw[0] : raw;
  return String(first).split(';')[0];
}

config({ path: '.env.dev', quiet: true });
const dbName = `school_phase1_e2e_${process.pid}`;
const connection = {
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5434),
  user: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD,
};

describe('Fase 1: RBAC e isolamento (PostgreSQL real)', () => {
  let app: ChildProcess;
  let admin: Client;
  let db: Client;
  const port = 32000 + (process.pid % 1000);
  const baseUrl = `http://127.0.0.1:${port}`;
  const platformEmail = 'platform-e2e@example.test';
  const platformPassword = 'Strong!Pass123';
  beforeAll(async () => {
    admin = new Client({ ...connection, database: 'postgres' });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${dbName}`);
    db = new Client({ ...connection, database: dbName });
    await db.connect();
    await db.query(
      readFileSync(join(process.cwd(), 'src/database/schema.sql'), 'utf8'),
    );
    await db.query(
      `INSERT INTO utilizador (tipo,nome,email,senha_hash) VALUES ('PLATAFORMA','Teste',$1,$2)`,
      [platformEmail, await hash(platformPassword, 4)],
    );
    app = spawn(process.execPath, ['dist/main.js'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'test',
        DB_NAME: dbName,
        PORT: String(port),
      },
      stdio: 'ignore',
    });
    for (let attempt = 0; attempt < 100; attempt++) {
      if (app.exitCode !== null)
        throw new Error(`API terminou com código ${app.exitCode}`);
      try {
        await request(baseUrl).get('/api/v1/saude').expect(200);
        break;
      } catch {
        if (attempt === 99) throw new Error('API não iniciou em 10 segundos');
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
  }, 60_000);
  afterAll(async () => {
    if (app && app.exitCode === null) {
      app.kill('SIGTERM');
      await new Promise<void>((resolve) => app.once('exit', () => resolve()));
    }
    await db?.end();
    if (admin) {
      await admin.query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1`,
        [dbName],
      );
      await admin.query(`DROP DATABASE IF EXISTS ${dbName}`);
      await admin.end();
    }
  });
  it('isola escolas, impõe RBAC e roda refresh tokens', async () => {
    const server = baseUrl;
    const platform = await request(server)
      .post('/api/v1/auth/login')
      .send({ email: platformEmail, senha: platformPassword })
      .expect(200);
    const platformToken = jsonBody<TokenResponse>(platform).accessToken;
    const provision = async (slug: string) => {
      const response = await request(server)
        .post('/api/v1/plataforma/escolas')
        .set('Authorization', `Bearer ${platformToken}`)
        .send({
          nome: slug,
          slug,
          filial: { codigo: 'SEDE', nome: 'Sede' },
          administrador: {
            nome: 'Administrador',
            email: `${slug}@example.test`,
          },
        })
        .expect(201);
      return jsonBody<ProvisionResponse>(response);
    };
    const a = await provision('escola-a-e2e');
    const b = await provision('escola-b-e2e');
    const loginA = await request(server)
      .post('/api/v1/auth/login')
      .send({ email: 'escola-a-e2e@example.test', senha: a.senhaTemporaria })
      .expect(200);
    const tokenA = jsonBody<TokenResponse>(loginA).accessToken;
    const loginB = await request(server)
      .post('/api/v1/auth/login')
      .send({ email: 'escola-b-e2e@example.test', senha: b.senhaTemporaria })
      .expect(200);
    const tokenB = jsonBody<TokenResponse>(loginB).accessToken;
    const cookieA = cookieValue(loginA);
    const estudante = await db.query<{ id: string }>(
      `INSERT INTO estudante (escola_id,filial_id,numero,nome_completo,doc_numero)
       VALUES ($1,$2,1,'Estudante F8','F8BI001') RETURNING id`,
      [a.id, a.filialId],
    );
    const estudanteId = estudante.rows[0].id;
    const ficha = await request(server)
      .post('/api/v1/documentos/gerar')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ tipo: 'FICHA_ESTUDANTE', estudanteId })
      .expect(201);
    expect(ficha.headers['content-type']).toContain('application/pdf');
    const pdf: unknown = ficha.body;
    expect(Buffer.isBuffer(pdf)).toBe(true);
    if (Buffer.isBuffer(pdf))
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    const documentoId = String(ficha.headers['x-documento-id']);
    await request(server)
      .get(`/api/v1/documentos/${documentoId}/ficheiro`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(404);
    await request(server)
      .get(`/api/v1/estudantes/${estudanteId}/documentos-emitidos`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(404);
    await request(server)
      .get('/api/v1/dashboard')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    const me = await request(server)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(jsonBody<MeResponse>(me).escola.id).toBe(a.id);
    expect(jsonBody<MeResponse>(me).permissoes.length).toBe(105);
    const profiles = await request(server)
      .get('/api/v1/perfis')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    const profileData = jsonBody<ProfilesResponse>(profiles).data;
    expect(profileData).toHaveLength(8);
    const profileB = await db.query<{ id: string }>(
      `SELECT id FROM perfil WHERE escola_id=$1 AND chave='SECRETARIA'`,
      [b.id],
    );
    await request(server)
      .get(`/api/v1/perfis/${profileB.rows[0].id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(404);
    await request(server)
      .patch(`/api/v1/perfis/${profileB.rows[0].id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ nome: 'Invasão' })
      .expect(404);
    await request(server)
      .get(`/api/v1/utilizadores/${b.administradorId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(404);
    await request(server)
      .patch(`/api/v1/utilizadores/${b.administradorId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ nome: 'Invasão' })
      .expect(404);
    await request(server)
      .put(`/api/v1/utilizadores/${b.administradorId}/filiais`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ filiais: [] })
      .expect(404);
    await request(server)
      .delete(`/api/v1/perfis/${profileB.rows[0].id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(404);
    const users = await request(server)
      .get('/api/v1/utilizadores')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(jsonBody<UsersResponse>(users).data.map((u) => u.id)).not.toContain(
      b.administradorId,
    );

    const secretary = profileData.find((p) => p.chave === 'SECRETARIA')!;
    const created = await request(server)
      .post('/api/v1/utilizadores')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        nome: 'Secretária',
        email: 'secretaria-a-e2e@example.test',
        perfis: [{ perfilId: secretary.id }],
        filiais: [a.filialId],
      })
      .expect(201);
    const createdBody = jsonBody<CreatedUserResponse>(created);
    const lowLogin = await request(server)
      .post('/api/v1/auth/login')
      .send({
        email: 'secretaria-a-e2e@example.test',
        senha: createdBody.senhaTemporaria,
      })
      .expect(200);
    const lowToken = jsonBody<TokenResponse>(lowLogin).accessToken;
    await request(server)
      .get('/api/v1/relatorios')
      .set('Authorization', `Bearer ${lowToken}`)
      .expect(403);
    await request(server)
      .post('/api/v1/perfis')
      .set('Authorization', `Bearer ${lowToken}`)
      .send({ nome: 'Escalada', permissoes: [] })
      .expect(403);
    await request(server)
      .put(`/api/v1/utilizadores/${createdBody.id}/filiais`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ filiais: [a.filialId] })
      .expect(200);
    const stale = await request(server)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${lowToken}`)
      .expect(401);
    expect(jsonBody<ErrorResponse>(stale).codigo).toBe('TOKEN_DESATUALIZADO');

    const rotated = await request(server)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookieA)
      .expect(200);
    const nextCookie = cookieValue(rotated);
    const replay = await request(server)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookieA)
      .expect(401);
    expect(jsonBody<ErrorResponse>(replay).codigo).toBe('SESSAO_REVOGADA');
    await request(server)
      .post('/api/v1/auth/refresh')
      .set('Cookie', nextCookie)
      .expect(401);
    for (let i = 0; i < 5; i++)
      await request(server)
        .post('/api/v1/auth/login')
        .send({ email: 'unknown-e2e@example.test', senha: 'Wrong!Pass123' })
        .expect(401);
    await request(server)
      .post('/api/v1/auth/login')
      .send({ email: 'unknown-e2e@example.test', senha: 'Wrong!Pass123' })
      .expect(429);
  }, 60_000);
});
