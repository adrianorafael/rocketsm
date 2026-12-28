/** TELA-101, fila "Minhas tarefas" (spec 0023, RF-Q08; divergência 16). A guarda vem antes de `searchParams` (RF-Q01, CT-Q07). */
import type { Metadata } from 'next';
import { RotaDaFila, type Parametros } from '@/components/atendimento/rota-da-fila';
import { rota } from '@/lib/rotas';
import { resumoDoAtendimento, registraPedido, sessaoDoAtendimento } from '../../_sessao';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDoAtendimento();
  return { title: 'Minhas tarefas' };
}

export default async function MinhasTarefas({ searchParams }: { searchParams: Promise<Parametros> }) {
  const { contexto, sessao } = await sessaoDoAtendimento();
  const [parametros, resumo] = await Promise.all([searchParams, resumoDoAtendimento()]);
  return (
    <RotaDaFila
      contexto={contexto} pedido={registraPedido(sessao)} resumo={resumo} parametros={parametros} fila="minhas_tarefas" aba="minhas_tarefas"
      titulo="Minhas tarefas" base={rota('filas.minhas-tarefas')}
    />
  );
}
