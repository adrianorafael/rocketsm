/**
 * Casos de uso da mudança (spec 0009, RF-P09 a RF-P25). Ordem de cada
 * escrita sobre uma CHG: sinais do registro (`contexto_de_acao`), versão,
 * quem pode (aresta de `decidirTransicao` ou papel), sinais da CHG
 * (`contexto_de_mudanca`) e guardas de dados, RPC. O banco confere tudo de
 * novo (RLS, gatilhos de 20261209100100, papel nas RPCs `security definer`).
 *
 * Modelos e congelamentos não são registro: a Server Action exige o papel e
 * a RPC confere de novo.
 */
import { conflitoDeVersao, type ContextoRegistros, naoEncontrado } from '@/lib/casos-de-uso/registros/contexto';
import type { Calendario, MudancaEmConflito, MudancaSalva } from '@/lib/dados/mudancas';
import type { Gravacao } from '@/lib/dados/registros';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import {
  camposDaMudanca, type EntradaAvancarMudanca, type EntradaCalendario, type EntradaAlterarCongelamento, EntradaCriarCongelamento, EntradaRemoverCongelamento, EntradaSalvarModeloConferido, type EntradaElevarRisco,
  type EntradaExcecaoCongelamento, type EntradaRegistrarMudanca, type EntradaRegistroDeMudanca, type EntradaReprogramarMudanca,
  type EntradaResultadoMudanca, type EntradaReverterMudanca, type EntradaRevisaoPosImplementacao, type EntradaSalvarMudanca,
  type EntradaSalvarModelo, type EntradaSituacaoModelo,
} from '@/lib/dominio/mudancas/entradas';
import { conferirAvancoDeMudanca } from '@/lib/dominio/mudancas/guardas';
import { MENSAGENS_DE_MUDANCA as M } from '@/lib/dominio/mudancas/mensagens';
import { podeElevar } from '@/lib/dominio/mudancas/risco';
import { type ContextoDeAcao, quemDe, sinaisDoRegistro } from '@/lib/dominio/registros/contexto';
import { decidirTransicao } from '@/lib/dominio/registros/maquina';

const semPermissao = () => falha(new ErroDeDominio('sem_permissao', M.semPermissao));
const regraViolada = (mensagem: string = M.regraViolada) => falha(new ErroDeDominio('regra_violada', mensagem));

/** Quem pode além de atender: o gestor de mudanças, ou também o responsável. */
type Exigencia = 'atende' | 'gestor' | 'responsavel_ou_gestor';

/** A CHG na versão lida, com a exigência de quem pede; senão a recusa. */
async function prepararMudanca(
  contexto: ContextoRegistros, tarefaId: number, versao: number, exigencia: Exigencia = 'atende',
): Promise<Resultado<ContextoDeAcao>> {
  const c = await contexto.dados.registros.lerContexto(tarefaId);
  if (!c || c.tipo !== 'mudanca') return naoEncontrado();
  if (c.versao !== versao) return conflitoDeVersao();
  const pode = exigencia === 'gestor' ? c.gestorDeMudancas
    : exigencia === 'responsavel_ou_gestor' ? c.gestorDeMudancas || c.ehResponsavel
      : quemDe(c, true).size > 0;
  return pode ? sucesso(c) : semPermissao();
}

/** Registra a CHG em rascunho (RF-P09); a padrão só de modelo ativo, conferido no banco. */
export function registrarMudanca(contexto: ContextoRegistros, e: EntradaRegistrarMudanca): Promise<Resultado<Gravacao>> {
  return contexto.dados.mudancas.registrarMudanca(e, contexto.idCorrelacao);
}

/** Grava os campos da CHG que vieram (RF-P10); devolve as CHG em conflito com a janela. */
export async function salvarMudanca(contexto: ContextoRegistros, e: EntradaSalvarMudanca): Promise<Resultado<MudancaSalva>> {
  const c = await prepararMudanca(contexto, e.tarefaId, e.versao);
  if (!c.ok) return c;
  return contexto.dados.mudancas.salvarMudanca(e.tarefaId, e.versao, camposDaMudanca(e), contexto.idCorrelacao);
}

/**
 * Avança a CHG por uma aresta do grafo (RF-P14 a RF-P21): a aresta e quem
 * pode, depois as guardas de dados com as justificativas que vieram. Cancelar
 * é o da spec 0004 (com motivo); agendar a normal e a emergencial é do
 * sistema, quando o conjunto de aprovações termina.
 */
