/**
 * Erros de domínio e o tipo Resultado (SD-011, spec 0001 RF-F06).
 *
 * Regra de negócio volta como `Resultado` com `ErroDeDominio`; só defeito e
 * falha de dependência são lançados. Domínio puro: sem next/* nem @supabase/*
 * (SD-005, conferido pelo lint).
 */

/**
 * Códigos estáveis, que viram `/api/v1/erros/<codigo>` e chave de tradução.
 * Cresce com cada spec; a fundação só precisa dos genéricos.
 */
export const CODIGOS_DE_ERRO = [
  'entrada_invalida',
  'nao_encontrado',
  'limite_de_taxa',
  'transicao_invalida',
  'justificativa_obrigatoria',
  'conflito_de_versao',
  'limite_wip_atingido',
  // Spec 0004: quem pede não tem o papel exigido pela transição no registro;
  // e regra de negócio não atendida (guarda, vínculo proibido).
  'sem_permissao',
  'regra_violada',
  // Spec 0021 (RF-D20, RF-D23): a ação privilegiada pede o código do
  // segundo fator confirmado há pouco nesta sessão (`28R01` no banco), ou o
  // conjunto de fatores de quem pede não é o estabelecido (`28R02`).
  'reautenticacao_exigida',
  'fator_nao_estabelecido',
] as const;
export type CodigoDeErro = (typeof CODIGOS_DE_ERRO)[number];

/** Falha prevista de regra de negócio, com código estável e sem detalhe técnico. */
export class ErroDeDominio extends Error {
  readonly codigo: CodigoDeErro;

  /**
   * @param codigo - Código estável da tabela de erros.
   * @param mensagem - Texto para log e depuração; a interface usa a tradução do código.
   */
  constructor(codigo: CodigoDeErro, mensagem: string = codigo) {
    super(mensagem);
    this.name = 'ErroDeDominio';
    this.codigo = codigo;
  }
}

/** Dependência externa (banco, provedor) que não respondeu: vira 503 (SD-011). */
export class FalhaDeDependencia extends Error {
  readonly dependencia: string;

  /**
   * @param dependencia - Nome curto, sem URL nem segredo: `banco`, `email`.
   * @param causa - Erro original, guardado só para a pilha no log do servidor.
   */
  constructor(dependencia: string, causa?: unknown) {
    super(`dependência indisponível: ${dependencia}`, { cause: causa });
    this.name = 'FalhaDeDependencia';
    this.dependencia = dependencia;
  }
}

/** Sucesso com valor, ou falha de regra de negócio. */
export type Resultado<T, E = ErroDeDominio> = { ok: true; valor: T } | { ok: false; erro: E };

/** Atalho para um Resultado de sucesso. */
export function sucesso<T>(valor: T): Resultado<T, never> {
  return { ok: true, valor };
}

/** Atalho para um Resultado de falha. */
export function falha<E>(erro: E): Resultado<never, E> {
  return { ok: false, erro };
}

/** Status HTTP de cada código (SD-011): 404 para inexistente ou sem acesso (SD-010). */
export function statusHttpDe(codigo: CodigoDeErro): number {
  switch (codigo) {
    case 'entrada_invalida':
    case 'justificativa_obrigatoria':
    case 'regra_violada':
      return 422;
    case 'sem_permissao':
    case 'reautenticacao_exigida':
    case 'fator_nao_estabelecido':
      return 403;
    case 'nao_encontrado':
      return 404;
    case 'limite_de_taxa':
      return 429;
    case 'transicao_invalida':
    case 'conflito_de_versao':
    case 'limite_wip_atingido':
      return 409;
  }
}
