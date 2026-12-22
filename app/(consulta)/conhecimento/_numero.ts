/**
 * O número do artigo na rota: fora do formato vira 404; minúsculas vão para
 * a forma canônica com 308 (spec 0029, RF-CO10). Só depois da guarda.
 */
import 'server-only';
import { notFound, permanentRedirect } from 'next/navigation';
import { numeroDeArtigoCanonico } from '@/lib/dominio/conhecimento/telas';
import { rota, type NomeDeRota } from '@/lib/rotas';

export function numeroDoArtigoDaRota(texto: string, destino: Extract<NomeDeRota, 'conhecimento.artigo' | 'conhecimento.editar'>): string {
  const n = numeroDeArtigoCanonico(texto);
  if (n === null) notFound();
  if (n !== texto) permanentRedirect(rota(destino, { numero: n }));
  return n;
}
