/**
 * Despacho do outbox (spec 0005 RF-S05, RF-S06, SD-119): transforma eventos
 * de atividade em avisos no app e linhas de `fila_envios`.
 *
 * O banco já filtrou os destinatários (regras, autor, inativos, permissão de
 * leitura como o destinatário, nota privada sem e-mail). Aqui só se monta o
 * texto (lib/dominio/notificacoes) e se decide, por canal, o que vira linha:
 * - `app` vira aviso em `notificacoes_app`;
 * - `email` vira linha com o e-mail do perfil (sem e-mail, conta `sem_destino`);
 * - `slack` e `teams` contam `sem_destino` até a spec das integrações de chat.
 * P1 e aprovação saem na hora; o resto espera 2 min para o agrupamento (RN-599).
 */
import { montarMensagem } from '@/lib/dominio/notificacoes/mensagem';
import type { AvisoDeApp, EventoReservado, LinhaDeDespacho, RepositorioFilas } from '@/lib/dados/filas';

export type ContagemDeDespacho = {
  eventos: number; novas: number; agrupadas: number; app: number; suprimidos: number; sem_destino: number; ja_despachados: number;
};

export type DependenciasDespacho = {
  filas: RepositorioFilas;
  /** Endereço absoluto do registro para o corpo do e-mail, se a instalação souber. */
  linkDoRegistro?: (tarefaId: number) => string | undefined;
};

/** Linhas e avisos de um evento, sem tocar no banco (exportada para os testes). */
export function planejarDespacho(
  r: EventoReservado, link?: string,
): { linhas: LinhaDeDespacho[]; avisos: AvisoDeApp[]; semDestino: number } {
  const m = montarMensagem(r.evento, r.registro, link);
  const imediato = r.registro.prioridade === 'P1' || r.evento.tipo_evento.startsWith('aprovacao_');
  const linhas: LinhaDeDespacho[] = [];
  const avisos: AvisoDeApp[] = [];
  let semDestino = 0;
  for (const d of r.destinatarios) {
    for (const canal of new Set(d.canais)) {
      if (canal === 'app') {
        avisos.push({ destinatario_id: d.perfil_id, titulo: m.assunto.slice(0, 200), texto: m.corpo.slice(0, 1000) });
      } else if (canal === 'email' && d.email) {
        linhas.push({ canal: 'email', destino: d.email, destinatario_id: d.perfil_id, assunto: m.assunto, corpo: m.corpo, imediato });
      } else {
        semDestino++;
      }
    }
  }
  return { linhas, avisos, semDestino };
}

/**
 * Despacha um lote de eventos numa transação.
 *
 * @param opcoes.tarefaId - Só os eventos deste registro (caminho do `after()`).
 * @returns As contagens do lote (nenhum dado pessoal).
 */
export async function despacharEventos(
  dep: DependenciasDespacho, opcoes: { lote?: number; tarefaId?: number } = {},
): Promise<ContagemDeDespacho> {
  return dep.filas.despacharEmTransacao(async (tx) => {
    const c: ContagemDeDespacho = { eventos: 0, novas: 0, agrupadas: 0, app: 0, suprimidos: 0, sem_destino: 0, ja_despachados: 0 };
    for (const r of await tx.reservarEventos(opcoes.lote ?? 100, opcoes.tarefaId)) {
      const plano = planejarDespacho(r, dep.linkDoRegistro?.(r.evento.tarefa_id));
      const g = await tx.gravarDespacho(r.evento.id, plano.linhas, plano.avisos);
      c.eventos++;
      c.suprimidos += r.suprimidos;
      c.sem_destino += plano.semDestino;
      if (g.ja_despachado) c.ja_despachados++;
      c.novas += g.novas;
      c.agrupadas += g.agrupadas;
      c.app += g.app;
    }
    return c;
  });
}
