/**
 * GET /api/saude: verificação de saúde para o monitor externo (RNF-015,
 * RNF-087, SD-087, REV-027). Spec 0001, RF-F09.
 *
 * Anônima. Responde 200 com {"estado":"ok"} ou 503 com {"estado":"falha"}, sem
 * versão, tabela, variável nem contagem, com Cache-Control: no-store. Fila e
 * SLA nunca saem daqui. O limite de taxa por IP (CTRL-009) fica pendente na
 * spec 0001, seção 2, até existir lib/dados/limite.ts.
 */
import { criarAcessoDados } from '@/lib/dados';
import { verificarSaude } from '@/lib/casos-de-uso/saude/verificar-saude';
import { statusHttpDaSaude } from '@/lib/dominio/saude';
import { respostaJson } from '@/lib/http/respostas';
import { CABECALHO_CORRELACAO, idCorrelacaoDe, log, pilhaSemMensagem } from '@/lib/observabilidade';
import { criarClienteServidor } from '@/lib/supabase/servidor';

const ROTA = '/api/saude';

export async function GET(request: Request): Promise<Response> {
  const inicio = performance.now();
  const idCorrelacao = idCorrelacaoDe(request.headers.get(CABECALHO_CORRELACAO));
  const cliente = await criarClienteServidor();
  const resultado = await verificarSaude({ dados: criarAcessoDados(cliente) });
  const status = statusHttpDaSaude(resultado.estado);
  const campos = {
    id_correlacao: idCorrelacao,
    rota: ROTA,
    metodo: 'GET',
    status,
    duracao_ms: Math.round(performance.now() - inicio),
    ator_tipo: 'anonimo' as const,
  };
  if (resultado.estado === 'ok') {
    log.debug('saude.verificada', campos);
  } else {
    // Só os quadros da pilha: a mensagem pode ecoar dado do banco (SD-082).
    log.erro('saude.falhou', { ...campos, codigo_erro: resultado.motivo, pilha: pilhaSemMensagem(resultado.erro) });
  }
  return respostaJson({ estado: resultado.estado }, status, idCorrelacao);
}
