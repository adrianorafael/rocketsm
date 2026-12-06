/**
 * Formulário dinâmico do item de catálogo (spec 0007: RF-C04, RF-C05;
 * RN-061 a RN-065).
 *
 * O banco é a barreira: `privado.validar_respostas` (migração
 * 20261207100000) faz a mesma validação na submissão, porque quem tem sessão
 * grava em `itens_carrinho` pela Data API sem passar por aqui. Esta porta
 * devolve todos os erros por campo, antes de gravar, e o primeiro erro dela é
 * o mesmo que o banco levanta. As duas são provadas pelas mesmas fixtures
 * (`tests/fixtures/formulario-casos.json`, lidas por
 * tests/unit/catalogo-paridade.test.ts e por qa/banco/catalogo.sql): mudar
 * uma exige mudar a outra.
 *
 * Usuário e grupo: aqui só o formato; pessoa ativa e grupo ativo, só o banco
 * confere (`inexistente`). Domínio puro (SD-005).
 */
import { z } from 'zod';

export const TIPOS_DE_VARIAVEL = [
  'texto', 'texto_longo', 'numero', 'data', 'data_hora', 'escolha_unica', 'escolha_multipla',
  'sim_nao', 'usuario', 'grupo', 'email', 'anexo',
] as const;
export type TipoDeVariavel = (typeof TIPOS_DE_VARIAVEL)[number];

export const OPERADORES = ['igual', 'diferente', 'contem', 'preenchida', 'nao_preenchida', 'maior', 'menor'] as const;
export type Operador = (typeof OPERADORES)[number];

/** Uma comparação; a condição é a lista delas, unidas por E (RN-062). */
export type Comparacao = { variavel: string; operador: Operador; valor?: unknown };
export type Condicao = readonly Comparacao[];

export type Opcao = { valor: string; rotulo: string; ativa?: boolean };

export type Validacao = {
  max_caracteres?: number;
  minimo?: number;
  maximo?: number;
  inteiro?: boolean;
  min_dias?: number;
  max_dias?: number;
  min_escolhas?: number;
  max_escolhas?: number;
};

/** Uma variável como `versoes_formulario.definicao` guarda (spec 0007, seção 5). */
export type Variavel = {
  nome_tecnico: string;
  rotulo: string;
  tipo?: string;
  obrigatoria?: boolean;
  obrigatoria_quando?: Condicao | null;
  condicao_visibilidade?: Condicao | null;
  opcoes?: readonly Opcao[] | null;
  validacao?: Validacao | null;
  sensivel?: boolean;
};

export type Definicao = readonly Variavel[];

/** Códigos estáveis de erro por campo; os mesmos que o banco levanta. */
export const CODIGOS_DE_CAMPO = [
  'obrigatoria', 'tipo', 'muito_longo', 'formato', 'nao_inteiro', 'abaixo_do_minimo', 'acima_do_maximo',
  'antes_do_minimo', 'depois_do_maximo', 'opcao_invalida', 'poucas_escolhas', 'muitas_escolhas',
  'nao_suportado', 'inexistente',
] as const;
export type CodigoDeCampo = (typeof CODIGOS_DE_CAMPO)[number];

export type ErroDeCampo = { campo: string; codigo: CodigoDeCampo; mensagem: string };

export type Respostas = Record<string, unknown>;

/** Limites de RN-061. */
export const LIMITES_DO_FORMULARIO = { texto: 255, textoLongo: 4000, email: 254 } as const;

const PADRAO_EMAIL = /^[^ \t\r\n@]+@[^ \t\r\n@]+\.[^ \t\r\n@]+$/;
const PADRAO_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
const PADRAO_DATA_HORA = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:Z|[+-]\d{2}:\d{2})$/;
const PADRAO_UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/** Mensagem em pt-BR de cada código, com o rótulo do campo (R17). */
export function mensagemDeCampo(codigo: CodigoDeCampo, v: Pick<Variavel, 'rotulo' | 'validacao'>): string {
  const r = v.rotulo;
  const lim = v.validacao ?? {};
  switch (codigo) {
    case 'obrigatoria': return `Preencha o campo ${r}.`;
    case 'tipo': return `O valor de ${r} não está no formato esperado.`;
    case 'muito_longo': return `O campo ${r} passou do tamanho máximo.`;
    case 'formato': return `Informe um e-mail válido em ${r}.`;
    case 'nao_inteiro': return `${r} precisa ser um número inteiro.`;
    case 'abaixo_do_minimo': return `${r} precisa ser no mínimo ${lim.minimo}.`;
    case 'acima_do_maximo': return `${r} precisa ser no máximo ${lim.maximo}.`;
    case 'antes_do_minimo': return `A data de ${r} está antes do permitido.`;
    case 'depois_do_maximo': return `A data de ${r} está depois do permitido.`;
    case 'opcao_invalida': return `Escolha uma das opções de ${r}.`;
    case 'poucas_escolhas': return `Escolha pelo menos ${lim.min_escolhas} opções em ${r}.`;
    case 'muitas_escolhas': return `Escolha no máximo ${lim.max_escolhas} opções em ${r}.`;
    case 'nao_suportado': return `O campo ${r} ainda não pode ser enviado. Fale com o Service Desk.`;
    case 'inexistente': return `O valor de ${r} não existe ou não está ativo.`;
  }
}

