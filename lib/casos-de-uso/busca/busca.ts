/**
 * Caso de uso da busca global (spec 0029, fase B): adaptador fino sobre
 * `lib/dados`. O banco decide o que cada pessoa vê, conta o limite de 60 por
 * minuto e corta os tetos. O termo não é registrado em lugar nenhum daqui.
 */
import 'server-only';
import type { ContextoExecucao } from '@/lib/casos-de-uso/contexto';
import type { RespostaDaBusca } from '@/lib/dados/busca';
import {
  LINHAS_NO_PAINEL, LINHAS_POR_PAGINA_DA_BUSCA, type ConsultaDaBusca, MENSAGENS_DA_BUSCA, termoValido,
} from '@/lib/dominio/busca/busca';
import { ErroDeDominio, falha, type Resultado } from '@/lib/dominio/erros';

type Contexto = Pick<ContextoExecucao, 'dados' | 'idCorrelacao' | 'agora'>;

const curto = () => falha(new ErroDeDominio('entrada_invalida', MENSAGENS_DA_BUSCA.curto));

/** O painel: os três grupos, até 10 de cada, sem filtro. */
export function buscarNoPainel(contexto: Contexto, termo: string): Promise<Resultado<RespostaDaBusca>> {
  if (!termoValido(termo)) return Promise.resolve(curto());
  return contexto.dados.busca.buscar({
    termo: termo.trim(), grupo: null, tipo: null, estado: null, dias: null, limite: LINHAS_NO_PAINEL, deslocamento: 0,
  });
}

/** A página `/buscar`: sem grupo, 10 de cada; com grupo, 25 por página. */
export function buscarNaPagina(contexto: Contexto, c: ConsultaDaBusca): Promise<Resultado<RespostaDaBusca>> {
  if (!termoValido(c.termo)) return Promise.resolve(curto());
  const limite = c.grupo ? LINHAS_POR_PAGINA_DA_BUSCA : LINHAS_NO_PAINEL;
  return contexto.dados.busca.buscar({
    termo: c.termo, grupo: c.grupo, tipo: c.tipo, estado: c.estado, dias: c.dias, limite,
    deslocamento: (c.pagina - 1) * limite,
  });
}
