/**
 * Cadastro do segundo fator TOTP (spec 0019, RF-G08 a RF-G10; RN-504,
 * RF-347; TELA-007). Duas partes:
 *
 *   prepararCadastro  (GET da página) lista os fatores; com a lista em
 *                     falha, não cadastra (falha fechada: tratar a falha
 *                     como "nenhum fator" deixaria pôr outro fator por cima
 *                     de um verificado); com fator verificado, não cadastra;
 *                     senão remove os TOTP não verificados (cadastro
 *                     abandonado) e cadastra um novo, com nome único;
 *   concluirCadastro  (POST) conta a tentativa no limite da pessoa, escolhe
 *                     NO SERVIDOR o TOTP não verificado mais novo (nenhum id
 *                     vem do formulário) e verifica o código, o que eleva a
 *                     sessão a aal2.
 *
 * O segredo, a `uri` e o QR nunca vão ao log (SD-080).
 */
import { MENSAGENS, type EstadoDoFormulario } from '@/lib/dominio/autenticacao';
import { log } from '@/lib/observabilidade';
import type { ContextoAutenticacao } from './contexto';
import { contarTentativaDeCodigo, zerarTentativasDeCodigo } from './verificar-segundo-fator';

/** O que a página desenha. */
export type PreparoDoCadastro =
  | { tipo: 'cadastro'; qr: string; chave: string }
  | { tipo: 'ja_tem_fator' }
  | { tipo: 'indisponivel' };

/**
 * @param contexto - Dados ligados à sessão.
 * @param agora - Relógio, para o nome único do fator.
 */
export async function prepararCadastro(contexto: ContextoAutenticacao, agora: Date): Promise<PreparoDoCadastro> {
  const { dados, idCorrelacao } = contexto;
  const fatores = await dados.autenticacao.listarFatores();
  if (!fatores.ok) {
    log.aviso('autenticacao.fatores_indisponiveis', { id_correlacao: idCorrelacao, codigo_erro: fatores.codigo });
    return { tipo: 'indisponivel' };
  }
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
  // O mais novo: o que a página acabou de mostrar (a página remove os anteriores).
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
  return { ok: true };
}
