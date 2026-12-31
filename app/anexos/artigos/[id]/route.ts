/**
 * A imagem do artigo (spec 0035, RF-BC22), fora do grupo `(consulta)`: quem
 * lê o artigo pelo portal também vê a imagem. A leitura é a mesma regra da
 * página (`privado.pode_ler_artigo`): imagem de artigo que a pessoa não lê,
 * id inválido, imagem que não existe e falta de sessão são o mesmo 404: a
 * RPC devolve nulo sem sessão ativa (BCN14g), sem redirecionar ao login.
 */
import { notFound } from 'next/navigation';
import { ID_DE_IMAGEM } from '@/lib/dominio/conhecimento/imagens';
import { criarAcessoDados } from '@/lib/dados';
import { criarClienteServidor } from '@/lib/supabase/servidor';

/** Devolve os bytes da imagem a quem lê o artigo; qualquer recusa é o 404 (`notFound`). */
export async function GET(_pedido: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!ID_DE_IMAGEM.test(id)) notFound();
  const dados = criarAcessoDados(await criarClienteServidor());
  const r = await dados.conhecimento.lerImagemArtigo(id);
  if (!r.ok || r.valor === null) notFound();
  return new Response(Buffer.from(r.valor.base64, 'base64'), {
    headers: {
      'content-type': r.valor.tipo,
      'content-disposition': 'inline',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
      'cache-control': 'private, max-age=300',
    },
  });
}
