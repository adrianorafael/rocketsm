/**
 * Verificar o segundo fator (TOTP) e elevar a sessão a aal2 (RN-504, RF-347,
 * P-041). Spec 0003, RF-A12.
 *
 * Limite próprio (spec 0019, RF-G13, PEND-197; P-261 proposta): toda
 * tentativa conta na chave `segundo_fator:<usuario>` ANTES de falar com o
 * Auth, inclusive a que estourou; o código certo zera a chave. Limite fora
 * do ar: falha fechada (o código não é conferido). Revisão da spec 0019,
 * achado 6 (P-266 proposta): também o teto de 50 códigos por dia por pessoa
 * (`segundo_fator_dia`), que o código certo não zera. As duas chaves contam
 * em série entre conexões (achado 2). O Auth também limita
 * desafio e verificação por IP (linha de base §7; valores a conferir no
 * painel do projeto).
 */
import { LIMITES, MENSAGENS, type EstadoDoFormulario } from '@/lib/dominio/autenticacao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import type { ContextoAutenticacao } from './contexto';

/**
 * Conta a tentativa de código no limite da pessoa.
 *
 * @returns null quando cabe; senão o estado de erro do campo `codigo`.
 */
export async function contarTentativaDeCodigo(contexto: ContextoAutenticacao, usuarioId: string): Promise<EstadoDoFormulario | null> {
  try {
    const naJanela = await contexto.dados.limite.permitir(LIMITES.segundoFator, usuarioId);
    const noDia = await contexto.dados.limite.permitir(LIMITES.segundoFatorDia, usuarioId);
    if (naJanela && noDia) return null;
    log.aviso('autenticacao.segundo_fator_limitado', { id_correlacao: contexto.idCorrelacao, codigo_erro: noDia ? 'limite_de_taxa' : 'limite_do_dia' });
    const mensagem = noDia ? MENSAGENS.muitosCodigos : MENSAGENS.muitosCodigosNoDia;
    return { ok: false, mensagem, campos: { codigo: mensagem } };
  } catch (erro) {
    log.erro('autenticacao.limite_indisponivel', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'segundo_fator', pilha: pilhaSemMensagem(erro) });
    return { ok: false, mensagem: MENSAGENS.segundoFatorIndisponivel, campos: { codigo: MENSAGENS.segundoFatorIndisponivel } };
  }
}

/** Depois do código certo: a chave da janela curta é apagada (a do dia fica; falha aqui não muda a resposta). */
export async function zerarTentativasDeCodigo(contexto: ContextoAutenticacao, usuarioId: string): Promise<void> {
  try {
    await contexto.dados.limite.zerar(LIMITES.segundoFator, usuarioId);
  } catch (erro) {
    log.aviso('autenticacao.limite_nao_zerado', { id_correlacao: contexto.idCorrelacao, codigo_erro: erro instanceof Error ? erro.name : 'desconhecido' });
  }
}

/**
 * @param contexto - Dados, correlação e IP.
 * @param usuarioId - O `sub` da sessão (chave do limite).
 * @param entrada - Código de 6 dígitos validado.
 */
export async function verificarSegundoFator(
  contexto: ContextoAutenticacao,
  usuarioId: string,
  entrada: { codigo: string },
): Promise<EstadoDoFormulario> {
  const limitado = await contarTentativaDeCodigo(contexto, usuarioId);
  if (limitado) return limitado;
  const r = await contexto.dados.autenticacao.verificarCodigoTotp(entrada.codigo);
  if (r.ok) {
    await zerarTentativasDeCodigo(contexto, usuarioId);
    return { ok: true };
  }
  log.info('autenticacao.segundo_fator_recusado', { id_correlacao: contexto.idCorrelacao, codigo_erro: r.codigo });
  return { ok: false, mensagem: r.codigo === 'sem_fator' ? MENSAGENS.semFatorCadastrado : MENSAGENS.codigoInvalido };
}
