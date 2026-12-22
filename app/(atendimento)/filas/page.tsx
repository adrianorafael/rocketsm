/** `/filas` leva à fila do grupo (spec 0023, RF-Q08), depois da guarda. */
import { redirect } from 'next/navigation';
import { rota } from '@/lib/rotas';
import { sessaoDoAtendimento } from '../_sessao';

export default async function Filas() {
  await sessaoDoAtendimento();
  redirect(rota('filas.do-meu-grupo'));
}
