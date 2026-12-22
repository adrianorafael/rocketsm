/**
 * Registro pelo console e assumir pela TELA-115 (spec 0024, leva B1). A
 * autorização é do banco (RLS e guardas); aqui só se escolhe a RPC e o texto
 * de cada resposta.
 */
import type { IncidenteRegistrado, PessoaDaBusca } from '@/lib/dados/atendimento';
import type { EntradaRegistrarNoConsole } from '@/lib/dominio/atendimento/entradas';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { MINIMO_DA_BUSCA_DE_PESSOA, padraoDeNome } from '@/lib/dominio/atendimento/registrar';
import { ErroDeDominio, falha, sucesso, type Resultado } from '@/lib/dominio/erros';
import { MENSAGENS_DE_REGISTRO as R } from '@/lib/dominio/registros/mensagens';
import type { ContextoDoAtendimento } from './fila';

/** Registra o incidente pela RPC; a recusa do banco volta no `Resultado`. */
export function registrarIncidente(contexto: ContextoDoAtendimento, e: EntradaRegistrarNoConsole): Promise<Resultado<IncidenteRegistrado>> {
  return contexto.dados.atendimento.registrar({
    solicitante_id: e.solicitanteId,
    canal: e.canal,
    titulo: e.titulo,
    descricao: e.descricao,
    impacto: e.impacto,
    urgencia: e.urgencia,
    grupo_id: e.grupoId,
    servico_id: e.servicoId,
    categoria_id: e.categoriaId,
    responsavel_id: e.responsavelId,
    sistemas_afetados: e.sistemasAfetados,
    mudanca_id: e.mudancaId,
  }, contexto.idCorrelacao);
}

/** Pessoas pelo trecho do nome; termo curto não consulta. Lança `FalhaDeDependencia` se a leitura falha. */
export function buscarSolicitantes(contexto: ContextoDoAtendimento, termo: string): Promise<PessoaDaBusca[]> {
  if (termo.trim().length < MINIMO_DA_BUSCA_DE_PESSOA) return Promise.resolve([]);
  return contexto.dados.atendimento.buscarSolicitantes(padraoDeNome(termo.slice(0, 120)));
}

export type RespostaDoAssumir =
  | { tipo: 'assumido' | 'ja_responsavel'; mensagem: string }
  /** Outra pessoa passou na frente: nada foi gravado. */
  | { tipo: 'mudou'; mensagem: string };

/**
 * Assume o registro: sem `esperado`, `assumir_registro`; com ele, a tomada
 * de quem a pessoa confirmou (`tomar_registro`).
 */
export async function assumirNaTela(
  contexto: ContextoDoAtendimento, tarefaId: number, numero: string, esperado: string | null,
): Promise<Resultado<RespostaDoAssumir>> {
  const lido = await contexto.dados.atendimento.lerRegistro(numero);
  if (lido === null || lido.id !== tarefaId) return falha(new ErroDeDominio('nao_encontrado', R.naoEncontrado));
  const r = esperado === null
    ? await contexto.dados.atendimento.assumir(tarefaId, contexto.idCorrelacao)
    : await contexto.dados.atendimento.tomar(tarefaId, esperado, contexto.idCorrelacao);
  if (!r.ok) {
    if (r.erro.codigo === 'sem_permissao' && lido.pode_ler_interno && lido.grupo_nome) {
      return falha(new ErroDeDominio('sem_permissao', A.assumirNaoMembro(lido.grupo_nome)));
    }
    if (r.erro.codigo === 'regra_violada') return falha(new ErroDeDominio('regra_violada', A.assumirEncerrado));
    return r;
  }
  switch (r.valor.resultado) {
    case 'assumido':
      return sucesso({ tipo: 'assumido', mensagem: A.assumido(r.valor.numero) });
    case 'ja_responsavel':
      return sucesso({ tipo: 'ja_responsavel', mensagem: A.jaResponsavel });
    case 'ja_assumido':
      return sucesso({
        tipo: 'mudou',
        mensagem: r.valor.responsavel_id === null ? A.semResponsavel : A.jaAssumido(r.valor.responsavel_nome ?? 'outra pessoa'),
      });
  }
}
