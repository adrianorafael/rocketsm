/**
 * TELA-018 Detalhe da requisição (Figma 44:4808; spec 0018, RF-E12): o
 * pedido, cada item com estado e para quem, e o resumo; desde a spec 0025,
 * as datas no fuso da pessoa (RF-O22) e "Cancelar pedido" para a
 * solicitante com a REQ aberta (TELA-038). INC abre a TELA-037 (spec 0025,
 * RF-O15), só para a solicitante; o RITM continua com o aviso que a spec
 * 0015 deixou (divergência 9), sem consultar nada.
 */
import { notFound } from 'next/navigation';
import { lerIncidenteParaTela, lerNotasFormatadas } from '@/lib/casos-de-uso/portal/solicitante';
import { lerPedidoParaTela } from '@/lib/casos-de-uso/portal/telas';
import { rota } from '@/lib/rotas';
import { AreaDoCancelamento, CancelarPedido, FaixaDoCancelamento } from '@/components/portal/cancelar-pedido';
import { DetalheDoIncidente } from '@/components/portal/detalhe-do-incidente';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';
import { Icone } from '@/components/ui/icone';
import { Migalhas } from '@/components/ui/migalhas';
import { sessaoDoPortal } from '../../../_sessao';

type Parametros = { params: Promise<{ portal: string; numero: string }> };

const NUMERO_DE_REGISTRO = /^[A-Z]{2,6}\d{4,10}$/;

export default async function DetalheDaSolicitacao({ params }: Parametros) {
  const { portal, numero } = await params;
  const { contexto, moldura } = await sessaoDoPortal(portal);
  const lista = rota('portal.solicitacoes', { portal: moldura.slug });
  const migalhaDe = (rotulo: string) => (
    <Migalhas itens={[{ rotulo: moldura.nomePortal, href: rota('portal', { portal: moldura.slug }) }, { rotulo: 'Minhas solicitações', href: lista }, { rotulo, mono: true }]} />
  );

  if (numero.startsWith('INC')) {
    const [inc, fuso] = await Promise.all([
      lerIncidenteParaTela(contexto, numero),
      contexto.dados.portal.lerFusoDaPessoa(contexto.usuarioId),
    ]);
    if (inc === null) notFound();
    const formatadas = await lerNotasFormatadas(contexto, inc.numero);
    return (
      <>
        {migalhaDe(inc.numero)}
        <DetalheDoIncidente inc={inc} fuso={fuso} slug={moldura.slug} agora={contexto.agora()} formatadas={formatadas} />
      </>
    );
  }

  if (!numero.startsWith('REQ')) {
    const numeroSeguro = NUMERO_DE_REGISTRO.test(numero) ? numero : 'Solicitação';
    return (
      <>
        {migalhaDe(numeroSeguro)}
        <EstadoVazio
          nivel={1}
          icone="ticket"
          titulo={numeroSeguro}
          texto="O acompanhamento deste registro chega na próxima versão do portal. Por enquanto, veja o estado em Minhas solicitações."
          acao={<BotaoLink tipo="secundario" href={lista}>Ver minhas solicitações</BotaoLink>}
        />
      </>
    );
  }

  const fuso = await contexto.dados.portal.lerFusoDaPessoa(contexto.usuarioId);
  const r = await lerPedidoParaTela(contexto, numero, moldura.nomePessoa, moldura.portalId, fuso);
  if (!r.ok) notFound();
  const p = r.valor;
  const motivos = p.souSolicitante && p.estado === 'aberta' ? await contexto.dados.portal.lerMotivos('requisicao') : [];
  return (
    <AreaDoCancelamento>
      {migalhaDe(p.numero)}
      <FaixaDoCancelamento />
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="t-titulo-1">{`Pedido ${p.numero}`}</h1>
        <EtiquetaEstado codigo={p.estado} />
      </div>
      <div className="flex flex-col lg:flex-row items-start gap-8">
        <section className="flex flex-col gap-4 flex-1 min-w-0 w-full" aria-labelledby="itens-do-pedido">
          <h2 id="itens-do-pedido" className="visualmente-oculto">Itens do pedido</h2>
          {p.itens.length === 0 ? (
            <p className="t-corpo-m text-texto-secundario">Os itens deste pedido ainda não aparecem aqui. Atualize a página em alguns minutos.</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {p.itens.map((i) => (
                <li key={i.numero} className="cartao flex flex-col gap-2 p-4">
                  {/* A 360 px, número, título e estado empilham: o título longo não passa por baixo da etiqueta. */}
                  <div className="flex flex-col items-start gap-2 lg:flex-row lg:items-center lg:gap-3">
                    <span className="t-mono-m">{i.numero}</span>
                    <h3 className="t-titulo-4 lg:flex-1 min-w-0">{i.titulo}</h3>
                    <EtiquetaEstado codigo={i.estado} />
                  </div>
                  {i.paraQuem ? (
                    <p className="flex items-center gap-2 t-corpo-m text-texto-secundario"><Icone nome="users" tamanho={16} />{`Para: ${i.paraQuem}`}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside className="cartao flex flex-col gap-4 p-4 w-full lg:w-(--layout-coluna-lateral) flex-none" aria-labelledby="resumo-do-pedido">
          <h2 id="resumo-do-pedido" className="t-titulo-4">Resumo do pedido</h2>
          <dl className="flex flex-col gap-3 t-corpo-m">
            <div className="flex flex-col gap-1"><dt className="text-texto-secundario">Pedido por</dt><dd>{p.pedidoPor}</dd></div>
            {p.enviadoEm ? <div className="flex flex-col gap-1"><dt className="text-texto-secundario">Enviado em</dt><dd>{p.enviadoEm}</dd></div> : null}
            <div className="flex flex-col gap-1"><dt className="text-texto-secundario">Itens</dt><dd>{p.resumoDosItens}</dd></div>
          </dl>
          <p className="t-corpo-m text-texto-secundario">O estado do pedido acompanha os itens. Ele só é concluído quando todos os itens terminam.</p>
          {motivos.length > 0 ? <CancelarPedido requisicaoId={p.id} numero={p.numero} motivos={motivos} /> : null}
        </aside>
      </div>
    </AreaDoCancelamento>
  );
}
