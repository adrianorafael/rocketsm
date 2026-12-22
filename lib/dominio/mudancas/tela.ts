/**
 * O que as telas de mudança do atendimento calculam (spec 0026: TELA-108,
 * TELA-110 e TELA-117). Domínio puro e sem Zod, para servir também aos
 * componentes do cliente (a CSP acusaria o `Function("")` do Zod 4).
 *
 * As horas são sempre as de Brasília (`FUSO_DO_CALENDARIO`): o campo
 * `datetime-local` entrega a hora escrita sem fuso, e o servidor roda em UTC.
 * As ações do cabeçalho (RF-MU15) saem do grafo (`acharTransicao`) e das
 * guardas de dados (`conferirAvancoDeMudanca`); o banco confere tudo de novo.
 */
import { acharTransicao, type Quem } from '@/lib/dominio/registros/maquina';
import type { VarianteDeMudanca } from '@/lib/dominio/registros/tipos';
import { FUSO_DO_CALENDARIO, lerData } from './calendario';
import { conferirAvancoDeMudanca, type ContextoDeMudanca } from './guardas';
import { momentoDeInicio, TOLERANCIA_DE_INICIO_MINUTOS } from './janela';
import { MENSAGENS_DE_MUDANCA as M } from './mensagens';
import { faixaDeRisco, pontuarRisco, PONTOS_POR_RESPOSTA, type Risco } from './risco';

const MINUTO = 60_000;

/** Justificativas de avanço: o mesmo intervalo de `LIMITES_DE_MUDANCA` (o teste compara). */
export const JUSTIFICATIVA_DA_TELA = { minima: 10, maxima: 1000 } as const;
export const PONTUACAO_MAXIMA = 18;

export const ROTULOS_DA_VARIANTE: Record<VarianteDeMudanca, string> = {
  padrao: 'Mudança padrão', normal: 'Mudança normal', emergencial: 'Mudança emergencial',
};
export const ROTULOS_DO_RISCO: Record<Risco, string> = { baixo: 'Risco baixo', medio: 'Risco médio', alto: 'Risco alto' };
export const ROTULOS_DA_FASE = { planejamento: 'Planejamento', implementacao: 'Implementação', teste: 'Teste', revisao: 'Revisão' } as const;
export type FaseDaTarefa = keyof typeof ROTULOS_DA_FASE;
export const FASES: readonly FaseDaTarefa[] = ['planejamento', 'implementacao', 'teste', 'revisao'];
export const ROTULOS_DO_RESULTADO = {
  sucesso: 'Sucesso', sucesso_com_ressalvas: 'Sucesso com ressalvas', falha: 'Falha', revertida: 'Revertida',
} as const;

export const PERGUNTAS_DE_RISCO = {
  usuarios: {
    rotulo: 'Quantas pessoas são afetadas?',
    opcoes: { menos_de_50: 'Menos de 50', de_50_a_500: 'De 50 a 500', mais_de_500: 'Mais de 500' },
  },
  indisponibilidade: { rotulo: 'Vai haver indisponibilidade?', opcoes: { false: 'Não', true: 'Sim' } },
  historico: {
    rotulo: 'Esta mudança já foi feita antes?',
    opcoes: { sucesso: 'Sim, com sucesso', com_problemas: 'Sim, com problemas', nunca: 'Nunca foi feita' },
  },
  reversao: {
    rotulo: 'Como é a reversão?',
    opcoes: { testada: 'Testada', nao_testada: 'Não testada', impossivel: 'Impossível' },
  },
} as const;

/** As chaves das perguntas, na ordem da tela. */
export const CHAVES_DO_QUESTIONARIO = Object.keys(PERGUNTAS_DE_RISCO) as (keyof typeof PERGUNTAS_DE_RISCO)[];

/** A soma parcial das respostas marcadas, sem a criticidade (spec 0026, RF-MU07). */
function somaSemServico(r: Readonly<Record<string, unknown>>): number | null {
  return pontuarRisco(r, 'baixa');
}

/**
 * A frase da soma viva do questionário: "11 de 18 pontos, risco médio". Sem
 * serviço principal, a soma sai sem a criticidade, com o aviso de que muda.
 * Faltando resposta, `null`.
 */
