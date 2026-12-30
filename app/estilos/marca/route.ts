/**
 * `/estilos/marca?cor=RRGGBB` (spec 0032, seção 17, condição C8 da revisão): a
 * folha que troca a ação primária dentro de `[data-marca]`, só no tema
 * claro. Não lê o banco: revalida o hexadecimal (formato e contraste de
 * 4,5) e devolve o corpo vazio para o resto. Mesma origem, então a CSP
 * (`style-src 'self'`) aceita o `<link>` sem nonce. O endereço muda com a
 * cor, por isso o cache longo.
 */
import { folhaDaMarca } from '@/lib/dominio/catalogo/marca';

export function GET(requisicao: Request): Response {
  const cor = new URL(requisicao.url).searchParams.get('cor');
  return new Response(folhaDaMarca(cor), {
    headers: {
      'content-type': 'text/css; charset=utf-8',
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
}
