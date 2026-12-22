/**
 * O que quem vê o incidente sem o atendimento interno recebe (spec 0023,
 * G0023-06; R0231-02 da revisão da 0.24.0). Só quem é solicitante ganha o
 * convite e o link para o portal de entrada: quem chega aqui tem papel de
 * atendimento, e o início (`/`) voltaria ao console.
 */
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { rota } from '@/lib/rotas';

export function SemLeituraInterna({ ehSolicitante, portal }: { ehSolicitante: boolean; portal: string | null }) {
  return (
    <EstadoVazio
      icone="lock"
      titulo={ehSolicitante ? 'Você vê este incidente como solicitante.' : A.semLeituraInterna}
      texto={`O atendimento interno é do grupo responsável.${ehSolicitante && portal ? ' Acompanhe o seu pedido pelo portal.' : ''}`}
      acao={ehSolicitante && portal ? <BotaoLink href={rota('portal', { portal })}>Ver no portal</BotaoLink> : undefined}
    />
  );
}
