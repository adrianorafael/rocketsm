/**
 * Recuperar acesso (RF-345, RN-509, CTRL-009, CTRL-026). Spec 0003, RF-A08.
 *
 * A resposta é SEMPRE a mesma, exista ou não o e-mail, estoure ou não o
 * limite, responda ou não o Auth: "Se o e-mail estiver cadastrado, enviamos
 * um link." Limites: 20 por hora por IP e 3 por hora por e-mail; estourado ou
 * fora do ar, o link não é pedido e a resposta não muda. O IP conta primeiro,
 * e o e-mail só conta quando o IP coube (spec 0022, RF-J11; PEND-354), como
 * no login: antes, um IP que pedia para muitas contas enchia o balde do
 * e-mail de todas elas, e nenhuma recebia link por uma hora, nem de outro IP.
 * O IPv6 conta pelo /64 (revisão da spec 0019, achado 3, `chaveDoIp`).
 * Sem IP conhecido, o limite por IP não se aplica (fica o por e-mail) e o
 * fato vai ao log (`autenticacao.ip_desconhecido`, como no login): o balde
 * comum `desconhecido` deixava qualquer um barrar a recuperação de todos
 * (spec 0022, RF-J04; PEND-220).
 */
import { LIMITES, MENSAGENS, type EstadoDoFormulario } from '@/lib/dominio/autenticacao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { chaveDoIp } from '@/lib/seguranca/ip';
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
  const ip = contexto.ip === null ? null : chaveDoIp(contexto.ip);
  if (ip === null) log.aviso('autenticacao.ip_desconhecido', { id_correlacao: idCorrelacao, codigo_erro: 'recuperacao' });
  try {
    const porIp = ip === null || (await dados.limite.permitir(LIMITES.recuperarIp, ip));
    if (!porIp) {
      log.aviso('autenticacao.recuperacao_limitada', { id_correlacao: idCorrelacao, codigo_erro: 'limite_ip' });
      return NEUTRA;
    }
    if (!(await dados.limite.permitir(LIMITES.recuperar, entrada.email))) {
      log.aviso('autenticacao.recuperacao_limitada', { id_correlacao: idCorrelacao, codigo_erro: 'limite_email' });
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