export function somaDoRisco(respostas: Readonly<Record<string, unknown>>, criticidade: string | null): string | null {
  const pontos = criticidade === null ? somaSemServico(respostas) : pontuarRisco(respostas, criticidade);
  if (pontos === null) return null;
  // Com pontos, a faixa sempre existe.
  const texto = `${pontos} de ${PONTUACAO_MAXIMA} pontos, ${ROTULOS_DO_RISCO[faixaDeRisco(pontos) as Risco].toLowerCase()}`;
  return criticidade === null ? `${texto}; a soma muda com o serviço` : texto;
}

/** As respostas do formulário (texto) para a forma do banco. */
export function respostasDoFormulario(v: Readonly<Record<string, string | undefined>>): Record<string, unknown> {
  const r: Record<string, unknown> = {};
  if (v.usuarios && Object.hasOwn(PONTOS_POR_RESPOSTA.usuarios, v.usuarios)) r.usuarios = v.usuarios;
  if (v.indisponibilidade === 'true' || v.indisponibilidade === 'false') r.indisponibilidade = v.indisponibilidade === 'true';
  if (v.historico && Object.hasOwn(PONTOS_POR_RESPOSTA.historico, v.historico)) r.historico = v.historico;
  if (v.reversao && Object.hasOwn(PONTOS_POR_RESPOSTA.reversao, v.reversao)) r.reversao = v.reversao;
  return r;
}

// ---------------------------------------------------------------------
// Datas e horas em Brasília.
// ---------------------------------------------------------------------

const CAMPO = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/**
 * O valor de um `datetime-local`, lido como hora de Brasília, em ISO. Vazio
 * ou fora da forma, `null`.
 */
export function instanteDeBrasilia(texto: string, fuso: string = FUSO_DO_CALENDARIO): string | null {
  const m = CAMPO.exec(texto);
  if (!m) return null;
  const [hora, minuto] = [Number(m[4]), Number(m[5])];
  // `lerData` recusa o dia que não existe (31 de fevereiro não vira 3 de março).
  const meiaNoite = lerData(`${m[1]}-${m[2]}-${m[3]}`, fuso);
  if (meiaNoite === null || hora > 23 || minuto > 59) return null;
  return new Date(meiaNoite.getTime() + (hora * 60 + minuto) * MINUTO).toISOString();
}

