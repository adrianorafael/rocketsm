/**
 * Verificar o segundo fator (TOTP) e elevar a sessão a aal2 (RN-504, RF-347,
 * P-041). Spec 0003, RF-A12.
 *
 * Sem limite próprio em eventos_limite: CTRL-009 não define chave para MFA, e
 * o Auth já limita desafio e verificação por IP (linha de base §7; valores a
 * conferir no painel do projeto).
 */
import { MENSAGENS, type EstadoDoFormulario } from '@/lib/dominio/autenticacao';
import { log } from '@/lib/observabilidade';
import type { ContextoAutenticacao } from './contexto';

/**
 * @param contexto - Dados, correlação e IP.
 * @param entrada - Código de 6 dígitos validado.
 */
export async function verificarSegundoFator(
  contexto: ContextoAutenticacao,
  entrada: { codigo: string },
): Promise<EstadoDoFormulario> {
  const r = await contexto.dados.autenticacao.verificarCodigoTotp(entrada.codigo);
  if (r.ok) return { ok: true };
  log.info('autenticacao.segundo_fator_recusado', { id_correlacao: contexto.idCorrelacao, codigo_erro: r.codigo });
  return { ok: false, mensagem: r.codigo === 'sem_fator' ? MENSAGENS.semFatorCadastrado : MENSAGENS.codigoInvalido };
}
