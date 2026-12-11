/**
 * TELA-015 Carrinho e TELA-016 Confirmação de envio (Figma 39:5209 e
 * 39:6659; spec 0015, RF-T08 e RF-T09). A chave de idempotência é nova a
 * cada renderização do carrinho (divergência 10): dois cliques no mesmo
 * carrinho exibido mandam a mesma chave.
 */
import { randomUUID } from 'node:crypto';
import { lerCarrinhoParaTela } from '@/lib/casos-de-uso/portal/telas';
import { rota } from '@/lib/rotas';
import { Carrinho } from '@/components/portal/carrinho';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { sessaoDoPortal } from '../../_sessao';

export default async function PaginaDoCarrinho({ params }: { params: Promise<{ portal: string }> }) {
  const { portal } = await params;
  const { contexto, moldura } = await sessaoDoPortal(portal);
  const r = await lerCarrinhoParaTela(contexto, moldura.portalId);
  if (!r.ok) {
    return <EstadoVazio nivel={1} erro icone="circle-alert" titulo="Não foi possível abrir o carrinho" texto={r.erro.message} />;
  }
  const inicio = rota('portal', { portal: moldura.slug });
  return (
    <Carrinho
      carrinhoId={r.valor.carrinhoId}
      linhas={r.valor.linhas}
      chave={randomUUID()}
      nomePessoa={moldura.nomePessoa}
      catalogoHref={`${inicio}#categorias`}
      inicioHref={inicio}
      slug={moldura.slug}
    />
  );
}
