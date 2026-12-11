// Repositório em memória com a semântica das funções de privado usadas pelos
// jobs (reserva, conclusão só em 'enviando', estados elegíveis, chave de
// execução). As regras do SQL em si estão provadas em qa/banco/sla.sql.
import type {
  EnvioReservado, EventoReservado, RepositorioFilas, ResultadoDeEnvio, TransacaoDeDespacho,
} from '@/lib/dados/filas';
import type { ModeloAtivo } from '@/lib/dominio/notificacoes/modelos';

export type LinhaFalsa = EnvioReservado & { estado: string; proxima: number; id_externo?: string; erro?: string };

export function criarFilasFalsas(relogio: { agora: number }) {
  const eventos: Array<EventoReservado & { despachado: boolean }> = [];
  const fila: LinhaFalsa[] = [];
  const avisos: Array<{ destinatario_id: string; titulo: string; texto: string }> = [];
  const execucoes: Array<{ id: number; chave?: string; resultado: string; itens?: number; detalhes?: Record<string, unknown>; erro?: string; presa?: boolean }> = [];
  const falhas: Partial<Record<'sla' | 'despacho' | 'envios' | 'concluir' | 'fechar' | 'entregas', Error>> = {};
  const entregas: Array<{ estado: string; presa?: boolean; erro?: string }> = [];
  const modelos: ModeloAtivo[] = [];
  const webhooksEnfileirados: number[] = [];
  /** Spec 0016: grupos do canal por id de evento (o banco decide; aqui, a fixture). */
  const canais = new Map<number, Array<{ grupo_id: number; eventos: string[] }>>();
  let proximoId = 1;

  const tx: TransacaoDeDespacho = {
    async reservarEventos(lote, tarefaId) {
      if (falhas.despacho) throw falhas.despacho;
      return eventos.filter((e) => !e.despachado && (tarefaId === undefined || e.evento.tarefa_id === tarefaId)).slice(0, lote);
    },
    async gravarDespacho(eventoId, linhas, novos) {
      const e = eventos.find((x) => x.evento.id === eventoId)!;
      if (e.despachado) return { novas: 0, agrupadas: 0, app: 0, ja_despachado: true };
      e.despachado = true;
      avisos.push(...novos);
      for (const l of linhas) {
        fila.push({
          id: proximoId++, id_evento: e.evento.id_evento, canal: l.canal, destino: l.destino, destinatario_id: l.destinatario_id,
          tarefa_id: e.evento.tarefa_id, assunto: l.assunto, corpo: l.corpo, tentativas: 0, estado: 'pendente',
          proxima: relogio.agora + (l.imediato ? 0 : 120_000),
        });
      }
      return { novas: linhas.length, agrupadas: 0, app: novos.length, ja_despachado: false };
    },
    async modelosAtivos() {
      return modelos.map((m) => ({ ...m }));
    },
    async enfileirarWebhooks(eventoId) {
      webhooksEnfileirados.push(eventoId);
      return 1;
    },
    async destinosDeCanal(eventoId) {
      return canais.get(eventoId) ?? [];
    },
  };

  const filas: RepositorioFilas = {
    async avaliarSlas() {
      if (falhas.sla) throw falhas.sla;
      return { recalculados: 1, alertas: 2, violacoes: 0, escalonamentos: 1, tique_atrasado: false };
    },
    despacharEmTransacao: (fn) => fn(tx),
    async reservarEnvios(lote, reservaSeg, tarefaId) {
      if (falhas.envios) throw falhas.envios;
      const elegiveis = fila
        .filter((l) => ['pendente', 'falhou', 'enviando'].includes(l.estado) && l.proxima <= relogio.agora
          && (tarefaId === undefined || l.tarefa_id === tarefaId))
        .slice(0, lote);
      for (const l of elegiveis) {
        l.estado = 'enviando';
        l.tentativas++;
        l.proxima = relogio.agora + reservaSeg * 1000;
      }
      return elegiveis.map((l) => ({ ...l }));
    },
    async concluirEnvio(id, resultado: ResultadoDeEnvio, extra = {}) {
      const l = fila.find((x) => x.id === id);
      if (!l || l.estado !== 'enviando') return false;
      l.estado = resultado === 'sem_provedor' ? 'pendente' : resultado;
      if (resultado === 'sem_provedor') l.tentativas = Math.max(l.tentativas - 1, 0);
      if (resultado === 'falhou' || resultado === 'sem_provedor') l.proxima = extra.proxima?.getTime() ?? relogio.agora + 60_000;
      if (extra.idExterno) l.id_externo = extra.idExterno;
      if (extra.erro && resultado !== 'enviado') l.erro = extra.erro;
      return true;
    },
    async iniciarExecucao(_nome, _gatilho, chave) {
      if (chave && execucoes.some((x) => x.chave === chave)) return null;
      const id = execucoes.length + 1;
      execucoes.push({ id, chave, resultado: 'em_execucao' });
      return id;
    },
    async fecharExecucoesPresas() {
      if (falhas.fechar) throw falhas.fechar;
      let n = 0;
      for (const x of execucoes) if (x.resultado === 'em_execucao' && x.presa) { x.resultado = 'erro'; x.erro = 'abandonada'; n++; }
      return n;
    },
    async fecharEntregasPresas() {
      if (falhas.entregas) throw falhas.entregas;
      let n = 0;
      for (const e of entregas) if (e.estado === 'processando' && e.presa) { e.estado = 'erro'; e.erro = 'abandonada'; n++; }
      return n;
    },
    async concluirExecucao(id, resultado, itens, detalhes, erro) {
      if (falhas.concluir) throw falhas.concluir;
      Object.assign(execucoes[id - 1]!, { resultado, itens, detalhes, erro });
    },
  };
  return { filas, eventos, fila, avisos, execucoes, falhas, entregas, modelos, webhooksEnfileirados, canais };
}

let seq = 0;
/** Um evento reservado de exemplo; `sobre` troca qualquer parte. */
export function eventoDeExemplo(sobre: {
  tarefa?: number; tipo?: string; prioridade?: string | null; sensivel?: boolean; destinatarios?: EventoReservado['destinatarios']; suprimidos?: number;
} = {}): EventoReservado & { despachado: boolean } {
  seq++;
  const tarefa = sobre.tarefa ?? 10;
  return {
    despachado: false,
    evento: {
      id: seq, id_evento: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`, tarefa_id: tarefa,
      tipo_evento: sobre.tipo ?? 'nota_publica', visibilidade: 'publica', resumo: 'Nota pública adicionada',
      dados: {}, ator_id: null, criado_em: '2027-01-26T12:00:00Z',
    },
    registro: {
      id: tarefa, numero: `INC-${String(tarefa).padStart(6, '0')}`, titulo: 'Título confidencial', tipo: 'incidente',
      prioridade: sobre.prioridade === undefined ? 'P3' : sobre.prioridade, sensivel: sobre.sensivel ?? false, estado: 'aberto',
    },
    destinatarios: sobre.destinatarios ?? [{ perfil_id: 'p1', nome: 'Pessoa', email: 'p1@exemplo.test', canais: ['app', 'email'] }], // scan-secrets:allow (fictício)
    suprimidos: sobre.suprimidos ?? 0,
  };
}
