/**
 * Matriz de prioridade impacto por urgência (spec 0004, RF-N04; RN-300,
 * glossário). É a matriz de fábrica, igual à semente de
 * `public.matriz_prioridade` (migração 20261205120700, conferida por
 * tests/unit/registros-paridade.test.ts). O administrador pode editar a
 * tabela; por isso a gravação deixa o banco calcular (gatilho
 * `antes_inserir_tarefa`), e esta função serve à prévia e aos testes.
 * Domínio puro (SD-005).
 */

export const IMPACTOS = ['alto', 'medio', 'baixo'] as const;
export type Impacto = (typeof IMPACTOS)[number];

export const URGENCIAS = ['alta', 'media', 'baixa'] as const;
export type Urgencia = (typeof URGENCIAS)[number];

export const PRIORIDADES = ['P1', 'P2', 'P3', 'P4'] as const;
export type Prioridade = (typeof PRIORIDADES)[number];

export type MatrizDePrioridade = Readonly<Record<Impacto, Readonly<Record<Urgencia, Prioridade>>>>;

/** RN-300: P1 crítica, P2 alta, P3 média, P4 baixa. */
export const MATRIZ_PADRAO: MatrizDePrioridade = {
  alto: { alta: 'P1', media: 'P2', baixa: 'P3' },
  medio: { alta: 'P2', media: 'P3', baixa: 'P4' },
  baixo: { alta: 'P3', media: 'P4', baixa: 'P4' },
};

/**
 * Prioridade pela matriz. Sem impacto, vale `baixo`; sem urgência, `media`
 * (RN-031, como o gatilho do banco).
 *
 * @example prioridadeDaMatriz('medio', 'media') === 'P3'
 */
export function prioridadeDaMatriz(
  impacto: Impacto | null | undefined,
  urgencia: Urgencia | null | undefined,
  matriz: MatrizDePrioridade = MATRIZ_PADRAO,
): Prioridade {
  return matriz[impacto ?? 'baixo'][urgencia ?? 'media'];
}
