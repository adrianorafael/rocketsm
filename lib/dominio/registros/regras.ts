/**
 * Regras dos casos de uso que não são transição de estado (spec 0004):
 * atribuição (RN-006 a RN-009), nota (RN-011, RN-351, RN-368) e tarefa filha
 * (RF-163). Domínio puro (SD-005). O banco repete o que é dele: RLS, grants
 * por coluna e as conferências das RPCs de 20261205150100.
 */
import { ErroDeDominio, falha, sucesso, type Resultado } from '@/lib/dominio/erros';
import type { ContextoDeAcao } from './contexto';
import { aceitaTarefaFilha } from './maquina';
import { MENSAGENS_DE_REGISTRO as M, MENSAGENS_DE_TRANSICAO } from './mensagens';
import { ehTarefa, ehTerminal, type TipoDeRegistro, type TipoDeTarefa } from './tipos';

const regra = (mensagem: string) => falha(new ErroDeDominio('regra_violada', mensagem));
const proibido = (mensagem: string) => falha(new ErroDeDominio('sem_permissao', mensagem));

export type PedidoDeAtribuicao = { grupoId: number; responsavelId: string | null; motivo: string | null };

/**
 * Atribuição de grupo e responsável (RN-008): trocar de grupo exige motivo;
 * a primeira atribuição não. Nada mudando, recusa. Que o responsável seja
 * membro do grupo (RN-006) o banco confere.
 */
export function decidirAtribuicao(c: ContextoDeAcao, pedido: PedidoDeAtribuicao): Resultado<{ trocaDeGrupo: boolean }> {
  if (!c.podeAtender) return proibido(MENSAGENS_DE_TRANSICAO.semPermissao);
  const trocaDeGrupo = c.grupoAtribuidoId !== null && c.grupoAtribuidoId !== pedido.grupoId;
  if (trocaDeGrupo && !(pedido.motivo ?? '').trim()) return regra(M.motivoDeReatribuicao);
  if (c.grupoAtribuidoId === pedido.grupoId && c.responsavelId === pedido.responsavelId) return regra(M.semMudancaDeAtribuicao);
  return sucesso({ trocaDeGrupo });
}

/**
 * Nota pública ou privada. Privada: só quem escreve no interno (RN-351).
 * Pública: nunca em tarefa filha (RN-368) nem em registro encerrado (RN-011).
 */
export function decidirNota(c: ContextoDeAcao, privada: boolean): Resultado<true> {
  if (privada) return c.podeEscreverInterno ? sucesso(true) : proibido(M.notaPrivadaSemAcesso);
  if (ehTarefa(c.tipo)) return regra(M.notaPublicaEmTarefa);
  if (ehTerminal(c.tipo, c.estado)) return regra(M.notaPublicaEmEncerrado);
  return sucesso(true);
}

const TAREFA_DO_PAI: Partial<Record<TipoDeRegistro, TipoDeTarefa>> = {
  incidente: 'tarefa_incidente',
  problema: 'tarefa_problema',
  mudanca: 'tarefa_mudanca',
};

/**
 * Tarefa filha (RF-163): ITASK sob INC, PTASK sob PRB, CTASK com fase sob
 * CHG, pai não terminal. SCTASK nasce só do modelo do item (fora daqui).
 *
 * @returns O tipo da tarefa que nasce.
 */
export function decidirTarefaFilha(pai: ContextoDeAcao, fase: string | null): Resultado<TipoDeTarefa> {
  if (!pai.podeAtender) return proibido(MENSAGENS_DE_TRANSICAO.semPermissao);
  const tipo = TAREFA_DO_PAI[pai.tipo];
  if (!tipo || !aceitaTarefaFilha(pai.tipo, pai.estado)) return regra(M.paiNaoAceitaTarefa);
  if (tipo === 'tarefa_mudanca' && !fase) return regra(M.faseObrigatoria);
  return sucesso(tipo);
}

/** Estado de cancelamento do tipo (glossário: masculino em INC, RITM e PRB). */
export function estadoCancelado(tipo: TipoDeRegistro): 'cancelado' | 'cancelada' {
  return tipo === 'incidente' || tipo === 'item_requisicao' || tipo === 'problema' ? 'cancelado' : 'cancelada';
}
