/**
 * Destinos do menu "Mover para" do console (spec 0023, RF-Q19 e G0023-14 d):
 * só os destinos que existem a partir do estado (`destinosPossiveis`),
 * decididos por `decidirTransicao` com os sinais do registro e, para os que
 * abrem diálogo, com os dados que o diálogo pede supostos preenchidos. O que
 * o diálogo confere sozinho (tarefa aberta na resolução, RN-160) não
 * desabilita o destino: o diálogo diz o motivo antes de gravar. Domínio puro,
 * sem Zod (a tela importa).
 */
import { quemDe, sinaisDoRegistro, type ContextoDeAcao } from '@/lib/dominio/registros/contexto';
import { decidirTransicao, destinosPossiveis } from '@/lib/dominio/registros/maquina';
import { estadoDe } from '@/lib/dominio/portal/apresentacao';
import { MENSAGENS_DO_ATENDIMENTO } from './mensagens';

/** O diálogo que o destino abre antes de gravar; `nenhum` grava direto por `mudarEstado`. */
export type DialogoDoDestino = 'espera' | 'resolucao' | 'cancelar' | 'reabrir' | 'nenhum';

export type DestinoDoMover = {
  para: string;
  rotulo: string;
  habilitado: boolean;
  /** Por que está desabilitado; null quando habilitado. */
  motivo: string | null;
  dialogo: DialogoDoDestino;
};

function dialogoDe(de: string, para: string): DialogoDoDestino {
  if (para === 'em_espera') return 'espera';
  if (para === 'resolvido') return 'resolucao';
  if (para === 'cancelado' || para === 'cancelada') return 'cancelar';
  if (de === 'resolvido' && para === 'em_atendimento') return 'reabrir';
  return 'nenhum';
}

/**
 * Os destinos do "Mover para" para quem atende, na ordem do grafo.
 * `fechado` (só como duplicado, RN-024) aparece desabilitado com o texto da
 * próxima versão.
 */
export function destinosDoMover(c: ContextoDeAcao, agora: Date): DestinoDoMover[] {
  const quem = quemDe(c, true);
  const sinais = sinaisDoRegistro(c);
  return destinosPossiveis(c.tipo, c.variante, c.estado).map((para): DestinoDoMover => {
    const rotulo = estadoDe(para).rotulo;
    const dialogo = dialogoDe(c.estado, para);
    if (para === 'fechado' && c.tipo === 'incidente' && c.estado !== 'resolvido') {
      return { para, rotulo, habilitado: false, motivo: MENSAGENS_DO_ATENDIMENTO.fechadoComoDuplicado, dialogo: 'nenhum' };
    }
    const decisao = decidirTransicao({
      ...sinais,
      para,
      quem,
      agora,
      // O diálogo pede estes dados antes de gravar.
      ...(dialogo === 'espera' && { motivoEspera: 'outro' }),
      ...(dialogo === 'reabrir' && { nota: 'motivo da reabertura' }),
      ...(dialogo === 'cancelar' && { motivoCancelamentoId: 1 }),
      ...(dialogo === 'resolucao' && {
        codigoResolucao: 'resolvido_definitivo',
        solucao: 'solução preenchida no diálogo',
        categoriaPreenchida: true,
        filhasAbertas: 0,
      }),
    });
    return decisao.ok
      ? { para, rotulo, habilitado: true, motivo: null, dialogo }
      : { para, rotulo, habilitado: false, motivo: decisao.erro.message, dialogo };
  });
}
