import { resolverPermissoes } from './resolver-permissoes';

const agora = new Date('2026-01-01T00:00:00Z');
describe('resolverPermissoes', () => {
  it('DENY vence o perfil e ALLOW adiciona uma concessão', () => {
    const mapa = resolverPermissoes({
      grants: [{ codigo: 'x:ver', escopo: 'ESCOLA', filialPerfil: null }],
      excecoes: [
        { codigo: 'x:ver', efeito: 'DENY', escopo: 'PROPRIO', expiraEm: null },
        { codigo: 'y:ver', efeito: 'ALLOW', escopo: 'FILIAL', expiraEm: null },
      ],
      filiaisUtilizador: ['f1'],
      agora,
    });
    expect(mapa.has('x:ver')).toBe(false);
    expect(mapa.get('y:ver')).toEqual({
      codigo: 'y:ver',
      escopo: 'FILIAL',
      filiais: ['f1'],
    });
  });
  it('ignora exceções expiradas e une filiais, prevalecendo escopo largo', () => {
    const mapa = resolverPermissoes({
      grants: [
        { codigo: 'x:ver', escopo: 'ESCOLA', filialPerfil: 'f1' },
        { codigo: 'x:ver', escopo: 'FILIAL', filialPerfil: 'f2' },
        { codigo: 'y:ver', escopo: 'PROPRIO', filialPerfil: null },
        { codigo: 'y:ver', escopo: 'ESCOLA', filialPerfil: null },
      ],
      excecoes: [
        {
          codigo: 'x:ver',
          efeito: 'DENY',
          escopo: 'ESCOLA',
          expiraEm: new Date('2025-01-01'),
        },
      ],
      filiaisUtilizador: [],
      agora,
    });
    expect(mapa.get('x:ver')?.filiais).toEqual(['f1', 'f2']);
    expect(mapa.get('y:ver')?.escopo).toBe('ESCOLA');
  });
});
