/**
 * `/requisicoes/[numero]` no console. O RITM é a TELA-105 (spec 0028, entrega
 * B); a REQ continua sem tela (spec 0023, RF-Q05). A guarda vem antes de
 * `params` (RF-Q01, CT-Q07); depois, o número canônico (308 das minúsculas) e
 * a leitura que decide o 404.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ConteudoEmConstrucao, metadadosEmConstrucao } from '../../_em-construcao';
import { numeroDaRota } from '../../_numero';
import { ritmDoAtendimento, sessaoDoAtendimento } from '../../_sessao';
import { DetalheDoRitm } from './_ritm';

type Parametros = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ numero: string }>; searchParams: Promise<Parametros> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await sessaoDoAtendimento();
  const texto = (await params).numero;
  if (!texto.toUpperCase().startsWith('RITM')) return metadadosEmConstrucao(texto, 'requisicao');
  const ritm = await ritmDoAtendimento(numeroDaRota(texto, 'requisicao'));
  if (ritm === null) return { title: 'Página não encontrada' };
  return { title: ritm.item ? `${ritm.numero}: ${ritm.item.nome}` : ritm.numero };
}

export default async function Requisicao({ params, searchParams }: Props) {
  await sessaoDoAtendimento();
  const texto = (await params).numero;
  if (!texto.toUpperCase().startsWith('RITM')) return <ConteudoEmConstrucao texto={texto} esperada="requisicao" />;
  const numero = numeroDaRota(texto, 'requisicao');
  // O 404 sai antes do primeiro byte: nenhuma outra leitura vem antes desta.
  if ((await ritmDoAtendimento(numero)) === null) notFound();
  return <DetalheDoRitm numero={numero} searchParams={searchParams} />;
}
