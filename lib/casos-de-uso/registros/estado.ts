/**
 * Mudar estado e cancelar, pelo atendente (spec 0004: RF-N08, RF-N15;
 * RF-081, RF-084, RF-093, RF-162). Ordem: sinais do banco, versão, domínio
 * (decidirTransicao), RPC. O banco confere de novo o par de estados, a RLS e
 * a versão.
 */
import { ErroDeDominio, falha, type Resultado } from '@/lib/dominio/erros';
import { quemDe, sinaisDoRegistro } from '@/lib/dominio/registros/contexto';
import type { EntradaCancelar, EntradaMudarEstado } from '@/lib/dominio/registros/entradas';
import { decidirTransicao, motivoDeEsperaApos } from '@/lib/dominio/registros/maquina';
import { MENSAGENS_DE_TRANSICAO } from '@/lib/dominio/registros/mensagens';
import { estadoCancelado } from '@/lib/dominio/registros/regras';
import type { Gravacao } from '@/lib/dados/registros';
import { conflitoDeVersao, type ContextoRegistros, naoEncontrado } from './contexto';

/**
 * Muda o estado de um registro que a pessoa atende. Ir a `em_espera` exige o
 * motivo; a nota exigida pela transição (reabertura, conclusão de tarefa) é
 * gravada na mesma transação, privada salvo pedido contrário.
 */
export async function mudarEstado(contexto: ContextoRegistros, entrada: EntradaMudarEstado): Promise<Resultado<Gravacao>> {
  const { dados, idCorrelacao, agora } = contexto;
  const c = await dados.registros.lerContexto(entrada.tarefaId);
  if (!c) return naoEncontrado();
  if (c.versao !== entrada.versao) return conflitoDeVersao();
  const decisao = decidirTransicao({
    ...sinaisDoRegistro(c),
    para: entrada.para,
    quem: quemDe(c, true),
    motivoEspera: entrada.motivoEspera,
    nota: entrada.nota,
    agora: agora(),
  });
  if (!decisao.ok) return decisao;
  return dados.registros.mudarEstado(
    {
      tarefaId: c.id,
      versao: c.versao,
      para: entrada.para,
      motivoEspera: motivoDeEsperaApos(entrada.para, entrada.motivoEspera),
      nota: entrada.nota,
      notaPublica: entrada.notaPublica,
    },
    idCorrelacao,
  );
}

/** Cancela, com motivo de cancelamento ativo do tipo; as tarefas filhas abertas vão junto (RF-N15). */
export async function cancelar(contexto: ContextoRegistros, entrada: EntradaCancelar): Promise<Resultado<Gravacao>> {
  const { dados, idCorrelacao, agora } = contexto;
  const c = await dados.registros.lerContexto(entrada.tarefaId);
  if (!c) return naoEncontrado();
  if (c.versao !== entrada.versao) return conflitoDeVersao();
  const decisao = decidirTransicao({
    ...sinaisDoRegistro(c),
    para: estadoCancelado(c.tipo),
    quem: quemDe(c, true),
    motivoCancelamentoId: entrada.motivoId,
    agora: agora(),
  });
  if (!decisao.ok) return decisao;
  return dados.registros.cancelar(entrada, idCorrelacao, MENSAGENS_DE_TRANSICAO.motivoDeCancelamento);
}

/** Recusa padrão quando a pessoa não atende o registro. */
export const semPermissao = () => falha(new ErroDeDominio('sem_permissao', MENSAGENS_DE_TRANSICAO.semPermissao));
