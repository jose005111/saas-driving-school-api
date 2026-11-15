import { config } from 'dotenv';
import { hash } from 'bcrypt';
import source from '../database-source';

config({ path: '.env.dev' });
async function main() {
  const email = process.env.PLATAFORMA_ADMIN_EMAIL?.trim().toLowerCase();
  const senha = process.env.PLATAFORMA_ADMIN_SENHA;
  if (!email || !senha)
    throw new Error(
      'Defina PLATAFORMA_ADMIN_EMAIL e PLATAFORMA_ADMIN_SENHA em .env.dev',
    );
  if (senha.length < 8 || !/[A-Z]/.test(senha) || !/[^A-Za-z0-9]/.test(senha))
    throw new Error(
      'A senha precisa de 8 caracteres, uma maiúscula e um caractere especial',
    );
  await source.initialize();
  try {
    const existing = await source.query<{ id: string }[]>(
      'SELECT id FROM utilizador WHERE email=$1 AND eliminado_em IS NULL',
      [email],
    );
    if (existing.length) {
      process.stdout.write('Utilizador já existe.\n');
      return;
    }
    await source.query(
      `INSERT INTO utilizador (tipo,nome,email,senha_hash,ativo,deve_alterar_senha)
       VALUES ('PLATAFORMA','Administrador da plataforma',$1,$2,true,true)`,
      [email, await hash(senha, 12)],
    );
    process.stdout.write('Utilizador da plataforma criado.\n');
  } finally {
    await source.destroy();
  }
}
void main().catch((error) => {
  process.stderr.write(String(error) + '\n');
  process.exitCode = 1;
});
