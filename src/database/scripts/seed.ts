import { config } from 'dotenv';
import { hash } from 'bcrypt';
import source from '../database-source';

config({ path: '.env.dev' });

const ESCOLA_SLUG = 'autoescola-exemplo';
const PLATAFORMA_NOME = 'Administrador da plataforma';
const USUARIOS = [
  {
    nome: 'Ana Martins',
    email: 'admin@autoescola-exemplo.test',
    perfil: 'ADMINISTRADOR',
  },
  {
    nome: 'Bruno Costa',
    email: 'secretaria@autoescola-exemplo.test',
    perfil: 'SECRETARIA',
  },
  {
    nome: 'Carla Silva',
    email: 'financeiro@autoescola-exemplo.test',
    perfil: 'FINANCEIRO',
  },
  {
    nome: 'Daniel Lopes',
    email: 'instrutor@autoescola-exemplo.test',
    perfil: 'INSTRUTOR',
  },
] as const;

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('O seed de exemplo não pode ser executado em produção');
  }

  const senha = process.env.SEED_EXEMPLO_SENHA;
  if (
    !senha ||
    senha.length < 8 ||
    !/[A-Z]/.test(senha) ||
    !/[^A-Za-z0-9]/.test(senha)
  ) {
    throw new Error(
      'Defina SEED_EXEMPLO_SENHA com pelo menos 8 caracteres, uma maiúscula e um caractere especial',
    );
  }

  const plataformaEmail = (
    process.env.PLATAFORMA_ADMIN_EMAIL ?? 'admin@plataforma.test'
  )
    .trim()
    .toLowerCase();
  const plataformaSenha = process.env.PLATAFORMA_ADMIN_SENHA ?? senha;
  if (
    plataformaSenha.length < 8 ||
    !/[A-Z]/.test(plataformaSenha) ||
    !/[^A-Za-z0-9]/.test(plataformaSenha)
  ) {
    throw new Error(
      'PLATAFORMA_ADMIN_SENHA precisa de pelo menos 8 caracteres, uma maiúscula e um caractere especial',
    );
  }

  await source.initialize();
  try {
    const senhaHash = await hash(senha, 12);
    const plataformaSenhaHash = await hash(plataformaSenha, 12);
    await source.transaction(async (manager) => {
      const escolas = await manager.query<{ id: string }[]>(
        'SELECT id FROM escola WHERE slug=$1 AND eliminado_em IS NULL',
        [ESCOLA_SLUG],
      );
      let escolaId = escolas[0]?.id;
      if (!escolaId) {
        const criadas = await manager.query<{ id: string }[]>(
          `INSERT INTO escola (nome,nome_curto,slug,email,estado)
           VALUES ($1,$2,$3,$4,'ATIVA') RETURNING id`,
          [
            'Autoescola Exemplo',
            'Exemplo',
            ESCOLA_SLUG,
            'contato@autoescola-exemplo.test',
          ],
        );
        escolaId = criadas[0].id;
      }

      await manager.query('SELECT fn_provisionar_escola($1)', [escolaId]);

      const filiais = await manager.query<{ id: string }[]>(
        `SELECT id FROM filial WHERE escola_id=$1 AND upper(codigo)='SEDE' AND eliminado_em IS NULL`,
        [escolaId],
      );
      let filialId = filiais[0]?.id;
      if (!filialId) {
        const criadas = await manager.query<{ id: string }[]>(
          `INSERT INTO filial (escola_id,codigo,nome,principal)
           VALUES ($1,'SEDE','Sede',true) RETURNING id`,
          [escolaId],
        );
        filialId = criadas[0].id;
      }

      await manager.query(
        `INSERT INTO subscricao (escola_id,plano_id)
         SELECT $1,id FROM plano WHERE codigo='TESTE'
         AND NOT EXISTS (
           SELECT 1 FROM subscricao WHERE escola_id=$1 AND estado IN ('TESTE','ATIVA','EM_ATRASO')
         )`,
        [escolaId],
      );

      for (const usuario of USUARIOS) {
        const perfis = await manager.query<{ id: string }[]>(
          `SELECT id FROM perfil WHERE escola_id=$1 AND chave=$2 AND eliminado_em IS NULL`,
          [escolaId, usuario.perfil],
        );
        if (!perfis.length)
          throw new Error(`Perfil ${usuario.perfil} não encontrado`);

        const existentes = await manager.query<
          { id: string; escola_id: string | null }[]
        >(
          'SELECT id,escola_id FROM utilizador WHERE email=$1 AND eliminado_em IS NULL',
          [usuario.email],
        );
        if (existentes.length && existentes[0].escola_id !== escolaId) {
          throw new Error(`O email ${usuario.email} pertence a outra escola`);
        }

        let usuarioId = existentes[0]?.id;
        if (!usuarioId) {
          const criados = await manager.query<{ id: string }[]>(
            `INSERT INTO utilizador (escola_id,tipo,nome,email,senha_hash)
             VALUES ($1,'ESCOLA',$2,$3,$4) RETURNING id`,
            [escolaId, usuario.nome, usuario.email, senhaHash],
          );
          usuarioId = criados[0].id;
        }

        await manager.query(
          `INSERT INTO utilizador_perfil (utilizador_id,perfil_id)
           SELECT $1,$2 WHERE NOT EXISTS (
             SELECT 1 FROM utilizador_perfil
             WHERE utilizador_id=$1 AND perfil_id=$2 AND filial_id IS NULL
           )`,
          [usuarioId, perfis[0].id],
        );
        await manager.query(
          `INSERT INTO utilizador_filial (utilizador_id,filial_id)
           VALUES ($1,$2) ON CONFLICT DO NOTHING`,
          [usuarioId, filialId],
        );

        if (usuario.perfil === 'INSTRUTOR') {
          await manager.query(
            `INSERT INTO instrutor
               (escola_id,filial_id,utilizador_id,nome_completo,doc_tipo,doc_numero,email,funcao)
             SELECT $1,$2,$3,$4,'OUTRO','EXEMPLO-001',$5,'PRATICO'
             WHERE NOT EXISTS (
               SELECT 1 FROM instrutor WHERE utilizador_id=$3 AND eliminado_em IS NULL
             )`,
            [escolaId, filialId, usuarioId, usuario.nome, usuario.email],
          );
        }
      }

      const plataformas = await manager.query<{ id: string; tipo: string }[]>(
        'SELECT id,tipo FROM utilizador WHERE email=$1 AND eliminado_em IS NULL',
        [plataformaEmail],
      );
      if (plataformas.length && plataformas[0].tipo !== 'PLATAFORMA') {
        throw new Error(
          `O email ${plataformaEmail} já pertence a um utilizador que não é da plataforma`,
        );
      }
      if (!plataformas.length) {
        await manager.query(
          `INSERT INTO utilizador (tipo,nome,email,senha_hash,ativo,deve_alterar_senha)
           VALUES ('PLATAFORMA',$1,$2,$3,true,true)`,
          [PLATAFORMA_NOME, plataformaEmail, plataformaSenhaHash],
        );
      }
    });

    process.stdout.write(
      `Escola ${ESCOLA_SLUG} e ${USUARIOS.length} utilizadores de exemplo disponíveis.\n`,
    );
    process.stdout.write(
      `Utilizador da plataforma disponível: ${plataformaEmail}\n`,
    );
  } finally {
    await source.destroy();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(String(error) + '\n');
  process.exitCode = 1;
});
