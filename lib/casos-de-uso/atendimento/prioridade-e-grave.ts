/**
 * Spec 0024, entrega B2 (RF-IN22 a RF-IN25; TELA-119, 120 e 122): ajuste
 * de prioridade, impacto e urgência, escalonamento e incidente grave. O
 * banco decide quem pode (coordenador, grupo, faixa P1 e P2, estado aberto);
 * aqui só se troca o conflito de versão pelo texto com autor e hora e se
 * monta a mensagem de sucesso.
 */
import type { Escalado, RespostaDaPrioridade } from '@/lib/dados/atendimento';
import type {
  EntradaAjustarPrioridade, EntradaEscalar, EntradaImpactoEUrgencia, EntradaIncidenteGrave, EntradaJustificativa, EntradaVoltarPrioridade,
} from '@/lib/dominio/atendimento/entradas';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { sucesso, type Resultado } from '@/lib/dominio/erros';
import type { ContextoDoAtendimento } from './fila';
import { explicarConflito } from './gravacoes';

/** O que a ação devolve à tela: a mensagem, a versão relida e se o registro saiu do alcance. */
export type Gravado = { mensagem: string; versao: number; saiuDoAlcance?: boolean };

function comMensagem<T extends { versao: number }>(r: Resultado<T>, mensagem: (v: T) => string): Resultado<Gravado> {
  return r.ok ? sucesso({ mensagem: mensagem(r.valor), versao: r.valor.versao }) : r;
}

/**
 * Ajusta a prioridade (só o coordenador do grupo, com motivo).
 *
 * @param contexto - Sessão e acesso a dados.
 * @param e - Entrada já validada, com a versão vista.
 * @returns A mensagem com a prioridade nova e a versão relida, ou a recusa do banco.
 */
export async function ajustarPrioridade(contexto: ContextoDoAtendimento, e: EntradaAjustarPrioridade): Promise<Resultado<Gravado>> {
  const r = await contexto.dados.atendimento.ajustarPrioridade(e.tarefaId, e.versao, e.prioridade, e.motivo, contexto.idCorrelacao);
  return comMensagem(await explicarConflito<RespostaDaPrioridade>(contexto, e.numero, r), (v) => A.prioridadeAjustada(v.prioridade));
}

/**
 * Devolve o registro à prioridade da matriz e apaga o piso.
 *
 * @param contexto - Sessão e acesso a dados.
 * @param e - Entrada já validada, com a versão vista.
 * @returns A mensagem com a prioridade calculada, ou a recusa do banco.
 */
export async function voltarPrioridadeCalculada(contexto: ContextoDoAtendimento, e: EntradaVoltarPrioridade): Promise<Resultado<Gravado>> {
  const r = await contexto.dados.atendimento.voltarPrioridadeCalculada(e.tarefaId, e.versao, contexto.idCorrelacao);
  return comMensagem(await explicarConflito<RespostaDaPrioridade>(contexto, e.numero, r), (v) => A.prioridadeDeVolta(v.prioridade));
}

/**
 * Muda impacto e urgência; a prioridade sai da matriz, sem descer do piso nem
 * desfazer o ajuste do coordenador.
 *
 * @param contexto - Sessão e acesso a dados.
 * @param e - Entrada já validada, com a versão vista.
 * @returns A mensagem com a prioridade resultante, ou a recusa do banco.
 */
export async function alterarImpactoEUrgencia(contexto: ContextoDoAtendimento, e: EntradaImpactoEUrgencia): Promise<Resultado<Gravado>> {
  const r = await contexto.dados.atendimento.alterarImpactoEUrgencia(e.tarefaId, e.versao, e.impacto, e.urgencia, contexto.idCorrelacao);
  return comMensagem(await explicarConflito<RespostaDaPrioridade>(contexto, e.numero, r), (v) => A.impactoEUrgenciaSalvos(v.prioridade));
}

/**
 * Escala o incidente: funcional (outro grupo, N2 ou N3) ou hierárquico
 * (avisa a coordenação).
 *
 * @param contexto - Sessão e acesso a dados.
 * @param e - Entrada já validada, com a versão vista.
 * @returns A mensagem e `saiuDoAlcance` quando o funcional tira o registro do
 *   alcance da pessoa, ou a recusa do banco (o limite vira `limite_de_taxa`).
 */
export async function escalar(contexto: ContextoDoAtendimento, e: EntradaEscalar): Promise<Resultado<Gravado>> {
  const r = await contexto.dados.atendimento.escalar(e, contexto.idCorrelacao);
  const conferido = await explicarConflito<Escalado>(contexto, e.numero, r);
  if (!conferido.ok) return conferido;
  const v = conferido.valor;
  if (e.tipo === 'funcional') {
    return sucesso({ mensagem: v.visivel ? A.escaladoFuncional(e.nivel) : A.escaladoSaiuDoAlcance, versao: v.versao, saiuDoAlcance: !v.visivel });
  }
  return sucesso({ mensagem: A.escaladoHierarquico(v.avisados), versao: v.versao });
}

/**
 * Declara ou retira a marca de incidente grave (só o coordenador; declarar
 * em P1 ou P2, retirar fora de P1).
 *
 * @param contexto - Sessão e acesso a dados.
 * @param e - Entrada já validada, com a versão vista e o motivo.
 * @returns A mensagem de declarado ou retirado, ou a recusa do banco.
 */
export async function definirIncidenteGrave(contexto: ContextoDoAtendimento, e: EntradaIncidenteGrave): Promise<Resultado<Gravado>> {
  const r = await contexto.dados.atendimento.definirIncidenteGrave(e.tarefaId, e.versao, e.grave, e.motivo, contexto.idCorrelacao);
  return comMensagem(await explicarConflito(contexto, e.numero, r), (v) => (v.incidente_grave ? A.graveDeclarado : A.graveRetirado));
}

/**
 * Grava a justificativa que deixa o grave sem problema resolver (RF-IN25).
 *
 * @param contexto - Sessão e acesso a dados.
 * @param e - Entrada já validada, com a versão vista.
 * @returns A mensagem de justificado, ou a recusa do banco.
 */
export async function justificarSemAnaliseDeCausa(contexto: ContextoDoAtendimento, e: EntradaJustificativa): Promise<Resultado<Gravado>> {
  const r = await contexto.dados.atendimento.justificarSemAnaliseDeCausa(e.tarefaId, e.versao, e.justificativa, contexto.idCorrelacao);
  return comMensagem(await explicarConflito(contexto, e.numero, r), () => A.justificado);
}
