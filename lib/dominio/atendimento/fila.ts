/**
 * Consulta da fila do console (spec 0023, RF-Q08 a RF-Q12; emenda do G1,
 * G0023-12): a leitura da query string, a lista fechada da ordenação e a
 * volta para a query string. Valor desconhecido é descartado sem erro (o
 * critério do RF-201 com `ordenar=senha_hash`): a ficha não aparece e a
 * ordem volta ao padrão. Domínio puro, sem Zod (a tela importa).
 */

/** As filas que `public.ler_fila_do_atendimento` conhece. */
export const FILAS = ['do_meu_grupo', 'sem_responsavel', 'atribuidos_a_mim', 'minhas_tarefas', 'grupo'] as const;
export type Fila = (typeof FILAS)[number];

/** Ordenações da lista fechada (RN-712, RNF-028); a primeira é o padrão. */
export const ORDENS = ['prazo', 'prioridade', 'numero', 'atualizado', 'estado'] as const;
export type Ordem = (typeof ORDENS)[number];
export const SENTIDOS = ['asc', 'desc'] as const;
export type Sentido = (typeof SENTIDOS)[number];

/** Filtros da query string (RF-Q10). */
export const TIPOS_DA_FILA = ['incidente', 'item', 'tarefa', 'problema', 'mudanca'] as const;
export type TipoDaFila = (typeof TIPOS_DA_FILA)[number];
export const ESTADOS_DA_FILA = ['abertos', 'encerrados', 'todos'] as const;
export type EstadoDaFila = (typeof ESTADOS_DA_FILA)[number];
export const PRIORIDADES_DA_FILA = ['P1', 'P2', 'P3', 'P4'] as const;
export type PrioridadeDaFila = (typeof PRIORIDADES_DA_FILA)[number];
export const SLA_DA_FILA = ['em-dia', 'em-risco', 'violado', 'pausado', 'sem-prazo'] as const;
export type SlaDaFila = (typeof SLA_DA_FILA)[number];

/** Linhas por página e por "Carregar mais" (RF-Q12). */
export const LINHAS_POR_PAGINA = 50;

export type ConsultaDaFila = {
  ordem: Ordem;
  sentido: Sentido;
  /** Vazio: o padrão do servidor (incidentes, itens e tarefas). */
  tipos: TipoDaFila[];
  estado: EstadoDaFila;
  prioridades: PrioridadeDaFila[];
  sla: SlaDaFila[];
};

export const CONSULTA_PADRAO: ConsultaDaFila = {
  ordem: 'prazo', sentido: 'asc', tipos: [], estado: 'abertos', prioridades: [], sla: [],
};

type Parametros = Record<string, string | string[] | undefined>;

/** Os valores de um parâmetro, repetido ou separado por vírgula. */
function valores(p: Parametros, nome: string): string[] {
  const bruto = p[nome];
  const lista = Array.isArray(bruto) ? bruto : bruto === undefined ? [] : [bruto];
  return lista.flatMap((v) => v.split(',')).map((v) => v.trim()).filter((v) => v.length > 0);
}

/** Os valores conhecidos, sem repetição, na ordem da lista fechada. */
function daLista<T extends string>(p: Parametros, nome: string, lista: readonly T[]): T[] {
  const lidos = new Set(valores(p, nome));
  return lista.filter((v) => lidos.has(v));
}

function umDaLista<T extends string>(p: Parametros, nome: string, lista: readonly T[], padrao: T): T {
  const [primeiro] = valores(p, nome);
  return (lista as readonly string[]).includes(primeiro ?? '') ? (primeiro as T) : padrao;
}

/**
 * Lê a consulta da query string. Nada aqui lança: o que não é da lista some.
 *
 * @example lerConsultaDaFila({ ordenar: 'senha_hash', prioridade: 'P1,P9' }) // ordem 'prazo', prioridades ['P1']
 */
export function lerConsultaDaFila(p: Parametros): ConsultaDaFila {
  return {
    ordem: umDaLista(p, 'ordenar', ORDENS, CONSULTA_PADRAO.ordem),
    sentido: umDaLista(p, 'sentido', SENTIDOS, CONSULTA_PADRAO.sentido),
    tipos: daLista(p, 'tipo', TIPOS_DA_FILA),
    estado: umDaLista(p, 'estado', ESTADOS_DA_FILA, CONSULTA_PADRAO.estado),
    prioridades: daLista(p, 'prioridade', PRIORIDADES_DA_FILA),
    sla: daLista(p, 'sla', SLA_DA_FILA),
  };
}

/** Os filtros no formato de `p_filtros` (chaves só quando há valor). */
export function filtrosParaRpc(c: ConsultaDaFila): Record<string, unknown> {
  const f: Record<string, unknown> = { estado: c.estado };
  if (c.tipos.length > 0) f.tipos = c.tipos;
  if (c.prioridades.length > 0) f.prioridades = c.prioridades;
  if (c.sla.length > 0) f.sla = c.sla.map((s) => s.replace('-', '_'));
  return f;
}

