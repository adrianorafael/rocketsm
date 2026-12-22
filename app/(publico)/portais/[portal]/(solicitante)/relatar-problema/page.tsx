/**
 * TELA-019 Relatar um problema (spec 0025, RF-O07 a RF-O11). Lê os serviços
 * ativos para a seleção e, com `?de=<INC>`, o título do "Relatar de novo"
 * (só do INC fechado da própria pessoa; o resto abre o formulário vazio, sem
 * mensagem). O envio e as sugestões são do Client Component.
 */
import { lerRelatarDeNovo } from '@/lib/casos-de-uso/portal/solicitante';
import { numeroDeRelatarDeNovo } from '@/lib/dominio/portal/entradas';
import { RelatarProblema } from '@/components/portal/relatar-problema';
import { sessaoDoPortal } from '../../_sessao';

export default async function PaginaDoRelato({ params, searchParams }: {
  params: Promise<{ portal: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { portal } = await params;
  const sp = await searchParams;
  const { contexto, moldura } = await sessaoDoPortal(portal);
  const [servicos, deNovo, fuso] = await Promise.all([
    contexto.dados.portal.lerServicosAtivos(),
    lerRelatarDeNovo(contexto, numeroDeRelatarDeNovo(sp.de)),
    contexto.dados.portal.lerFusoDaPessoa(contexto.usuarioId),
  ]);
  return (
    <RelatarProblema
      slug={moldura.slug}
      portalId={moldura.portalId}
      usuarioId={contexto.usuarioId}
      servicos={servicos}
      deNovo={deNovo}
      fuso={fuso}
    />
  );
}
