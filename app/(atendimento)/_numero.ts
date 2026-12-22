/**
 * O número da rota de detalhe (spec 0023, RF-Q06): fora do padrão ou de
 * outro tipo, 404; em minúsculas ou misto, 308 para a forma em maiúsculas
 * (`permanentRedirect`, SD-028 na página; conferido em
 * node_modules/next/dist/docs/app/api-reference/functions/permanentRedirect.md,
 * Next 16.5.0). Chamado depois da guarda.
 */
import 'server-only';
import { notFound, permanentRedirect } from 'next/navigation';
import { numeroCanonico, rotaDoNumero, type RotaDoRegistro } from '@/lib/dominio/atendimento/numero';
import { rota } from '@/lib/rotas';

export function numeroDaRota(texto: string, esperada: RotaDoRegistro): string {
  const numero = numeroCanonico(texto);
  if (numero === null || rotaDoNumero(numero) !== esperada) notFound();
  if (numero !== texto) permanentRedirect(rota(esperada, { numero }));
  return numero;
}
