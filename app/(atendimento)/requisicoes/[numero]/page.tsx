/** Detalhe de `requisicao` sem tela nesta leva (spec 0023, RF-Q05). A guarda vem antes de `params` (RF-Q01, CT-Q07). */
import type { Metadata } from 'next';
import { ConteudoEmConstrucao, metadadosEmConstrucao } from '../../_em-construcao';
import { sessaoDoAtendimento } from '../../_sessao';

type Props = { params: Promise<{ numero: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await sessaoDoAtendimento();
  return metadadosEmConstrucao((await params).numero, 'requisicao');
}

export default async function Requisicao({ params }: Props) {
  await sessaoDoAtendimento();
  return <ConteudoEmConstrucao texto={(await params).numero} esperada="requisicao" />;
}
