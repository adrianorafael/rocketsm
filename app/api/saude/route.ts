/**
 * GET /api/saude: verificação de saúde para o monitor externo (RNF-015,
 * RNF-087, SD-087, REV-027). Spec 0001, RF-F09.
 *
 * Anônima. Responde 200 com {"estado":"ok"} ou 503 com {"estado":"falha"}, sem
 * versão, tabela, variável nem contagem, com Cache-Control: no-store. Fila e
 * SLA nunca saem daqui.
 *
 * Limite de taxa por IP (CTRL-009, SD-087, PEND-021; spec 0003, RF-A13): 300
 * em 5 minutos, a regra do portal anônimo, com chave própria `saude_ip:<ip>`.
 * Acima disso, 429 com Retry-After. Se o contador não responder, a rota segue
 * (falha aberta): o monitor precisa ver o estado do banco, e o próprio banco
 * fora do ar já vira 503 abaixo. A chave é `chaveDoIp` (IPv6 pelo /64); sem
 * IP conhecido, o limite não se aplica e o fato vai ao log
 * (`saude.ip_desconhecido`), sem o balde comum `desconhecido`, que deixava
 * qualquer um tirar o monitor do ar (spec 0022, RF-J04; PEND-220).
 */
import { criarAcessoDados } from '@/lib/dados';
import { verificarSaude } from '@/lib/casos-de-uso/saude/verificar-saude';
import { statusHttpDaSaude } from '@/lib/dominio/saude';
import { respostaJson } from '@/lib/http/respostas';
import { CABECALHO_CORRELACAO, idCorrelacaoDe, log, pilhaSemMensagem } from '@/lib/observabilidade';
import { criarClienteServidor } from '@/lib/supabase/servidor';
import { LIMITES } from '@/lib/dominio/autenticacao';
import { chaveDoIp, ipDoCliente } from '@/lib/seguranca/ip';

const ROTA = '/api/saude';

export async function GET(request: Request): Promise<Response> {
  const inicio = performance.now();
  const idCorrelacao = idCorrelacaoDe(request.headers.get(CABECALHO_CORRELACAO));
  const dados = criarAcessoDados(await criarClienteServidor());

  const ip = ipDoCliente(request.headers);
  let cabe = true;
  try {
    if (ip === null) log.aviso('saude.ip_desconhecido', { id_correlacao: idCorrelacao, rota: ROTA, codigo_erro: 'ip_desconhecido' });
    else cabe = await dados.limite.permitir(LIMITES.saude, chaveDoIp(ip));
  } catch {
    log.aviso('saude.limite_indisponivel', { id_correlacao: idCorrelacao, rota: ROTA, codigo_erro: 'limite_indisponivel' });
  }
  if (!cabe) {
    log.aviso('saude.limitada', { id_correlacao: idCorrelacao, rota: ROTA, metodo: 'GET', status: 429, ator_tipo: 'anonimo' });
    const recusa = respostaJson({ estado: 'limite' }, 429, idCorrelacao);
    recusa.headers.set('retry-after', String(LIMITES.saude.janelaSegundos));
    return recusa;
  }

  const resultado = await verificarSaude({ dados });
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
