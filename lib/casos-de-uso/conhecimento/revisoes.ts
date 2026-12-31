/**
 * Revisões, data de rever e avaliação dos artigos (spec 0035, entrega A).
 * O banco decide quem lê e quem grava (RPCs `security definer` da migração
 * 20270115100000); aqui o número do artigo vira id pela leitura da pessoa,
 * e o que ela não lê é "não encontrado".
 */
import type { ContextoConhecimento } from './artigos';
import { artigoNaVersao } from './artigos';
import type {
  ArtigoSalvo, ExtrasDoArtigo, Historico, MeuTrabalhoNaBase, RevisaoInteira, Selos,
} from '@/lib/dados/conhecimento';
import type {
  EntradaAvaliarArtigo, EntradaDefinirReverAte, EntradaNumeroDoArtigo, EntradaRestaurarRevisao,
} from '@/lib/dominio/conhecimento/entradas';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';

const naoEncontrada = () => falha(new ErroDeDominio('nao_encontrado', M.revisaoInexistente));

/** O histórico do artigo (RF-BC04); nulo vira "não encontrado". */
export async function lerHistorico(contexto: ContextoConhecimento, entrada: EntradaNumeroDoArtigo): Promise<Resultado<NonNullable<Historico>>> {
  const a = await artigoNaVersao(contexto, entrada.numero);
  if (!a.ok) return a;
  const h = await contexto.dados.conhecimento.lerHistorico(a.valor.id);
  if (!h.ok) return h;
  return h.valor === null ? naoEncontrada() : sucesso(h.valor);
}

/** Duas revisões para comparar (RF-BC04). */
export async function compararRevisoes(
  contexto: ContextoConhecimento, entrada: { numero: string; de: number; com: number },
): Promise<Resultado<{ de: NonNullable<RevisaoInteira>; com: NonNullable<RevisaoInteira> }>> {
  const a = await artigoNaVersao(contexto, entrada.numero);
  if (!a.ok) return a;
  const [de, com] = await Promise.all([
    contexto.dados.conhecimento.lerRevisao(a.valor.id, entrada.de),
    contexto.dados.conhecimento.lerRevisao(a.valor.id, entrada.com),
  ]);
  if (!de.ok) return de;
  if (!com.ok) return com;
  if (de.valor === null || com.valor === null) return naoEncontrada();
  return sucesso({ de: de.valor, com: com.valor });
}

/** Grava o conteúdo de uma revisão como revisão nova (RF-BC04). */
export async function restaurarRevisao(contexto: ContextoConhecimento, entrada: EntradaRestaurarRevisao): Promise<Resultado<ArtigoSalvo>> {
  const a = await artigoNaVersao(contexto, entrada.numero, entrada.versao);
  if (!a.ok) return a;
  return contexto.dados.conhecimento.restaurarRevisao(a.valor.id, entrada.versao, entrada.revisao, contexto.idCorrelacao);
}

/** Recalcula os selos (RF-BC03): administrador em aal2, conferido no banco. */
export async function conferirSelos(contexto: ContextoConhecimento, entrada: EntradaNumeroDoArtigo): Promise<Resultado<Selos>> {
  const a = await artigoNaVersao(contexto, entrada.numero);
  if (!a.ok) return a;
  return contexto.dados.conhecimento.conferirSelos(a.valor.id);
}

/** Data de rever (RF-BC05). */
export async function definirReverAte(
  contexto: ContextoConhecimento, entrada: EntradaDefinirReverAte,
): Promise<Resultado<{ rever_ate: string | null }>> {
  const a = await artigoNaVersao(contexto, entrada.numero);
  if (!a.ok) return a;
  return contexto.dados.conhecimento.definirReverAte(a.valor.id, entrada.data, contexto.idCorrelacao);
}

/**
 * "Este artigo ajudou?" (RF-BC06) pelo número: vale no portal e no console,
 * e o banco confere a leitura (`privado.pode_ler_artigo`).
 */
export function avaliarArtigo(contexto: ContextoConhecimento, entrada: EntradaAvaliarArtigo): Promise<Resultado<{ ajudou: boolean }>> {
  return contexto.dados.conhecimento.avaliarArtigo(entrada.numero, entrada.ajudou, entrada.ajudou ? null : entrada.comentario);
}

/** O que a leitura acrescenta: rever, minha avaliação e as avaliações (RF-BC05, RF-BC06). */
export function lerExtrasDoArtigo(contexto: ContextoConhecimento, numero: string): Promise<Resultado<ExtrasDoArtigo>> {
  return contexto.dados.conhecimento.lerExtrasDoArtigo(numero);
}

/** Meus rascunhos e os publicados a rever (RF-BC08); nulo vira listas vazias. */
export async function lerMeuTrabalhoNaBase(contexto: ContextoConhecimento): Promise<Resultado<NonNullable<MeuTrabalhoNaBase>>> {
  const r = await contexto.dados.conhecimento.lerMeuTrabalhoNaBase();
  if (!r.ok) return r;
  return sucesso(r.valor ?? { rascunhos: [], a_rever: [] });
}

/** Os publicados que citam o artigo e que a pessoa lê (spec 0035, RF-BC12); nulo vira lista vazia. */
export async function lerCitadoPor(contexto: ContextoConhecimento, artigoId: number): Promise<Resultado<{ numero: string; titulo: string }[]>> {
  const r = await contexto.dados.conhecimento.lerCitadoPor(artigoId);
  if (!r.ok) return r;
  return sucesso(r.valor ?? []);
}
