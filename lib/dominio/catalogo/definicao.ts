/**
 * Definição do formulário publicada pelo administrador (spec 0032, emenda do
 * G1, C3). Duas portas: esta e `privado.problema_da_definicao` (migração
 * 20270111100000), provadas pelas mesmas fixtures
 * (`tests/fixtures/definicao-casos.json`, lidas por
 * `tests/unit/catalogo-definicao.test.ts` e por
 * `qa/banco/catalogo-administracao.sql` ADC01). Mudar uma exige mudar a outra.
 *
 * Sem Zod: o editor do formulário é Client Component (o Zod 4 testa
 * `Function("")` ao carregar, e a CSP recusa). Devolve o primeiro problema na
 * ordem da lista, com a posição (1 em diante; 0 é a lista inteira).
 */

export const TIPOS_DA_DEFINICAO = [
  'texto', 'texto_longo', 'numero', 'data', 'data_hora', 'escolha_unica', 'escolha_multipla',
  'sim_nao', 'usuario', 'grupo', 'email',
] as const;
export type TipoDaDefinicao = (typeof TIPOS_DA_DEFINICAO)[number];

export const OPERADORES_DA_CONDICAO = ['igual', 'diferente', 'contem', 'preenchida', 'nao_preenchida', 'maior', 'menor'] as const;

export const CODIGOS_DA_DEFINICAO = [
  'tamanho', 'formato', 'quantidade', 'chave', 'nome', 'nome_repetido', 'nome_reservado', 'rotulo', 'ajuda', 'tipo',
  'booleano', 'sensivel', 'opcoes', 'validacao', 'condicao', 'referencia', 'operador', 'valor',
] as const;
export type CodigoDaDefinicao = (typeof CODIGOS_DA_DEFINICAO)[number];
export type ProblemaDaDefinicao = { posicao: number; codigo: CodigoDaDefinicao };

export const MAXIMO_DE_VARIAVEIS = 50;
export const MAXIMO_DE_OPCOES = 100;
export const MAXIMO_DE_COMPARACOES = 10;
/** Item 8 de C3: no SQL conta o texto do `jsonb`, que tem espaços a mais; no limite o banco é mais estrito. */
export const MAXIMO_DE_BYTES_DA_DEFINICAO = 262_144;

const CHAVES = new Set([
  'nome_tecnico', 'rotulo', 'ajuda', 'tipo', 'obrigatoria', 'obrigatoria_quando', 'condicao_visibilidade', 'opcoes', 'validacao', 'sensivel',
]);
const RESERVADOS = new Set(['beneficiario', 'solicitante']);
const NOME = /^[a-z][a-z0-9_]{0,59}$/;
const ESCOLHAS = new Set(['escolha_unica', 'escolha_multipla']);

type Faixa = { tipo: 'inteiro' | 'numero' | 'booleano'; minimo?: number; maximo?: number };
const VALIDACOES: Record<string, Record<string, Faixa>> = {
  texto: { max_caracteres: { tipo: 'inteiro', minimo: 1, maximo: 4000 } },
  texto_longo: { max_caracteres: { tipo: 'inteiro', minimo: 1, maximo: 4000 } },
  numero: {
    minimo: { tipo: 'numero', minimo: -1e15, maximo: 1e15 },
    maximo: { tipo: 'numero', minimo: -1e15, maximo: 1e15 },
    inteiro: { tipo: 'booleano' },
  },
  data: { min_dias: { tipo: 'inteiro', minimo: -36500, maximo: 36500 }, max_dias: { tipo: 'inteiro', minimo: -36500, maximo: 36500 } },
  escolha_multipla: { min_escolhas: { tipo: 'inteiro', minimo: 0, maximo: 100 }, max_escolhas: { tipo: 'inteiro', minimo: 0, maximo: 100 } },
};
const PARES: Record<string, [string, string]> = {
  numero: ['minimo', 'maximo'], data: ['min_dias', 'max_dias'], escolha_multipla: ['min_escolhas', 'max_escolhas'],
};

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const tamanho = (s: string) => Array.from(s).length;
const textoEntre = (v: unknown, min: number, max: number) => typeof v === 'string' && tamanho(v) >= min && tamanho(v) <= max;
const ausente = (o: Record<string, unknown>, k: string) => !Object.hasOwn(o, k) || o[k] === null;

function opcoesValidas(v: unknown): boolean {
  if (!Array.isArray(v) || v.length < 1 || v.length > MAXIMO_DE_OPCOES) return false;
  const valores = new Set<string>();
  let ativas = 0;
  for (const o of v) {
    if (!objeto(o) || Object.keys(o).some((k) => k !== 'valor' && k !== 'rotulo' && k !== 'ativa')) return false;
    if (!textoEntre(o.valor, 1, 100) || valores.has(o.valor as string)) return false;
    valores.add(o.valor as string);
    if (!textoEntre(o.rotulo, 1, 160)) return false;
    if (!ausente(o, 'ativa') && typeof o.ativa !== 'boolean') return false;
    if (o.ativa !== false) ativas += 1;
  }
  return ativas > 0;
}

