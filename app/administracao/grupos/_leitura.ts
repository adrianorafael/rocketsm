/**
 * Leituras da TELA-207 (spec 0031): a ficha do grupo (`null` de fora é
 * falha do banco, `lido` nulo é o 404) e os grupos que podem ser pai.
 * Só depois da guarda (`sessaoDaAdministracao`).
 */
import 'server-only';
import { lerGrupo, listarGrupos } from '@/lib/casos-de-uso/administracao/consulta';
import type { FichaDoGrupo, GrupoNaLista } from '@/lib/dados/administracao';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import type { GrupoNoFormulario } from '@/lib/dominio/administracao/estrutura-telas';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import type { SessaoDaAdministracao } from '../_sessao';
import { lerComFalha } from '../sla/_leitura';

export async function lerFichaDoGrupo(s: SessaoDaAdministracao, grupoId: number): Promise<{ lido: FichaDoGrupo | null } | null> {
  try {
    const r = await lerGrupo(s.contexto, { grupoId });
    if (r.ok) return { lido: r.valor };
    return r.erro.codigo === 'nao_encontrado' ? { lido: null } : null;
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('administracao.grupo_falhou', { id_correlacao: s.sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return null;
  }
}

export function lerListaDeGrupos(s: SessaoDaAdministracao): Promise<GrupoNaLista[] | null> {
  return lerComFalha(s, 'administracao.grupos_falhou', () => listarGrupos(s.contexto));
}

/** Pai possível: ativo, sem pai, nunca o próprio (RF-M05); o pai atual continua na lista, mesmo inativo. */
export function paisPossiveis(grupos: readonly GrupoNaLista[], proprio: number | null, paiAtual: number | null) {
  return grupos.filter((g) => g.id !== proprio && g.pai_id === null && (g.ativo || g.id === paiAtual))
    .map((g) => ({ id: g.id, nome: g.ativo ? g.nome : `${g.nome} (inativo)` }));
}

export function grupoNoFormulario(f: FichaDoGrupo): GrupoNoFormulario {
  return {
    id: f.id, atualizadoEm: f.atualizado_em, nome: f.nome, descricao: f.descricao, finalidade: f.finalidade, email: f.email,
    paiId: f.pai_id, visivelParaGrupoPai: f.visivel_para_grupo_pai, restrito: f.restrito, ativo: f.ativo, calendarioId: f.calendario_id,
    slaPadraoId: f.definicao_sla_padrao_id, canal: f.canal_chat, canalSlackId: f.canal_slack_id, temFilhos: f.tem_filhos,
    registrosAbertos: f.registros_abertos,
  };
}
