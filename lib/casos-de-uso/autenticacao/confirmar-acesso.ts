/**
 * Confirmar o link de recuperação (spec 0018, RF-E08; spec 0003, seção 2):
 * troca o que o link do e-mail traz por uma sessão gravada nos cookies.
 *
 * Roda só no POST do botão "Continuar" de `/confirmar-acesso` (Server
 * Action, com a conferência de Origin do Next): o GET do link só desenha a
 * página e não gasta o link (revisão da spec 0018, achado 4).
 *
 * Dois formatos, porque o modelo de e-mail do projeto hospedado está a
 * verificar (PEND-192):
 *   - `code`: o link padrão do Auth volta ao `redirectTo` com o código do
 *     fluxo PKCE do @supabase/ssr (`exchangeCodeForSession`). Só serve o
 *     fluxo de recuperação (achado 3): o tipo do fluxo que o pacote devolve
 *     precisa ser `recovery`;
 *   - `token_hash` com `type=recovery`: o modelo com `{{ .TokenHash }}`
 *     (`verifyOtp`). Outro tipo (convite, troca de e-mail) é recusado até a
 *     tela dele existir (PEND-190).
 * Nos dois, quem decide é o claim `amr` assinado da sessão nova: o método
 * `recovery` com horário recente (achado 5). Sem isso, a sessão recém-criada
 * é encerrada aqui mesmo (`signOut` local) e a resposta é "link inválido".
 * A mensagem do Auth nunca sai daqui (CTRL-026): quem chama só sabe se deu.
 */
import { EsquemaLinkDeAcesso, recuperacaoRecente } from '@/lib/dominio/autenticacao';
import { log } from '@/lib/observabilidade';
import type { ContextoAutenticacao } from './contexto';

/** O que veio no link, sem conferir. */
export type LinkRecebido = { codigo: string | null; tokenHash: string | null; tipo: string | null };

/**
 * Diz se o link tem um formato aceitável, sem chamar o Auth. A página do GET
 * usa para mandar o link malformado direto ao aviso, sem o botão.
 */
export function linkTemFormato(link: LinkRecebido): boolean {
  return EsquemaLinkDeAcesso.safeParse(link).success;
}

/**
 * @param contexto - Dados ligados ao cliente da requisição, correlação e IP.
 * @param link - Os parâmetros do link.
 * @param agoraSegundos - Relógio do servidor, em segundos desde 1970.
 * @returns true quando a sessão de recuperação foi gravada e confere.
 */
export async function confirmarAcesso(contexto: ContextoAutenticacao, link: LinkRecebido, agoraSegundos: number): Promise<boolean> {
  const { dados, idCorrelacao } = contexto;
  const r = EsquemaLinkDeAcesso.safeParse(link);
  if (!r.success) {
    log.info('autenticacao.link_recusado', { id_correlacao: idCorrelacao, codigo_erro: 'formato' });
    return false;
  }
  let fluxoDeRecuperacao = true;
  if ('tokenHash' in r.data) {
    const resultado = await dados.autenticacao.verificarLinkDeRecuperacao(r.data.tokenHash);
    if (!resultado.ok) {
      log.info('autenticacao.link_recusado', { id_correlacao: idCorrelacao, codigo_erro: resultado.codigo });
      return false;
    }
  } else {
    const resultado = await dados.autenticacao.trocarCodigoPorSessao(r.data.codigo);
    if (!resultado.ok) {
      log.info('autenticacao.link_recusado', { id_correlacao: idCorrelacao, codigo_erro: resultado.codigo });
      return false;
    }
    fluxoDeRecuperacao = resultado.tipoDoFluxo === 'recovery';
  }
  const identidade = await dados.autenticacao.lerIdentidade();
  if (fluxoDeRecuperacao && identidade && recuperacaoRecente(identidade.recuperacaoEm, agoraSegundos)) return true;
  // A troca deu sessão, mas não de recuperação: não fica conectado por este caminho.
  const encerrada = await dados.autenticacao.encerrarSessoes('local');
  log.aviso('autenticacao.link_recusado', {
    id_correlacao: idCorrelacao,
    codigo_erro: encerrada.ok ? (fluxoDeRecuperacao ? 'sem_recuperacao' : 'outro_fluxo') : 'sessao_nao_encerrada',
  });
  return false;
}
