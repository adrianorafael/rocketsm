/**
 * TELA-014 Item do catálogo com formulário (Figma 39:4224; spec 0015,
 * RF-T07). O segmento é o id do item (divergência 1). Item que a pessoa não
 * vê dá 404; item que vê e não pode pedir mostra o aviso (RF-006).
 * "Solicitar agora", anexos e outras pessoas ficam fora (seção 3). Item que
 * pede sempre uma informação que o portal não coleta mostra o aviso no lugar
 * do formulário (spec 0018, RF-E09; PEND-167).
 */
import { notFound } from 'next/navigation';
import { MENSAGENS_DO_CARRINHO } from '@/lib/dominio/catalogo/carrinho';
import { AVISO_INFORMACAO_NAO_COLETADA, itemBloqueadoPeloPortal } from '@/lib/dominio/portal/formulario';
import { lerItem } from '@/lib/casos-de-uso/portal/telas';
import { rota } from '@/lib/rotas';
import { FormularioDoItem } from '@/components/portal/formulario-do-item';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { Migalhas } from '@/components/ui/migalhas';
import { sessaoDoPortal } from '../../_sessao';

export default async function ItemDoCatalogo({ params }: { params: Promise<{ portal: string; item: string }> }) {
  const { portal, item } = await params;
  const { contexto, moldura } = await sessaoDoPortal(portal);
  const r = await lerItem(contexto, moldura.portalId, item);
  if (!r.ok) notFound();
  const i = r.valor;
  const inicio = rota('portal', { portal: moldura.slug });
  const sobre = (
    <aside className="cartao flex flex-col gap-4 p-4 w-full lg:w-(--layout-coluna-lateral) flex-none" aria-labelledby="sobre">
      <h2 id="sobre" className="t-titulo-4">Sobre este serviço</h2>
      {i.prazoTexto ? (
        <p className="flex items-center gap-2 t-corpo-m text-texto-secundario"><Icone nome="clock" tamanho={16} />{`Prazo previsto: ${i.prazoTexto}.`}</p>
      ) : null}
      <p className="flex items-center gap-2 t-corpo-m text-texto-secundario"><Icone nome="users" tamanho={16} />Este pedido gera 1 item, para você.</p>
    </aside>
  );
  return (
    <>
      {/* Migalha como no quadro: portal, categoria, item; a 360 px, a volta é a categoria (achado 7). */}
      <Migalhas
        itens={[
          { rotulo: moldura.nomePortal, href: inicio },
          i.categoria
            ? { rotulo: i.categoria.nome, href: rota('portal.categoria', { portal: moldura.slug, categoria: String(i.categoria.id) }) }
            : { rotulo: 'Catálogo', href: `${inicio}#categorias` },
          { rotulo: i.nome },
        ]}
      />
      <div className="flex flex-col gap-2">
        <h1 className="t-titulo-1">{i.nome}</h1>
        {i.descricao ?? i.descricaoCurta ? <p className="t-corpo-g text-texto-secundario whitespace-pre-line">{i.descricao ?? i.descricaoCurta}</p> : null}
      </div>
      {i.podeSolicitar && i.versaoFormularioId !== null && !itemBloqueadoPeloPortal(i.definicao) ? (
        <FormularioDoItem
          portalId={moldura.portalId}
          itemId={i.id}
          usuarioId={contexto.usuarioId}
          nomePessoa={moldura.nomePessoa}
          definicao={i.definicao}
          carrinhoHref={rota('portal.carrinho', { portal: moldura.slug })}
          lateral={sobre}
        />
      ) : (
        <div className="flex flex-col lg:flex-row items-start gap-8">
          <div className="flex-1 min-w-0 w-full"><Faixa tom="alerta">{i.podeSolicitar && i.versaoFormularioId !== null ? AVISO_INFORMACAO_NAO_COLETADA : MENSAGENS_DO_CARRINHO.naoPodePedir}</Faixa></div>
          {sobre}
        </div>
      )}
    </>
  );
}
