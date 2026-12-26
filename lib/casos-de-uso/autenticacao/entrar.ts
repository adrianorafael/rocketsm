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
 * Por IP (spec 0019, RF-G12, PEND-197; revisão da spec 0019, achados 2 e 3):
 * ANTES do Auth, a tentativa reserva uma vaga na chave `login_falha_ip`
 * (`reservar`, em série com as outras conexões, IPv6 por /64). A rajada
 * paralela não passa do limite: cada requisição conta as que ainda esperam
 * o Auth. Sem vaga, "Muitas tentativas" sem chamar o Auth (a barrada não
 * grava). Senha certa: a reserva é devolvida (só as falhas ficam, e o
 * escritório atrás de um IP não é barrado pelos logins certos). Sem IP
 * conhecido (cabeçalho ausente ou inválido), o limite por IP não se aplica,
 * fica o por e-mail, e o caso vai ao log: um balde comum `desconhecido`
 * deixaria qualquer um bloquear o login de todos.
 */
import { LIMITES, MENSAGENS, type EstadoDoFormulario } from '@/lib/dominio/autenticacao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { chaveDoIp } from '@/lib/seguranca/ip';
import { metadados, type ContextoAutenticacao } from './contexto';
import { registrarAcesso } from './registrar-acesso';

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
  const ip = contexto.ip === null ? null : chaveDoIp(contexto.ip);
  if (ip === null) log.aviso('autenticacao.ip_desconhecido', { id_correlacao: idCorrelacao, codigo_erro: 'login' });
  let reservaDoIp: { cabe: boolean; reserva: string | null } = { cabe: true, reserva: null };
  let cabe: boolean;
  try {
    if (ip !== null) reservaDoIp = await dados.limite.reservar(LIMITES.loginFalhaIp, ip);
    cabe = reservaDoIp.cabe && (await dados.limite.permitir(LIMITES.login, entrada.email));
  } catch (erro) {
    log.erro('autenticacao.limite_indisponivel', { id_correlacao: idCorrelacao, codigo_erro: 'login', pilha: pilhaSemMensagem(erro) });
    await devolver(contexto, ip, reservaDoIp.reserva);
    return { ok: false, mensagem: MENSAGENS.entradaIndisponivel };
  }
  if (!cabe) {
    log.aviso('autenticacao.login_limitado', { id_correlacao: idCorrelacao, codigo_erro: reservaDoIp.cabe ? 'limite_de_taxa' : 'limite_ip' });
    // Barrado pelo e-mail: a tentativa não chegou ao Auth e não é falha do IP.
    await devolver(contexto, ip, reservaDoIp.reserva);
    return { ok: false, mensagem: MENSAGENS.muitasTentativas };
  }

  const resultado = await dados.autenticacao.entrarComSenha(entrada.email, entrada.senha);
  if (!resultado.ok) {
    // Só o código do Auth vai ao log; nunca o e-mail nem a senha (CTRL-031).
    // A reserva do IP fica: ela é a falha contada.
    log.info('autenticacao.login_recusado', { id_correlacao: idCorrelacao, codigo_erro: resultado.codigo });
    return { ok: false, mensagem: MENSAGENS.credenciaisInvalidas };
  }

  await devolver(contexto, ip, reservaDoIp.reserva);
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
  await registrarAcesso(contexto);
  return { ok: true };
}

/** Devolve a reserva do IP; a falha só vai ao log (a tentativa fica contada, o lado seguro). */
async function devolver(contexto: ContextoAutenticacao, ip: string | null, reserva: string | null): Promise<void> {
  if (ip === null || reserva === null) return;
  try {
    await contexto.dados.limite.devolver(LIMITES.loginFalhaIp, ip, reserva);
  } catch (erro) {
    log.aviso('autenticacao.reserva_nao_devolvida', { id_correlacao: contexto.idCorrelacao, codigo_erro: erro instanceof Error ? erro.name : 'desconhecido' });
  }
}
