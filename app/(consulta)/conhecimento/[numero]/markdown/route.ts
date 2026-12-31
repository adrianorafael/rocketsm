/**
 * "Baixar em Markdown" (spec 0035, RF-BC07): o artigo publicado em `.md`,
 * pela mesma guarda e pela mesma leitura da página. Artigo que a pessoa não
 * lê, que não existe ou que não está publicado é 404, igual.
 */
import { notFound } from 'next/navigation';
import { markdownDoArtigo } from '@/lib/dominio/conhecimento/revisoes';
import { numeroDeArtigoCanonico } from '@/lib/dominio/conhecimento/telas';
import { artigoDaBase, sessaoDaBase } from '../../../_sessao';

export async function GET(_pedido: Request, { params }: { params: Promise<{ numero: string }> }) {
  await sessaoDaBase();
  const numero = numeroDeArtigoCanonico((await params).numero);
  if (numero === null) notFound();
  const a = await artigoDaBase(numero);
  if (a === null || a.estado !== 'publicado') notFound();
  return new Response(markdownDoArtigo(a), {
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'content-disposition': `attachment; filename="${a.numero}.md"`,
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, no-store',
    },
  });
}
