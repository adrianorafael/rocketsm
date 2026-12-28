/**
 * Máquina de estados por tipo de registro (spec 0004: RF-N01 a RF-N03).
 *
 * Fonte única: docs/04-workflows/workflows-por-tipo.md (transições, quem pode
 * e guardas), com RN-005, RN-012, RN-110, RN-114, RN-118, RN-123, RN-155,
 * RN-158, RN-160 a RN-166, RN-177 e RN-212. A tabela `public.transicoes_estado`
 * da migração 20261205150000 tem exatamente os mesmos pares (tipo, variante,
 * de, para, reabertura): tests/unit/registros-paridade.test.ts confere.
 *
 * O banco confere só o par; quem pode e as guardas ficam aqui, porque
 * dependem de quem pede e do que ela enviou. Domínio puro (SD-005).
 */
import { ErroDeDominio, falha, sucesso, type Resultado } from '@/lib/dominio/erros';
import { MENSAGENS_DE_TRANSICAO } from './mensagens';
import {
  CODIGOS_SO_DO_SISTEMA,
  ehTerminal,
  LIMITES_DE_TEXTO,
  MOTIVOS_DE_ESPERA,
  type MotivoDeEspera,
  TIPOS_DE_TAREFA,
  type TipoDeRegistro,
  type VarianteDeMudanca,
} from './tipos';

/**
 * Relação de quem pede com o registro. A porta de entrada calcula a partir do
 * banco (`public.contexto_de_acao`): papel de fábrica sozinho não basta.
 */
export type Quem =
  | 'solicitante'
  | 'beneficiario'
  | 'agente_do_grupo'
  | 'coordenador'
  | 'gestor_de_mudancas'
  | 'responsavel'
  | 'aprovador'
  | 'sistema';

/** Condições que a transição exige, conferidas na ordem desta lista. */
export type Guarda =
  | 'grupo_preenchido'
  | 'motivo_espera'
  | 'nota'
  | 'motivo_cancelamento'
  | 'codigo_e_solucao'
  | 'categoria'
  | 'sem_filhas_abertas'
  | 'problema_vinculado'
  | 'prazo_reabertura'
  | 'pai_nao_terminal'
  | 'duplicado_de_aberto';

/** Uma aresta do grafo. `de` nulo é a criação; `variante` só na mudança. */
export type Transicao = {
  tipo: TipoDeRegistro;
  variante: VarianteDeMudanca | null;
  de: string | null;
  para: string;
  quem: readonly Quem[];
  guardas: readonly Guarda[];
  reabertura: boolean;
};

type Aresta = [de: string | null | readonly string[], para: string, quem: readonly Quem[], guardas?: readonly Guarda[], reabertura?: true];

const S: Quem = 'solicitante';
const B: Quem = 'beneficiario';
const A: Quem = 'agente_do_grupo';
const C: Quem = 'coordenador';
const G: Quem = 'gestor_de_mudancas';
const R: Quem = 'responsavel';
const P: Quem = 'aprovador';
const SIS: Quem = 'sistema';

const RESOLUCAO_DO_INCIDENTE: readonly Guarda[] = ['grupo_preenchido', 'codigo_e_solucao', 'categoria', 'sem_filhas_abertas', 'problema_vinculado'];

// workflows-por-tipo.md, seção 4 (INC).
const INCIDENTE: Aresta[] = [
  [null, 'novo', [S, A, SIS]],
  ['novo', 'em_atendimento', [A, C], ['grupo_preenchido']],
  ['novo', 'em_espera', [A, C], ['grupo_preenchido', 'motivo_espera']],
  ['em_atendimento', 'em_espera', [A, C], ['motivo_espera']],
  ['em_espera', 'em_atendimento', [A, C, SIS]],
  [['novo', 'em_atendimento', 'em_espera'], 'resolvido', [A, C, SIS], RESOLUCAO_DO_INCIDENTE],
  ['resolvido', 'em_atendimento', [S, A, C, SIS], ['nota'], true],
  ['resolvido', 'fechado', [S, SIS]],
  [['novo', 'em_atendimento', 'em_espera'], 'fechado', [A, C], ['duplicado_de_aberto']],
  [['novo', 'em_atendimento', 'em_espera'], 'cancelado', [S, A, C], ['motivo_cancelamento']],
];

