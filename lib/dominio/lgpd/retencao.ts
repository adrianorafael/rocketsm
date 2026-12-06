/**
 * Retenção por categoria (spec 0008, RF-L01, RF-L04, RF-L06). Domínio puro.
 *
 * O corte é a porta TypeScript de `privado.corte_por_prazo`: anos e dias
 * contados em UTC, e o ano a menos a partir de 29/02 cai em 28/02, como o
 * `interval` do Postgres. As duas são provadas pelas mesmas fixtures
 * (`tests/fixtures/lgpd-casos.json`, lidas por tests/unit/lgpd-paridade.test.ts
 * e por qa/banco/lgpd.sql): mudar uma exige mudar a outra.
 *
 * A janela diz se a etapa `retencao` do tique já pode rodar hoje: depois
 * das 03:15 no fuso da instalação, uma vez por dia (chave `AAAA-MM-DD`).
 */
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';

export const UNIDADES = ['dias', 'anos'] as const;
export type Unidade = (typeof UNIDADES)[number];

export const ACOES = ['excluir', 'anonimizar', 'sinalizar'] as const;
export type AcaoDeRetencao = (typeof ACOES)[number];

/** A política de uma categoria, como `public.politicas_retencao` guarda. */
export type PoliticaDeRetencao = {
  categoria: string;
  acao: AcaoDeRetencao;
  unidade: Unidade;
  prazo: number;
  minimo: number;
  maximo: number;
  ativo: boolean;
};

/** Parâmetros de uma chamada a `privado.executar_retencao` e da etapa do tique (RNF da spec). */
export const LIMITES_DA_RETENCAO = {
  /** Linhas por tabela em cada chamada. */
  lote: 500,
  /** Registros anonimizados por chamada. */
  registros: 100,
  /** Perfis anonimizados por chamada. */
  titulares: 50,
  /** Tempo máximo da etapa dentro de um tique. */
  orcamentoMs: 30_000,
  /** Execução `retencao_lgpd` em `em_execucao` há mais que isto é dada como abandonada. */
  idadePresaSeg: 15 * 60,
  /** Pendências externas entregues à porta por tique, e a reserva de cada uma. */
  pendencias: 50,
  reservaSeg: 120,
} as const;

/** Hora local a partir da qual a retenção do dia pode rodar. */
export const INICIO_DA_JANELA = { hora: 3, minuto: 15 } as const;

/** Nome da execução em `execucoes_job` (índice de exclusão mútua da spec 0005). */
export const NOME_DO_JOB = 'retencao_lgpd';

export const MENSAGENS_DE_RETENCAO = {
  prazoForaDosLimites: 'O prazo precisa ficar dentro dos limites da categoria.',
  motivoObrigatorio: 'Explique o motivo da mudança, com 10 a 300 caracteres.',
} as const;

const MS_POR_DIA = 86_400_000;

/**
 * Instante antes do qual o dado venceu.
 *
 * @param agora - O instante de referência.
 * @param unidade - `dias` ou `anos`.
 * @param prazo - Quantidade inteira e positiva.
 * @returns `agora` menos o prazo, em UTC; 29/02 menos anos cai em 28/02 quando o ano não é bissexto.
 */
export function cortePara(agora: Date, unidade: Unidade, prazo: number): Date {
  if (unidade === 'dias') return new Date(agora.getTime() - prazo * MS_POR_DIA);
  const ano = agora.getUTCFullYear() - prazo;
  const mes = agora.getUTCMonth();
  const ultimoDia = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const r = new Date(agora.getTime());
  r.setUTCFullYear(ano, mes, Math.min(agora.getUTCDate(), ultimoDia));
  return r;
}

/**
 * Corte de uma política: nulo quando a categoria está desligada (nada vence).
 *
 * @param politica - A linha de `politicas_retencao`.
 * @param agora - O instante de referência.
 */
