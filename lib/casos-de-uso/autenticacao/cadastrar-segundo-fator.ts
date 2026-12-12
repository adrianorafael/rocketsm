/**
 * Cadastro do segundo fator TOTP (spec 0019, RF-G08 a RF-G10; RN-504,
 * RF-347; TELA-007). Três partes:
 *
 *   prepararCadastro  (GET da página) só LÊ: lista os fatores; com a lista
 *                     em falha, o estado de erro (falha fechada: tratar a
 *                     falha como "nenhum fator" deixaria pôr outro fator
 *                     por cima de um verificado); com fator verificado,
 *                     quem chama sai da página; senão, o botão "Começar".
 *                     Revisão da spec 0019, achado 4: o GET não cadastra nem
 *                     remove fator (uma navegação de outro site trocava o
 *                     segredo de quem estava no meio do cadastro);
 *   iniciarCadastro   (POST "Começar", Server Action com a conferência de
 *                     Origin) relê a lista, remove os TOTP não verificados
 *                     (cadastro abandonado) e cadastra um novo, com nome
 *                     único. O QR e a chave voltam no estado da ação: o
 *                     auth-js não relê o segredo de um fator já cadastrado
 *                     (`Factor` não tem `secret` nem `qr_code`);
 *   concluirCadastro  (POST do código) conta a tentativa no limite da
 *                     pessoa, escolhe NO SERVIDOR o TOTP não verificado mais
 *                     novo (nenhum id vem do formulário) e verifica o código,
 *                     o que eleva a sessão a aal2. Depois, a trilha e o aviso
 *                     à dona (achado 5, `registrarSegundoFatorCadastrado`).
 *
 * O segredo, a `uri` e o QR nunca vão ao log (SD-080).
 */
import { MENSAGENS, type EstadoDoFormulario } from '@/lib/dominio/autenticacao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import type { ContextoAutenticacao } from './contexto';
import { contarTentativaDeCodigo, zerarTentativasDeCodigo } from './verificar-segundo-fator';

/** O que a página desenha no GET. */
export type PreparoDoCadastro = { tipo: 'comecar' } | { tipo: 'ja_tem_fator' } | { tipo: 'indisponivel' };

/** O que o "Começar" devolve. */
export type InicioDoCadastro = { tipo: 'cadastro'; qr: string; chave: string } | { tipo: 'ja_tem_fator' } | { tipo: 'indisponivel' };

/** Lista os fatores; falha da lista é falha (log e null). */
async function fatoresDaConta(contexto: ContextoAutenticacao) {
  const fatores = await contexto.dados.autenticacao.listarFatores();
  if (fatores.ok) return fatores;
  log.aviso('autenticacao.fatores_indisponiveis', { id_correlacao: contexto.idCorrelacao, codigo_erro: fatores.codigo });
  return null;
}

/**
 * Só leitura: o GET da página não muda nada na conta.
 *
 * @param contexto - Dados ligados à sessão.
 */
export async function prepararCadastro(contexto: ContextoAutenticacao): Promise<PreparoDoCadastro> {
  const fatores = await fatoresDaConta(contexto);
  if (!fatores) return { tipo: 'indisponivel' };
  return fatores.verificados > 0 ? { tipo: 'ja_tem_fator' } : { tipo: 'comecar' };
}

/**
 * O "Começar" (POST): remove os não verificados e cadastra um fator novo.
 *
 * @param contexto - Dados ligados à sessão.
 * @param agora - Relógio, para o nome único do fator.
 */
export async function iniciarCadastro(contexto: ContextoAutenticacao, agora: Date): Promise<InicioDoCadastro> {
  const { dados, idCorrelacao } = contexto;
  const fatores = await fatoresDaConta(contexto);
  if (!fatores) return { tipo: 'indisponivel' };
  if (fatores.verificados > 0) return { tipo: 'ja_tem_fator' };
  for (const f of fatores.totpNaoVerificados) {
    const r = await dados.autenticacao.removerFator(f.id);
    if (!r.ok) log.aviso('autenticacao.fator_nao_removido', { id_correlacao: idCorrelacao, codigo_erro: r.codigo });
  }
  const cadastro = await dados.autenticacao.cadastrarFatorTotp(`Autenticador ${agora.toISOString()}`);
  if (!cadastro.ok) {
    log.aviso('autenticacao.fator_nao_cadastrado', { id_correlacao: idCorrelacao, codigo_erro: cadastro.codigo });
    return { tipo: 'indisponivel' };
  }
  return { tipo: 'cadastro', qr: cadastro.qr, chave: cadastro.chave };
}

/**
 * @param contexto - Dados ligados à sessão.
 * @param usuarioId - O `sub` da sessão (chave do limite).
 * @param entrada - Código de 6 dígitos validado.
 */
export async function concluirCadastro(contexto: ContextoAutenticacao, usuarioId: string, entrada: { codigo: string }): Promise<EstadoDoFormulario> {
  const { dados, idCorrelacao } = contexto;
  const limitado = await contarTentativaDeCodigo(contexto, usuarioId);
  if (limitado) return limitado;
  const fatores = await dados.autenticacao.listarFatores();
  if (!fatores.ok) {
    log.aviso('autenticacao.fatores_indisponiveis', { id_correlacao: idCorrelacao, codigo_erro: fatores.codigo });
    return { ok: false, mensagem: MENSAGENS.segundoFatorIndisponivel, campos: { codigo: MENSAGENS.segundoFatorIndisponivel } };
  }
  // O mais novo: o que o "Começar" acabou de mostrar (ele remove os anteriores).
  const fator = [...fatores.totpNaoVerificados].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))[0];
  if (fatores.verificados > 0 || !fator) {
    log.info('autenticacao.cadastro_sem_fator', { id_correlacao: idCorrelacao, codigo_erro: fatores.verificados > 0 ? 'ja_verificado' : 'sem_fator' });
    return { ok: false, mensagem: MENSAGENS.cadastroDoFatorExpirou, campos: { codigo: MENSAGENS.cadastroDoFatorExpirou } };
  }
  const r = await dados.autenticacao.verificarCodigoDoFator(fator.id, entrada.codigo);
  if (!r.ok) {
    log.info('autenticacao.segundo_fator_recusado', { id_correlacao: idCorrelacao, codigo_erro: r.codigo });
    return { ok: false, mensagem: MENSAGENS.codigoInvalido, campos: { codigo: MENSAGENS.codigoInvalido } };
  }
  await zerarTentativasDeCodigo(contexto, usuarioId);
  await registrarCadastro(contexto);
  return { ok: true };
}

/**
 * Achado 5 da revisão: a trilha `segundo_fator_cadastrado` e o aviso
 * `conta.seguranca` à dona, pelo banco (que confere a aal2 e o código
 * recente no claim e, desde a 0.18.2, o fator TOTP verificado criado na
 * última hora em `auth.mfa_factors`, PEND-218). A falha ou a recusa não
 * desfaz o cadastro: só vai ao log.
 */
async function registrarCadastro(contexto: ContextoAutenticacao): Promise<void> {
  try {
    if (!(await contexto.dados.autenticacao.registrarSegundoFatorCadastrado(contexto.idCorrelacao))) {
      log.aviso('autenticacao.cadastro_do_fator_nao_registrado', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'recusado' });
    }
  } catch (erro) {
    log.erro('autenticacao.cadastro_do_fator_nao_registrado', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'banco', pilha: pilhaSemMensagem(erro) });
  }
}
