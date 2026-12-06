/**
 * Escopos das contas de integração (07-integracoes, seção 2.2; check de
 * `origens_integracao.escopos`) e o escopo que cada operação da API exige
 * (spec 0006 RF-I03, SD-058). Conferido no servidor antes de qualquer
 * leitura de registro, e de novo pela RLS. Domínio puro (SD-005).
 */

export const ESCOPOS = [
  'incidentes:ler', 'incidentes:escrever', 'notas_publicas:escrever', 'notas_privadas:ler',
  'notas_privadas:escrever', 'requisicoes:escrever', 'requisicoes:ler', 'registros:status', 'chat:acoes',
] as const;
export type Escopo = (typeof ESCOPOS)[number];

/** Operações da API desta spec e o escopo de cada uma. */
export const ESCOPO_DA_OPERACAO = {
  criarIncidente: 'incidentes:escrever',
  consultarIncidente: 'incidentes:ler',
  listarNotas: 'incidentes:ler',
  adicionarNotaPublica: 'notas_publicas:escrever',
  adicionarNotaPrivada: 'notas_privadas:escrever',
  consultarStatus: 'registros:status',
} as const satisfies Record<string, Escopo>;
export type OperacaoDaApi = keyof typeof ESCOPO_DA_OPERACAO;

/** Diz se a lista de escopos da origem tem o escopo pedido (comparação exata). */
export function temEscopo(escopos: readonly string[], escopo: Escopo): boolean {
  return escopos.includes(escopo);
}

/** Diz se a origem pode executar a operação. */
export function podeExecutar(escopos: readonly string[], operacao: OperacaoDaApi): boolean {
  return temEscopo(escopos, ESCOPO_DA_OPERACAO[operacao]);
}

/** Escopos que a criação de origem desta spec recusa (RN-558, chat). */
export const ESCOPOS_SENSIVEIS: readonly Escopo[] = ['notas_privadas:ler', 'notas_privadas:escrever', 'chat:acoes'];