export function corteDaPolitica(politica: PoliticaDeRetencao, agora: Date): Date | null {
  return politica.ativo ? cortePara(agora, politica.unidade, politica.prazo) : null;
}

/**
 * Confere o pedido de mudança de prazo (RF-L02), como a RPC confere.
 *
 * @param politica - Limites da categoria.
 * @param prazo - Prazo novo.
 * @param motivo - Texto livre; aparado.
 * @returns O prazo e o motivo aparado, ou `entrada_invalida`.
 */
export function validarMudancaDePrazo(
  politica: Pick<PoliticaDeRetencao, 'minimo' | 'maximo'>, prazo: number, motivo: string,
): Resultado<{ prazo: number; motivo: string }> {
  const m = motivo.trim();
  if (m.length < 10 || m.length > 300) return falha(new ErroDeDominio('entrada_invalida', MENSAGENS_DE_RETENCAO.motivoObrigatorio));
  if (!Number.isInteger(prazo) || prazo < politica.minimo || prazo > politica.maximo) {
    return falha(new ErroDeDominio('entrada_invalida', MENSAGENS_DE_RETENCAO.prazoForaDosLimites));
  }
  return sucesso({ prazo, motivo: m });
}

/** Data e hora locais de um instante num fuso IANA. */
function partesLocais(agora: Date, fuso: string): { data: string; hora: number; minuto: number } {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(agora);
  const p = Object.fromEntries(partes.map((x) => [x.type, x.value]));
  return { data: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour), minuto: Number(p.minute) };
}

/**
 * A janela diária da retenção.
 *
 * @param agora - O instante do tique.
 * @param fuso - Fuso IANA da instalação (`instalacao.fuso`); inválido lança RangeError do Intl.
 * @returns `chave` do dia local (`AAAA-MM-DD`) e se a hora local já passou das 03:15.
 */
export function janelaDeRetencao(agora: Date, fuso: string): { chave: string; liberada: boolean } {
  const l = partesLocais(agora, fuso);
  const minutos = l.hora * 60 + l.minuto;
  return { chave: l.data, liberada: minutos >= INICIO_DA_JANELA.hora * 60 + INICIO_DA_JANELA.minuto };
}

/**
 * Quantas linhas a chamada deixou para depois (`restantes` do retorno do SQL).
 *
 * @param contagens - O jsonb devolvido por `privado.executar_retencao`.
 * @returns O número, ou 0 quando ausente ou inválido.
 */
export function restantesDe(contagens: Record<string, unknown>): number {
  const r = contagens.restantes;
  return typeof r === 'number' && Number.isFinite(r) && r > 0 ? r : 0;
}

/**
 * Linhas apagadas e anonimizadas numa chamada (ou no acumulado): soma os
 * números, fora `restantes`, a contagem de acessos vencidos (só sinalizada)
 * e os `*_adiados`.
 *
 * @param contagens - O jsonb devolvido por `privado.executar_retencao`.
 */
export function itensDe(contagens: Record<string, unknown>): number {
  let n = 0;
  for (const [k, v] of Object.entries(contagens)) {
    if (typeof v === 'number' && k !== 'restantes' && k !== 'acessos_dado_pessoal_vencidos' && !k.endsWith('_adiados')) n += v;
  }
  return n;
}

/**
 * Soma as contagens numéricas de várias chamadas; listas e textos ficam com
 * o valor da última (partições vencidas, por exemplo).
 *
 * @param total - O acumulado, alterado no lugar.
 * @param parcial - Uma chamada.
 */
export function somarContagens(total: Record<string, unknown>, parcial: Record<string, unknown>): Record<string, unknown> {
  for (const [k, v] of Object.entries(parcial)) {
    const atual = total[k];
    total[k] = typeof v === 'number' && typeof atual === 'number' && k !== 'restantes' && k !== 'acessos_dado_pessoal_vencidos'
      ? atual + v
      : v;
  }
  return total;
}
