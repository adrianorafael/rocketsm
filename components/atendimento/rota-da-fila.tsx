/**
 * O corpo comum das páginas da fila (TELA-101): a página chama a guarda
 * (`sessaoDoAtendimento`) antes de ler `searchParams` e passa o resto para
 * cá. A tabela carrega em `Suspense`, depois da guarda (RF-Q01).
 */
import { Suspense, type ReactNode } from 'react';
import type { ContextoDoAtendimento } from '@/lib/casos-de-uso/atendimento/fila';
import type { ResumoDoAtendimento } from '@/lib/dados/atendimento';
import { lerConsultaDaFila, type Fila } from '@/lib/dominio/atendimento/fila';
import { Esqueleto } from '@/components/ui/esqueleto';
import { AtalhoDeRegistro } from './atalho-de-registro';
import { CabecalhoDaFila, ConteudoDaFila, type AbaDaFila } from './pagina-da-fila';

export type Parametros = Record<string, string | string[] | undefined>;

/** "Sem responsável" é a fila do grupo com `?responsavel=nenhum` (divergência 16). */
export function semResponsavelDe(fila: Fila, parametros: Parametros): boolean {
  return fila === 'do_meu_grupo' && parametros.responsavel === 'nenhum';
}

export function RotaDaFila({ contexto, pedido = false, resumo, parametros, fila, aba, titulo, base, grupoId = null, aviso = null }: {
  contexto: ContextoDoAtendimento;
  /** Mostra "Registrar pedido" (TELA-118, PEND-622). */
  pedido?: boolean;
  resumo: ResumoDoAtendimento | null; parametros: Parametros; fila: Fila; aba: AbaDaFila | null;
  titulo: string; base: string; grupoId?: number | null;
  /** A faixa de quem chegou de um registro que saiu do alcance (divergência 13). */
  aviso?: ReactNode;
}) {
  const consulta = lerConsultaDaFila(parametros);
  const semResponsavel = semResponsavelDe(fila, parametros);
  return (
    <>
      {aviso}
      <AtalhoDeRegistro pedido={pedido} />
      <CabecalhoDaFila titulo={titulo} aba={semResponsavel ? 'sem_responsavel' : aba} resumo={resumo} base={base} consulta={consulta} semResponsavel={semResponsavel} />
      <Suspense fallback={<Esqueleto cartoes={4} rotulo="Carregando a fila" cabecalho={<></>} />}>
        <ConteudoDaFila contexto={contexto} fila={fila} grupoId={grupoId} consulta={consulta} semResponsavel={semResponsavel} base={base} legenda={titulo} />
      </Suspense>
    </>
  );
}
