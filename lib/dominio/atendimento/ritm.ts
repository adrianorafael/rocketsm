/**
 * Regras da TELA-105 (spec 0028, entrega B): as ações de estado do RITM que o
 * servidor permite (RF-RA16). Aparece só o que o banco e a spec 0004 aceitam;
 * o que o diálogo pede (motivo da espera, motivo do "Não concluído") é
 * suposto preenchido. Domínio puro, sem Zod (a tela importa).
 */
import { quemDe, sinaisDoRegistro, type ContextoDeAcao } from '@/lib/dominio/registros/contexto';
import { decidirTransicao } from '@/lib/dominio/registros/maquina';

export type AcoesDeEstadoDoRitm = {
  concluir: boolean;
  naoConcluir: boolean;
  esperar: boolean;
  retomar: boolean;
};

/** As ações de estado que a spec 0004 aceita para o atendente agora; nenhuma sem permissão. */
export function acoesDoRitm(c: ContextoDeAcao, agora: Date): AcoesDeEstadoDoRitm {
  const quem = quemDe(c, true);
  const sinais = sinaisDoRegistro(c);
  const pode = (para: string, extra: Partial<Parameters<typeof decidirTransicao>[0]> = {}) =>
    decidirTransicao({ ...sinais, para, quem, agora, ...extra }).ok;
  return {
    concluir: pode('concluido'),
    naoConcluir: pode('nao_concluido', { nota: 'motivo do não concluído' }),
    esperar: pode('em_espera', { motivoEspera: 'outro' }),
    retomar: c.estado === 'em_espera' && pode('em_atendimento'),
  };
}

/** "Concluída", "Aguardando SCTASK0000001": o que a linha da tarefa diz além do estado (RF-066). */
export function aguardando(numero: string | null): string | null {
  return numero === null ? null : `Aguardando ${numero}`;
}

/** O rótulo do botão de perigo do diálogo (RF-RA23). */
export function rotuloDoCancelamento(itens: number): string {
  return itens === 1 ? 'Cancelar 1 item' : `Cancelar ${itens} itens`;
}
