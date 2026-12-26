'use server';
/**
 * Abrir um aviso e marcar todos como lidos (spec 0030, RF-CP29 e CP30): POST,
 * finos (ADR 0025). Nada é marcado por GET.
 */
import { z } from 'zod';
import { abrirNotificacao, marcarNotificacoesLidas, type Abertura } from '@/lib/casos-de-uso/conta/notificacoes';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { exigirSessao } from '@/lib/sessao';

const Id = z.number().int().positive();
const FALHA = 'Não foi possível concluir agora. Tente de novo';

export async function abrirAviso(id: number): Promise<Abertura> {
  const sessao = await exigirSessao();
  const r = Id.safeParse(id);
  if (!r.success) return { tipo: 'erro', mensagem: FALHA };
  try {
    return await abrirNotificacao({ dados: sessao.dados }, r.data);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('conta.aviso_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return { tipo: 'erro', mensagem: FALHA };
  }
}

/** `null` quando deu certo; senão a mensagem para a tela. */
export async function marcarTodosOsAvisos(ate: number): Promise<string | null> {
  const sessao = await exigirSessao();
  const r = Id.safeParse(ate);
  if (!r.success) return FALHA;
  try {
    return await marcarNotificacoesLidas({ dados: sessao.dados }, r.data);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('conta.avisos_falharam', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return FALHA;
  }
}