function validacaoValida(tipo: string, v: unknown): boolean {
  if (!objeto(v)) return false;
  const regras = VALIDACOES[tipo] ?? {};
  for (const [chave, valor] of Object.entries(v)) {
    const r = regras[chave];
    if (!r) return false;
    if (r.tipo === 'booleano') {
      if (typeof valor !== 'boolean') return false;
      continue;
    }
    if (typeof valor !== 'number' || !Number.isFinite(valor)) return false;
    if (r.tipo === 'inteiro' && !Number.isInteger(valor)) return false;
    if (valor < r.minimo! || valor > r.maximo!) return false;
  }
  const par = PARES[tipo];
  if (par && typeof v[par[0]] === 'number' && typeof v[par[1]] === 'number' && (v[par[0]] as number) > (v[par[1]] as number)) return false;
  return true;
}

/** Tipo do `valor` que a comparação pede pela variável citada (C3, item 7). */
function valorCabe(tipoDaVariavel: string, operador: string, valor: unknown): boolean {
  switch (tipoDaVariavel) {
    case 'numero':
    case 'grupo':
      return typeof valor === 'number' && Number.isFinite(valor);
    case 'sim_nao':
      return typeof valor === 'boolean';
    case 'escolha_multipla':
      return operador === 'contem' ? typeof valor === 'string' : Array.isArray(valor) && valor.every((x) => typeof x === 'string');
    default:
      return typeof valor === 'string';
  }
}

function operadorCabe(tipoDaVariavel: string, operador: string): boolean {
  if (operador === 'contem') return tipoDaVariavel === 'texto' || tipoDaVariavel === 'texto_longo' || tipoDaVariavel === 'escolha_multipla';
  if (operador === 'maior' || operador === 'menor') return tipoDaVariavel === 'numero' || tipoDaVariavel === 'data' || tipoDaVariavel === 'data_hora';
  return true;
}

const SEM_VALOR = new Set(['preenchida', 'nao_preenchida']);

/** Forma de uma comparação, comum à definição e à etapa do modelo. */
function formaDaComparacao(c: unknown): c is { variavel: string; operador: string; valor?: unknown } {
  return objeto(c) && Object.keys(c).every((k) => k === 'variavel' || k === 'operador' || k === 'valor') && typeof c.variavel === 'string';
}

function problemaDeCondicaoNaDefinicao(
  cond: unknown, anteriores: ReadonlyMap<string, string>,
): CodigoDaDefinicao | null {
  if (!Array.isArray(cond) || cond.length < 1 || cond.length > MAXIMO_DE_COMPARACOES) return 'condicao';
  for (const c of cond) {
    if (!formaDaComparacao(c)) return 'condicao';
    const tipo = anteriores.get(c.variavel);
    if (tipo === undefined) return 'referencia';
    if (!(OPERADORES_DA_CONDICAO as readonly string[]).includes(c.operador as string) || !operadorCabe(tipo, c.operador)) return 'operador';
    const temValor = Object.hasOwn(c, 'valor');
    if (SEM_VALOR.has(c.operador) ? temValor : !temValor || !valorCabe(tipo, c.operador, c.valor)) return 'valor';
  }
  return null;
}

function bytes(v: unknown): number {
  return new TextEncoder().encode(JSON.stringify(v)).length;
}

/** O primeiro problema da definição, ou `null` se ela pode ser publicada. */
export function problemaDaDefinicao(def: unknown): ProblemaDaDefinicao | null {
  if (!Array.isArray(def)) return { posicao: 0, codigo: 'formato' };
  if (def.length > MAXIMO_DE_VARIAVEIS) return { posicao: 0, codigo: 'quantidade' };
  if (bytes(def) > MAXIMO_DE_BYTES_DA_DEFINICAO) return { posicao: 0, codigo: 'tamanho' };
  const anteriores = new Map<string, string>();
  for (let i = 0; i < def.length; i += 1) {
    const codigo = problemaDaVariavel(def[i], anteriores);
    if (codigo) return { posicao: i + 1, codigo };
    anteriores.set(def[i].nome_tecnico, def[i].tipo);
  }
  return null;
}