// Seção 2 (RITM).
const ITEM_REQUISICAO: Aresta[] = [
  [null, 'aguardando_aprovacao', [SIS]],
  [null, 'aberto', [SIS]],
  ['aguardando_aprovacao', 'aberto', [SIS]],
  ['aguardando_aprovacao', 'rejeitado', [SIS]],
  ['aguardando_aprovacao', 'cancelado', [S, A, C], ['motivo_cancelamento']],
  ['aberto', 'em_atendimento', [A, C, SIS], ['grupo_preenchido']],
  ['aberto', 'em_espera', [A, C], ['grupo_preenchido', 'motivo_espera']],
  ['em_atendimento', 'em_espera', [A, C], ['motivo_espera']],
  ['em_espera', 'em_atendimento', [A, C, SIS]],
  [['aberto', 'em_atendimento', 'em_espera'], 'concluido', [A, C, SIS], ['sem_filhas_abertas']],
  [['aberto', 'em_atendimento', 'em_espera'], 'nao_concluido', [A, C, SIS], ['nota']],
  ['aberto', 'cancelado', [S, A, C], ['motivo_cancelamento']],
  [['em_atendimento', 'em_espera'], 'cancelado', [A, C], ['motivo_cancelamento']],
  ['concluido', 'em_atendimento', [S, B, A, C], ['nota', 'prazo_reabertura'], true],
  ['nao_concluido', 'em_atendimento', [C], ['nota', 'prazo_reabertura'], true],
];

// Seção 1 (REQ): estado derivado dos RITM, só o sistema (RN-100, RN-101).
const REQUISICAO: Aresta[] = [
  [null, 'aberta', [SIS]],
  ['aberta', 'concluida', [SIS]],
  ['aberta', 'cancelada', [SIS]],
  ['concluida', 'aberta', [SIS]],
];

const EM_CURSO = ['aberta', 'em_atendimento', 'em_espera'] as const;

// Seção 3 (tarefas). `pendente` só em SCTASK e CTASK (RN-108, RN-276).
function tarefa(comPendente: boolean): Aresta[] {
  const pendente: Aresta[] = comPendente
    ? [
        [null, 'pendente', [SIS]],
        ['pendente', 'aberta', [SIS]],
        ['pendente', 'cancelada', [A, C, SIS], ['motivo_cancelamento']],
      ]
    : [];
  return [
    ...pendente,
    [null, 'aberta', [A, C, SIS]],
    ['aberta', 'em_atendimento', [A, C], ['grupo_preenchido']],
    ['em_atendimento', 'em_espera', [A, C], ['motivo_espera']],
    ['em_espera', 'em_atendimento', [A, C]],
    [EM_CURSO, 'concluida', [A, C], ['nota']],
    [EM_CURSO, 'nao_concluida', [A, C], ['nota']],
    [EM_CURSO, 'cancelada', [A, C, SIS], ['motivo_cancelamento']],
    [['concluida', 'nao_concluida'], 'em_atendimento', [C], ['nota', 'pai_nao_terminal'], true],
  ];
}

const PRB_ABERTO = ['novo', 'em_analise', 'causa_identificada', 'erro_conhecido'] as const;

// Seção 5 (PRB). Guardas de causa raiz, contorno e artigo: spec de problemas.
const PROBLEMA: Aresta[] = [
  [null, 'novo', [A, C]],
  ['novo', 'em_analise', [A, C], ['grupo_preenchido']],
  ['em_analise', 'causa_identificada', [A, C]],
  ['causa_identificada', 'em_analise', [A, C], ['nota']],
  ['causa_identificada', 'erro_conhecido', [C]],
  [['causa_identificada', 'erro_conhecido'], 'resolvido', [A, C], ['sem_filhas_abertas']],
  ['resolvido', 'em_analise', [C], ['nota'], true],
  ['resolvido', 'fechado', [C]],
  [PRB_ABERTO, 'cancelado', [C], ['motivo_cancelamento']],
  [PRB_ABERTO, 'fechado', [C], ['duplicado_de_aberto']],
];

