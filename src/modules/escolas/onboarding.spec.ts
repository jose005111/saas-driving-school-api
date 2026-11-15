import {
  PASSOS_OBRIGATORIOS,
  PASSOS_ONBOARDING,
  horaValida,
  passoValido,
  passosEmFalta,
} from './onboarding';

describe('onboarding', () => {
  it('valida passos conhecidos', () => {
    for (const passo of PASSOS_ONBOARDING)
      expect(passoValido(passo)).toBe(true);
    expect(passoValido('INEXISTENTE')).toBe(false);
  });

  it('calcula os passos obrigatórios em falta', () => {
    expect(passosEmFalta([])).toEqual(PASSOS_OBRIGATORIOS);
    expect(passosEmFalta(['DADOS_ESCOLA', 'IDENTIDADE', 'FILIAL'])).toEqual([
      'CATEGORIAS',
    ]);
    expect(passosEmFalta([...PASSOS_OBRIGATORIOS])).toEqual([]);
  });

  it('compara janelas horárias', () => {
    expect(horaValida('08:00', '12:00')).toBe(true);
    expect(horaValida('12:00', '08:00')).toBe(false);
    expect(horaValida('08:00', '08:00')).toBe(false);
  });
});
