/**
 * Escrita na base de conhecimento (spec 0010, RF-K01 a RF-K08, RF-K10,
 * RF-K12). Cada caso lê o artigo pelo número (`ler_artigo`, que já devolve
 * as permissões calculadas pelo grupo da categoria), decide no domínio
 * para escolher a mensagem e só então chama a RPC, que confere tudo de
 * novo no banco (CTRL-001). Conflito de versão: a da tela é comparada à
 * lida antes de gravar e de novo pela RPC (RN-018).
 */
import type { ContextoExecucao } from '@/lib/casos-de-uso/contexto';
import type { ArtigoCriado, ArtigoDoAtendente, ArtigoPublicado, ArtigoSalvo, VersaoRestaurada } from '@/lib/dados/conhecimento';
import { validarArtigo } from '@/lib/dominio/conhecimento/artigo';
import type {
  EntradaAcaoNoArtigo, EntradaCriarArtigo, EntradaDefinirVisibilidade, EntradaGerarErroConhecido, EntradaNumeroDoArtigo,
  EntradaRestaurarVersao, EntradaSalvarArtigo, EntradaSalvarCategoria, EntradaVincularArtigo,
} from '@/lib/dominio/conhecimento/entradas';
import {
  decidirArquivamento, decidirEdicao, decidirPublicacao, decidirRestauracao, decidirVisibilidade, type SinaisDoArtigo,
} from '@/lib/dominio/conhecimento/maquina';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { ErroDeDominio, falha, type Resultado } from '@/lib/dominio/erros';

export type ContextoConhecimento = Pick<ContextoExecucao, 'dados' | 'idCorrelacao' | 'agora'>;

/** Os sinais que o domínio lê, a partir do artigo do banco. */
export function sinaisDe(a: ArtigoDoAtendente): SinaisDoArtigo {
  return {
    estado: a.estado,
    visibilidade: a.visibilidade,
    erroConhecido: a.erro_conhecido,
    categoriaId: a.categoria?.id ?? null,
    temPortais: a.portais.length > 0,
    temProximaVersao: a.proxima_versao !== null,
    versaoPublicada: a.versao_publicada,
    problema: a.problema === null ? null : a.problema.visivel
      ? { visivel: true, numero: a.problema.numero, estado: a.problema.estado, erroConhecidoPublicado: a.problema.erro_conhecido_publicado }
      : { visivel: false },
    permissoes: {
      editar: a.permissoes.editar, publicar: a.permissoes.publicar, arquivar: a.permissoes.arquivar,
      tornarPublico: a.permissoes.tornar_publico,
    },
  };
}

const conflito = () => falha(new ErroDeDominio('conflito_de_versao', M.conflitoDeVersao));

/** Lê o artigo e confere a versão da tela, quando ela vem. */
export async function artigoNaVersao(contexto: ContextoConhecimento, numero: string, versao?: number): Promise<Resultado<ArtigoDoAtendente>> {
  const r = await contexto.dados.conhecimento.lerArtigo(numero);
  if (!r.ok) return r;
  if (versao !== undefined && r.valor.versao !== versao) return conflito();
  return r;
}

/**
 * Cria o rascunho (RF-K01, RF-280). Interno, sem portal; a categoria pode
 * esperar até a publicação (RN-720).
 *
 * @returns Id, número e versão do rascunho, ou a recusa (422, 403).
 * @throws FalhaDeDependencia quando o banco está fora do ar.
 */
export async function criarArtigo(contexto: ContextoConhecimento, entrada: EntradaCriarArtigo): Promise<Resultado<ArtigoCriado>> {
  const v = validarArtigo(entrada);
  if (!v.ok) return v;
  return contexto.dados.conhecimento.criarArtigo(v.valor, contexto.idCorrelacao);
}

/**
 * Salva o rascunho; no publicado, grava a próxima versão sem mudar o que o
 * leitor vê (RF-K02, RF-287).
 */
export async function salvarArtigo(contexto: ContextoConhecimento, entrada: EntradaSalvarArtigo): Promise<Resultado<ArtigoSalvo>> {
  const v = validarArtigo(entrada);
  if (!v.ok) return v;
  const a = await artigoNaVersao(contexto, entrada.numero, entrada.versao);
  if (!a.ok) return a;
  const d = decidirEdicao(sinaisDe(a.valor));
  if (!d.ok) return d;
  if (a.valor.estado === 'publicado' && a.valor.erro_conhecido
      && (v.valor.erroConhecido !== a.valor.erro_conhecido || (a.valor.problema?.visivel === true && v.valor.problemaId !== a.valor.problema.id))) {
    return falha(new ErroDeDominio('regra_violada', M.erroConhecidoFixo));
  }
  // Spec 0035, RF-BC01: com comentário, a gravação leva o texto à revisão.
  return entrada.comentario
    ? contexto.dados.conhecimento.salvarArtigoComComentario(a.valor.id, entrada.versao, v.valor, entrada.comentario, contexto.idCorrelacao)
    : contexto.dados.conhecimento.salvarArtigo(a.valor.id, entrada.versao, v.valor, contexto.idCorrelacao);
}