export async function avancarMudanca(contexto: ContextoRegistros, e: EntradaAvancarMudanca): Promise<Resultado<Gravacao>> {
  const c = await prepararMudanca(contexto, e.tarefaId, e.versao);
  if (!c.ok) return c;
  const agora = contexto.agora();
  // Quem abriu a CHG também a envia (arestas [S, R] do rascunho, RF-P15); a RLS ainda exige que atenda.
  const quem = quemDe(c.valor, true);
  if (c.valor.ehSolicitante) quem.add('solicitante');
  const decisao = decidirTransicao({ ...sinaisDoRegistro(c.valor), para: e.para, quem, nota: e.nota, agora });
  if (!decisao.ok) return decisao;
  const m = await contexto.dados.mudancas.lerContexto(e.tarefaId);
  if (!m) return naoEncontrado();
  const problema = conferirAvancoDeMudanca({
    contexto: m, de: c.valor.estado, para: e.para, gestor: c.valor.gestorDeMudancas, agora,
    justificativaConflito: e.justificativaConflito, justificativaForaDoPrazo: e.justificativaForaDoPrazo, justificativaInicio: e.justificativaInicio,
  });
  if (problema) return regraViolada(problema);
  return contexto.dados.mudancas.avancarMudanca(e, contexto.idCorrelacao);
}

/**
 * Reprograma a CHG agendada (RF-P17): a padrão continua agendada; as outras
 * voltam à aprovação pela aresta do responsável. Conflito, congelamento e
 * máximo do modelo da janela nova são do banco.
 */
export async function reprogramarMudanca(contexto: ContextoRegistros, e: EntradaReprogramarMudanca): Promise<Resultado<Gravacao>> {
  const c = await prepararMudanca(contexto, e.tarefaId, e.versao);
  if (!c.ok) return c;
  if (c.valor.estado !== 'agendada') return regraViolada();
  if (c.valor.variante !== 'padrao') {
    const decisao = decidirTransicao({ ...sinaisDoRegistro(c.valor), para: 'aguardando_aprovacao', quem: quemDe(c.valor, true), agora: contexto.agora() });
    if (!decisao.ok) return decisao;
  }
  return contexto.dados.mudancas.reprogramarMudanca(e.tarefaId, e.versao, e.janelaInicio, e.janelaFim, e.justificativaConflito, contexto.idCorrelacao);
}

/** Eleva o risco na avaliação, só para cima, pelo gestor (RF-P11). */
export async function elevarRisco(contexto: ContextoRegistros, e: EntradaElevarRisco): Promise<Resultado<Gravacao>> {
  const c = await prepararMudanca(contexto, e.tarefaId, e.versao, 'gestor');
  if (!c.ok) return c;
  if (c.valor.estado !== 'avaliacao') return regraViolada();
  const m = await contexto.dados.mudancas.lerContexto(e.tarefaId);
  if (!m) return naoEncontrado();
  if (!podeElevar(m.risco, e.risco)) return regraViolada(M.riscoSoSobe);
  return contexto.dados.mudancas.elevarRisco(e.tarefaId, e.versao, e.risco, e.justificativa, contexto.idCorrelacao);
}

/** Converte a padrão em rascunho para normal (RF-P18). */
export async function converterEmNormal(contexto: ContextoRegistros, e: EntradaRegistroDeMudanca): Promise<Resultado<Gravacao>> {
  const c = await prepararMudanca(contexto, e.tarefaId, e.versao);
  if (!c.ok) return c;
  if (c.valor.estado !== 'rascunho' || c.valor.variante !== 'padrao') return regraViolada();
  return contexto.dados.mudancas.converterEmNormal(e.tarefaId, e.versao, contexto.idCorrelacao);
}

/** Exceção ao congelamento pelo gestor, só para a normal antes de agendar (RF-P13). */
export async function concederExcecao(contexto: ContextoRegistros, e: EntradaExcecaoCongelamento): Promise<Resultado<Gravacao>> {
  const c = await prepararMudanca(contexto, e.tarefaId, e.versao, 'gestor');
  if (!c.ok) return c;
  if (c.valor.variante !== 'normal' || !['rascunho', 'avaliacao', 'aguardando_aprovacao'].includes(c.valor.estado)) return regraViolada();
  return contexto.dados.mudancas.concederExcecao(e.tarefaId, e.versao, e.justificativa, contexto.idCorrelacao);
}

/** Reverte a CHG em implementação, pelo responsável ou gestor (RF-P20). */
export async function reverterMudanca(contexto: ContextoRegistros, e: EntradaReverterMudanca): Promise<Resultado<Gravacao>> {
  const c = await prepararMudanca(contexto, e.tarefaId, e.versao, 'responsavel_ou_gestor');
  if (!c.ok) return c;
  if (c.valor.estado !== 'em_implementacao') return regraViolada();
  return contexto.dados.mudancas.reverterMudanca(e.tarefaId, e.versao, e.motivo, contexto.idCorrelacao);
}

