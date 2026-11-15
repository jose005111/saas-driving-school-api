export const PASSOS_ONBOARDING = [
  'DADOS_ESCOLA',
  'IDENTIDADE',
  'FILIAL',
  'CATEGORIAS',
  'EQUIPA',
  'REVISAO',
] as const;

export type PassoOnboarding = (typeof PASSOS_ONBOARDING)[number];

export const PASSOS_OBRIGATORIOS: PassoOnboarding[] = [
  'DADOS_ESCOLA',
  'IDENTIDADE',
  'FILIAL',
  'CATEGORIAS',
];

export function passoValido(passo: string): passo is PassoOnboarding {
  return (PASSOS_ONBOARDING as readonly string[]).includes(passo);
}

export function passosEmFalta(concluidos: string[]): PassoOnboarding[] {
  return PASSOS_OBRIGATORIOS.filter((passo) => !concluidos.includes(passo));
}

export function horaValida(inicio: string, fim: string): boolean {
  return fim > inicio;
}
