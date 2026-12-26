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
 *   - `token_hash` com `type=recovery` ou `type=invite` (spec 0019, RF-G01
 *     e RF-G02): o link que o FeedSM monta com o `hashed_token` do
 *     `generateLink`, ou o modelo com `{{ .TokenHash }}` (`verifyOtp`). Outro
 *     tipo (troca de e-mail, link mágico) é recusado.
 * Nos dois, quem decide é o claim `amr` assinado da sessão nova: o método
 * `recovery` ou `invite` com horário recente (achado 5; `invite` a verificar,
 * PEND-212 proposta). O destino sai do estado da conta (spec 0019, RF-G03,
 * `destinoDoLink`): o convidado com a senha pendente vai ao aceite, mesmo
 * pelo link de senha. Sem `amr` recente ou sem destino, a sessão
 * recém-criada é encerrada aqui mesmo (`signOut` local) e a resposta é "link
 * inválido". A mensagem do Auth nunca sai daqui (CTRL-026).
 */
import { destinoDoLink, EsquemaLinkDeAcesso, linkRecente, type TipoDeLink } from '@/lib/dominio/autenticacao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import type { ContextoAutenticacao } from './contexto';
import { registrarAcesso } from './registrar-acesso';

/** O que veio no link, sem conferir. */
export type LinkRecebido = { codigo: string | null; tokenHash: string | null; tipo: string | null };

/** Resultado: o destino da sessão nova, ou a recusa com o tipo do link (para o aviso certo). */
export type LinkConfirmado = { ok: true; destino: 'redefinir-senha' | 'aceitar-convite' } | { ok: false; tipo: TipoDeLink };

/**
 * Diz se o link tem um formato aceitável, sem chamar o Auth. A página do GET
 * usa para mandar o link malformado direto ao aviso, sem o botão.
 */
export function linkTemFormato(link: LinkRecebido): boolean {
  return EsquemaLinkDeAcesso.safeParse(link).success;
}

/** O tipo que o link diz ter, para escolher o aviso (convite ou senha); o `code` é sempre de senha. */
export function tipoDeclarado(link: LinkRecebido): TipoDeLink {
  return link.tipo === 'invite' && link.codigo === null ? 'invite' : 'recovery';
}

/**
 * @param contexto - Dados ligados ao cliente da requisição, correlação e IP.
 * @param link - Os parâmetros do link.
 * @param agoraSegundos - Relógio do servidor, em segundos desde 1970.
 * @returns O destino quando a sessão do link foi gravada e confere.
 */
export async function confirmarAcesso(contexto: ContextoAutenticacao, link: LinkRecebido, agoraSegundos: number): Promise<LinkConfirmado> {
  const { dados, idCorrelacao } = contexto;
  const tipo = tipoDeclarado(link);
  const r = EsquemaLinkDeAcesso.safeParse(link);
  if (!r.success) {
    log.info('autenticacao.link_recusado', { id_correlacao: idCorrelacao, codigo_erro: 'formato' });
    return { ok: false, tipo };
  }
  let fluxoAceito = true;
  if ('tokenHash' in r.data) {
    const resultado = await dados.autenticacao.verificarLinkDoEmail(r.data.tokenHash, r.data.tipo);
    if (!resultado.ok) {
      log.info('autenticacao.link_recusado', { id_correlacao: idCorrelacao, codigo_erro: resultado.codigo });
      return { ok: false, tipo };
    }
  } else {
    const resultado = await dados.autenticacao.trocarCodigoPorSessao(r.data.codigo);
    if (!resultado.ok) {
      log.info('autenticacao.link_recusado', { id_correlacao: idCorrelacao, codigo_erro: resultado.codigo });
      return { ok: false, tipo };
    }
    fluxoAceito = resultado.tipoDoFluxo === 'recovery';
  }
  const identidade = await dados.autenticacao.lerIdentidade();
  let motivo = fluxoAceito ? 'sem_link_recente' : 'outro_fluxo';
  if (fluxoAceito && identidade && linkRecente(identidade, agoraSegundos)) {
    try {
      const destino = destinoDoLink(tipo, await dados.autenticacao.lerAutorizacao(identidade.usuarioId));
      if (destino) {
        await registrarAcesso(contexto);
        return { ok: true, destino };
      }
      motivo = 'sem_destino';
    } catch (erro) {
      log.erro('autenticacao.link_sem_autorizacao', { id_correlacao: idCorrelacao, codigo_erro: 'banco', pilha: pilhaSemMensagem(erro) });
      motivo = 'sem_autorizacao';
    }
  }
  // A troca deu sessão, mas não de um link aceito: não fica conectado por este caminho.
  const encerrada = await dados.autenticacao.encerrarSessoes('local');
  log.aviso('autenticacao.link_recusado', { id_correlacao: idCorrelacao, codigo_erro: encerrada.ok ? motivo : 'sessao_nao_encerrada' });
  return { ok: false, tipo };
}
