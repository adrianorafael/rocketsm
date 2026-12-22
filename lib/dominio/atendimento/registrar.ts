/**
 * Registro de incidente no console (spec 0024, leva B1, TELA-112): canais, a
 * escolha da definição de SLA da prévia (a mesma regra de
 * `privado.definicao_sla_aplicavel`, provada pelas fixtures de
 * `tests/fixtures/sla-previa-casos.json`), o texto das metas e o padrão da
 * busca de pessoas. Domínio puro, sem Zod (os Client Components importam).
 */
import type { Prioridade } from '@/lib/dominio/registros/prioridade';

export const CANAIS_DO_REGISTRO = ['agente', 'telefone', 'email', 'chat', 'presencial'] as const;
export type CanalDoRegistro = (typeof CANAIS_DO_REGISTRO)[number];

/** Todos os valores do `check` de `tarefas.canal_abertura`. */
export const ROTULOS_DO_CANAL: Record<string, string> = {
  agente: 'Atendente',
  telefone: 'Telefone',
  email: 'E-mail',
  chat: 'Chat',
  presencial: 'Presencial',
  portal: 'Portal',
  api: 'API',
  webhook: 'Webhook',
  monitoramento: 'Monitoramento',
  sistema: 'Sistema',
};

/** O canal por extenso; código desconhecido sai como está e nulo vira "Não informado". */
export function rotuloDoCanal(canal: string | null): string {
  if (canal === null) return 'Não informado';
  return ROTULOS_DO_CANAL[canal] ?? canal;
}

export type DefinicaoDeSla = {
  id: number;
  nome: string;
  metrica: 'resposta' | 'resolucao';
  prioridade: Prioridade | null;
  duracaoMinutos: number;
};

/**
 * A definição que valeria para um incidente novo: entre as ativas do tipo
 * `incidente` sem item (a leitura já filtra), a da métrica com prioridade
 * nula ou igual; vence a que tem prioridade e, entre elas, o menor `id`.
 */
export function definicaoAplicavel<D extends Pick<DefinicaoDeSla, 'id' | 'metrica' | 'prioridade'>>(
  definicoes: readonly D[], metrica: 'resposta' | 'resolucao', prioridade: Prioridade,
): D | null {
  const cabem = definicoes.filter((d) => d.metrica === metrica && (d.prioridade === null || d.prioridade === prioridade));
  cabem.sort((a, b) => Number(a.prioridade === null) - Number(b.prioridade === null) || a.id - b.id);
  return cabem[0] ?? null;
}

/** A meta em horas e minutos do calendário: "15 min", "8 h", "1 h 30 min". */
export function textoDaMeta(minutos: number | null): string {
  if (minutos === null) return 'Sem meta definida';
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Mínimo de letras da busca de solicitante. */
export const MINIMO_DA_BUSCA_DE_PESSOA = 2;

/** `%termo%` com os curingas do `like` escritos como texto. */
export function padraoDeNome(termo: string): string {
  return `%${termo.trim().replace(/[\\%_]/g, '\\$&')}%`;
}