function igualJson(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => igualJson(x, b[i]));
  return a === b;
}

function compara(c: Comparacao, s: Respostas): boolean {
  if (typeof c !== 'object' || c === null) return false;
  const presente = Object.hasOwn(s, c.variavel);
  const v = s[c.variavel];
  switch (c.operador) {
    case 'preenchida': return presente;
    case 'nao_preenchida': return !presente;
    case 'igual': return presente && igualJson(v, c.valor);
    case 'diferente': return !(presente && igualJson(v, c.valor));
    case 'contem':
      if (Array.isArray(v)) return v.some((x) => igualJson(x, c.valor));
      return typeof v === 'string' && typeof c.valor === 'string' && v.includes(c.valor);
    case 'maior':
    case 'menor': {
      const ambosNumeros = typeof v === 'number' && typeof c.valor === 'number';
      const ambosTextos = typeof v === 'string' && typeof c.valor === 'string';
      if (!ambosNumeros && !ambosTextos) return false;
      return c.operador === 'maior' ? (v as number | string) > (c.valor as number | string) : (v as number | string) < (c.valor as number | string);
    }
    default: return false;
  }
}

/**
 * Avalia a condição sobre as respostas já saneadas. Vazia ou ausente é
 * verdadeira; fora do formato (não lista) é falsa (falha fechada).
 */
export function condicaoVerdadeira(condicao: unknown, saneadas: Respostas): boolean {
  if (condicao === null || condicao === undefined) return true;
  if (!Array.isArray(condicao)) return false;
  return condicao.every((c: Comparacao) => compara(c, saneadas));
}

/** Apara só espaço, tabulação e quebras de linha, como `privado.aparar`. */
export function aparar(s: string): string {
  return s.replace(/^[ \t\n\r]+/, '').replace(/[ \t\n\r]+$/, '');
}

function vazio(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === 'string') return aparar(v) === '';
  return Array.isArray(v) && v.length === 0;
}

function tamanho(s: string): number {
  return [...s].length;
}