function problemaDaVariavel(v: unknown, anteriores: ReadonlyMap<string, string>): CodigoDaDefinicao | null {
  if (!objeto(v)) return 'formato';
  if (Object.keys(v).some((k) => !CHAVES.has(k))) return 'chave';
  if (typeof v.nome_tecnico !== 'string' || !NOME.test(v.nome_tecnico)) return 'nome';
  if (anteriores.has(v.nome_tecnico)) return 'nome_repetido';
  if (RESERVADOS.has(v.nome_tecnico)) return 'nome_reservado';
  if (!textoEntre(v.rotulo, 1, 160)) return 'rotulo';
  if (!ausente(v, 'ajuda') && !textoEntre(v.ajuda, 0, 500)) return 'ajuda';
  if (typeof v.tipo !== 'string' || !(TIPOS_DA_DEFINICAO as readonly string[]).includes(v.tipo)) return 'tipo';
  if (!ausente(v, 'obrigatoria') && typeof v.obrigatoria !== 'boolean') return 'booleano';
  if (!ausente(v, 'sensivel') && typeof v.sensivel !== 'boolean') return 'booleano';
  if (v.sensivel === true) return 'sensivel';
  if (ESCOLHAS.has(v.tipo) ? !opcoesValidas(v.opcoes) : !ausente(v, 'opcoes')) return 'opcoes';
  if (!ausente(v, 'validacao') && !validacaoValida(v.tipo, v.validacao)) return 'validacao';
  for (const chave of ['obrigatoria_quando', 'condicao_visibilidade']) {
    if (ausente(v, chave)) continue;
    const p = problemaDeCondicaoNaDefinicao(v[chave], anteriores);
    if (p) return p;
  }
  return null;
}

/**
 * C3, item 9: a condição da etapa do modelo de tarefas. Sem a regra da
 * variável anterior (o modelo é compartilhado entre itens); o `valor` só
 * precisa ser texto, número, booleano ou lista de textos. Nula vale.
 */
export function problemaDaCondicao(cond: unknown): 'condicao' | 'operador' | 'valor' | null {
  if (cond === null || cond === undefined) return null;
  if (!Array.isArray(cond) || cond.length < 1 || cond.length > MAXIMO_DE_COMPARACOES) return 'condicao';
  for (const c of cond) {
    if (!formaDaComparacao(c) || !NOME.test(c.variavel)) return 'condicao';
    if (!(OPERADORES_DA_CONDICAO as readonly string[]).includes(c.operador as string)) return 'operador';
    const temValor = Object.hasOwn(c, 'valor');
    if (SEM_VALOR.has(c.operador)) {
      if (temValor) return 'valor';
      continue;
    }
    const v = c.valor;
    const cabe = typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))
      || (Array.isArray(v) && v.every((x) => typeof x === 'string'));
    if (!temValor || !cabe) return 'valor';
  }
  return null;
}

/** Mensagem da tela para o problema, com o rótulo da variável quando houver. */
export function mensagemDoProblema(p: ProblemaDaDefinicao, rotulo: string | null): string {
  const nome = rotulo ? `"${rotulo}"` : `a pergunta ${p.posicao}`;
  switch (p.codigo) {
    case 'tamanho': return 'O formulário passou do tamanho máximo. Encurte textos ou remova perguntas.';
    case 'formato': return p.posicao === 0 ? 'O formulário não está no formato esperado.' : `A pergunta ${p.posicao} não está no formato esperado.`;
    case 'quantidade': return `O formulário aceita até ${MAXIMO_DE_VARIAVEIS} perguntas.`;
    case 'chave': return `${cap(nome)} tem uma propriedade desconhecida.`;
    case 'nome': return `O nome técnico de ${nome} precisa começar com letra minúscula e ter só letras minúsculas, números e _ (até 60).`;
    case 'nome_repetido': return `O nome técnico de ${nome} já é usado por outra pergunta.`;
    case 'nome_reservado': return `${cap(nome)} usa um nome técnico reservado (beneficiario ou solicitante).`;
    case 'rotulo': return `O rótulo de ${nome} precisa ter de 1 a 160 caracteres.`;
    case 'ajuda': return `A ajuda de ${nome} passou de 500 caracteres.`;
    case 'tipo': return `Escolha um tipo de resposta para ${nome}.`;
    case 'booleano': return `${cap(nome)} tem uma marcação fora do formato.`;
    case 'sensivel': return `${cap(nome)} não pode ser marcada como sensível.`;
    case 'opcoes': return `As opções de ${nome} precisam ter de 1 a 100 valores diferentes, com ao menos uma ativa.`;
    case 'validacao': return `As regras de ${nome} estão fora das faixas aceitas, ou o mínimo passa do máximo.`;
    case 'condicao': return `A condição de ${nome} precisa ter de 1 a 10 comparações completas.`;
    case 'referencia': return `${cap(nome)} depende de uma pergunta que não vem antes dela. Mova a pergunta citada para cima.`;
    case 'operador': return `A comparação de ${nome} usa uma operação que não vale para o tipo da pergunta citada.`;
    case 'valor': return `A comparação de ${nome} precisa de um valor do tipo da pergunta citada.`;
  }
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
