/**
 * `/`: entrada do FeedSM. Versão reduzida da SD-027 (spec 0015, desvio 16):
 * com sessão, vai para o portal padrão que a pessoa alcança, ou o primeiro
 * por nome; sem portal, mostra o vazio. Sem sessão, `exigirSessao` manda
 * para `entrar` (P-181). A página inicial escolhida pela pessoa (RF-424), o
 * feed e o portal público para o visitante chegam com as telas deles. É o
 * destino de "Ir para o início" no 404 e no erro da raiz (PEND-164). O apoio
 * do vazio não supõe a área do portal (PEND-169, spec 0018).
 *
 * Quem tem papel de atendimento (agente, coordenador, gestor de mudanças)
 * vai para o console (spec 0023, RF-Q03; divergência 3, P-351), até a página
 * inicial escolhida existir.
 */
import { redirect } from 'next/navigation';
import type { ContextoCatalogo } from '@/lib/casos-de-uso/catalogo/contexto';
import { lerPortalDeEntrada } from '@/lib/casos-de-uso/portal/telas';
import { temPapelDeAtendimento } from '@/lib/dominio/atendimento/papeis';
import { rota } from '@/lib/rotas';
import { exigirSessao } from '@/lib/sessao';
import { EstadoVazio } from '@/components/ui/estado-vazio';

export default async function Entrada() {
  const sessao = await exigirSessao();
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
