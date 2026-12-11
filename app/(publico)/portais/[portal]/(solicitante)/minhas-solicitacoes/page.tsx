/**
 * TELA-017 Minhas solicitações (Figma 44:3889; spec 0015, RF-T10). REQ e
 * INC da pessoa e RITM de que é beneficiária (RF-015), por aba e página
 * pela URL. Prazo e última atualização pública ficam para a próxima spec de telas do portal.
 */
import { lerSolicitacoes } from '@/lib/casos-de-uso/portal/telas';
import { filtroDe, paginaDe } from '@/lib/dominio/portal/apresentacao';
import { rota } from '@/lib/rotas';
import { AbasDeFiltro, CartaoSolicitacao, Paginacao } from '@/components/portal/solicitacoes';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { sessaoDoPortal } from '../../_sessao';

const VAZIO = {
  abertas: { titulo: 'Nenhuma solicitação aberta', texto: 'Quando você pedir um serviço ou relatar um problema, ele aparece aqui até ser concluído.' },
  concluidas: { titulo: 'Nenhuma solicitação concluída', texto: 'Os pedidos concluídos, cancelados ou recusados aparecem aqui.' },
  todas: { titulo: 'Nenhuma solicitação ainda', texto: 'Quando você pedir um serviço ou relatar um problema, ele aparece aqui.' },
} as const;

export default async function MinhasSolicitacoes({ params, searchParams }: {
  params: Promise<{ portal: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ portal }, busca] = await Promise.all([params, searchParams]);
  const { contexto, moldura } = await sessaoDoPortal(portal);
  const filtro = filtroDe(busca.filtro);
  const s = await lerSolicitacoes(contexto, filtro, paginaDe(busca.pagina));
  const base = rota('portal.solicitacoes', { portal: moldura.slug });
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="t-titulo-1">Minhas solicitações</h1>
        <p className="t-corpo-g text-texto-secundario">Pedidos de serviço e problemas relatados por você ou feitos para você.</p>
      </div>
      <AbasDeFiltro base={base} atual={filtro} contagem={s.contagem} />
      {s.cartoes.length === 0 ? (
        <EstadoVazio
          icone="inbox"
          titulo={VAZIO[filtro].titulo}
          texto={VAZIO[filtro].texto}
          acao={<BotaoLink tipo="secundario" href={`${rota('portal', { portal: moldura.slug })}#categorias`}>Pedir um serviço</BotaoLink>}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-4">
            {s.cartoes.map((c) => <CartaoSolicitacao key={c.numero} c={c} href={rota('portal.solicitacao', { portal: moldura.slug, numero: c.numero })} />)}
          </ul>
          <Paginacao base={base} filtro={filtro} pagina={s.pagina} paginas={s.paginas} primeiro={s.primeiro} ultimo={s.ultimo} total={s.total} />
        </>
      )}
    </>
  );
}
