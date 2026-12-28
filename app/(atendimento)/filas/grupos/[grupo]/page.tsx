/**
 * TELA-101, fila de um grupo (spec 0023, RF-Q08 e RF-Q13): id numérico;
 * grupo inexistente ou inativo, 404; grupo de que a pessoa não é membro,
 * "Você não faz parte deste grupo." sem nenhuma linha (a RPC decide,
 * `fora_do_grupo`). A guarda vem antes de `params` e `searchParams`.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { RotaDaFila, type Parametros } from '@/components/atendimento/rota-da-fila';
import { idDoGrupo } from '@/lib/dominio/atendimento/fila';
import { rota } from '@/lib/rotas';
import { resumoDoAtendimento, registraPedido, sessaoDoAtendimento } from '../../../_sessao';

type Props = { params: Promise<{ grupo: string }>; searchParams: Promise<Parametros> };

const grupoDaRota = cache(async (texto: string) => {
  const { sessao } = await sessaoDoAtendimento();
  const id = idDoGrupo(texto);
  return id === null ? null : sessao.dados.atendimento.lerGrupo(id);
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await sessaoDoAtendimento();
  const grupo = await grupoDaRota((await params).grupo);
  return { title: grupo ? `Fila de ${grupo.nome}` : 'Página não encontrada' };
}

export default async function FilaDoGrupo({ params, searchParams }: Props) {
  const { contexto, sessao } = await sessaoDoAtendimento();
  const { grupo: texto } = await params;
  const grupo = await grupoDaRota(texto);
  if (!grupo) notFound();
  const [parametros, resumo] = await Promise.all([searchParams, resumoDoAtendimento()]);
  return (
    <RotaDaFila
      contexto={contexto} pedido={registraPedido(sessao)} resumo={resumo} parametros={parametros} fila="grupo" aba={null} grupoId={grupo.id}
      titulo={`Fila de ${grupo.nome}`} base={rota('filas.grupo', { grupo: String(grupo.id) })}
    />
  );
}
