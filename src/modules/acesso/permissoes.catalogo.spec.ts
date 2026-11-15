import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PERMISSOES_CATALOGO } from './permissoes.catalogo';

it('catálogo em código corresponde aos 105 códigos da migração', () => {
  const sql = readFileSync(
    join(process.cwd(), 'src/database/schema.sql'),
    'utf8',
  );
  const block = sql
    .split(
      'INSERT INTO permissao (codigo, modulo, descricao, sensivel) VALUES',
    )[1]
    .split('ON CONFLICT (codigo)')[0];
  const codigos = [...block.matchAll(/\('([^']+)',\s*'[^']+',\s*'/g)].map(
    (match) => match[1],
  );
  expect(codigos).toHaveLength(105);
  expect(PERMISSOES_CATALOGO.map((p) => p.codigo)).toEqual(codigos);
});
