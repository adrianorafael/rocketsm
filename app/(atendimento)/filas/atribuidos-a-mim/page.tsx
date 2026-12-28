/** TELA-101, fila "Atribuídos a mim" (spec 0023, RF-Q08). A guarda vem antes de `searchParams` (RF-Q01, CT-Q07). */
import type { Metadata } from 'next';
import { RotaDaFila, type Parametros } from '@/components/atendimento/rota-da-fila';
import { rota } from '@/lib/rotas';
import { resumoDoAtendimento, registraPedido, sessaoDoAtendimento } from '../../_sessao';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDoAtendimento();
  return { title: 'Atribuídos a mim' };
}

export default async function AtribuidosAMim({ searchParams }: { searchParams: Promise<Parametros> }) {
  const { contexto, sessao } = await sessaoDoAtendimento();
  const [parametros, resumo] = await Promise.all([searchParams, resumoDoAtendimento()]);
  return (
    <RotaDaFila
      contexto={contexto} pedido={registraPedido(sessao)} resumo={resumo} parametros={parametros} fila="atribuidos_a_mim" aba="atribuidos_a_mim"
      titulo="Atribuídos a mim" base={rota('filas.atribuidos-a-mim')}
    />
  );
}
