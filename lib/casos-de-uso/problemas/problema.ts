/**
 * Casos de uso do problema (spec 0009, RF-P01 a RF-P08). Ordem de cada
 * escrita sobre um PRB: sinais do registro (`contexto_de_acao`), versão,
 * aresta e quem pode (`decidirTransicao`), sinais do PRB
 * (`contexto_de_problema`) e guardas de dados, RPC. O banco confere tudo de
 * novo (RLS, gatilhos de 20261209100100) para quem passar direto pela Data API.
 */
import { conflitoDeVersao, type ContextoRegistros, naoEncontrado } from '@/lib/casos-de-uso/registros/contexto';
import type { Gravacao } from '@/lib/dados/registros';
import type { ResolucaoGravada } from '@/lib/dados/problemas';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import type {
  EntradaAnaliseProblema, EntradaAvancarProblema, EntradaFecharProblema, EntradaRegistrarProblema, EntradaResolverProblema,
  EntradaVincularErroConhecido,
} from '@/lib/dominio/problemas/entradas';
import {
  conferirAvancoDeProblema, type ContextoDeProblema, type PedidoDeAvancoDeProblema, previaDaResolucao, type PreviaDaResolucao,
} from '@/lib/dominio/problemas/guardas';
import { MENSAGENS_DE_PROBLEMA as M } from '@/lib/dominio/problemas/mensagens';
import { type ContextoDeAcao, quemDe, sinaisDoRegistro } from '@/lib/dominio/registros/contexto';
import { decidirTransicao } from '@/lib/dominio/registros/maquina';

const semPermissao = () => falha(new ErroDeDominio('sem_permissao', M.semPermissao));

/** O PRB que a pessoa atende, na versão lida; senão a recusa. */
async function prepararProblema(contexto: ContextoRegistros, tarefaId: number, versao: number): Promise<Resultado<ContextoDeAcao>> {
  const c = await contexto.dados.registros.lerContexto(tarefaId);
  if (!c || c.tipo !== 'problema') return naoEncontrado();
  if (c.versao !== versao) return conflitoDeVersao();
  return quemDe(c, true).size === 0 ? semPermissao() : sucesso(c);
}

/** Aresta, quem pode e guardas de dados do avanço; a gravação fica com quem chamou. */
async function decidirAvanco(
  contexto: ContextoRegistros, c: ContextoDeAcao, para: string, nota: string | null, extra: Omit<PedidoDeAvancoDeProblema, 'contexto' | 'de' | 'para'> = {},
): Promise<Resultado<null>> {
  const decisao = decidirTransicao({ ...sinaisDoRegistro(c), para, quem: quemDe(c, true), nota, agora: contexto.agora() });
  if (!decisao.ok) return decisao;
  const p = await contexto.dados.problemas.lerContexto(c.id);
  if (!p) return naoEncontrado();
  const problema = conferirAvancoDeProblema({ contexto: p, de: c.estado, para, ...extra });
  return problema ? falha(new ErroDeDominio('regra_violada', problema)) : sucesso(null);
}

/** Registra o PRB proativo ou a partir de incidentes (RF-P01, RF-P02); a RLS confere o grupo. */
export function registrarProblema(contexto: ContextoRegistros, e: EntradaRegistrarProblema): Promise<Resultado<Gravacao>> {
  return contexto.dados.problemas.registrarProblema({ ...e, incidentes: e.incidentes ?? null }, contexto.idCorrelacao);
}

/** Grava causa raiz, método, contorno e solução definitiva (RF-P03). */
export async function registrarAnalise(contexto: ContextoRegistros, e: EntradaAnaliseProblema): Promise<Resultado<Gravacao>> {
  const c = await prepararProblema(contexto, e.tarefaId, e.versao);
  if (!c.ok) return c;
  return contexto.dados.problemas.registrarAnalise(e, contexto.idCorrelacao);
}

/** Liga o artigo de erro conhecido (RF-P05). */
export async function vincularErroConhecido(contexto: ContextoRegistros, e: EntradaVincularErroConhecido): Promise<Resultado<Gravacao>> {
  const c = await prepararProblema(contexto, e.tarefaId, e.versao);
  if (!c.ok) return c;
  return contexto.dados.problemas.vincularErroConhecido(e.tarefaId, e.versao, e.artigoId, contexto.idCorrelacao);
}

/** Avança na análise: em análise, causa identificada, erro conhecido (RF-P04). */
export async function avancarProblema(contexto: ContextoRegistros, e: EntradaAvancarProblema): Promise<Resultado<Gravacao>> {
  const c = await prepararProblema(contexto, e.tarefaId, e.versao);
  if (!c.ok) return c;
  const decisao = await decidirAvanco(contexto, c.valor, e.para, e.nota);
  if (!decisao.ok) return decisao;
  return contexto.dados.registros.mudarEstado(
    { tarefaId: e.tarefaId, versao: e.versao, para: e.para, motivoEspera: null, nota: e.nota, notaPublica: false },
    contexto.idCorrelacao,
  );
}

/** Resolve o PRB e os incidentes escolhidos (RF-P07); a resposta diz quais ficaram pendentes e por quê. */
export async function resolverProblema(contexto: ContextoRegistros, e: EntradaResolverProblema): Promise<Resultado<ResolucaoGravada>> {
  const c = await prepararProblema(contexto, e.tarefaId, e.versao);
  if (!c.ok) return c;
  const decisao = await decidirAvanco(contexto, c.valor, 'resolvido', null, { solucao: e.solucao, justificativaSemMudanca: e.justificativaSemMudanca });
  if (!decisao.ok) return decisao;
  return contexto.dados.problemas.resolverProblema({ ...e, incidentes: e.incidentes ?? null }, contexto.idCorrelacao);
}

/** Fecha o PRB resolvido, com justificativa antes dos 10 dias úteis (RF-P08). */
export async function fecharProblema(contexto: ContextoRegistros, e: EntradaFecharProblema): Promise<Resultado<Gravacao>> {
  const c = await prepararProblema(contexto, e.tarefaId, e.versao);
  if (!c.ok) return c;
  const decisao = await decidirAvanco(contexto, c.valor, 'fechado', null, { justificativaFechamento: e.justificativa });
  if (!decisao.ok) return decisao;
  return contexto.dados.problemas.fecharProblema(e.tarefaId, e.versao, e.justificativa, contexto.idCorrelacao);
}

/** Os sinais do PRB e a prévia da resolução com todos os vinculados (RF-P26, RN-215), para a tela. */
export async function lerProblema(
  contexto: ContextoRegistros, tarefaId: number,
): Promise<Resultado<{ contexto: ContextoDeProblema; previa: PreviaDaResolucao }>> {
  const p = await contexto.dados.problemas.lerContexto(tarefaId);
  return p ? sucesso({ contexto: p, previa: previaDaResolucao(p.incidentes, null) }) : naoEncontrado();
}