/** Registra o resultado na revisão, pelo responsável ou gestor (RF-P21). */
export async function registrarResultado(contexto: ContextoRegistros, e: EntradaResultadoMudanca): Promise<Resultado<Gravacao>> {
  const c = await prepararMudanca(contexto, e.tarefaId, e.versao, 'responsavel_ou_gestor');
  if (!c.ok) return c;
  if (c.valor.estado !== 'em_revisao') return regraViolada();
  return contexto.dados.mudancas.registrarResultado(e, contexto.idCorrelacao);
}

/** A revisão pós-implementação da emergencial, pelo gestor (RF-P21, RN-269). */
export async function registrarRevisao(contexto: ContextoRegistros, e: EntradaRevisaoPosImplementacao): Promise<Resultado<Gravacao>> {
  const c = await prepararMudanca(contexto, e.tarefaId, e.versao, 'gestor');
  if (!c.ok) return c;
  if (c.valor.estado !== 'em_revisao' || c.valor.variante !== 'emergencial') return regraViolada();
  return contexto.dados.mudancas.registrarRevisao(e.tarefaId, e.versao, e.texto, contexto.idCorrelacao);
}

/** Cadastra o congelamento (RF-P13); lista vazia é todos os serviços. */
export function criarCongelamento(contexto: ContextoRegistros, e: EntradaCriarCongelamento): Promise<Resultado<Gravacao>> {
  return contexto.dados.mudancas.criarCongelamento(e);
}

/** Cria ou altera o modelo de mudança padrão (RF-P23); nasce inativo. */
export function salvarModelo(contexto: ContextoRegistros, e: EntradaSalvarModelo): Promise<Resultado<Gravacao>> {
  return contexto.dados.mudancas.salvarModelo(e.id, dadosDoModelo(e), tarefasDoModelo(e));
}

function dadosDoModelo(e: EntradaSalvarModelo) {
  return {
    nome: e.nome, descricao: e.descricao, servico_id: e.servicoId, grupo_id: e.grupoId, plano_implementacao: e.planoImplementacao,
    plano_teste: e.planoTeste, plano_reversao: e.planoReversao, tempo_reversao_minutos: e.tempoReversaoMinutos,
    janela_maxima_minutos: e.janelaMaximaMinutos,
  };
}

function tarefasDoModelo(e: EntradaSalvarModelo) {
  return e.tarefas?.map((t) => ({ titulo: t.titulo, fase: t.fase, grupo_id: t.grupoId })) ?? null;
}

/** Altera o congelamento, conferindo a versão (spec 0027, RF-PB26). */
export function alterarCongelamento(contexto: ContextoRegistros, e: EntradaAlterarCongelamento): Promise<Resultado<Gravacao>> {
  return contexto.dados.mudancas.alterarCongelamento(e.id, e.versao, e);
}

/** Remove o congelamento que ainda não encerrou (RF-PB26). */
export function removerCongelamento(contexto: ContextoRegistros, e: EntradaRemoverCongelamento): Promise<Resultado<Gravacao>> {
  return contexto.dados.mudancas.removerCongelamento(e.id, e.versao);
}

/** Cria ou altera o modelo e a situação numa gravação conferida (RF-PB25). */
export function salvarModeloConferido(contexto: ContextoRegistros, e: EntradaSalvarModeloConferido): Promise<Resultado<Gravacao>> {
  return contexto.dados.mudancas.salvarModeloConferido({
    id: e.id, atualizadoEm: e.atualizadoEm, dados: dadosDoModelo(e), tarefas: tarefasDoModelo(e),
    situacao: e.situacao, justificativa: e.justificativa,
  });
}

/** Ativa (a pré-aprovação), suspende ou inativa o modelo (RF-P23). */
export function definirSituacaoModelo(contexto: ContextoRegistros, e: EntradaSituacaoModelo): Promise<Resultado<Gravacao>> {
  return contexto.dados.mudancas.definirSituacaoModelo(e.id, e.situacao, e.justificativa);
}

/** As CHG em conflito com esta (RF-P12). */
export async function lerConflitos(contexto: ContextoRegistros, tarefaId: number): Promise<Resultado<MudancaEmConflito[]>> {
  const lista = await contexto.dados.mudancas.conflitos(tarefaId);
  return lista ? sucesso(lista) : naoEncontrado();
}

/** O calendário do intervalo, até 92 dias (RF-P25). */
export function lerCalendario(contexto: ContextoRegistros, e: EntradaCalendario): Promise<Resultado<Calendario>> {
  return contexto.dados.mudancas.calendario(e.de, e.ate);
}
