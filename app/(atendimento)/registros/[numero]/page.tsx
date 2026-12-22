/**
 * Resolvedor `/registros/[numero]` (spec 0023, RF-Q06; SD-061): 308 para a
 * rota canônica pelo prefixo do número, já em maiúsculas, sem ler o banco;
 * número fora do padrão, 404. A guarda vem antes de `params` (RF-Q01): quem
 * não atende recebe o 403 também aqui.
 */
import { notFound, permanentRedirect } from 'next/navigation';
import { numeroCanonico, rotaDoNumero } from '@/lib/dominio/atendimento/numero';
import { rota } from '@/lib/rotas';
import { sessaoDoAtendimento } from '../../_sessao';

export default async function Resolvedor({ params }: { params: Promise<{ numero: string }> }) {
  await sessaoDoAtendimento();
  const numero = numeroCanonico((await params).numero);
  const destino = numero === null ? null : rotaDoNumero(numero);
  if (numero === null || destino === null) notFound();
  permanentRedirect(rota(destino, { numero }));
}
