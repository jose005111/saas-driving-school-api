import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { DataSource } from 'typeorm';

class MetadataSource extends DataSource {
  buildForTest(): Promise<void> {
    return this.buildMetadatas();
  }
}

function ficheirosEntidade(diretorio: string): string[] {
  return readdirSync(diretorio, { withFileTypes: true }).flatMap((entrada) => {
    const caminho = join(diretorio, entrada.name);
    return entrada.isDirectory()
      ? ficheirosEntidade(caminho)
      : /\.(entity|view)\.ts$/.test(entrada.name)
        ? [caminho]
        : [];
  });
}

describe('metadados do schema inicial', () => {
  it('regista as 48 tabelas e as quatro views sem conflitos de metadados', async () => {
    const carregar = createRequire(__filename);
    const modulos = ficheirosEntidade(
      join(process.cwd(), 'src', 'modules'),
    ).map((ficheiro) => carregar(ficheiro) as Record<string, unknown>);
    const classes = modulos.flatMap((modulo) =>
      Object.values(modulo).filter(
        (value): value is new () => object => typeof value === 'function',
      ),
    );
    const source = new MetadataSource({ type: 'postgres', entities: classes });
    await source.buildForTest();
    expect(source.entityMetadatas).toHaveLength(52);
    expect(
      source.entityMetadatas.filter((entity) =>
        entity.tableName.startsWith('vw_'),
      ),
    ).toHaveLength(4);
  });
});
