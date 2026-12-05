/**
 * Definir a senha da sessão atual: aceitar convite (RN-547), troca obrigatória
 * do primeiro acesso sem a senha atual (RN-508, P-043) e redefinição pelo
 * link de recuperação (RN-509). Spec 0003, RF-A09 a RF-A11.
 *
 * Passos de RN-547: updateUser({ password }), refreshSession() e
 * signOut({ scope: 'others' }); depois a RPC que zera a marca de troca
 * pendente, audita (RN-519) e conclui o bootstrap do primeiro administrador.
 * Quem chama já conferiu a sessão com exigirSessao({ aceitaTrocaPendente: true }).
 */
import { MENSAGENS, type EstadoDoFormulario } from '@/lib/dominio/autenticacao';
import type { MotivoDeSenha } from '@/lib/dados/autenticacao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { metadados, type ContextoAutenticacao } from './contexto';

/** Resultado com a informação do bootstrap, para a porta escolher o destino. */
export type ResultadoDeSenha = EstadoDoFormulario & { bootstrapConcluido?: boolean };

/**
 * @param contexto - Dados, correlação e IP.
 * @param entrada - Senha nova validada (12 a 72, confirmação igual).
 * @param motivo - convite, primeiro_acesso ou recuperacao.
 */
export async function definirSenha(
  contexto: ContextoAutenticacao,
  entrada: { senha: string },
  motivo: MotivoDeSenha,
): Promise<ResultadoDeSenha> {
  const { dados, idCorrelacao } = contexto;
  const gravada = await dados.autenticacao.gravarSenha(entrada.senha);
  if (!gravada.ok) {
    log.info('autenticacao.senha_recusada', { id_correlacao: idCorrelacao, codigo_erro: gravada.codigo });
    if (gravada.codigo === 'same_password') return { ok: false, mensagem: MENSAGENS.senhaIgualAnterior };
    if (gravada.codigo === 'weak_password') return { ok: false, mensagem: MENSAGENS.senhaRecusada };
    return { ok: false, mensagem: MENSAGENS.senhaNaoSalva };
  }

  const renovada = await dados.autenticacao.renovarSessao();
  if (!renovada.ok) log.aviso('autenticacao.sessao_nao_renovada', { id_correlacao: idCorrelacao, codigo_erro: renovada.codigo });
  const encerradas = await dados.autenticacao.encerrarSessoes('others');
  if (!encerradas.ok) log.aviso('autenticacao.outras_sessoes_mantidas', { id_correlacao: idCorrelacao, codigo_erro: encerradas.codigo });

  try {
    const bootstrapConcluido = await dados.autenticacao.concluirDefinicaoDeSenha(motivo, metadados(contexto));
    return { ok: true, bootstrapConcluido };
  } catch (erro) {
    // A senha já mudou; a marca pendente fica, e a pessoa volta à tela.
    // Uma senha diferente na segunda tentativa conclui (spec 0003, seção 7).
    log.erro('autenticacao.conclusao_de_senha_falhou', { id_correlacao: idCorrelacao, codigo_erro: motivo, pilha: pilhaSemMensagem(erro) });
    return { ok: false, mensagem: MENSAGENS.senhaNaoSalva };
  }
}
