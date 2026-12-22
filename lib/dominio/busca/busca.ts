/**
 * Busca global de quem atende (spec 0029, RF-CO15 a RF-CO23): tetos, rótulos,
 * o número direto e a consulta da URL de `/buscar`. Domínio puro, sem Zod:
 * os componentes de cliente importam daqui.
 *
 * Duas portas: `numeroDaBusca` e `privado.numero_da_busca` são provadas pelas
 * mesmas fixtures (`tests/fixtures/busca-casos.json`, CT-CO10).
 */
import type { RotaDoRegistro } from '@/lib/dominio/atendimento/numero';
import { rotaDoNumero } from '@/lib/dominio/atendimento/numero';

export const GRUPOS_DA_BUSCA = ['registros', 'artigos', 'pessoas'] as const;
export type GrupoDaBusca = (typeof GRUPOS_DA_BUSCA)[number];

export const ROTULOS_DOS_GRUPOS: Record<GrupoDaBusca, string> = { registros: 'Registros', artigos: 'Artigos', pessoas: 'Pessoas' };

/** Os tipos de registro que a busca filtra, com o rótulo (a aprovação fica de fora). */
export const TIPOS_DA_BUSCA = [
  'incidente', 'requisicao', 'item_requisicao', 'tarefa_catalogo', 'tarefa_incidente',
  'problema', 'tarefa_problema', 'mudanca', 'tarefa_mudanca',
] as const;
export type TipoDaBusca = (typeof TIPOS_DA_BUSCA)[number];

export const ROTULOS_DOS_TIPOS_DA_BUSCA: Record<TipoDaBusca, string> = {
  incidente: 'Incidente', requisicao: 'Requisição', item_requisicao: 'Item de requisição', tarefa_catalogo: 'Tarefa de requisição',
  tarefa_incidente: 'Tarefa de incidente', problema: 'Problema', tarefa_problema: 'Tarefa de problema',
  mudanca: 'Mudança', tarefa_mudanca: 'Tarefa de mudança',
};

export const DIAS_DA_BUSCA = [7, 30, 90] as const;
export type DiasDaBusca = (typeof DIAS_DA_BUSCA)[number];

export const TERMO_MINIMO = 2;
export const TERMO_MAXIMO = 200;
export const LINHAS_NO_PAINEL = 10;
export const LINHAS_POR_PAGINA_DA_BUSCA = 25;
/** O banco pagina até o "100+": deslocamento máximo 75, quatro páginas. */
export const PAGINA_MAXIMA = 4;
/** Espera da digitação no painel (RF-CO21). */
export const ESPERA_DA_DIGITACAO_MS = 300;

export const MENSAGENS_DA_BUSCA = {
  falha: 'Não foi possível buscar agora. Tente de novo em alguns segundos.',
  limitado: 'Muitas buscas em pouco tempo. Espere um minuto e tente de novo.',
  haMais: 'Há mais resultados. Use um termo mais específico.',
  semPapel: 'Abrir o registro exige um papel de atendimento.',
  notaPrivada: 'encontrado em nota privada',
  curto: 'Digite ao menos 2 caracteres.',
  soOQueVe: 'A busca só mostra o que você pode ver.',
  copiado: 'E-mail copiado.',
  naoCopiado: 'Não foi possível copiar o e-mail.',
} as const;

const NUMERO = /^(sctask|ctask|itask|ptask|ritm|req|inc|prb|chg|kb)([0-9]{1,19})$/;

/**
 * O número digitado na forma canônica (prefixo em maiúsculas e zeros até sete
 * dígitos), ou null quando o texto não é um número (RF-CO18).
 *
 * @example numeroDaBusca('inc4512') // 'INC0004512'
 */
export function numeroDaBusca(texto: string): string | null {
  const m = NUMERO.exec(texto.trim().toLowerCase());
  return m ? `${m[1]!.toUpperCase()}${m[2]!.padStart(7, '0')}` : null;
}

