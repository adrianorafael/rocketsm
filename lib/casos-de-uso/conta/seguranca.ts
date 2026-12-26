/**
 * Segurança da conta (TELA-026; spec 0030, fase B, RF-CP20 a RF-CP25 e
 * Emenda do G1, E2, E3 e E9). Quem chama já conferiu a sessão com
 * `exigirSessao` (que manda a troca obrigatória pendente à tela dela). Toda
 * mudança passa primeiro pela guarda da conta, que falha fechada; o fator é
 * sempre escolhido no servidor e nunca vem do formulário.
 */
import { LIMITES, MENSAGENS } from '@/lib/dominio/autenticacao';
import { MENSAGENS_DA_CONTA, estadoDoSegundoFator, porAntiguidade, type EstadoDoSegundoFator } from '@/lib/dominio/conta/seguranca';
import type { EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import type { AcessoNaLista } from '@/lib/dados/conta-seguranca';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import type { ContextoAutenticacao } from '../autenticacao/contexto';
import { MAXIMO_DE_FATORES_TENTADOS, contarTentativaDeCodigo, zerarTentativasDeCodigo } from '../autenticacao/verificar-segundo-fator';
import { conferirGuardaDaConta, recusa } from './guarda';

export type ContextoDaConta = ContextoAutenticacao & { usuarioId: string; agora: () => Date };

type Estado<T> = EstadoDaAcaoDeRegistro<T>;
type Nada = Record<string, never>;
const FEITO: Estado<Nada> = { ok: true, valor: {} };

/** O que a tela mostra: o segundo fator, os acessos e o fuso da pessoa. */
export async function lerSegurancaDaConta(contexto: ContextoDaConta): Promise<{
  fator: EstadoDoSegundoFator; acessos: AcessoNaLista[] | null; fuso: string | null;
}> {
  const { dados, idCorrelacao } = contexto;
  const fatores = await dados.autenticacao.listarFatores();
  const fator: EstadoDoSegundoFator = fatores.ok
    ? estadoDoSegundoFator(fatores.totpVerificados, fatores.totpNaoVerificados.length)
    : { tipo: 'indisponivel' };
  if (!fatores.ok) log.aviso('conta.fatores_indisponiveis', { id_correlacao: idCorrelacao, codigo_erro: fatores.codigo });
  let acessos: AcessoNaLista[] | null = null;
  try {
    acessos = await dados.contaSeguranca.listarMeusAcessos();
  } catch (erro) {
    log.erro('conta.acessos_indisponiveis', { id_correlacao: idCorrelacao, codigo_erro: 'banco', pilha: pilhaSemMensagem(erro) });
  }
  const fuso = await dados.portal.lerFusoDaPessoa(contexto.usuarioId).catch(() => null);
  return { fator, acessos, fuso };
}

/**
 * Troca de senha (RF-CP20): guarda, limite (falha fechada), conferência da
 * atual num cliente sem cookies, gravação, renovação, saída dos outros
 * dispositivos e a trilha. A senha já gravada nunca é desfeita: falha depois
 * dela só vai ao log.
 */
export async function trocarSenha(contexto: ContextoDaConta, entrada: { senhaAtual: string; senha: string }): Promise<Estado<Nada>> {
  const { dados, idCorrelacao, usuarioId } = contexto;
  const guarda = await conferirGuardaDaConta(contexto);
  if (!guarda.ok) return guarda.estado;
  try {
    if (!(await dados.limite.permitir(LIMITES.senhaAtual, usuarioId))) {
      log.aviso('conta.senha_atual_limitada', { id_correlacao: idCorrelacao, codigo_erro: 'limite_de_taxa' });
      return recusa('limite_de_taxa', MENSAGENS_DA_CONTA.muitasTentativasDeSenha);
    }
  } catch (erro) {
    log.erro('conta.limite_indisponivel', { id_correlacao: idCorrelacao, codigo_erro: 'senha_atual', pilha: pilhaSemMensagem(erro) });
    return recusa('falha_de_dependencia', MENSAGENS_DA_CONTA.naoConferido);
  }
  const email = guarda.identidade.email;
  if (email === null) return recusa('falha_de_dependencia', MENSAGENS_DA_CONTA.naoConferido);
  const atual = await dados.autenticacao.conferirSenhaAtual(email, entrada.senhaAtual);
  if (!atual.ok) {
    log.info('conta.senha_atual_recusada', { id_correlacao: idCorrelacao, codigo_erro: atual.codigo });
    return atual.codigo === 'invalid_credentials'
      ? recusa('regra_violada', MENSAGENS_DA_CONTA.senhaAtualIncorreta, { senhaAtual: MENSAGENS_DA_CONTA.senhaAtualIncorreta })
      : recusa('falha_de_dependencia', MENSAGENS_DA_CONTA.naoConferido);
  }
  try {
    await dados.limite.zerar(LIMITES.senhaAtual, usuarioId);
  } catch (erro) {
    log.aviso('conta.limite_nao_zerado', { id_correlacao: idCorrelacao, codigo_erro: erro instanceof Error ? erro.name : 'desconhecido' });
  }

  const gravada = await dados.autenticacao.gravarSenha(entrada.senha, entrada.senhaAtual);
  if (!gravada.ok) {
    log.info('conta.senha_recusada', { id_correlacao: idCorrelacao, codigo_erro: gravada.codigo });
    const mensagem = gravada.codigo === 'same_password' ? MENSAGENS.senhaIgualAnterior
      : gravada.codigo === 'weak_password' ? MENSAGENS.senhaRecusada : MENSAGENS.senhaNaoSalva;
    return recusa('regra_violada', mensagem, { senha: mensagem });
  }
  const renovada = await dados.autenticacao.renovarSessao();
  if (!renovada.ok) log.aviso('conta.sessao_nao_renovada', { id_correlacao: idCorrelacao, codigo_erro: renovada.codigo });
  const encerradas = await dados.autenticacao.encerrarSessoes('others');
  if (!encerradas.ok) log.aviso('conta.outras_sessoes_mantidas', { id_correlacao: idCorrelacao, codigo_erro: encerradas.codigo });
  try {
    await dados.contaSeguranca.registrarTrocaDeSenhaPropria(idCorrelacao);
  } catch (erro) {
    log.erro('conta.troca_de_senha_sem_trilha', { id_correlacao: idCorrelacao, codigo_erro: 'banco', pilha: pilhaSemMensagem(erro) });
  }
  return FEITO;
}

/** "Começar" a troca de aplicativo (RF-CP22, b): um fator novo, não verificado. */
export async function iniciarTrocaDeAplicativo(contexto: ContextoDaConta): Promise<Estado<{ qr: string; chave: string }>> {
  const { dados, idCorrelacao } = contexto;
  const guarda = await conferirGuardaDaConta(contexto);
  if (!guarda.ok) return guarda.estado;
  if (guarda.fatores.totpVerificados.length !== 1) return recusa('regra_violada', MENSAGENS_DA_CONTA.estadoMudou);
  for (const f of guarda.fatores.totpNaoVerificados) {
    const r = await dados.autenticacao.removerFator(f.id);
    if (!r.ok) log.aviso('conta.fator_nao_removido', { id_correlacao: idCorrelacao, codigo_erro: r.codigo });
  }
  const cadastro = await dados.autenticacao.cadastrarFatorTotp(`Autenticador ${contexto.agora().toISOString()}`);
  if (!cadastro.ok) {
    log.aviso('conta.fator_nao_cadastrado', { id_correlacao: idCorrelacao, codigo_erro: cadastro.codigo });
    return recusa('falha_de_dependencia', MENSAGENS_DA_CONTA.naoConferido);
  }
  return { ok: true, valor: { qr: cadastro.qr, chave: cadastro.chave } };
}

/**
 * Confirma o código do aplicativo novo e só então remove o antigo (RF-CP22,
 * c a e). Se o antigo não sai, a troca vale e a tela mostra os dois.
 */
export async function concluirTrocaDeAplicativo(contexto: ContextoDaConta, entrada: { codigo: string }): Promise<Estado<{ aviso: string | null }>> {
  const { dados, idCorrelacao, usuarioId } = contexto;
  const guarda = await conferirGuardaDaConta(contexto);
  if (!guarda.ok) return guarda.estado;
  const antigo = guarda.fatores.totpVerificados[0];
  const novo = porAntiguidade(guarda.fatores.totpNaoVerificados).at(-1);
  if (guarda.fatores.totpVerificados.length !== 1 || !antigo || !novo) return recusa('regra_violada', MENSAGENS_DA_CONTA.estadoMudou);
  const limitado = await contarTentativaDeCodigo(contexto, usuarioId);
  if (limitado) return recusa('limite_de_taxa', limitado.mensagem ?? '', { codigo: limitado.mensagem });
  const r = await dados.autenticacao.verificarCodigoDoFator(novo.id, entrada.codigo);
  if (!r.ok) {
    log.info('conta.codigo_recusado', { id_correlacao: idCorrelacao, codigo_erro: r.codigo });
    return recusa('regra_violada', MENSAGENS.codigoInvalido, { codigo: MENSAGENS.codigoInvalido });
  }
  await zerarTentativasDeCodigo(contexto, usuarioId);
  const removido = await dados.autenticacao.removerFator(antigo.id);
  if (!removido.ok) log.aviso('conta.fator_antigo_mantido', { id_correlacao: idCorrelacao, codigo_erro: removido.codigo });
  try {
    await dados.autenticacao.registrarSegundoFatorCadastrado(idCorrelacao);
  } catch (erro) {
    log.erro('conta.cadastro_do_fator_nao_registrado', { id_correlacao: idCorrelacao, codigo_erro: 'banco', pilha: pilhaSemMensagem(erro) });
  }
  await dados.autenticacao.renovarSessao();
  return { ok: true, valor: { aviso: removido.ok ? null : MENSAGENS_DA_CONTA.antigoNaoSaiu } };
}

/** "Descartar" o cadastro abandonado (RF-CP22). */
export async function descartarCadastroIncompleto(contexto: ContextoDaConta): Promise<Estado<Nada>> {
  const guarda = await conferirGuardaDaConta(contexto);
  if (!guarda.ok) return guarda.estado;
  for (const f of guarda.fatores.totpNaoVerificados) {
    const r = await contexto.dados.autenticacao.removerFator(f.id);
    if (!r.ok) return recusa('falha_de_dependencia', MENSAGENS_DA_CONTA.naoRemovido);
  }
  return FEITO;
}

/** "Remover verificação" (RF-CP23): só sem MFA exigido; encerra as outras sessões. */
export async function removerVerificacao(contexto: ContextoDaConta, mfaExigido: boolean): Promise<Estado<Nada>> {
  const { dados, idCorrelacao } = contexto;
  if (mfaExigido) return recusa('sem_permissao', MENSAGENS_DA_CONTA.mfaObrigatorio);
  const guarda = await conferirGuardaDaConta(contexto);
  if (!guarda.ok) return guarda.estado;
  const [unico, ...resto] = guarda.fatores.totpVerificados;
  if (!unico || resto.length > 0) return recusa('regra_violada', MENSAGENS_DA_CONTA.estadoMudou);
  for (const f of [...guarda.fatores.totpNaoVerificados, unico]) {
    const r = await dados.autenticacao.removerFator(f.id);
    if (!r.ok) {
      log.aviso('conta.fator_nao_removido', { id_correlacao: idCorrelacao, codigo_erro: r.codigo });
      return recusa('falha_de_dependencia', MENSAGENS_DA_CONTA.naoRemovido);
    }
  }
  await dados.autenticacao.renovarSessao();
  const encerradas = await dados.autenticacao.encerrarSessoes('others');
  if (!encerradas.ok) log.aviso('conta.outras_sessoes_mantidas', { id_correlacao: idCorrelacao, codigo_erro: encerradas.codigo });
  return FEITO;
}

/**
 * Com dois ou mais aplicativos (E2, G0030-18): remove o da posição pedida (do
 * mais antigo ao mais novo) com o código de um dos OUTROS, que fica. O código
 * só é conferido contra os que ficam; cada tentativa conta no limite, e erro
 * que não é de código errado para o laço.
 */
export async function removerAplicativo(contexto: ContextoDaConta, entrada: { posicao: number; codigo: string }): Promise<Estado<Nada>> {
  const { dados, idCorrelacao, usuarioId } = contexto;
  const guarda = await conferirGuardaDaConta(contexto);
  if (!guarda.ok) return guarda.estado;
  const ordem = porAntiguidade(guarda.fatores.totpVerificados);
  const alvo = ordem[entrada.posicao];
  if (ordem.length < 2 || !alvo) return recusa('regra_violada', MENSAGENS_DA_CONTA.estadoMudou);
  const ficam = ordem.filter((f) => f !== alvo).reverse().slice(0, MAXIMO_DE_FATORES_TENTADOS);
  let aceito = false;
  for (const fator of ficam) {
    const limitado = await contarTentativaDeCodigo(contexto, usuarioId);
    if (limitado) return recusa('limite_de_taxa', limitado.mensagem ?? '', { codigo: limitado.mensagem });
    const r = await dados.autenticacao.verificarCodigoDoFator(fator.id, entrada.codigo);
    if (r.ok) { aceito = true; break; }
    log.info('conta.codigo_recusado', { id_correlacao: idCorrelacao, codigo_erro: r.codigo });
    if (r.codigo !== 'mfa_verification_failed') break;
  }
  if (!aceito) return recusa('regra_violada', MENSAGENS.codigoInvalido, { codigo: MENSAGENS.codigoInvalido });
  await zerarTentativasDeCodigo(contexto, usuarioId);
  const removido = await dados.autenticacao.removerFator(alvo.id);
  if (!removido.ok) {
    log.aviso('conta.fator_nao_removido', { id_correlacao: idCorrelacao, codigo_erro: removido.codigo });
    return recusa('falha_de_dependencia', MENSAGENS_DA_CONTA.naoRemovido);
  }
  await dados.autenticacao.renovarSessao();
  return FEITO;
}
