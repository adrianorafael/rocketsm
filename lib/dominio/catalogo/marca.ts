/**
 * A cor da marca (spec 0032, seção 17, entrega B): contraste do texto branco
 * sobre a cor (WCAG 2.2, luminância relativa) e a derivação de hover e
 * ativo. Módulo puro e sem Zod: o Client Component da prévia o importa, e o
 * Route Handler de `/estilos/marca` também. A outra porta é
 * `privado.contraste_com_branco`, provada pelas mesmas fixtures
 * (`tests/fixtures/marca-casos.json`).
 */

/** A cor de fábrica: com ela na instalação, o portal fica com as cores do sistema. */
export const COR_DE_FABRICA = '#1F4E79';

/** O mínimo do texto comum sobre a cor (WCAG 2.2, 1.4.3, AA). */
export const CONTRASTE_MINIMO = 4.5;

const HEX = /^#[0-9A-Fa-f]{6}$/;

/** A cor no formato `#RRGGBB`, em maiúsculas; `null` para o resto. */
export function corNormalizada(cor: string | null | undefined): string | null {
  if (typeof cor !== 'string') return null;
  const c = cor.trim();
  return HEX.test(c) ? c.toUpperCase() : null;
}

function canais(cor: string): [number, number, number] {
  return [1, 3, 5].map((i) => Number.parseInt(cor.slice(i, i + 2), 16)) as [number, number, number];
}

function linear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/**
 * A razão de contraste do branco sobre a cor, de 1 a 21.
 * @param cor no formato `#RRGGBB` (já normalizada).
 */
export function contrasteComBranco(cor: string): number {
  const [r, g, b] = canais(cor).map(linear) as [number, number, number];
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (l + 0.05);
}

/** A razão com duas casas, para mostrar e para comparar as duas portas. */
export function razaoComDuasCasas(cor: string): number {
  return Math.floor(contrasteComBranco(cor) * 100) / 100;
}

/** Se a cor aceita texto branco (a regra do banco). */
export function corAceita(cor: string): boolean {
  return contrasteComBranco(cor) >= CONTRASTE_MINIMO;
}

function escurecida(cor: string, porcento: number): string {
  return '#' + canais(cor).map((c) => Math.floor((c * porcento) / 100).toString(16).padStart(2, '0').toUpperCase()).join('');
}

/** Fundo, hover (85%) e ativo (70%): escurecer só aumenta o contraste com o branco. */
export function coresDoBotao(cor: string): { fundo: string; hover: string; ativo: string } {
  return { fundo: cor, hover: escurecida(cor, 85), ativo: escurecida(cor, 70) };
}

/**
 * A folha de `/estilos/marca`: troca as três variáveis da ação primária dentro
 * de `[data-marca]`, só no tema claro (com o atributo e pelo sistema).
 * Cor inválida ou abaixo do mínimo dá texto vazio.
 */
export function folhaDaMarca(entrada: string | null): string {
  const cor = corNormalizada(entrada === null ? null : `#${entrada}`);
  if (!cor || !corAceita(cor)) return '';
  const { fundo, hover, ativo } = coresDoBotao(cor);
  // As duas famílias: `--color-*` do @theme é resolvida no :root e não segue a troca de `--acao-*` num descendente.
  const pares = [['fundo', fundo], ['fundo-hover', hover], ['fundo-ativo', ativo]] as const;
  const corpo = pares.map(([n, v]) => `--acao-primaria-${n}: ${v}; --color-acao-primaria-${n}: ${v};`).join(' ');
  return `html[data-tema="claro"] [data-marca] { ${corpo} }\n`
    + `@media not (prefers-color-scheme: dark) { html:not([data-tema]) [data-marca] { ${corpo} } }\n`;
}

/** A cor que o portal usa: a dele, ou a da instalação se não for a de fábrica. */
export function corDoPortal(doPortal: string | null, daInstalacao: string | null): string | null {
  const p = corNormalizada(doPortal);
  if (p) return p;
  const i = corNormalizada(daInstalacao);
  return i && i !== COR_DE_FABRICA ? i : null;
}

/** As mensagens do campo da cor, as mesmas da recusa do banco. */
export const MENSAGENS_DA_COR = {
  formato: 'Escreva a cor no formato #RRGGBB, por exemplo #14603A.',
  contraste: 'O texto branco sobre essa cor fica abaixo de 4,5:1. Escolha uma cor mais escura.',
} as const;

/** A situação da cor digitada: vazia (herda), inválida, abaixo do mínimo ou aceita. */
export function situacaoDaCor(texto: string): { cor: string | null; razao: number | null; problema: string | null } {
  if (texto.trim() === '') return { cor: null, razao: null, problema: null };
  const cor = corNormalizada(texto);
  if (!cor) return { cor: null, razao: null, problema: MENSAGENS_DA_COR.formato };
  const razao = razaoComDuasCasas(cor);
  return { cor, razao, problema: razao < CONTRASTE_MINIMO ? MENSAGENS_DA_COR.contraste : null };
}

