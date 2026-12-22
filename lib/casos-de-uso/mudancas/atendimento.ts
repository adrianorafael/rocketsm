/**
 * Casos de uso das telas de mudança do atendimento (spec 0026, RF-MU37;
 * Emenda do G1). As leituras só traduzem: quem vê o quê é decidido pelas
 * RPCs (o predicado "quem vê" do C3, `pode_ler_interno`, a visão do
 * aprovador); a tela é casca. O registro completo monta `p_dados` só com as
 * chaves da lista fechada e grava numa transação só.
 */
import { naoEncontrado, type ContextoRegistros } from '@/lib/casos-de-uso/registros/contexto';
import type { CalendarioDoAtendimento, ConferenciaDaJanela, HistoricoDeMudanca, MudancaDoAtendimento } from '@/lib/dados/mudancas';
import type { Gravacao } from '@/lib/dados/registros';
import { type Resultado, sucesso } from '@/lib/dominio/erros';
import type { PedidoDoCalendario } from '@/lib/dominio/mudancas/calendario';
import {
  dadosDaMudancaCompleta, type EntradaConferirJanela, type EntradaRegistrarMudancaCompleta,
} from '@/lib/dominio/mudancas/entradas';

/** A CHG como a pessoa a vê (RF-MU14): nula vira 404, sem dizer se existe. */
export async function lerMudancaDoAtendimento(contexto: ContextoRegistros, tarefaId: number): Promise<Resultado<MudancaDoAtendimento>> {
  const m = await contexto.dados.mudancas.lerDoAtendimento(tarefaId);
  return m ? sucesso(m) : naoEncontrado();
}

/** A conferência da janela pela tela (RF-MU08); o limite de taxa é do banco (G0026-10). */
export function conferirJanela(contexto: ContextoRegistros, e: EntradaConferirJanela): Promise<Resultado<ConferenciaDaJanela>> {
  return contexto.dados.mudancas.conferirJanela({ servicos: e.servicos, inicio: e.inicio, fim: e.fim, tarefaId: e.tarefaId });
}

/** O calendário do intervalo com os filtros da query string (RF-MU30, RF-MU31). */
export function lerCalendarioDoAtendimento(contexto: ContextoRegistros, p: PedidoDoCalendario): Promise<Resultado<CalendarioDoAtendimento>> {
  return contexto.dados.mudancas.calendarioDoAtendimento(p.de, p.ate, p.filtros);
}

/** Uma página do histórico da CHG (RF-MU27); sem a leitura do interno, 404. */
export async function lerHistoricoDeMudanca(
  contexto: ContextoRegistros, tarefaId: number, cursor: number | null,
): Promise<Resultado<HistoricoDeMudanca>> {
  const r = await contexto.dados.mudancas.historico(tarefaId, cursor);
  return !r.ok && r.erro.codigo === 'sem_permissao' ? naoEncontrado() : r;
}

/** Registra a CHG com tudo que a TELA-117 trouxe, numa transação só (RF-MU09, G0026-08). */
export function registrarMudancaCompleta(contexto: ContextoRegistros, e: EntradaRegistrarMudancaCompleta): Promise<Resultado<Gravacao>> {
  return contexto.dados.mudancas.registrarCompleta(dadosDaMudancaCompleta(e), e.enviar === true, contexto.idCorrelacao);
}