/** O termo serve para buscar: de 2 a 200 caracteres depois de aparado. */
export function termoValido(texto: string): boolean {
  const n = [...texto.trim()].length;
  return n >= TERMO_MINIMO && n <= TERMO_MAXIMO;
}

/** A contagem do grupo: o banco conta até 101, mostrado como "100+". */
export function textoDaContagem(total: number): string {
  return total > 100 ? '100+' : String(total);
}

export type ItemDeRegistro = {
  numero: string; titulo: string; tipo: string; estado: string; grupo: string | null;
  atualizado_em: string; onde: 'registro' | 'nota_publica' | 'nota_privada'; exato: boolean;
};
export type ItemDeArtigo = { numero: string; titulo: string; atualizado_em: string; exato: boolean };
export type ItemDePessoa = { id: string | null; nome: string; email: string; departamento: string | null; cargo: string | null; inativa: boolean };
export type Grupo<T> = { total: number; mais: boolean; itens: T[] };
export type ResultadoDaBusca = { registros: Grupo<ItemDeRegistro>; artigos: Grupo<ItemDeArtigo>; pessoas: Grupo<ItemDePessoa> };

/** A rota do registro, pelo prefixo do número. */
export function rotaDoItem(numero: string): RotaDoRegistro | null {
  return rotaDoNumero(numero);
}

export type ConsultaDaBusca = {
  termo: string; grupo: GrupoDaBusca | null; tipo: TipoDaBusca | null; estado: string | null; dias: DiasDaBusca | null; pagina: number;
};

type Parametros = Record<string, string | string[] | undefined>;

const um = (p: Parametros, chave: string): string => {
  const v = p[chave];
  return (Array.isArray(v) ? v[0] : v) ?? '';
};

/**
 * A consulta de `/buscar` pela URL. O que não é conhecido cai no padrão: o
 * estado só vale com o tipo, e o tipo, o estado e o período são dos
 * registros e dos artigos (pessoas não têm período). A página vale só com um
 * grupo escolhido ("ver todos"). `estadosDe` é o vocabulário por tipo.
 */
export function lerConsultaDaBusca(p: Parametros, estadosDe: (tipo: TipoDaBusca) => readonly string[]): ConsultaDaBusca {
  const termo = um(p, 'termo').trim().slice(0, TERMO_MAXIMO);
  let grupo = (GRUPOS_DA_BUSCA as readonly string[]).includes(um(p, 'grupo')) ? (um(p, 'grupo') as GrupoDaBusca) : null;
  const tipo = (TIPOS_DA_BUSCA as readonly string[]).includes(um(p, 'tipo')) ? (um(p, 'tipo') as TipoDaBusca) : null;
  const estado = tipo && estadosDe(tipo).includes(um(p, 'estado')) ? um(p, 'estado') : null;
  if (tipo) grupo = 'registros';
  const dias = (DIAS_DA_BUSCA as readonly number[]).includes(Number(um(p, 'dias'))) ? (Number(um(p, 'dias')) as DiasDaBusca) : null;
  const n = Number(um(p, 'pagina'));
  const pagina = grupo && Number.isInteger(n) && n > 1 ? Math.min(n, PAGINA_MAXIMA) : 1;
  return { termo, grupo, tipo, estado, dias, pagina };
}

/** A query de `/buscar` da consulta (sem os padrões). */
export function queryDaBusca(c: ConsultaDaBusca): string {
  const q = new URLSearchParams();
  if (c.termo) q.set('termo', c.termo);
  if (c.grupo && !c.tipo) q.set('grupo', c.grupo);
  if (c.tipo) q.set('tipo', c.tipo);
  if (c.estado) q.set('estado', c.estado);
  if (c.dias) q.set('dias', String(c.dias));
  if (c.pagina > 1) q.set('pagina', String(c.pagina));
  const texto = q.toString();
  return texto ? `?${texto}` : '';
}
