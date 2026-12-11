/**
 * Entrar com e-mail e senha (RF-345, RN-500, RN-519, RNF-031, CTRL-009,
 * CTRL-026). Spec 0003, RF-A05.
 *
 * Ordem: conta a tentativa no limite por e-mail ANTES de falar com o Auth
 * (a sexta tentativa em 15 minutos é recusada mesmo com a senha certa); uma
 * mensagem só para qualquer falha de credencial; login certo zera o contador
 * e, para administrador e auditor, grava a auditoria (o banco decide).
 * Limite fora do ar: falha fechada, com mensagem genérica (spec 0003, seção 7).
 *
 * Por IP (spec 0019, RF-G12, PEND-197): antes do Auth, só a consulta
 * (`bloqueado`) da chave `login_falha_ip`; cada credencial recusada registra
 * uma falha nela. O login certo não a apaga: quem testa senhas de muitas
 * contas pelo mesmo IP é barrado mesmo acertando uma.
 */
import { LIMITES, MENSAGENS, type EstadoDoFormulario } from '@/lib/dominio/autenticacao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { IP_DESCONHECIDO } from '@/lib/seguranca/ip';
import { metadados, type ContextoAutenticacao } from './contexto';

/**
 * @param contexto - Dados ligados ao cliente da requisição, correlação e IP.
 * @param entrada - E-mail e senha já validados pelo Zod da porta.
 * @returns `ok: true` com a sessão gravada nos cookies pelo cliente; senão a mensagem.
 */
export async function entrar(
  contexto: ContextoAutenticacao,
  entrada: { email: string; senha: string },
): Promise<EstadoDoFormulario> {
  const { dados, idCorrelacao } = contexto;
  const ip = contexto.ip ?? IP_DESCONHECIDO;
  let cabe: boolean;
  let ipBloqueado: boolean;
  try {
    ipBloqueado = await dados.limite.bloqueado(LIMITES.loginFalhaIp, ip);
    cabe = await dados.limite.permitir(LIMITES.login, entrada.email);
  } catch (erro) {
    log.erro('autenticacao.limite_indisponivel', { id_correlacao: idCorrelacao, codigo_erro: 'login', pilha: pilhaSemMensagem(erro) });
    return { ok: false, mensagem: MENSAGENS.entradaIndisponivel };
  }
  if (ipBloqueado || !cabe) {
    log.aviso('autenticacao.login_limitado', { id_correlacao: idCorrelacao, codigo_erro: ipBloqueado ? 'limite_ip' : 'limite_de_taxa' });
    return { ok: false, mensagem: MENSAGENS.muitasTentativas };
  }

  const resultado = await dados.autenticacao.entrarComSenha(entrada.email, entrada.senha);
  if (!resultado.ok) {
    // Só o código do Auth vai ao log; nunca o e-mail nem a senha (CTRL-031).
    log.info('autenticacao.login_recusado', { id_correlacao: idCorrelacao, codigo_erro: resultado.codigo });
    try {
      await dados.limite.permitir(LIMITES.loginFalhaIp, ip);
    } catch (erro) {
      log.aviso('autenticacao.falha_nao_contada', { id_correlacao: idCorrelacao, codigo_erro: erro instanceof Error ? erro.name : 'desconhecido' });
    }
    return { ok: false, mensagem: MENSAGENS.credenciaisInvalidas };
  }

  try {
    await dados.limite.zerar(LIMITES.login, entrada.email);
  } catch (erro) {
    log.aviso('autenticacao.limite_nao_zerado', { id_correlacao: idCorrelacao, codigo_erro: erro instanceof Error ? erro.name : 'desconhecido' });
  }
  try {
    await dados.autenticacao.registrarEventoDeAcesso('login', metadados(contexto));
  } catch (erro) {
    log.erro('autenticacao.auditoria_falhou', { id_correlacao: idCorrelacao, codigo_erro: 'login', pilha: pilhaSemMensagem(erro) });
  }
  return { ok: true };
}
