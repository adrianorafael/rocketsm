/**
 * Alcance das regras de notificação (spec 0017, RF-Z04, RF-Z05; RN-471,
 * RF-255): as condições simples (prioridade, grupo, serviço, item de
 * catálogo, combinadas com E) e os destinatários extras.
 *
 * Duas portas para a conferência das condições, provadas pelas mesmas
 * fixtures (`tests/fixtures/regras-casos.json`): `motivoDasCondicoes` aqui
 * e `privado.condicoes_de_regra_invalidas` no banco, chamada pelo gatilho
 * `trg_regras_notificacao_conferir_condicoes` (Prova 20). O motivo segue a
 * mesma ordem fixa nas duas (formato, chave desconhecida, valor que não é
 * lista, lista vazia, lista longa, valor inválido), não a ordem das
 * chaves. Mudar uma exige mudar a outra.
 *
 * O casamento com o registro é só do banco (`privado.regra_casa`): o
 * despacho não decide em TypeScript quem recebe. Os ids são comparados
 * como número (correção R0017-08): `2.0`, que as duas portas aceitam e o
 * `JSON.parse` lê como `2`, casa com o grupo 2. Domínio puro (SD-005).
 */

/** As chaves aceitas em `regras_notificacao.condicoes`. */
export const CHAVES_DAS_CONDICOES = ['prioridades', 'grupos', 'servicos', 'itens_catalogo'] as const;
export type ChaveDaCondicao = (typeof CHAVES_DAS_CONDICOES)[number];

/** Prioridades da matriz (RN-300). */
export const PRIORIDADES = ['P1', 'P2', 'P3', 'P4'] as const;

/** Tetos do esquema e das RPCs. */
export const LIMITES_DO_ALCANCE = { itensPorCondicao: 50, pessoas: 50, grupos: 20 } as const;

/** Por que as condições não servem; os mesmos códigos de `privado.condicoes_de_regra_invalidas`. */
export type MotivoDasCondicoes = 'formato' | 'chave_desconhecida' | 'lista_vazia' | 'lista_longa' | 'valor_invalido';

/** As condições como o banco guarda: só as chaves presentes filtram. */
export type Condicoes = Partial<{
  prioridades: string[]; grupos: number[]; servicos: number[]; itens_catalogo: number[];
}>;

const CHAVES: ReadonlySet<string> = new Set(CHAVES_DAS_CONDICOES);

function valorValido(chave: string, v: unknown): boolean {
  if (chave === 'prioridades') return typeof v === 'string' && (PRIORIDADES as readonly string[]).includes(v);
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= Number.MAX_SAFE_INTEGER;
}

/**
 * Confere as condições de uma regra.
 *
 * @param c - O objeto como vai ao banco (vindo do JSON).
 * @returns O motivo da recusa, ou `null` quando servem.
 */
export function motivoDasCondicoes(c: unknown): MotivoDasCondicoes | null {
  if (c === null || typeof c !== 'object' || Array.isArray(c)) return 'formato';
  const entradas = Object.entries(c);
  if (entradas.some(([k]) => !CHAVES.has(k))) return 'chave_desconhecida';
  if (entradas.some(([, v]) => !Array.isArray(v))) return 'formato';
  const listas = entradas as Array<[string, unknown[]]>;
  if (listas.some(([, v]) => v.length === 0)) return 'lista_vazia';
  if (listas.some(([, v]) => v.length > LIMITES_DO_ALCANCE.itensPorCondicao)) return 'lista_longa';
  if (listas.some(([k, v]) => v.some((x) => !valorValido(k, x)))) return 'valor_invalido';
  return null;
}

/** O que a tela manda: listas que podem vir vazias (vazia = não filtra). */
export type CondicoesDaTela = {
  prioridades: string[]; grupos: number[]; servicos: number[]; itensCatalogo: number[];
};

/**
 * Monta as condições do banco a partir da tela: lista vazia some (não
 * filtra) e a repetição sai. A conferência continua com `motivoDasCondicoes`.
 */
export function montarCondicoes(t: CondicoesDaTela): Condicoes {
  const c: Condicoes = {};
  const unicos = <T,>(v: T[]) => [...new Set(v)];
  if (t.prioridades.length > 0) c.prioridades = unicos(t.prioridades);
  if (t.grupos.length > 0) c.grupos = unicos(t.grupos);
  if (t.servicos.length > 0) c.servicos = unicos(t.servicos);
  if (t.itensCatalogo.length > 0) c.itens_catalogo = unicos(t.itensCatalogo);
  return c;
}
