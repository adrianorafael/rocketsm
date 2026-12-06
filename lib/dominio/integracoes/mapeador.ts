/**
 * Mapeador declarativo de payload (ADR 0016, CTRL-011, spec 0006 RF-I14 e
 * RF-I15; 07-integracoes, seções 3.2 e 3.3). Nada é executado: cada campo do
 * alerta vem de um caminho (`caminho`), de um modelo de texto com marcadores
 * `{{ caminho }}` (`modelo`) ou de um valor fixo (`valor`), passa por uma
 * tabela de conversão (`converter`) e cai no `padrao` quando falta.
 *
 * O modelo é expandido numa passada só: o texto extraído do payload entra na
 * saída como está e nunca é lido de novo como modelo. A conversão só casa
 * chave própria da tabela (`Object.hasOwn`): "constructor" e "__proto__" não
 * alcançam o protótipo. Todo valor é texto não confiável (RN-569): o
 * resultado é validado pelo esquema do payload genérico antes de seguir.
 * Domínio puro (SD-005).
 */
import { z } from 'zod';
import { avaliar, avaliarLista, ehErroDeCaminho, lerCaminho, type Caminho } from './jsonpath';
import { IMPACTOS, URGENCIAS, prioridadeDaMatriz, type Prioridade } from '@/lib/dominio/registros/prioridade';

/** RN-568: até 500 alertas por entrega. */
export const MAXIMO_DE_ALERTAS = 500;
/** Erro de entrega acima de 500 alertas; a rota responde 413 (RF-I13). */
export const ERRO_MUITOS_ALERTAS = 'entrega com mais de 500 alertas';
/** 07, seção 3.3: valor extraído truncado em 20.000 caracteres. */
export const TAMANHO_MAXIMO_DO_VALOR = 20_000;
/** 07, seção 3.2: `detalhes` guardado até 32 KB. */
export const TAMANHO_MAXIMO_DOS_DETALHES = 32 * 1024;

export const CAMPOS_DO_ALERTA = [
  'status', 'chave_deduplicacao', 'chave_correlacao', 'titulo', 'descricao', 'impacto', 'urgencia',
  'servico_afetado', 'grupo', 'link_origem', 'ocorrido_em', 'detalhes',
] as const;
export type CampoDoAlerta = (typeof CAMPOS_DO_ALERTA)[number];

const TextoCurto = z.string().max(200);
const RegraDeCampo = z.strictObject({
  caminho: z.string().max(256).optional(),
  modelo: z.string().max(2000).optional(),
  valor: TextoCurto.optional(),
  converter: z.record(z.string().max(200), TextoCurto).optional()
    .refine((c) => c === undefined || Object.keys(c).length <= 100, 'no máximo 100 conversões'),
  padrao: TextoCurto.optional(),
}).refine((r) => [r.caminho, r.modelo, r.valor].filter((x) => x !== undefined).length <= 1,
  'use só um de caminho, modelo e valor');

/** As regras guardadas em `mapeamentos_integracao.regras`. */
export const EsquemaMapeamento = z.strictObject({
  nome: z.string().max(120).optional(),
  iterar_em: z.string().max(256).optional(),
  campos: z.partialRecord(z.enum(CAMPOS_DO_ALERTA), RegraDeCampo),
});
export type Mapeamento = z.infer<typeof EsquemaMapeamento>;

const truncar = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

/** O alerta normalizado (payload genérico de 07, seção 3.2). */
export const EsquemaAlerta = z.strictObject({
  versao: z.literal('1').optional(),
  evento: z.literal('alerta').optional(),
  status: z.enum(['disparado', 'resolvido']),
  chave_deduplicacao: z.string().trim().min(1).max(300),
  chave_correlacao: z.string().trim().max(200).optional(),
  titulo: z.string().trim().min(1).transform((s) => truncar(s, 200)),
  descricao: z.string().max(TAMANHO_MAXIMO_DO_VALOR).optional(),
  impacto: z.enum(IMPACTOS).optional(),
  urgencia: z.enum(URGENCIAS).optional(),
  servico_afetado: z.string().max(120).optional(),
  grupo: z.string().max(120).optional(),
  link_origem: z.string().max(2000).optional(),
  ocorrido_em: z.string().max(40).optional(),
  detalhes: z.record(z.string(), z.unknown()).optional()
    .refine((d) => d === undefined || JSON.stringify(d).length <= TAMANHO_MAXIMO_DOS_DETALHES, 'detalhes acima de 32 KB'),
});
export type Alerta = z.infer<typeof EsquemaAlerta>;