// Seção 6 (CHG). Guardas de janela, congelamento, risco e CTASK: spec de mudanças.
const IMPLEMENTACAO: Aresta[] = [
  ['agendada', 'em_implementacao', [R, G]],
  ['em_implementacao', 'em_revisao', [R, G]],
  ['em_revisao', 'fechada', [R, G]],
];
const MUDANCA: Record<VarianteDeMudanca, Aresta[]> = {
  padrao: [
    [null, 'rascunho', [A, C, G]],
    ['rascunho', 'agendada', [R]],
    ...IMPLEMENTACAO,
    [['rascunho', 'agendada'], 'cancelada', [R, G], ['motivo_cancelamento']],
  ],
  normal: [
    [null, 'rascunho', [A, C, G, SIS]],
    ['rascunho', 'avaliacao', [S, R]],
    ['avaliacao', 'rascunho', [G], ['nota']],
    ['avaliacao', 'aguardando_aprovacao', [G]],
    ['aguardando_aprovacao', 'agendada', [SIS]],
    ['aguardando_aprovacao', 'rascunho', [G, SIS], ['nota']],
    ['agendada', 'aguardando_aprovacao', [R]],
    ['agendada', 'rascunho', [R, G], ['nota']],
    ...IMPLEMENTACAO,
    [['rascunho', 'avaliacao', 'aguardando_aprovacao', 'agendada'], 'cancelada', [R, G], ['motivo_cancelamento']],
  ],
  emergencial: [
    [null, 'rascunho', [A, C, G]],
    ['rascunho', 'aguardando_aprovacao', [S, R]],
    ['aguardando_aprovacao', 'agendada', [SIS]],
    ['aguardando_aprovacao', 'rascunho', [SIS], ['nota']],
    ['agendada', 'aguardando_aprovacao', [R]],
    ['agendada', 'rascunho', [R, G], ['nota']],
    ...IMPLEMENTACAO,
    [['rascunho', 'aguardando_aprovacao', 'agendada'], 'cancelada', [R, G], ['motivo_cancelamento']],
  ],
};

// Seção 7 (APR).
const APROVACAO: Aresta[] = [
  [null, 'pendente', [A, C, G, SIS]],
  ['pendente', 'aprovada', [P]],
  ['pendente', 'rejeitada', [P, SIS], ['nota']],
  ['pendente', 'cancelada', [SIS]],
];

function expandir(tipo: TipoDeRegistro, variante: VarianteDeMudanca | null, arestas: Aresta[]): Transicao[] {
  return arestas.flatMap(([de, para, quem, guardas = [], reabertura]) => {
    const origens: readonly (string | null)[] = de === null || typeof de === 'string' ? [de] : de;
    return origens.map((d) => ({ tipo, variante, de: d, para, quem, guardas, reabertura: reabertura === true }));
  });
}

/** O grafo inteiro, uma linha por aresta. É a semente de `public.transicoes_estado`. */
export const TRANSICOES: readonly Transicao[] = [
  ...expandir('requisicao', null, REQUISICAO),
  ...expandir('item_requisicao', null, ITEM_REQUISICAO),
  ...expandir('tarefa_catalogo', null, tarefa(true)),
  ...expandir('incidente', null, INCIDENTE),
  ...expandir('tarefa_incidente', null, tarefa(false)),
  ...expandir('problema', null, PROBLEMA),
  ...expandir('tarefa_problema', null, tarefa(false)),
  ...expandir('mudanca', 'padrao', MUDANCA.padrao),
  ...expandir('mudanca', 'normal', MUDANCA.normal),
  ...expandir('mudanca', 'emergencial', MUDANCA.emergencial),
  ...expandir('tarefa_mudanca', null, tarefa(true)),
  ...expandir('aprovacao', null, APROVACAO),
];

/**
 * Procura a aresta. Na mudança, a variante é obrigatória; nos demais tipos é
 * ignorada.
 */
export function acharTransicao(
  tipo: TipoDeRegistro,
  variante: VarianteDeMudanca | null,
  de: string | null,
  para: string,
): Transicao | undefined {
  const v = tipo === 'mudanca' ? variante : null;
  return TRANSICOES.find((t) => t.tipo === tipo && t.variante === v && t.de === de && t.para === para);
}

