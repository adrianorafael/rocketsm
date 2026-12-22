/**
 * O comum das páginas de detalhe sem tela nesta leva (spec 0023, RF-Q05):
 * a página chama a guarda antes de `params` e passa o número para cá; aqui,
 * o número canônico (`numeroDaRota`), a leitura que decide o 404 e o
 * `EmConstrucao`.
 */
import 'server-only';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EmConstrucao } from '@/components/atendimento/em-construcao';
import type { RotaDoRegistro } from '@/lib/dominio/atendimento/numero';
import { numeroDaRota } from './_numero';
import { registroDoAtendimento } from './_sessao';

export async function metadadosEmConstrucao(texto: string, esperada: RotaDoRegistro): Promise<Metadata> {
  const r = await registroDoAtendimento(numeroDaRota(texto, esperada));
  return { title: r === null ? 'Página não encontrada' : r.podeLerInterno ? r.registro.numero : r.numero };
}

export async function ConteudoEmConstrucao({ texto, esperada }: { texto: string; esperada: RotaDoRegistro }) {
  const r = await registroDoAtendimento(numeroDaRota(texto, esperada));
  if (r === null) notFound();
  if (!r.podeLerInterno) return <EmConstrucao numero={r.numero} titulo={r.titulo} estado={r.estado} grupo={null} />;
  const t = r.registro;
  return <EmConstrucao numero={t.numero} titulo={t.titulo} estado={t.estado} grupo={t.grupo_nome} />;
}