/** Visibilidade e portais (RF-K05; RN-722, RN-723). */
export async function definirVisibilidade(
  contexto: ContextoConhecimento, entrada: EntradaDefinirVisibilidade,
): Promise<Resultado<{ id: number; versao: number }>> {
  const a = await artigoNaVersao(contexto, entrada.numero, entrada.versao);
  if (!a.ok) return a;
  const d = decidirVisibilidade(sinaisDe(a.valor), entrada.visibilidade, entrada.portais, entrada.confirmacao);
  if (!d.ok) return d;
  const portais = entrada.visibilidade === 'interno' ? [] : entrada.portais;
  return contexto.dados.conhecimento.definirVisibilidade(
    a.valor.id, entrada.versao, entrada.visibilidade, portais, entrada.confirmacao, contexto.idCorrelacao);
}

/** Publica o rascunho ou a próxima versão (RF-K03; RN-720, RN-725). */
export async function publicarArtigo(contexto: ContextoConhecimento, entrada: EntradaAcaoNoArtigo): Promise<Resultado<ArtigoPublicado>> {
  const a = await artigoNaVersao(contexto, entrada.numero, entrada.versao);
  if (!a.ok) return a;
  const s = sinaisDe(a.valor);
  // A próxima versão pode trocar a categoria: a guarda olha a que vai valer.
  const categoria = a.valor.proxima_versao?.conteudo ? a.valor.proxima_versao.conteudo.categoria_id : s.categoriaId;
  const d = decidirPublicacao({ ...s, categoriaId: categoria });
  if (!d.ok) return d;
  return contexto.dados.conhecimento.publicarArtigo(a.valor.id, entrada.versao, contexto.idCorrelacao);
}

/** Arquiva (RF-K04, RN-729): sai da busca, do portal e das sugestões. */
export async function arquivarArtigo(contexto: ContextoConhecimento, entrada: EntradaAcaoNoArtigo): Promise<Resultado<{ id: number; versao: number }>> {
  const a = await artigoNaVersao(contexto, entrada.numero, entrada.versao);
  if (!a.ok) return a;
  const d = decidirArquivamento(sinaisDe(a.valor));
  if (!d.ok) return d;
  return contexto.dados.conhecimento.arquivarArtigo(a.valor.id, entrada.versao, contexto.idCorrelacao);
}

/** Copia como rascunho interno, sem portais (RF-K04, RN-729). */
export async function duplicarArtigo(contexto: ContextoConhecimento, entrada: EntradaNumeroDoArtigo): Promise<Resultado<ArtigoCriado>> {
  const a = await artigoNaVersao(contexto, entrada.numero);
  if (!a.ok) return a;
  return contexto.dados.conhecimento.duplicarArtigo(a.valor.id, contexto.idCorrelacao);
}

/** Publica de novo o conteúdo de uma versão anterior, como versão nova (RF-K07, RF-287). */
export async function restaurarVersao(contexto: ContextoConhecimento, entrada: EntradaRestaurarVersao): Promise<Resultado<VersaoRestaurada>> {
  const a = await artigoNaVersao(contexto, entrada.numero, entrada.versao);
  if (!a.ok) return a;
  const d = decidirRestauracao(sinaisDe(a.valor), entrada.numeroVersao);
  if (!d.ok) return d;
  return contexto.dados.conhecimento.restaurarVersao(a.valor.id, entrada.versao, entrada.numeroVersao, contexto.idCorrelacao);
}

/** Rascunho de erro conhecido a partir do problema (RF-K10, RF-284). */
export function gerarErroConhecido(contexto: ContextoConhecimento, entrada: EntradaGerarErroConhecido): Promise<Resultado<ArtigoCriado>> {
  return contexto.dados.conhecimento.gerarErroConhecido(entrada.problemaId, contexto.idCorrelacao);
}

/** Vincula o artigo ao registro, com a marca "usado na resolução" (RF-K12, RN-728). */
export async function vincularArtigo(contexto: ContextoConhecimento, entrada: EntradaVincularArtigo): Promise<Resultado<{ id: number; usos: number }>> {
  const a = await artigoNaVersao(contexto, entrada.numero);
  if (!a.ok) return a;
  if (a.valor.estado !== 'publicado') return falha(new ErroDeDominio('regra_violada', M.vinculoSoPublicado));
  return contexto.dados.conhecimento.vincularArtigo(a.valor.id, entrada.tarefaId, entrada.usadoNaResolucao, contexto.idCorrelacao);
}

/** Cria ou altera a categoria (RF-K08, RF-282). */
export function salvarCategoria(contexto: ContextoConhecimento, entrada: EntradaSalvarCategoria): Promise<Resultado<{ id: number }>> {
  if (entrada.id !== null && entrada.paiId === entrada.id) {
    return Promise.resolve(falha(new ErroDeDominio('entrada_invalida', M.categoriaDoisNiveis)));
  }
  return contexto.dados.conhecimento.salvarCategoria(entrada, contexto.idCorrelacao);
}