function dataValida(ano: number, mes: number, dia: number): boolean {
  const d = new Date(0);
  d.setUTCFullYear(ano, mes - 1, dia);
  return ano >= 1 && d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

function somarDias(hoje: string, dias: number): string {
  const [a, m, d] = hoje.split('-').map(Number) as [number, number, number];
  const data = new Date(0);
  data.setUTCFullYear(a, m - 1, d + dias);
  return data.toISOString().slice(0, 10);
}

/** Definição anterior à spec 0007 sem tipo vale como texto (R10), como no banco. */
function tipoDe(v: Variavel): string {
  return v.tipo ?? 'texto';
}

function opcoesAtivas(v: Variavel): Set<string> {
  return new Set((v.opcoes ?? []).filter((o) => o.ativa !== false).map((o) => o.valor));
}

/**
 * Esquema Zod do valor de uma variável já presente, gerado da definição
 * (RF-C05). A mensagem de cada falha é o código de campo; a porta a traduz.
 */
export function esquemaDaVariavel(v: Variavel, hoje: string): z.ZodType<unknown> {
  const lim = v.validacao ?? {};
  const texto = (maximo: number) =>
    z.string({ error: 'tipo' }).transform(aparar).refine((s) => tamanho(s) <= maximo, 'muito_longo');
  switch (tipoDe(v)) {
    case 'texto':
      return texto(Math.min(LIMITES_DO_FORMULARIO.texto, lim.max_caracteres ?? LIMITES_DO_FORMULARIO.texto));
    case 'texto_longo':
      return texto(Math.min(LIMITES_DO_FORMULARIO.textoLongo, lim.max_caracteres ?? LIMITES_DO_FORMULARIO.textoLongo));
    case 'email':
      return texto(LIMITES_DO_FORMULARIO.email).refine((s) => PADRAO_EMAIL.test(s), 'formato');
    case 'numero':
      return z.number({ error: 'tipo' })
        .refine((n) => !lim.inteiro || Number.isInteger(n), 'nao_inteiro')
        .refine((n) => lim.minimo == null || n >= lim.minimo, 'abaixo_do_minimo')
        .refine((n) => lim.maximo == null || n <= lim.maximo, 'acima_do_maximo');
    case 'data':
      return z.string({ error: 'tipo' })
        .refine((s) => {
          const m = PADRAO_DATA.exec(s);
          return m !== null && dataValida(Number(m[1]), Number(m[2]), Number(m[3]));
        }, 'tipo')
        .refine((s) => lim.min_dias == null || s >= somarDias(hoje, lim.min_dias), 'antes_do_minimo')
        .refine((s) => lim.max_dias == null || s <= somarDias(hoje, lim.max_dias), 'depois_do_maximo');
    case 'data_hora':
      return z.string({ error: 'tipo' }).refine((s) => {
        const m = PADRAO_DATA_HORA.exec(s);
        return m !== null && dataValida(Number(m[1]), Number(m[2]), Number(m[3]))
          && Number(m[4]) < 24 && Number(m[5]) < 60 && Number(m[6] ?? 0) < 60;
      }, 'tipo');
    case 'escolha_unica':
      return z.string({ error: 'tipo' }).refine((s) => opcoesAtivas(v).has(s), 'opcao_invalida');
    case 'escolha_multipla':
      return z.array(z.string({ error: 'tipo' }), { error: 'tipo' })
        .refine((l) => new Set(l).size === l.length, 'tipo')
        .refine((l) => l.every((x) => opcoesAtivas(v).has(x)), 'opcao_invalida')
        .refine((l) => lim.min_escolhas == null || l.length >= lim.min_escolhas, 'poucas_escolhas')
        .refine((l) => lim.max_escolhas == null || l.length <= lim.max_escolhas, 'muitas_escolhas');
    case 'sim_nao':
      return z.boolean({ error: 'tipo' });
    case 'usuario':
      return z.string({ error: 'tipo' }).refine((s) => PADRAO_UUID.test(s), 'tipo').transform((s) => s.toLowerCase());
    case 'grupo':
      return z.number({ error: 'tipo' }).refine((n) => Number.isInteger(n) && n >= 1, 'tipo');
    default:
      return z.never({ error: 'nao_suportado' });
  }
}

export type ResultadoDaValidacao =
  | { ok: true; respostas: Respostas }
  | { ok: false; erros: ErroDeCampo[] };

/**
 * Valida e saneia as respostas contra a definição (RN-061 a RN-065), na ordem
 * do formulário: visibilidade pela condição sobre as anteriores já saneadas;
 * oculta é descartada; anexo e dado pessoal cifrado visíveis com valor, ou
 * obrigatórios, falham fechados; obrigatória sempre ou "quando"; tipo e limites pelo esquema Zod
 * da variável. Chave fora da definição é descartada.
 *
 * @param hoje - Data `AAAA-MM-DD` no fuso da instalação (datas relativas).
 */
export function validarRespostas(definicao: Definicao, respostas: Respostas, hoje: string): ResultadoDaValidacao {
  const saneadas: Respostas = {};
  const erros: ErroDeCampo[] = [];
  const erro = (v: Variavel, codigo: CodigoDeCampo) => erros.push({ campo: v.nome_tecnico, codigo, mensagem: mensagemDeCampo(codigo, v) });
  for (const v of definicao) {
    if (!condicaoVerdadeira(v.condicao_visibilidade, saneadas)) continue;
    const valor = Object.hasOwn(respostas, v.nome_tecnico) ? respostas[v.nome_tecnico] : undefined;
    const obrigatoria = v.obrigatoria === true || (v.obrigatoria_quando != null && condicaoVerdadeira(v.obrigatoria_quando, saneadas));
    if (tipoDe(v) === 'anexo' || v.sensivel === true) {
      if (!vazio(valor) || obrigatoria) erro(v, 'nao_suportado');
      continue;
    }
    if (vazio(valor)) {
      if (obrigatoria) erro(v, 'obrigatoria');
      continue;
    }
    const r = esquemaDaVariavel(v, hoje).safeParse(valor);
    if (!r.success) {
      erro(v, codigoDaFalha(r.error));
      continue;
    }
    if (tipoDe(v) === 'sim_nao' && obrigatoria && r.data === false) {
      erro(v, 'obrigatoria');
      continue;
    }
    saneadas[v.nome_tecnico] = r.data;
  }
  return erros.length === 0 ? { ok: true, respostas: saneadas } : { ok: false, erros };
}

/**
 * Código do campo a partir da falha do esquema da variável. Todo esquema de
 * `esquemaDaVariavel` emite um código da lista; mensagem fora dela vale `tipo`.
 */
export function codigoDaFalha(e: z.ZodError): CodigoDeCampo {
  const codigos: readonly string[] = CODIGOS_DE_CAMPO;
  const m = e.issues.map((i) => i.message).find((x) => codigos.includes(x));
  return (m as CodigoDeCampo | undefined) ?? 'tipo';
}

/**
 * Esquema Zod do formulário inteiro (RF-C05): `safeParse(respostas)` devolve
 * as respostas saneadas, ou uma falha por campo, com o nome técnico no
 * caminho e a mensagem em pt-BR.
 */
export function esquemaDoFormulario(definicao: Definicao, hoje: string) {
  return z.record(z.string(), z.unknown(), { error: 'As respostas precisam ser um objeto.' }).transform((respostas, ctx) => {
    const r = validarRespostas(definicao, respostas, hoje);
    if (r.ok) return r.respostas;
    for (const e of r.erros) ctx.addIssue({ code: 'custom', path: [e.campo], message: e.mensagem });
    return z.NEVER;
  });
}
