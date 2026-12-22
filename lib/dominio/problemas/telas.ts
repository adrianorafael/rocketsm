/**
 * Regras das telas de problema (spec 0027, RF-PB11 a RF-PB20). Domínio puro
 * e sem Zod: os Client Components importam daqui.
 *
 * O que a tela mostra ou esconde; quem decide é o banco (RLS e gatilhos),
 * que confere tudo de novo para quem vai direto pela Data API.
 */
import { normalizarTexto } from '@/lib/dominio/conhecimento/artigo';
import { MENSAGENS_DE_PROBLEMA as M } from './mensagens';

export const ACOES_DO_PROBLEMA = [
  'iniciar_analise', 'causa_identificada', 'voltar_analise', 'erro_conhecido', 'resolver', 'reabrir', 'fechar', 'cancelar',
] as const;
export type AcaoDoProblema = (typeof ACOES_DO_PROBLEMA)[number];

type Quem = { podeAtender: boolean; coordena: boolean };

const POR_ESTADO: Record<string, readonly (readonly [AcaoDoProblema, keyof Quem])[]> = {
  novo: [['iniciar_analise', 'podeAtender'], ['cancelar', 'coordena']],
  em_analise: [['causa_identificada', 'podeAtender'], ['cancelar', 'coordena']],
  causa_identificada: [
    ['resolver', 'podeAtender'], ['erro_conhecido', 'coordena'], ['voltar_analise', 'podeAtender'], ['cancelar', 'coordena'],
  ],
  erro_conhecido: [['resolver', 'podeAtender'], ['cancelar', 'coordena']],
  resolvido: [['fechar', 'coordena'], ['reabrir', 'coordena']],
  fechado: [],
  cancelado: [],
};

/** As ações que o estado e o papel permitem (RF-PB17); a principal vem primeiro. */
export function acoesDoProblema(estado: string, quem: Quem): AcaoDoProblema[] {
  return (POR_ESTADO[estado] ?? []).filter(([, papel]) => quem[papel]).map(([acao]) => acao);
}

/** PRB fechado ou cancelado fica em leitura (gatilho `conferir_dados_problema`). */
export function analiseEditavel(estado: string, podeAtender: boolean): boolean {
  return podeAtender && estado !== 'fechado' && estado !== 'cancelado';
}

/** "N incidentes, sendo M abertos"; os ocultos entram só na contagem (RF-PB11). */
export function resumoDosIncidentes(visiveis: readonly { estado: string }[], ocultos: number): string {
  const total = visiveis.length + ocultos;
  if (total === 0) return 'Nenhum incidente';
  const abertos = visiveis.filter((i) => incidenteAberto(i.estado)).length;
  const nome = total === 1 ? '1 incidente' : `${total} incidentes`;
  const fim = abertos === 1 ? '1 aberto' : `${abertos} abertos`;
  return ocultos > 0 ? `${nome}, sendo ${fim} entre os que você vê` : `${nome}, sendo ${fim}`;
}

/** Falso para resolvido, fechado e cancelado. */
export function incidenteAberto(estado: string): boolean {
  return !['resolvido', 'fechado', 'cancelado'].includes(estado);
}

/** Teto da lista do diálogo de resolver (RF-PB18). */
export const TETO_DA_RESOLUCAO = 50;

/** O texto que os incidentes recebem, para a pessoa ajustar (RF-117). */
export function textoPadraoDaResolucao(numero: string): string {
  return `Resolvido pela correção do ${numero}.`;
}

// ---------------------------------------------------------------------
// Erro conhecido (RF-PB20)
// ---------------------------------------------------------------------

const A_DESCREVER = 'A descrever.';

export type CamposDoErroConhecido = { sintomas: string | null; causa: string | null; contorno: string | null };

/** O corpo que `public.gerar_erro_conhecido` escreve com os três campos. */
export function corpoDoErroConhecido(c: CamposDoErroConhecido): string {
  return [
    '## Sintomas', normalizarTexto(c.sintomas) ?? A_DESCREVER,
    '## Causa', normalizarTexto(c.causa) ?? A_DESCREVER,
    '## Solução de contorno', normalizarTexto(c.contorno) ?? A_DESCREVER,
  ].join('\n\n');
}

/**
 * O corpo ao completar o rascunho: remontado só quando o gravado ainda é o
 * modelo dos campos gravados; editado fora desta tela, é mantido.
 */
export function corpoAoCompletar(
  gravado: CamposDoErroConhecido & { corpo: string }, novo: CamposDoErroConhecido,
): { corpo: string; mantido: boolean } {
  const mantido = gravado.corpo !== corpoDoErroConhecido(gravado);
  return { corpo: mantido ? gravado.corpo : corpoDoErroConhecido(novo), mantido };
}

export type CondicoesDePublicacao = {
  estado: string;
  coordena: boolean;
  sensivel: boolean;
  contornoPreenchido: boolean;
  podePublicar: boolean;
  visibilidade: string;
};

/** Por que "Publicar e registrar erro conhecido" não aparece; nulo quando aparece. */
export function motivoParaNaoPublicar(c: CondicoesDePublicacao): string | null {
  if (c.sensivel) return M.restritoSemErroConhecido;
  if (c.estado !== 'causa_identificada') return M.publicarEstado;
  if (!c.coordena) return M.publicarSoCoordenador;
  if (!c.contornoPreenchido) return M.publicarSemContorno;
  if (c.visibilidade !== 'interno') return M.publicarVisibilidade;
  if (!c.podePublicar) return M.publicarSemPermissao;
  return null;
}

export const ROTULOS_DO_IMPACTO: Record<string, string> = { alto: 'Alto', medio: 'Médio', baixo: 'Baixo' };
export const ROTULOS_DA_URGENCIA: Record<string, string> = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };
export const ROTULOS_DA_PRIORIDADE: Record<string, string> = { P1: 'P1 crítica', P2: 'P2 alta', P3: 'P3 média', P4: 'P4 baixa' };

/** Os métodos de análise de causa raiz (RF-PB12), valor e rótulo. */
export const ROTULOS_DOS_METODOS: [string, string][] = [
  ['', 'Sem método'], ['cinco_porques', 'Cinco porquês'], ['ishikawa', 'Ishikawa'], ['linha_do_tempo', 'Linha do tempo'], ['outro', 'Outro'],
];