/** Estados para onde o registro pode ir agora, por qualquer pessoa ou pelo sistema (RN-708: colunas do kanban). */
export function destinosPossiveis(tipo: TipoDeRegistro, variante: VarianteDeMudanca | null, de: string): string[] {
  const v = tipo === 'mudanca' ? variante : null;
  return TRANSICOES.filter((t) => t.tipo === tipo && t.variante === v && t.de === de).map((t) => t.para);
}

/** O que o pedido traz, mais os sinais do registro que as guardas leem. */
export type PedidoDeTransicao = {
  tipo: TipoDeRegistro;
  variante: VarianteDeMudanca | null;
  /** Estado atual; nulo na criação. */
  de: string | null;
  para: string;
  /** Relações de quem pede com o registro (vazia para quem só lê). */
  quem: ReadonlySet<Quem>;
  grupoPreenchido?: boolean;
  motivoEspera?: string | null;
  nota?: string | null;
  motivoCancelamentoId?: number | null;
  codigoResolucao?: string | null;
  solucao?: string | null;
  categoriaPreenchida?: boolean;
  filhasAbertas?: number;
  incidenteGrave?: boolean;
  /**
   * O coordenador justificou resolver o grave sem análise de causa (spec
   * 0024, B2, RF-IN25): vale como o problema vinculado, só para o grave.
   */
  semAnaliseDeCausa?: boolean;
  temProblemaVinculado?: boolean;
  /** Quando o registro chegou ao estado terminal (reabertura do RITM). */
  terminoEm?: Date | null;
  /**
   * Dias úteis desde o término contados pelo banco no calendário do registro,
   * com feriados (spec 0007, RF-C19, PEND-027). Ausente: segunda a sexta.
   */
  diasUteisDesdeTermino?: number | null;
  agora?: Date;
  paiTerminal?: boolean;
  /** O original do duplicado existe, é do mesmo tipo e não é terminal (RN-024). */
  duplicadoDeAberto?: boolean;
};

/** Prazo de reabertura do RITM, em dias úteis (RN-012, RN-122). */
export const DIAS_UTEIS_PARA_REABRIR = 5;
/** Fuso padrão da instalação (RN-014), usado na contagem de dias úteis. */
export const FUSO_PADRAO = 'America/Sao_Paulo';

function dataLocal(instante: Date, fuso: string): { ano: number; mes: number; dia: number } {
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instante);
  const valor = (tipo: string) => Number(partes.find((p) => p.type === tipo)?.value);
  return { ano: valor('year'), mes: valor('month'), dia: valor('day') };
}

/**
 * Dias úteis (segunda a sexta) depois do dia de `inicio` até o dia de `fim`,
 * inclusive, no fuso dado. Feriados do calendário de expediente ainda não
 * entram (spec 0004, risco residual 2).
 *
 * @example diasUteisEntre(sexta 16h, segunda 9h) === 1
 */
export function diasUteisEntre(inicio: Date, fim: Date, fuso: string = FUSO_PADRAO): number {
  const a = dataLocal(inicio, fuso);
  const b = dataLocal(fim, fuso);
  const DIA = 86_400_000;
  const primeiro = Date.UTC(a.ano, a.mes - 1, a.dia);
  const ultimo = Date.UTC(b.ano, b.mes - 1, b.dia);
  let uteis = 0;
  for (let t = primeiro + DIA; t <= ultimo; t += DIA) {
    const semana = new Date(t).getUTCDay();
    if (semana !== 0 && semana !== 6) uteis += 1;
  }
  return uteis;
}

function preenchido(texto: string | null | undefined): boolean {
  return typeof texto === 'string' && texto.trim().length > 0;
}

function recusa(codigo: 'sem_permissao' | 'regra_violada' | 'transicao_invalida', mensagem: string): Resultado<never, ErroDeDominio> {
  return falha(new ErroDeDominio(codigo, mensagem));
}

