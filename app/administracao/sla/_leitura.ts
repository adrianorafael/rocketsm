/**
 * A leitura do SLA das TELA-218 a 220 (spec 0033), comum às cinco páginas:
 * a falha do banco vira `null` com o log, e a página desenha o estado de
 * erro. Só depois da guarda (`sessaoDaAdministracao`).
 */
import 'server-only';
import { lerSla } from '@/lib/casos-de-uso/administracao/configuracao';
import type { CalendarioSlaLido, DefinicaoSlaLida, SlaLido } from '@/lib/dados/configuracao';
import type { CalendarioDaTela, DefinicaoDaTela } from '@/components/administracao/sla/formulario-de-definicao';
import { FalhaDeDependencia, type Resultado } from '@/lib/dominio/erros';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import type { SessaoDaAdministracao } from '../_sessao';

/** Lê pelo caso de uso; a falha do banco vira `null` com o log, e a página desenha o estado de erro. */
export async function lerComFalha<T>(
  { sessao }: SessaoDaAdministracao, evento: string, ler: () => Promise<Resultado<T>>,
): Promise<T | null> {
  try {
    const r = await ler();
    return r.ok ? r.valor : null;
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro(evento, { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return null;
  }
}

export function lerSlaDaTela(s: SessaoDaAdministracao): Promise<SlaLido | null> {
  return lerComFalha(s, 'administracao.sla_falhou', () => lerSla(s.contexto));
}

/** A lista IANA do runtime (a verificar na Vercel); indisponível, só o valor atual. */
export function fusosDoRuntime(): string[] {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return [];
  }
}

/** Número de rota: só dígitos, sem zero à esquerda, até 18 algarismos. */
export function idDaRota(texto: string): number | null {
  return /^[1-9]\d{0,17}$/.test(texto) && Number.isSafeInteger(Number(texto)) ? Number(texto) : null;
}

/** O calendário lido como a porta do relógio e as telas o usam. */
export function calendarioDaTela(c: CalendarioSlaLido): CalendarioDaTela {
  return {
    id: c.id, nome: c.nome, ativo: c.ativo, fuso: c.fuso, vinteQuatroSete: c.vinte_quatro_sete,
    horarios: c.horarios.map((h) => ({ diaSemana: h.dia_semana, inicio: h.inicio, fim: h.fim })),
    feriados: c.feriados.map((f) => f.data),
  };
}

/** A definição lida como o formulário a usa. */
export function definicaoDaTela(d: DefinicaoSlaLida): DefinicaoDaTela {
  return {
    id: d.id, atualizadoEm: d.atualizado_em, nome: d.nome, tipo: d.tipo_registro, metrica: d.metrica, prioridade: d.prioridade,
    minutos: d.duracao_minutos, calendarioId: d.calendario_id, pausaEmEspera: d.estados_pausa.includes('em_espera'),
    alertas: d.alerta_percentuais, reatribuir: d.reatribuir_coordenador, ativo: d.ativo, temRelogios: d.tem_relogios, relogiosEmCurso: d.relogios_em_curso,
    padraoItil: d.padrao_itil,
  };
}
