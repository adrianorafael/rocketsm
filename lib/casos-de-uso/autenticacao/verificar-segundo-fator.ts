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
 * em série entre conexões (achado 2). Reconferência da 0019 (PEND-226,
 * P-276 proposta): a tentativa barrada não conta no teto do dia. A janela
 * curta conta primeiro (toda tentativa, também a barrada); se ela barra, a
 * chave do dia nem é tocada; se cabe, a chave do dia RESERVA a vaga só
 * quando ainda cabe (`reservar`, que não grava o excedente). Assim só as
 * tentativas que chegam a conferir o código enchem o teto, e quem insiste
 * depois dele não prolonga o bloqueio. Quando o teto barra, a sessão pede
 * ao banco a trilha e o aviso de segurança (`registrarTetoDoSegundoFator`,
 * migração 20261218100800, cópia vigente em 20261223200100, que avisa também
 * a administração, PEND-232; uma vez por bloqueio); o desbloqueio é do
 * administrador (`desbloquearSegundoFator`, RB-15). O Auth também limita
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
    if (!(await contexto.dados.limite.permitir(LIMITES.segundoFator, usuarioId))) {
      log.aviso('autenticacao.segundo_fator_limitado', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'limite_de_taxa' });
      return { ok: false, mensagem: MENSAGENS.muitosCodigos, campos: { codigo: MENSAGENS.muitosCodigos } };
    }
    if ((await contexto.dados.limite.reservar(LIMITES.segundoFatorDia, usuarioId)).cabe) return null;
    log.aviso('autenticacao.segundo_fator_limitado', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'limite_do_dia' });
    await registrarTeto(contexto);
    return { ok: false, mensagem: MENSAGENS.muitosCodigosNoDia, campos: { codigo: MENSAGENS.muitosCodigosNoDia } };
  } catch (erro) {
    log.erro('autenticacao.limite_indisponivel', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'segundo_fator', pilha: pilhaSemMensagem(erro) });
    return { ok: false, mensagem: MENSAGENS.segundoFatorIndisponivel, campos: { codigo: MENSAGENS.segundoFatorIndisponivel } };
  }
}

/** Trilha e aviso do teto do dia; a falha aqui só vai ao log (a resposta já é o bloqueio). */
async function registrarTeto(contexto: ContextoAutenticacao): Promise<void> {
  try {
    if (await contexto.dados.autenticacao.registrarTetoDoSegundoFator(contexto.idCorrelacao)) {
      log.aviso('autenticacao.segundo_fator_bloqueado', { id_correlacao: contexto.idCorrelacao });
    }
  } catch (erro) {
    log.erro('autenticacao.teto_nao_registrado', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'segundo_fator_dia', pilha: pilhaSemMensagem(erro) });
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

/** No máximo três aplicativos são tentados (spec 0030, Emenda E2). */
export const MAXIMO_DE_FATORES_TENTADOS = 3;

/** O único erro do Auth que passa ao próximo fator (G0030-18; a verificar num projeto). */
const CODIGO_ERRADO = 'mfa_verification_failed';

/**
 * Confere o código contra os fatores TOTP verificados da pessoa, do mais novo
 * ao mais antigo, até o primeiro aceito (spec 0030, Emenda E2). Cada fator
 * tentado conta uma tentativa ANTES de falar com o Auth. A lista que falha
 * não confere nada. Erro que não é de código errado para o laço (G0030-18).
 *
 * @param contexto - Dados, correlação e IP.
 * @param usuarioId - O `sub` da sessão (chave do limite).
 * @param codigo - Código de 6 dígitos validado.
 */
export async function verificarSegundoFator(
  contexto: ContextoAutenticacao,
  usuarioId: string,
  entrada: { codigo: string },
): Promise<EstadoDoFormulario> {
  const limitado = await contarTentativaDeCodigo(contexto, usuarioId);
  if (limitado) return limitado;
  const fatores = await contexto.dados.autenticacao.listarFatores();
  if (!fatores.ok) {
    log.aviso('autenticacao.fatores_indisponiveis', { id_correlacao: contexto.idCorrelacao, codigo_erro: fatores.codigo });
    return { ok: false, mensagem: MENSAGENS.segundoFatorIndisponivel };
  }
  const candidatos = [...fatores.totpVerificados]
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
    .slice(0, MAXIMO_DE_FATORES_TENTADOS);
  if (candidatos.length === 0) return { ok: false, mensagem: MENSAGENS.semFatorCadastrado };
  let recusa = CODIGO_ERRADO;
  for (const [indice, fator] of candidatos.entries()) {
    if (indice > 0) {
      const barrado = await contarTentativaDeCodigo(contexto, usuarioId);
      if (barrado) return barrado;
    }
    const r = await contexto.dados.autenticacao.verificarCodigoDoFator(fator.id, entrada.codigo);
    if (r.ok) {
      await zerarTentativasDeCodigo(contexto, usuarioId);
      return { ok: true };
    }
    recusa = r.codigo;
    if (recusa !== CODIGO_ERRADO) break;
  }
  log.info('autenticacao.segundo_fator_recusado', { id_correlacao: contexto.idCorrelacao, codigo_erro: recusa });
  return { ok: false, mensagem: MENSAGENS.codigoInvalido };
}
