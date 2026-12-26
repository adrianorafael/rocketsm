/**
 * `/`: entrada do FeedSM. Versão reduzida da SD-027 (spec 0015, desvio 16):
 * com sessão, vai para o portal padrão que a pessoa alcança, ou o primeiro
 * por nome; sem portal, mostra o vazio. Sem sessão, `exigirSessao` manda
 * para `entrar` (P-181). A página inicial escolhida pela pessoa (RF-424), o
 * feed e o portal público para o visitante chegam com as telas deles. É o
 * destino de "Ir para o início" no 404 e no erro da raiz (PEND-164). O apoio
 * do vazio não supõe a área do portal (PEND-169, spec 0018).
 *
 * A página inicial escolhida nas preferências (spec 0030, RF-CP09): "Portal"
 * leva ao portal escolhido, se a pessoa ainda o alcança. Sem escolha (ou se a
 * leitura falhar), o padrão do papel: quem atende (agente, coordenador,
 * gestor de mudanças) vai para o console (spec 0023, RF-Q03; P-351).
 */
import { redirect } from 'next/navigation';
import type { ContextoCatalogo } from '@/lib/casos-de-uso/catalogo/contexto';
import { lerPortalDeEntrada } from '@/lib/casos-de-uso/portal/telas';
import { temPapelDeAtendimento } from '@/lib/dominio/atendimento/papeis';
import { paginaInicial } from '@/lib/dominio/conta/preferencias';
import { log } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { exigirSessao } from '@/lib/sessao';
import { EstadoVazio } from '@/components/ui/estado-vazio';

/** O portal que a pessoa escolheu como página inicial e ainda alcança, ou `null`. */
async function portalEscolhido(sessao: Awaited<ReturnType<typeof exigirSessao>>): Promise<string | null> {
  try {
    const p = await sessao.dados.conta.lerPerfil();
    return paginaInicial(p.preferencias.pagina_inicial, p.preferencias.portal_inicial_id, p.portais).portal?.slug ?? null;
  } catch (erro) {
    log.aviso('conta.pagina_inicial_indisponivel', { id_correlacao: sessao.idCorrelacao, codigo_erro: erro instanceof Error ? erro.name : 'desconhecido' });
    return null;
  }
}

export default async function Entrada() {
  const sessao = await exigirSessao();
  const escolhido = await portalEscolhido(sessao);
  if (escolhido) redirect(rota('portal', { portal: escolhido }));
  if (temPapelDeAtendimento(sessao.autorizacao.papeis)) redirect(rota('atendimento'));
  const contexto: ContextoCatalogo = { dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId };
  const slug = await lerPortalDeEntrada(contexto);
  if (slug) redirect(rota('portal', { portal: slug }));
  return (
    <main id="conteudo" className="conteudo-portal">
      <EstadoVazio nivel={1} icone="folder-open" titulo="Nenhum portal disponível para você" texto="Quando um portal for liberado para você, ele abre aqui." />
    </main>
  );
}
