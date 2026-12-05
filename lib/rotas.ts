/**
 * Mapa único de rotas e o gerador de URLs `rota()` (SD-065, R15).
 *
 * Nenhum href é escrito à mão duas vezes: telas, e-mails e mensagens de chat
 * montam a URL por aqui. Cada entrada aponta para uma pasta que existe em app/
 * (teste tests/unit/rotas.test.ts); rota nova entra junto com a pasta.
 * Combinação com `typedRoutes` a conferir na spec da primeira tela.
 */

/** Modelos de caminho, no formato das pastas do App Router. */
export const ROTAS = {
  manutencao: '/manutencao',
  'api.saude': '/api/saude',
} as const;

export type NomeDeRota = keyof typeof ROTAS;

/** Nomes dos segmentos dinâmicos de um modelo: '/a/[numero]' dá 'numero'. */
type Segmentos<M extends string> = M extends `${string}[${infer S}]${infer Resto}` ? S | Segmentos<Resto> : never;

/** Argumentos de `rota()`: nenhum quando o modelo não tem segmento dinâmico. */
export type ArgumentosDe<N extends NomeDeRota> = [Segmentos<(typeof ROTAS)[N]>] extends [never]
  ? []
  : [Record<Segmentos<(typeof ROTAS)[N]>, string>];

/**
 * Preenche um modelo de caminho. Cada valor é codificado com
 * encodeURIComponent: uma barra ou um `?` dentro do valor não muda a rota.
 *
 * @param modelo - Caminho com segmentos `[nome]`.
 * @param parametros - Valor de cada segmento.
 * @returns O caminho preenchido.
 * @throws Error quando falta parâmetro, sobra parâmetro ou um valor é vazio.
 */
export function preencherModelo(modelo: string, parametros: Record<string, string> = {}): string {
  const usados = new Set<string>();
  const caminho = modelo.replace(/\[([a-z][a-z0-9-]*)\]/g, (_, nome: string) => {
    const valor = parametros[nome];
    if (valor === undefined || valor === '') throw new Error(`rota: falta o parâmetro ${nome} em ${modelo}`);
    usados.add(nome);
    return encodeURIComponent(valor);
  });
  const sobra = Object.keys(parametros).filter((n) => !usados.has(n));
  if (sobra.length > 0) throw new Error(`rota: parâmetro desconhecido ${sobra.join(', ')} em ${modelo}`);
  return caminho;
}

/**
 * URL relativa de uma rota do mapa.
 *
 * @example
 *   rota('manutencao') // '/manutencao'
 */
export function rota<N extends NomeDeRota>(nome: N, ...parametros: ArgumentosDe<N>): string {
  return preencherModelo(ROTAS[nome], parametros[0] ?? {});
}

/**
 * URL absoluta, para e-mail e chat (SD-065).
 *
 * @param base - NEXT_PUBLIC_SITE_URL, passada por quem chama (este módulo não lê ambiente).
 * @param caminho - Resultado de `rota()`.
 */
export function urlAbsoluta(base: string, caminho: string): string {
  return new URL(caminho, base).toString();
}
