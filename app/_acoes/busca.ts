'use server';
/**
 * A busca do painel (spec 0029, RF-CO15 a RF-CO22). Adaptador fino (ADR
 * 0025): a guarda dos cinco papéis vem antes de qualquer leitura da entrada,
 * depois o Zod e o caso de uso; a mensagem é sempre do domínio (CTRL-045). O
 * termo não vai ao log. CSRF: a conferência de Origin do Next (CTRL-023).
 */
import { z } from 'zod';
import { buscarNoPainel } from '@/lib/casos-de-uso/busca/busca';
import { PAPEIS_DA_BASE } from '@/lib/dominio/conhecimento/telas';
import { MENSAGENS_DA_BUSCA, type ResultadoDaBusca, TERMO_MAXIMO } from '@/lib/dominio/busca/busca';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { exigirPapel } from '@/lib/sessao';

export type RespostaDoPainel =
  | { tipo: 'resultado'; resultado: ResultadoDaBusca }
  | { tipo: 'aviso'; mensagem: string };

const Termo = z.string().max(TERMO_MAXIMO * 2);

export async function buscarNoPainelAcao(termo: string): Promise<RespostaDoPainel> {
  const sessao = await exigirPapel(PAPEIS_DA_BASE);
  const entrada = Termo.safeParse(termo);
  if (!entrada.success) return { tipo: 'aviso', mensagem: MENSAGENS_DA_BUSCA.falha };
  try {
    const r = await buscarNoPainel({ dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date() }, entrada.data);
    if (!r.ok) return { tipo: 'aviso', mensagem: r.erro.message };
    if (r.valor.limitado) return { tipo: 'aviso', mensagem: MENSAGENS_DA_BUSCA.limitado };
    const { registros, artigos, pessoas } = r.valor;
    return { tipo: 'resultado', resultado: { registros, artigos, pessoas } };
  } catch (e) {
    // Sem o termo: só o código e os quadros da pilha.
    log.erro('busca.falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(e) });
    return { tipo: 'aviso', mensagem: MENSAGENS_DA_BUSCA.falha };
  }
}
