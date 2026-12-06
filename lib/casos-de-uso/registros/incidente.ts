/**
 * Casos de uso próprios do incidente (spec 0004: RF-N07, RF-N13, RF-N14,
 * RF-N15): registrar pelo agente, resolver, e as duas ações do solicitante
 * (confirmar ou recusar a solução; cancelar antes de resolvido).
 */
import { ErroDeDominio, falha, type Resultado } from '@/lib/dominio/erros';
import { quemDe, sinaisDoRegistro } from '@/lib/dominio/registros/contexto';
import type {
  EntradaCancelar,
  EntradaRegistrarIncidente,
  EntradaResolverIncidente,
  EntradaResponderSolucao,
} from '@/lib/dominio/registros/entradas';
import { decidirTransicao } from '@/lib/dominio/registros/maquina';
import { MENSAGENS_DE_REGISTRO as M, MENSAGENS_DE_TRANSICAO } from '@/lib/dominio/registros/mensagens';
import type { Gravacao } from '@/lib/dados/registros';
import { conflitoDeVersao, type ContextoRegistros, naoEncontrado } from './contexto';

/** Registra um incidente pelo agente (RF-080): nasce `novo`, canal `agente`, prioridade pela matriz do banco. */
export function registrarIncidente(contexto: ContextoRegistros, entrada: EntradaRegistrarIncidente): Promise<Resultado<Gravacao>> {
  return contexto.dados.registros.registrarIncidente(entrada, contexto.idCorrelacao);
}

/**
 * Resolve o incidente (RF-085, RN-162): código e solução, categoria, nenhuma
 * ITASK aberta, PRB vinculado para contorno e para incidente grave.
 */
export async function resolverIncidente(contexto: ContextoRegistros, entrada: EntradaResolverIncidente): Promise<Resultado<Gravacao>> {
  const { dados, idCorrelacao, agora } = contexto;
  const c = await dados.registros.lerContexto(entrada.tarefaId);
  if (!c || c.tipo !== 'incidente') return naoEncontrado();
  if (c.versao !== entrada.versao) return conflitoDeVersao();
  const decisao = decidirTransicao({
    ...sinaisDoRegistro(c),
    para: 'resolvido',
    quem: quemDe(c, true),
    codigoResolucao: entrada.codigo,
    solucao: entrada.solucao,
    agora: agora(),
  });
  if (!decisao.ok) return decisao;
  return dados.registros.resolverIncidente(c.id, c.versao, entrada.codigo, entrada.solucao, idCorrelacao);
}

/**
 * O solicitante confirma a solução (`fechado`) ou diz que não resolveu, com
 * motivo em nota pública (`em_atendimento`, reabertura). RN-165, RN-166.
 */
export async function responderSolucao(contexto: ContextoRegistros, entrada: EntradaResponderSolucao): Promise<Resultado<Gravacao>> {
  const { dados, idCorrelacao, agora } = contexto;
  const c = await dados.registros.lerContexto(entrada.tarefaId);
  if (!c || c.tipo !== 'incidente') return naoEncontrado();
  if (!c.ehSolicitante) return falha(new ErroDeDominio('sem_permissao', M.soOSolicitante));
  if (c.versao !== entrada.versao) return conflitoDeVersao();
  if (c.estado !== 'resolvido') return falha(new ErroDeDominio('regra_violada', M.incidenteNaoResolvido));
  const decisao = decidirTransicao({
    ...sinaisDoRegistro(c),
    para: entrada.resolvido ? 'fechado' : 'em_atendimento',
    quem: quemDe(c, false),
    nota: entrada.motivo,
    agora: agora(),
  });
  if (!decisao.ok) return decisao;
  return dados.registros.responderSolucao(c.id, c.versao, entrada.resolvido, entrada.resolvido ? null : entrada.motivo, idCorrelacao);
}

/** O solicitante cancela o próprio incidente enquanto não resolvido (RN-161). */
export async function cancelarMeuIncidente(contexto: ContextoRegistros, entrada: EntradaCancelar): Promise<Resultado<Gravacao>> {
  const { dados, idCorrelacao, agora } = contexto;
  const c = await dados.registros.lerContexto(entrada.tarefaId);
  if (!c || c.tipo !== 'incidente') return naoEncontrado();
  if (!c.ehSolicitante) return falha(new ErroDeDominio('sem_permissao', M.soOSolicitante));
  if (c.versao !== entrada.versao) return conflitoDeVersao();
  const decisao = decidirTransicao({
    ...sinaisDoRegistro(c),
    para: 'cancelado',
    quem: quemDe(c, false),
    motivoCancelamentoId: entrada.motivoId,
    agora: agora(),
  });
  if (!decisao.ok) return decisao;
  return dados.registros.cancelarMeuIncidente(entrada, idCorrelacao, MENSAGENS_DE_TRANSICAO.motivoDeCancelamento);
}
