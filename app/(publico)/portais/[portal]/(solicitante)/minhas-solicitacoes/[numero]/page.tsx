/**
 * Destino do "Abrir REQ..." e do "Acompanhar o pedido" até a TELA-018 chegar
 * (próxima spec de telas do portal). Spec 0015, divergência 9: a rota existe para os links não
 * quebrarem, com sessão exigida como as outras.
 */
import { rota } from '@/lib/rotas';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { sessaoDoPortal } from '../../../_sessao';

export default async function DetalheDaSolicitacao({ params }: { params: Promise<{ portal: string; numero: string }> }) {
  const { portal, numero } = await params;
  const { moldura } = await sessaoDoPortal(portal);
  const lista = rota('portal.solicitacoes', { portal: moldura.slug });
  const numeroSeguro = /^[A-Z]{2,6}\d{4,10}$/.test(numero) ? numero : 'Solicitação';
  return (
    <>
      <Migalhas itens={[{ rotulo: moldura.nomePortal, href: rota('portal', { portal: moldura.slug }) }, { rotulo: 'Minhas solicitações', href: lista }, { rotulo: numeroSeguro, mono: true }]} />
      <EstadoVazio
        nivel={1}
        icone="ticket"
        titulo={numeroSeguro}
        texto="O acompanhamento item por item chega na próxima versão do portal. Por enquanto, veja o estado do pedido em Minhas solicitações."
        acao={<BotaoLink tipo="secundario" href={lista}>Ver minhas solicitações</BotaoLink>}
      />
    </>
  );
}
