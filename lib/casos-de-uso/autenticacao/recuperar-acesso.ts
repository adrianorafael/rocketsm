/**
 * Recuperar acesso (RF-345, RN-509, CTRL-009, CTRL-026). Spec 0003, RF-A08.
 *
 * A resposta é SEMPRE a mesma, exista ou não o e-mail, estoure ou não o
 * limite, responda ou não o Auth: "Se o e-mail estiver cadastrado, enviamos
 * um link." Limites: 3 por hora por e-mail e 20 por hora por IP, contados em
 * série; estourado ou fora do ar, o link não é pedido e a resposta não muda.
 * O IPv6 conta pelo /64 (revisão da spec 0019, achado 3, `chaveDoIp`).
 */
import { LIMITES, MENSAGENS, type EstadoDoFormulario } from '@/lib/dominio/autenticacao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { chaveDoIp, IP_DESCONHECIDO } from '@/lib/seguranca/ip';
import type { ContextoAutenticacao } from './contexto';

const NEUTRA: EstadoDoFormulario = { ok: true, mensagem: MENSAGENS.recuperacaoNeutra };

/**
 * @param contexto - Dados, correlação e IP.
 * @param entrada - E-mail validado.
 * @param destino - URL absoluta de /confirmar-acesso, que troca o link por sessão e segue para
 *   /redefinir-senha (spec 0018, RF-E08; precisa estar nas Redirect URLs do Auth).
 * @returns A resposta neutra, sempre.
 */
export async function recuperarAcesso(
  contexto: ContextoAutenticacao,
  entrada: { email: string },
  destino: string,
): Promise<EstadoDoFormulario> {
  const { dados, idCorrelacao } = contexto;
  try {
    const porEmail = await dados.limite.permitir(LIMITES.recuperar, entrada.email);
    const porIp = await dados.limite.permitir(LIMITES.recuperarIp, contexto.ip === null ? IP_DESCONHECIDO : chaveDoIp(contexto.ip));
    if (!porEmail || !porIp) {
      log.aviso('autenticacao.recuperacao_limitada', { id_correlacao: idCorrelacao, codigo_erro: porEmail ? 'limite_ip' : 'limite_email' });
      return NEUTRA;
    }
  } catch (erro) {
    log.erro('autenticacao.limite_indisponivel', { id_correlacao: idCorrelacao, codigo_erro: 'recuperacao', pilha: pilhaSemMensagem(erro) });
    return NEUTRA;
  }
  const resultado = await dados.autenticacao.pedirLinkDeRedefinicao(entrada.email, destino);
  if (!resultado.ok) {
    log.aviso('autenticacao.recuperacao_falhou', { id_correlacao: idCorrelacao, codigo_erro: resultado.codigo });
  }
  return NEUTRA;
}
