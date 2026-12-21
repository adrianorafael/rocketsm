/**
 * TELA-017 Minhas solicitações (Figma 44:3889; spec 0015, RF-T10). REQ e
 * INC da pessoa e RITM de que é beneficiária (RF-015), por aba e página
 * pela URL. Prazo e última atualização pública ficam para a próxima spec de telas do portal.
 * Fica no grupo `(lista)` para o loading.tsx e o error.tsx daqui (quadros
 * 44:4190 e 44:4465) valerem só para a lista, não para o pedido (`[numero]`).
 */
import { lerSolicitacoes } from '@/lib/casos-de-uso/portal/telas';
import { filtroDe, paginaDe } from '@/lib/dominio/portal/apresentacao';
import { rota } from '@/lib/rotas';
import { AbasDeFiltro, CartaoSolicitacao, Paginacao, TituloDeSolicitacoes } from '@/components/portal/solicitacoes';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { sessaoDoPortal } from '../../../_sessao';

/** Vazio por aba: Abertas é o quadro 44:4326; Concluídas e Todas seguem o padrão dele (revisão das telas, seção 4). */
const VAZIO = {
  abertas: { titulo: 'Você não tem solicitações abertas', texto: 'Quando você pedir um serviço ou relatar um problema, o andamento aparece aqui.' },
  concluidas: { titulo: 'Você não tem solicitações concluídas', texto: 'Os pedidos concluídos, cancelados ou recusados aparecem aqui.' },
  todas: { titulo: 'Você ainda não tem solicitações', texto: 'Quando você pedir um serviço ou relatar um problema, o andamento aparece aqui.' },
} as const;

export default async function MinhasSolicitacoes({ params, searchParams }: {
  params: Promise<{ portal: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ portal }, busca] = await Promise.all([params, searchParams]);
  const { contexto, moldura } = await sessaoDoPortal(portal);
  const filtro = filtroDe(busca.filtro);
  const s = await lerSolicitacoes(contexto, filtro, paginaDe(busca.pagina), moldura.portalId);
  // Selo "Demonstração" (spec 0025, RF-O03), pela coluna `lote_demo_id`, já legível.
  const demonstracao = await contexto.dados.portal.lerNumerosDeDemonstracao(s.cartoes.map((c) => c.numero));
  const base = rota('portal.solicitacoes', { portal: moldura.slug });
  return (
    <>
      <TituloDeSolicitacoes />
      <AbasDeFiltro base={base} atual={filtro} contagem={s.contagem} />
      {s.cartoes.length === 0 ? (
        <EstadoVazio
          icone="inbox"
          titulo={VAZIO[filtro].titulo}
          texto={VAZIO[filtro].texto}
          acao={<BotaoLink tipo="secundario" href={`${rota('portal', { portal: moldura.slug })}#categorias`}>Ver o catálogo</BotaoLink>}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-4">
            {s.cartoes.map((c) => <CartaoSolicitacao key={c.numero} c={c} demonstracao={demonstracao.has(c.numero)} href={rota('portal.solicitacao', { portal: moldura.slug, numero: c.numero })} />)}
          </ul>
          <Paginacao base={base} filtro={filtro} pagina={s.pagina} paginas={s.paginas} primeiro={s.primeiro} ultimo={s.ultimo} total={s.total} />
        </>
      )}
    </>
  );
}
