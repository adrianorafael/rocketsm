/**
 * Confirmar o link de recuperação (spec 0018, RF-E08; spec 0003, seção 2):
 * troca o que o link do e-mail traz por uma sessão gravada nos cookies.
 *
 * Dois formatos, porque o modelo de e-mail do projeto hospedado está a
 * verificar (PEND-192):
 *   - `code`: o link padrão do Auth volta ao `redirectTo` com o código do
 *     fluxo PKCE do @supabase/ssr (`exchangeCodeForSession`);
 *   - `token_hash` com `type=recovery`: o modelo com `{{ .TokenHash }}`
 *     (`verifyOtp`). Outro tipo (convite, troca de e-mail) é recusado até a
 *     tela dele existir (PEND-190).
 * A mensagem do Auth nunca sai daqui (CTRL-026): quem chama só sabe se deu.
 */
import { EsquemaLinkDeAcesso } from '@/lib/dominio/autenticacao';
import { log } from '@/lib/observabilidade';
import type { ContextoAutenticacao } from './contexto';

/** O que veio na busca do link, sem conferir. */
export type LinkRecebido = { codigo: string | null; tokenHash: string | null; tipo: string | null };

/**
 * @param contexto - Dados ligados ao cliente da requisição, correlação e IP.
 * @param link - Os parâmetros do link.
 * @returns true quando a sessão de recuperação foi gravada.
 */
export async function confirmarAcesso(contexto: ContextoAutenticacao, link: LinkRecebido): Promise<boolean> {
  const r = EsquemaLinkDeAcesso.safeParse(link);
  if (!r.success) {
    log.info('autenticacao.link_recusado', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'formato' });
    return false;
  }
  const resultado = 'tokenHash' in r.data
    ? await contexto.dados.autenticacao.verificarLinkDeRecuperacao(r.data.tokenHash)
    : await contexto.dados.autenticacao.trocarCodigoPorSessao(r.data.codigo);
  if (!resultado.ok) log.info('autenticacao.link_recusado', { id_correlacao: contexto.idCorrelacao, codigo_erro: resultado.codigo });
  return resultado.ok;
}
