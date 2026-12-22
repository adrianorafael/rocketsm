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

/** O diálogo que o destino abre antes de gravar; `nenhum` grava direto por `mudarEstado`. */
export type DialogoDoDestino = 'espera' | 'resolucao' | 'cancelar' | 'reabrir' | 'duplicado' | 'concluir' | 'nao_concluir' | 'nenhum';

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
  if (para === 'concluida') return 'concluir';
  if (para === 'nao_concluida') return 'nao_concluir';
  if (para === 'cancelado' || para === 'cancelada') return 'cancelar';
  if (de === 'resolvido' && para === 'em_atendimento') return 'reabrir';
  return 'nenhum';
}

/**
 * Os destinos do "Mover para" para quem atende, na ordem do grafo.
 * `fechado` de incidente aberto (só como duplicado, RN-024) abre o diálogo
 * que pede o original (spec 0024, RF-IN04).
 */
export function destinosDoMover(c: ContextoDeAcao, agora: Date): DestinoDoMover[] {
  const quem = quemDe(c, true);
  const sinais = sinaisDoRegistro(c);
  return destinosPossiveis(c.tipo, c.variante, c.estado).map((para): DestinoDoMover => {
    const rotulo = estadoDe(para).rotulo;
    const dialogo = dialogoDe(c.estado, para);
    if (para === 'fechado' && c.tipo === 'incidente' && c.estado !== 'resolvido' && c.podeAtender) {
      return { para, rotulo, habilitado: true, motivo: null, dialogo: 'duplicado' };
    }
    const decisao = decidirTransicao({
      ...sinais,
      para,
      quem,
      agora,
      // O diálogo pede estes dados antes de gravar.
      ...(dialogo === 'espera' && { motivoEspera: 'outro' }),
      ...(dialogo === 'reabrir' && { nota: 'motivo da reabertura' }),
      ...((dialogo === 'concluir' || dialogo === 'nao_concluir') && { nota: 'o que foi feito' }),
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