function partes(d: Date, fuso: string): Record<string, string> {
  const p = new Intl.DateTimeFormat('pt-BR', {
    timeZone: fuso, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(d);
  return Object.fromEntries(p.map((x) => [x.type, x.value]));
}

/** O instante como valor de `datetime-local` em Brasília. */
export function campoDeBrasilia(d: Date | string | null, fuso: string = FUSO_DO_CALENDARIO): string {
  if (d === null) return '';
  const p = partes(new Date(d), fuso);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function diaCurto(d: Date | string, fuso: string = FUSO_DO_CALENDARIO): string {
  const p = partes(new Date(d), fuso);
  return `${p.day}/${p.month}`;
}

export function horaCurta(d: Date | string, fuso: string = FUSO_DO_CALENDARIO): string {
  const p = partes(new Date(d), fuso);
  return `${p.hour}:${p.minute}`;
}

export function diaComAno(d: Date | string, fuso: string = FUSO_DO_CALENDARIO): string {
  const p = partes(new Date(d), fuso);
  return `${p.day}/${p.month}/${p.year}`;
}

export function diaEHoraCompletos(d: Date | string, fuso: string = FUSO_DO_CALENDARIO): string {
  return `${diaComAno(d, fuso)} às ${horaCurta(d, fuso)}`;
}

/** "09/12 21:00 a 23:00"; quando o fim é em outro dia, "09/12 22:00 a 10/12 00:00". */
export function periodoCurto(inicio: Date | string, fim: Date | string, fuso: string = FUSO_DO_CALENDARIO): string {
  const mesmoDia = diaComAno(inicio, fuso) === diaComAno(fim, fuso);
  return `${diaCurto(inicio, fuso)} ${horaCurta(inicio, fuso)} a ${mesmoDia ? '' : `${diaCurto(fim, fuso)} `}${horaCurta(fim, fuso)}`;
}

/** A janela por extenso: "12/12/2026, das 22:00 às 00:00". */
export function textoDaJanela(inicio: Date | string | null, fim: Date | string | null, fuso: string = FUSO_DO_CALENDARIO): string {
  if (inicio === null || fim === null) return 'Sem janela planejada';
  const mesmoDia = diaComAno(inicio, fuso) === diaComAno(fim, fuso);
  return mesmoDia
    ? `${diaComAno(inicio, fuso)}, das ${horaCurta(inicio, fuso)} às ${horaCurta(fim, fuso)}`
    : `${diaEHoraCompletos(inicio, fuso)} até ${diaEHoraCompletos(fim, fuso)}`;
}

/** "se sobrepõem por 1 hora e 30 minutos". */
export function textoDaSobreposicao(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  const horas = h === 0 ? '' : h === 1 ? '1 hora' : `${h} horas`;
  const mins = m === 0 ? '' : m === 1 ? '1 minuto' : `${m} minutos`;
  return `se sobrepõem por ${[horas, mins].filter(Boolean).join(' e ') || '0 minutos'}`;
}

export function textoDosConflitosOcultos(n: number): string {
  if (n === 1) return 'Há mais 1 mudança em conflito que você não pode ver.';
  return `Há mais ${n} mudanças em conflito que você não pode ver.`;
}

export function textoDoCongelamento(nome: string, inicio: Date | string, fim: Date | string): string {
  return `A janela cai no congelamento ${nome}, ${diaCurto(inicio)} a ${diaCurto(fim)}.`;
}

// ---------------------------------------------------------------------
// Ações do cabeçalho (RF-MU15, RF-MU16).
// ---------------------------------------------------------------------

export type IdDaAcao =
  | 'avaliar' | 'enviar_aprovacao' | 'agendar' | 'converter' | 'devolver' | 'elevar' | 'iniciar' | 'reagendar' | 'excecao'
  | 'revisar' | 'reverter' | 'resultado' | 'revisao_pos' | 'fechar' | 'cancelar';

export type AcaoDaMudanca = {
  id: IdDaAcao;
  rotulo: string;
  tipo: 'primario' | 'secundario' | 'critico';
  /** Falso: aparece desabilitada com o motivo (guarda), nunca escondida. */
  habilitada: boolean;
  motivo: string | null;
  /** Só em `iniciar`: o gestor começa antes da janela, com justificativa. */
  pedeJustificativaDeInicio?: boolean;
};

export type QuemNaMudanca = { atende: boolean; gestor: boolean; responsavel: boolean; solicitante: boolean };

export type PedidoDeAcoes = {
  estado: string;
  variante: VarianteDeMudanca;
  quem: QuemNaMudanca;
  contexto: ContextoDeMudanca;
  agora: Date;
};

const JUSTIFICADA = 'x'.repeat(JUSTIFICATIVA_DA_TELA.minima);

/** A mensagem da guarda que não se resolve com justificativa na tela, ou nula. */
function impedimento(p: PedidoDeAcoes, para: string): string | null {
  return conferirAvancoDeMudanca({
    contexto: p.contexto, de: p.estado, para, gestor: p.quem.gestor, agora: p.agora,
    justificativaConflito: JUSTIFICADA, justificativaForaDoPrazo: JUSTIFICADA, justificativaInicio: null,
  });
}

/** A aresta existe e a pessoa está entre quem a pode. */
function pode(p: PedidoDeAcoes, para: string): boolean {
  const t = acharTransicao('mudanca', p.variante, p.estado, para);
  if (!t) return false;
  const meus: Quem[] = [];
  if (p.quem.atende) meus.push('agente_do_grupo');
  if (p.quem.gestor) meus.push('gestor_de_mudancas');
  if (p.quem.responsavel) meus.push('responsavel');
  if (p.quem.solicitante) meus.push('solicitante');
  return t.quem.some((q) => meus.includes(q));
}

function acao(id: IdDaAcao, rotulo: string, tipo: AcaoDaMudanca['tipo'], motivo: string | null = null): AcaoDaMudanca {
  return { id, rotulo, tipo, habilitada: motivo === null, motivo };
}

function iniciar(p: PedidoDeAcoes): AcaoDaMudanca | null {
  if (!pode(p, 'em_implementacao')) return null;
  const c = p.contexto;
  const janela = { inicio: c.janelaInicio, fim: c.janelaFim };
  const momento = momentoDeInicio(janela, p.agora, false);
  if (momento === 'expirada') return acao('iniciar', 'Iniciar implementação', 'primario', M.janelaExpirada);
  if (momento === 'cedo') {
    if (p.quem.gestor) return { ...acao('iniciar', 'Iniciar implementação', 'primario'), pedeJustificativaDeInicio: true };
    const libera = new Date(c.janelaInicio!.getTime() - TOLERANCIA_DE_INICIO_MINUTOS * MINUTO);
    return acao('iniciar', 'Iniciar implementação', 'primario', `${M.inicioCedo} Libera em ${diaEHoraCompletos(libera)}.`);
  }
  return acao('iniciar', 'Iniciar implementação', 'primario', impedimento(p, 'em_implementacao'));
}

/** As ações do cabeçalho por estado; a primeira primária é a principal da tela. */
export function acoesDaMudanca(p: PedidoDeAcoes): AcaoDaMudanca[] {
  const { estado, variante, quem, contexto: c } = p;
  const lista: AcaoDaMudanca[] = [];
  const janelaEditavel = ['rascunho', 'avaliacao', 'aguardando_aprovacao'].includes(estado);
  if (estado === 'rascunho') {
    if (variante === 'normal' && pode(p, 'avaliacao')) lista.push(acao('avaliar', 'Enviar para avaliação', 'primario', impedimento(p, 'avaliacao')));
    if (variante === 'emergencial' && pode(p, 'aguardando_aprovacao')) {
      lista.push(acao('enviar_aprovacao', 'Enviar para aprovação', 'primario', impedimento(p, 'aguardando_aprovacao')));
    }
    if (variante === 'padrao' && pode(p, 'agendada')) lista.push(acao('agendar', 'Agendar', 'primario', impedimento(p, 'agendada')));
    if (variante === 'padrao' && quem.atende) lista.push(acao('converter', 'Converter em normal', 'secundario'));
  }
  if (estado === 'avaliacao') {
    if (pode(p, 'aguardando_aprovacao')) {
      lista.push(acao('enviar_aprovacao', 'Enviar para aprovação', 'primario', impedimento(p, 'aguardando_aprovacao')));
    }
    if (pode(p, 'rascunho')) lista.push(acao('devolver', 'Devolver ao rascunho', 'secundario'));
    if (quem.gestor) lista.push(acao('elevar', 'Elevar risco', 'secundario', c.risco === 'alto' ? M.riscoSoSobe : null));
  }
  if (estado === 'aguardando_aprovacao' && variante === 'normal' && quem.gestor) {
    lista.push(acao('devolver', 'Devolver ao rascunho', 'secundario'));
  }
  if (estado === 'agendada') {
    const i = iniciar(p);
    if (i) lista.push(i);
    if (quem.responsavel) lista.push(acao('reagendar', 'Reagendar', 'secundario'));
    if (pode(p, 'rascunho')) lista.push(acao('devolver', 'Devolver ao rascunho', 'secundario'));
  }
  if (variante === 'normal' && janelaEditavel && quem.gestor && c.congelamento !== null && !c.excecaoCongelamento) {
    lista.push(acao('excecao', 'Conceder exceção de congelamento', 'secundario'));
  }
  if (estado === 'em_implementacao') {
    if (pode(p, 'em_revisao')) lista.push(acao('revisar', 'Enviar para revisão', 'primario', impedimento(p, 'em_revisao')));
    if (quem.responsavel || quem.gestor) lista.push(acao('reverter', 'Reverter', 'secundario'));
  }
  if (estado === 'em_revisao') {
    if (quem.responsavel || quem.gestor) lista.push(acao('resultado', 'Registrar resultado', c.resultado === null ? 'primario' : 'secundario'));
    if (variante === 'emergencial' && quem.gestor) lista.push(acao('revisao_pos', 'Revisão pós-implementação', 'secundario'));
    if (pode(p, 'fechada')) lista.push(acao('fechar', 'Fechar', c.resultado === null ? 'secundario' : 'primario', impedimento(p, 'fechada')));
  }
  if (pode(p, 'cancelada')) lista.push(acao('cancelar', 'Cancelar mudança', 'critico'));
  return lista;
}

/** A justificativa que o diálogo de avanço pede (RF-MU18), conforme o destino. */
export type JustificativasPedidas = { conflito: boolean; foraDoPrazo: boolean };

export function justificativasDoAvanco(
  c: ContextoDeMudanca, de: string, para: string, conflitosVisiveis: number, conflitosOcultos: number,
): JustificativasPedidas {
  const comConflito = para === 'avaliacao' || para === 'aguardando_aprovacao' || (para === 'agendada' && c.variante === 'padrao');
  return {
    conflito: comConflito && !c.justificativaConflito && (conflitosVisiveis > 0 || conflitosOcultos > 0),
    foraDoPrazo: de === 'avaliacao' && para === 'aguardando_aprovacao' && (c.diasUteisAteJanela ?? 0) < 3 && !c.justificativaForaDoPrazo,
  };
}
