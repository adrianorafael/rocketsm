/**
 * A central de aprovações (spec 0028, TELA-022, 111 e 042): as abas, os
 * formatos que o banco devolve e os textos derivados deles. Domínio puro,
 * sem Zod (os componentes de cliente importam valores daqui).
 */
export const ABAS_DE_APROVACAO = ['pendentes', 'decididas', 'delegadas'] as const;

/** Formato de uma nota pública: texto puro ou o Markdown restrito da ADR 0047. */
export type FormatoDaNota = 'texto' | 'markdown_nota';

export type AbaDeAprovacao = (typeof ABAS_DE_APROVACAO)[number];

export const ROTULOS_DAS_ABAS: Record<AbaDeAprovacao, string> = {
  pendentes: 'Pendentes', decididas: 'Decididas', delegadas: 'Delegadas a mim',
};

export const VAZIOS_DAS_ABAS: Record<AbaDeAprovacao, string> = {
  pendentes: 'Nenhuma aprovação esperando por você.',
  decididas: 'Você ainda não decidiu nenhuma aprovação.',
  delegadas: 'Nenhuma aprovação delegada a você agora.',
};

/** Parâmetro desconhecido cai nas pendentes. */
export function abaDe(valor: unknown): AbaDeAprovacao {
  return (ABAS_DE_APROVACAO as readonly unknown[]).includes(valor) ? (valor as AbaDeAprovacao) : 'pendentes';
}

/** O número de uma APR, como o banco o gera. */
export function numeroDeAprovacao(valor: unknown): string | null {
  return typeof valor === 'string' && /^APR[0-9]{7,}$/.test(valor) ? valor : null;
}

export type Contagem = { pendentes: number; decididas: number; delegadas: number };
export type EstadoDaAprovacaoLida = 'pendente' | 'aprovada' | 'rejeitada' | 'cancelada';
export type MotivoDoCancelamento = 'nivel_decidido' | 'registro_encerrado' | 'outro';
export type Resposta = { rotulo: string; tipo: string; valor: string | null };

export type ResumoDaAprovacao = {
  numero: string; estado: EstadoDaAprovacaoLida; registro: string; tipo: string; titulo: string;
  nivel: number; niveisTotal: number | null; prazoEm: string | null; criadoEm: string; decididoEm: string | null;
  exigeJustificativa: boolean; delegadaPor: string | null; solicitante: string | null; beneficiario: string | null;
  risco: string | null; janelaInicio: string | null; janelaFim: string | null; respostas: Resposta[];
};

export type AprovacaoLida = ResumoDaAprovacao & {
  /** O id só serve à decisão, no servidor; a tela trabalha com o número. */
  id: number;
  podeDecidir: boolean;
  motivoDoCancelamento: MotivoDoCancelamento | null;
  decisao: { por: string | null; minha: boolean; comentario: string | null } | null;
  /** Notas públicas do item; `formato` diz se o corpo é Markdown de nota (PEND-513). */
  notas: { autor: string | null; em: string; corpo: string; formato: FormatoDaNota }[];
  historico: {
    numero: string; nivel: number; estado: EstadoDaAprovacaoLida; aprovador: string | null;
    delegadoDe: string | null; decididoEm: string | null; comentario: string | null;
  }[];
  mudanca: {
    tipoMudanca: string; descricao: string | null; justificativa: string | null;
    planoImplementacao: string | null; planoTeste: string | null; planoReversao: string | null;
  } | null;
};

export type Delegacoes = { concedida: { pessoa: string; fimEm: string }[]; recebida: { pessoa: string; fimEm: string }[] };

const RISCOS: Record<string, string> = { alto: 'Alto', medio: 'Médio', baixo: 'Baixo' };
/**
 * Rótulo do risco da mudança para a tela da aprovação.
 * @param risco valor gravado (`alto`, `medio`, `baixo`) ou nulo fora de mudança.
 * @returns o rótulo em português, o próprio valor se desconhecido, ou nulo.
 */
export function rotuloDoRisco(risco: string | null): string | null {
  return risco === null ? null : (RISCOS[risco] ?? risco);
}

export const TEXTOS_DO_CANCELAMENTO: Record<MotivoDoCancelamento, string> = {
  nivel_decidido: 'O nível já foi decidido por outra pessoa.',
  registro_encerrado: 'O registro foi encerrado ou substituído.',
  outro: 'Ela deixou de esperar uma decisão.',
};

export const ROTULOS_DOS_ESTADOS: Record<EstadoDaAprovacaoLida, string> = {
  pendente: 'Pendente', aprovada: 'Aprovada', rejeitada: 'Rejeitada', cancelada: 'Cancelada',
};

/** "Nível 1 de 2"; sem o total (mudança), só "Nível 1". */
export function textoDoNivel(nivel: number, total: number | null): string {
  return total === null ? `Nível ${nivel}` : `Nível ${nivel} de ${total}`;
}

/**
 * Diz se o prazo da aprovação já passou.
 * @param prazoEm instante ISO do prazo, ou nulo sem prazo.
 * @param agora instante de referência.
 * @returns verdadeiro só quando há prazo e ele é anterior a `agora`.
 */
export function venceu(prazoEm: string | null, agora: Date): boolean {
  return prazoEm !== null && new Date(prazoEm).getTime() < agora.getTime();
}

/** RF-RA13: a frase da APR que já foi decidida. */
export function textoDaDecisaoAnterior(quando: string | null, por: string | null): string {
  return `Esta aprovação já foi decidida${quando === null ? '' : ` em ${quando}`}${por === null ? '' : ` por ${por}`}.`;
}

export const APROVACAO_INDISPONIVEL = 'Esta aprovação não está mais disponível para você.';

/** RN-403 e D-4: o que o diálogo de rejeição diz que acontece. */
export function consequenciaDaRejeicao(registro: string, tipo: string): string {
  return tipo === 'item_requisicao' ? `O ${registro} será rejeitado.` : `A aprovação da ${registro} será rejeitada.`;
}

export type Atalho = 'proximo' | 'anterior' | 'aprovar' | 'rejeitar' | 'abrir';

/**
 * TELA-111 (RF-RA10): tecla sozinha, só com o foco na lista, nunca em campo
 * de texto nem diálogo, sem modificador e sem repetição de tecla presa.
 */
export function atalhoDe(tecla: { key: string; repeat: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean; emCampo: boolean }): Atalho | null {
  if (tecla.repeat || tecla.ctrlKey || tecla.metaKey || tecla.altKey || tecla.emCampo) return null;
  switch (tecla.key.toLowerCase()) {
    case 'j': return 'proximo';
    case 'k': return 'anterior';
    case 'a': return 'aprovar';
    case 'r': return 'rejeitar';
    case 'enter': return 'abrir';
    default: return null;
  }
}
