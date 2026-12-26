/**
 * Registra o acesso de quem acabou de entrar (spec 0030, RF-CP26): pela
 * sessão do token validado, com o navegador e o sistema em categorias e a
 * rede truncada. A falha nunca impede o login: só vai ao log, sem dado
 * pessoal.
 */
import { navegadorDo, redeTruncada, sistemaDo } from '@/lib/dominio/conta/acesso';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import type { ContextoAutenticacao } from './contexto';

export async function registrarAcesso(contexto: ContextoAutenticacao): Promise<void> {
  const { dados, idCorrelacao } = contexto;
  try {
    const identidade = await dados.autenticacao.lerIdentidade();
    if (!identidade?.sessaoId) {
      log.aviso('autenticacao.acesso_nao_registrado', { id_correlacao: idCorrelacao, codigo_erro: 'sem_sessao' });
      return;
    }
    await dados.acessos.registrar({
      usuarioId: identidade.usuarioId,
      sessaoId: identidade.sessaoId,
      navegador: navegadorDo(contexto.agente ?? null),
      sistema: sistemaDo(contexto.agente ?? null),
      rede: redeTruncada(contexto.ip),
    });
  } catch (erro) {
    log.erro('autenticacao.acesso_nao_registrado', { id_correlacao: idCorrelacao, codigo_erro: 'banco', pilha: pilhaSemMensagem(erro) });
  }
}
