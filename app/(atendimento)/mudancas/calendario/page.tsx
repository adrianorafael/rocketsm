/**
 * TELA-110 Calendário de mudanças (spec 0026, RF-MU30 a RF-MU34). A guarda vem
 * antes de `searchParams` (RF-MU02); o pedido da URL passa por
 * `pedidoDoCalendario` (lista fechada, até 92 dias) e o calendário carrega em
 * `Suspense`. A semana é uma lista por dia, sem posição calculada por hora.
 */
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CalendarioDeMudancas } from '@/components/atendimento/mudancas/calendario';
import { pedidoDoCalendario } from '@/lib/dominio/mudancas/calendario';
import { rota } from '@/lib/rotas';
import { BotaoLink } from '@/components/ui/botao';
import { Esqueleto } from '@/components/ui/esqueleto';
import { sessaoDoAtendimento } from '../../_sessao';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDoAtendimento();
  return { title: 'Calendário de mudanças' };
}

export default async function Calendario({ searchParams }: Props) {
  const { sessao, contexto } = await sessaoDoAtendimento();
  const consulta = await searchParams;
  const pedido = pedidoDoCalendario(consulta, contexto.agora());
  return (
    <>
      <div className="atd-cabecalho">
        <h1 className="t-titulo-2" tabIndex={-1}>Calendário de mudanças</h1>
        <div className="acoes"><BotaoLink tipo="primario" href={rota('mudancas.registrar')}>Registrar mudança</BotaoLink></div>
      </div>
      <Suspense key={JSON.stringify(consulta)} fallback={<Esqueleto cartoes={4} rotulo="Carregando o calendário" cabecalho={<></>} />}>
        <CalendarioDeMudancas sessao={sessao} contexto={contexto} pedido={pedido} />
      </Suspense>
    </>
  );
}