/** Resultado do mapeamento de uma entrega: alertas válidos e erros por posição. */
export type ResultadoDoMapeamento =
  | { ok: true; alertas: Alerta[] }
  | { ok: false; erros: string[] };

/**
 * Texto do problema em pt-BR (R17): as mensagens padrão do Zod são em
 * inglês, então só a mensagem própria (`refine`) passa; o resto vira texto fixo.
 */
export function descreverProblema(issue: z.core.$ZodIssue): string {
  const onde = issue.path.join('.') || 'corpo';
  if (issue.code === 'unrecognized_keys') return `${onde}: campo não permitido (${issue.keys.join(', ')})`;
  if (issue.code === 'custom') return `${onde}: ${issue.message}`;
  return `${onde}: valor ausente ou inválido`;
}

const ENUMS: Partial<Record<CampoDoAlerta, readonly string[]>> = {
  status: ['disparado', 'resolvido'], impacto: IMPACTOS, urgencia: URGENCIAS,
};

function comoTexto(v: unknown): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v === 'string') return truncar(v, TAMANHO_MAXIMO_DO_VALOR);
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return truncar(JSON.stringify(v), TAMANHO_MAXIMO_DO_VALOR);
}

type Marcador = { texto: string } | { caminho: Caminho };

/** Lê um modelo uma vez, antes de qualquer payload. */
function lerModelo(modelo: string): Marcador[] | string {
  const partes: Marcador[] = [];
  let i = 0;
  while (i < modelo.length) {
    const abre = modelo.indexOf('{{', i);
    if (abre < 0) {
      partes.push({ texto: modelo.slice(i) });
      break;
    }
    const fecha = modelo.indexOf('}}', abre + 2);
    if (fecha < 0) return 'marcador {{ sem fechamento';
    if (abre > i) partes.push({ texto: modelo.slice(i, abre) });
    const caminho = lerCaminho(modelo.slice(abre + 2, fecha).trim());
    if (ehErroDeCaminho(caminho)) return caminho.erro;
    partes.push({ caminho });
    i = fecha + 2;
  }
  return partes;
}

type CampoCompilado = {
  campo: CampoDoAlerta;
  obter: (item: unknown, mensagem: unknown) => unknown;
  converter?: Record<string, string>;
  padrao?: string;
};

/**
 * Valida as regras e compila os caminhos e modelos.
 *
 * @returns Os campos compilados e o caminho de iteração, ou a lista de erros.
 */
export function compilarMapeamento(regras: unknown):
  { ok: true; iterar: Caminho | null; campos: CampoCompilado[] } | { ok: false; erros: string[] } {
  const r = EsquemaMapeamento.safeParse(regras);
  if (!r.success) return { ok: false, erros: r.error.issues.map((i) => `mapeamento: ${descreverProblema(i)}`) };
  const erros: string[] = [];
  let iterar: Caminho | null = null;
  if (r.data.iterar_em !== undefined) {
    const c = lerCaminho(r.data.iterar_em, true);
    if (ehErroDeCaminho(c)) erros.push(`iterar_em: ${c.erro}`);
    else iterar = c;
  }
  const campos: CampoCompilado[] = [];
  for (const campo of CAMPOS_DO_ALERTA) {
    const regra = r.data.campos[campo];
    if (!regra) continue;
    let obter: CampoCompilado['obter'] = () => undefined;
    if (regra.caminho !== undefined) {
      const c = lerCaminho(regra.caminho);
      if (ehErroDeCaminho(c)) { erros.push(`${campo}: ${c.erro}`); continue; }
      obter = campo === 'detalhes' ? (item, msg) => avaliar(c, item, msg) : (item, msg) => comoTexto(avaliar(c, item, msg));
    } else if (regra.modelo !== undefined) {
      const partes = lerModelo(regra.modelo);
      if (typeof partes === 'string') { erros.push(`${campo}: ${partes}`); continue; }
      obter = (item, msg) => truncar(
        partes.map((p) => ('texto' in p ? p.texto : comoTexto(avaliar(p.caminho, item, msg)) ?? '')).join(''),
        TAMANHO_MAXIMO_DO_VALOR);
    } else if (regra.valor !== undefined) {
      const fixo = regra.valor;
      obter = () => fixo;
    }
    campos.push({ campo, obter, converter: regra.converter, padrao: regra.padrao });
  }
  return erros.length ? { ok: false, erros } : { ok: true, iterar, campos };
}

