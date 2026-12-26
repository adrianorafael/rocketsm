/**
 * O sino (spec 0030, fase C): contar, listar, abrir e marcar, sempre com o
 * cliente da pessoa. O banco decide o que ela vê; aqui só se monta o endereço
 * pelo nome da rota (E5).
 */
import type { ContextoExecucao } from '@/lib/casos-de-uso/contexto';
import { enderecoDoDestino, TEXTO_SEM_LINK, type Contagem, type ListaDeNotificacoes } from '@/lib/dominio/conta/notificacoes';

export type Abertura =
  | { tipo: 'ir'; endereco: string }
  | { tipo: 'sem_link'; mensagem: string }
  | { tipo: 'erro'; mensagem: string };

export const AVISO_INEXISTENTE = 'Este aviso não está mais disponível';
export const AVISO_LIMITADO = 'Muitas tentativas. Espere um minuto e tente de novo';

export function contarNotificacoes(contexto: Pick<ContextoExecucao, 'dados'>): Promise<Contagem> {
  return contexto.dados.notificacoesDoApp.contar();
}

export function listarNotificacoes(contexto: Pick<ContextoExecucao, 'dados'>): Promise<ListaDeNotificacoes> {
  return contexto.dados.notificacoesDoApp.listar();
}

export async function abrirNotificacao(contexto: Pick<ContextoExecucao, 'dados'>, id: number): Promise<Abertura> {
  const r = await contexto.dados.notificacoesDoApp.abrir(id);
  if (r.tipo === 'destino') return { tipo: 'ir', endereco: enderecoDoDestino(r.destino) };
  if (r.tipo === 'sem_link') return { tipo: 'sem_link', mensagem: TEXTO_SEM_LINK[r.motivo] };
  return { tipo: 'erro', mensagem: r.tipo === 'limitado' ? AVISO_LIMITADO : AVISO_INEXISTENTE };
}

/** `null` quando deu certo; senão a mensagem. */
export async function marcarNotificacoesLidas(contexto: Pick<ContextoExecucao, 'dados'>, ate: number): Promise<string | null> {
  return (await contexto.dados.notificacoesDoApp.marcarLidas(ate)) ? null : AVISO_LIMITADO;
}