function conferirGuarda(guarda: Guarda, p: PedidoDeTransicao): string | null {
  const m = MENSAGENS_DE_TRANSICAO;
  switch (guarda) {
    case 'grupo_preenchido':
      return p.grupoPreenchido ? null : m.grupoObrigatorio;
    case 'motivo_espera':
      return (MOTIVOS_DE_ESPERA as readonly string[]).includes(p.motivoEspera ?? '') ? null : m.motivoDeEspera;
    case 'nota':
      return preenchido(p.nota) ? null : m.notaObrigatoria;
    case 'motivo_cancelamento':
      return typeof p.motivoCancelamentoId === 'number' && p.motivoCancelamentoId > 0 ? null : m.motivoDeCancelamento;
    case 'codigo_e_solucao': {
      const codigo = p.codigoResolucao ?? '';
      const solucao = (p.solucao ?? '').trim();
      const codigoValido = /^[a-z][a-z0-9_]{2,59}$/.test(codigo) && !(CODIGOS_SO_DO_SISTEMA as readonly string[]).includes(codigo);
      const solucaoValida = solucao.length >= LIMITES_DE_TEXTO.solucaoMinima && solucao.length <= LIMITES_DE_TEXTO.solucaoMaxima;
      return codigoValido && solucaoValida ? null : m.codigoESolucao;
    }
    case 'categoria':
      return p.categoriaPreenchida ? null : m.categoriaObrigatoria;
    case 'sem_filhas_abertas':
      if ((p.filhasAbertas ?? 0) === 0) return null;
      return p.para === 'resolvido' ? m.filhasAbertasAoResolver : m.filhasAbertasAoConcluir;
    case 'problema_vinculado':
      if (p.temProblemaVinculado) return null;
      if (p.incidenteGrave) return p.semAnaliseDeCausa ? null : m.graveSemProblema;
      return p.codigoResolucao === 'solucao_contorno' ? m.contornoSemProblema : null;
    case 'prazo_reabertura': {
      if (!p.terminoEm) return m.prazoDeReaberturaEsgotado;
      const dias = p.diasUteisDesdeTermino ?? diasUteisEntre(p.terminoEm, p.agora ?? new Date());
      return dias <= DIAS_UTEIS_PARA_REABRIR ? null : m.prazoDeReaberturaEsgotado;
    }
    case 'pai_nao_terminal':
      return p.paiTerminal === false ? null : m.paiEncerrado;
    case 'duplicado_de_aberto':
      return p.duplicadoDeAberto ? null : m.duplicadoSemOriginal;
  }
}

/**
 * Decide se a transição pode acontecer agora, para quem pede.
 *
 * Ordem: aresta existe (senão `transicao_invalida`), quem pede está entre os
 * que podem (senão `sem_permissao`), guardas na ordem da aresta (senão
 * `regra_violada` com a mensagem da primeira que falhou).
 *
 * @returns A aresta aceita, ou a recusa com código e mensagem em pt-BR.
 */
export function decidirTransicao(p: PedidoDeTransicao): Resultado<Transicao, ErroDeDominio> {
  const t = acharTransicao(p.tipo, p.variante, p.de, p.para);
  if (!t) return recusa('transicao_invalida', MENSAGENS_DE_TRANSICAO.transicaoInvalida(p.de, p.para));
  if (!t.quem.some((q) => p.quem.has(q))) return recusa('sem_permissao', MENSAGENS_DE_TRANSICAO.semPermissao);
  for (const g of t.guardas) {
    const problema = conferirGuarda(g, p);
    if (problema) return recusa('regra_violada', problema);
  }
  return sucesso(t);
}

/**
 * Motivo de espera que fica gravado depois da transição: o enviado ao entrar
 * em `em_espera`, nulo em qualquer outro estado (ck_tarefas_espera).
 */
export function motivoDeEsperaApos(para: string, motivo: string | null | undefined): MotivoDeEspera | null {
  if (para !== 'em_espera') return null;
  return (MOTIVOS_DE_ESPERA as readonly string[]).includes(motivo ?? '') ? (motivo as MotivoDeEspera) : null;
}

/** Diz se um registro do tipo, neste estado, ainda aceita tarefa filha (RF-163). */
export function aceitaTarefaFilha(tipo: TipoDeRegistro, estado: string): boolean {
  if ((TIPOS_DE_TAREFA as readonly string[]).includes(tipo) || tipo === 'requisicao' || tipo === 'aprovacao') return false;
  return !ehTerminal(tipo, estado);
}