/**
 * A query string da consulta, sem os valores padrão (link compartilhável,
 * RF-201). Começa por `?` quando há algo; senão, vazia.
 */
export function queryDaFila(c: ConsultaDaFila, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(extra)) q.set(k, v);
  if (c.tipos.length > 0) q.set('tipo', c.tipos.join(','));
  if (c.estado !== CONSULTA_PADRAO.estado) q.set('estado', c.estado);
  if (c.prioridades.length > 0) q.set('prioridade', c.prioridades.join(','));
  if (c.sla.length > 0) q.set('sla', c.sla.join(','));
  if (c.ordem !== CONSULTA_PADRAO.ordem) q.set('ordenar', c.ordem);
  if (c.sentido !== CONSULTA_PADRAO.sentido) q.set('sentido', c.sentido);
  const texto = q.toString();
  return texto ? `?${texto}` : '';
}

export const ROTULOS_DOS_TIPOS: Record<TipoDaFila, string> = {
  incidente: 'Incidentes', item: 'Itens de requisição', tarefa: 'Tarefas', problema: 'Problemas', mudanca: 'Mudanças',
};
export const ROTULOS_DOS_ESTADOS: Record<EstadoDaFila, string> = { abertos: 'Abertos', encerrados: 'Encerrados', todos: 'Todos os estados' };
export const ROTULOS_DO_SLA: Record<SlaDaFila, string> = {
  'em-dia': 'SLA em dia', 'em-risco': 'SLA em risco', violado: 'SLA violado', pausado: 'SLA em pausa', 'sem-prazo': 'Sem prazo',
};
export const ROTULOS_DAS_ORDENS: Record<Ordem, string> = {
  prazo: 'Prazo de SLA', prioridade: 'Prioridade', numero: 'Número', atualizado: 'Atualizado em', estado: 'Estado',
};

/** Uma ficha de filtro ativo (RF-Q10): o rótulo e a consulta sem ela. */
export type Ficha = { rotulo: string; semEla: ConsultaDaFila };

/** As fichas dos filtros ativos, na ordem dos filtros. */
export function fichasDaConsulta(c: ConsultaDaFila): Ficha[] {
  const fichas: Ficha[] = [];
  for (const t of c.tipos) fichas.push({ rotulo: ROTULOS_DOS_TIPOS[t], semEla: { ...c, tipos: c.tipos.filter((x) => x !== t) } });
  if (c.estado !== CONSULTA_PADRAO.estado) fichas.push({ rotulo: ROTULOS_DOS_ESTADOS[c.estado], semEla: { ...c, estado: CONSULTA_PADRAO.estado } });
  for (const p of c.prioridades) fichas.push({ rotulo: p, semEla: { ...c, prioridades: c.prioridades.filter((x) => x !== p) } });
  for (const s of c.sla) fichas.push({ rotulo: ROTULOS_DO_SLA[s], semEla: { ...c, sla: c.sla.filter((x) => x !== s) } });
  return fichas;
}

/** A consulta sem nenhum filtro, mantendo a ordenação ("Limpar filtros"). */
export function semFiltros(c: ConsultaDaFila): ConsultaDaFila {
  return { ...CONSULTA_PADRAO, ordem: c.ordem, sentido: c.sentido };
}

/** A consulta ao clicar no cabeçalho da coluna: a mesma ordem inverte o sentido; outra começa em `asc`. */
export function ordenarPor(c: ConsultaDaFila, ordem: Ordem): ConsultaDaFila {
  return { ...c, ordem, sentido: c.ordem === ordem && c.sentido === 'asc' ? 'desc' : 'asc' };
}

/** `aria-sort` do cabeçalho da coluna. */
export function ariaSort(c: ConsultaDaFila, ordem: Ordem): 'ascending' | 'descending' | 'none' {
  if (c.ordem !== ordem) return 'none';
  return c.sentido === 'asc' ? 'ascending' : 'descending';
}

/** "Mostrando 50 de 132 registros" e "mais de 1.000" acima do limite (RF-Q12). */
export function textoDoTotal(mostrando: number, total: number, limitado: boolean): string {
  const de = limitado ? 'mais de 1.000' : total.toLocaleString('pt-BR');
  const palavra = !limitado && total === 1 ? 'registro' : 'registros';
  return `Mostrando ${mostrando.toLocaleString('pt-BR')} de ${de} ${palavra}`;
}

/** O anúncio de "Carregar mais" (região viva educada). */
export function textoDeCarregados(n: number): string {
  return n === 1 ? '1 registro carregado' : `${n} registros carregados`;
}

/** Id de grupo da rota `/filas/grupos/[grupo]`: inteiro positivo, sem zero à esquerda; senão null (404). */
export function idDoGrupo(texto: string): number | null {
  if (!/^[1-9][0-9]{0,15}$/.test(texto)) return null;
  const n = Number(texto);
  return Number.isSafeInteger(n) ? n : null;
}