function mapearItem(campos: CampoCompilado[], item: unknown, mensagem: unknown): Record<string, unknown> | string {
  const saida: Record<string, unknown> = {};
  for (const c of campos) {
    let v = c.obter(item, mensagem);
    if (typeof v === 'string' && c.converter && Object.hasOwn(c.converter, v)) v = c.converter[v];
    if (v === undefined || v === '') v = c.padrao;
    const permitidos = ENUMS[c.campo];
    if (permitidos && v !== undefined && !permitidos.includes(v as string)) {
      if (c.padrao === undefined || !permitidos.includes(c.padrao)) return `${c.campo}: valor fora da lista`;
      v = c.padrao;
    }
    if (v !== undefined) saida[c.campo] = v;
  }
  return saida;
}

/**
 * Aplica um mapeamento a uma entrega já lida como JSON.
 *
 * @param mensagem - O corpo da entrega.
 * @param regras - Regras do mapeamento; `null` aceita o payload genérico como está.
 * @returns Os alertas válidos, ou os erros (nada é criado quando há erro).
 */
export function mapearEntrega(mensagem: unknown, regras: unknown | null): ResultadoDoMapeamento {
  let brutos: unknown[];
  if (regras === null) {
    brutos = [mensagem];
  } else {
    const compilado = compilarMapeamento(regras);
    if (!compilado.ok) return compilado;
    const itens = compilado.iterar ? avaliarLista(compilado.iterar, mensagem) : [mensagem];
    if (itens.length > MAXIMO_DE_ALERTAS) return { ok: false, erros: [ERRO_MUITOS_ALERTAS] };
    const mapeados: unknown[] = [];
    const erros: string[] = [];
    itens.forEach((item, n) => {
      const m = mapearItem(compilado.campos, item, mensagem);
      if (typeof m === 'string') erros.push(`alerta ${n}: ${m}`);
      else mapeados.push(m);
    });
    if (erros.length) return { ok: false, erros };
    brutos = mapeados;
  }
  if (brutos.length === 0) return { ok: false, erros: ['nenhum alerta na entrega'] };
  const alertas: Alerta[] = [];
  const erros: string[] = [];
  brutos.forEach((b, n) => {
    const r = EsquemaAlerta.safeParse(b);
    if (r.success) alertas.push(r.data);
    else erros.push(...r.error.issues.map((i) => `alerta ${n}: ${descreverProblema(i)}`));
  });
  return erros.length ? { ok: false, erros } : { ok: true, alertas };
}

/** O que a tela de teste mostra para cada alerta (RF-I20, J-04 passo 2). */
export type PreviaDeIncidente = {
  status: Alerta['status'];
  titulo: string;
  descricao: string | null;
  impacto: string;
  urgencia: string;
  prioridade: Prioridade;
  grupo: string | null;
  chave_deduplicacao: string;
  chave_correlacao: string | null;
};

/**
 * Prévia dos incidentes que a entrega criaria, com a matriz de fábrica
 * (a instalação pode ter outra; a prévia avisa isso na tela).
 */
export function previaDosIncidentes(alertas: readonly Alerta[]): PreviaDeIncidente[] {
  return alertas.map((a) => {
    const impacto = a.impacto ?? 'medio';
    const urgencia = a.urgencia ?? 'media';
    return {
      status: a.status, titulo: a.titulo, descricao: a.descricao ?? null, impacto, urgencia,
      prioridade: prioridadeDaMatriz(impacto, urgencia), grupo: a.grupo ?? null,
      chave_deduplicacao: a.chave_deduplicacao, chave_correlacao: a.chave_correlacao ?? null,
    };
  });
}
