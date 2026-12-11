/**
 * Despacho do outbox (spec 0005 RF-S05, RF-S06, SD-119): transforma eventos
 * de atividade em avisos no app e linhas de `fila_envios`.
 *
 * O banco já filtrou os destinatários (regras, autor, inativos, permissão de
 * leitura como o destinatário, nota privada sem e-mail). Aqui só se monta o
 * texto (lib/dominio/notificacoes) e se decide, por canal, o que vira linha:
 * - `app` vira aviso em `notificacoes_app`;
 * - `email` vira linha com o e-mail do perfil (sem e-mail, conta `sem_destino`);
 * - `slack` e `teams` de pessoa contam `sem_destino` (o canal de grupo, abaixo).
 * P1 e aprovação saem na hora; o resto espera 2 min para o agrupamento (RN-599).
 *
 * Spec 0014: o texto de cada canal sai do modelo `<evento>_<canal>` ativo,
 * lido uma vez por lote (RF-X13); sem modelo, o texto fixo da spec 0005. A
 * nota privada ignora o modelo. Na mesma transação, o evento entra na fila
 * dos webhooks de saída (`privado.enfileirar_webhooks`, RF-X06), que decide
 * no banco quem assina e o que pode sair.
 *
 * Spec 0016 (RF-Y06): o banco decide os grupos cujo canal do Teams recebe o
 * evento (`privado.destinos_de_canal`); cada um vira uma linha `teams` com
 * destino `grupo:<id>`, sem destinatário, com o texto do modelo
 * `<evento>_teams` (registro sensível sem título, RN-031). SLA violado e
 * incidente grave saem na hora. O `teams` de pessoa continua `sem_destino`.
 */
import { canalImediato, destinoDoGrupo, type DestinoDeCanal } from '@/lib/dominio/notificacoes/canal-teams';
import { codigoDoModelo, mensagemDoEvento, type ModeloAtivo } from '@/lib/dominio/notificacoes/modelos';
import type { AvisoDeApp, EventoReservado, LinhaDeDespacho, RepositorioFilas } from '@/lib/dados/filas';

export type ContagemDeDespacho = {
  eventos: number; novas: number; agrupadas: number; app: number; suprimidos: number; sem_destino: number; ja_despachados: number;
  /** Entregas novas de webhook de saída (spec 0014). */
  webhooks: number;
};

export type DependenciasDespacho = {
  filas: RepositorioFilas;
  /** Endereço absoluto do registro para o corpo do e-mail, se a instalação souber. */
  linkDoRegistro?: (tarefaId: number) => string | undefined;
};

/** Os modelos ativos por código (`<evento>_<canal>`). */
export type ModelosPorCodigo = ReadonlyMap<string, ModeloAtivo>;

/** Linhas e avisos de um evento, sem tocar no banco (exportada para os testes). */
export function planejarDespacho(
  r: EventoReservado, link?: string, modelos: ModelosPorCodigo = new Map(), canais: readonly DestinoDeCanal[] = [],
): { linhas: LinhaDeDespacho[]; avisos: AvisoDeApp[]; semDestino: number } {
  const texto = (canal: string) => mensagemDoEvento(modelos.get(codigoDoModelo(r.evento.tipo_evento, canal)), r.evento, r.registro, link);
  const app = texto('app');
  const email = texto('email');
  const imediato = r.registro.prioridade === 'P1' || r.evento.tipo_evento.startsWith('aprovacao_');
  const linhas: LinhaDeDespacho[] = [];
  const avisos: AvisoDeApp[] = [];
  let semDestino = 0;
  for (const d of r.destinatarios) {
    for (const canal of new Set(d.canais)) {
      if (canal === 'app') {
        avisos.push({ destinatario_id: d.perfil_id, titulo: app.assunto.slice(0, 200), texto: app.corpo.slice(0, 1000) });
      } else if (canal === 'email' && d.email) {
        linhas.push({ canal: 'email', destino: d.email, destinatario_id: d.perfil_id, assunto: email.assunto, corpo: email.corpo, imediato });
      } else {
        semDestino++;
      }
    }
  }
  if (canais.length > 0) {
    const teams = texto('teams');
    for (const g of canais) {
      linhas.push({
        canal: 'teams', destino: destinoDoGrupo(g.grupo_id), destinatario_id: null,
        assunto: teams.assunto, corpo: teams.corpo, imediato: imediato || canalImediato(g.eventos),
      });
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
    const c: ContagemDeDespacho = { eventos: 0, novas: 0, agrupadas: 0, app: 0, suprimidos: 0, sem_destino: 0, ja_despachados: 0, webhooks: 0 };
    const reservados = await tx.reservarEventos(opcoes.lote ?? 100, opcoes.tarefaId);
    if (reservados.length === 0) return c;
    const modelos = new Map((await tx.modelosAtivos()).map((m) => [m.codigo, m]));
    for (const r of reservados) {
      const canais = await tx.destinosDeCanal(r.evento.id);
      const plano = planejarDespacho(r, dep.linkDoRegistro?.(r.evento.tarefa_id), modelos, canais);
      const g = await tx.gravarDespacho(r.evento.id, plano.linhas, plano.avisos);
      // Idempotente (unique id_evento, webhook_id): reexecutar não duplica.
      c.webhooks += await tx.enfileirarWebhooks(r.evento.id);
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
