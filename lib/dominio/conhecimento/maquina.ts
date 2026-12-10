/**
 * Estados do artigo e as decisões de cada ação (spec 0010, RF-K02 a RF-K07,
 * RF-K12). O grafo é o de `privado.transicao_artigo_valida`
 * (20261210100000), provado pelas fixtures de
 * tests/fixtures/conhecimento-casos.json; as permissões vêm do banco
 * (`ler_artigo`), que as calcula pelo grupo da categoria (RF-327). Aqui só
 * se escolhe a mensagem antes de gravar; o banco confere de novo.
 * Domínio puro.
 */
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import { MENSAGENS_DE_CONHECIMENTO as M } from './mensagens';
import { type EstadoDeArtigo, LIMITES_DO_ARTIGO as L, TIPOS_VINCULAVEIS, type Visibilidade } from './tipos';

/** Arestas do artigo (workflows-por-tipo.md, seção 8): arquivado é terminal (RN-729). */
export const TRANSICOES_DE_ARTIGO: readonly (readonly [EstadoDeArtigo, EstadoDeArtigo])[] = [
  ['rascunho', 'publicado'],
  ['rascunho', 'arquivado'],
  ['publicado', 'arquivado'],
];

/** A aresta existe? */
export function transicaoDeArtigoValida(de: string, para: string): boolean {
  return TRANSICOES_DE_ARTIGO.some(([a, b]) => a === de && b === para);
}

/** O problema ligado ao erro conhecido, como o banco o mostra à pessoa (RN-724). */
export type ProblemaDoArtigo =
  | { visivel: false }
  | { visivel: true; numero: string; estado: string; erroConhecidoPublicado: string | null };

/** Os sinais que as decisões leem (de `ler_artigo`). */
export type SinaisDoArtigo = {
  estado: EstadoDeArtigo;
  visibilidade: Visibilidade;
  erroConhecido: boolean;
  categoriaId: number | null;
  /** Ligado a algum portal. */
  temPortais: boolean;
  /** Há a próxima versão em edição. */
  temProximaVersao: boolean;
  versaoPublicada: number | null;
  problema: ProblemaDoArtigo | null;
  permissoes: { editar: boolean; publicar: boolean; arquivar: boolean; tornarPublico: boolean };
};

const regra = (mensagem: string) => falha(new ErroDeDominio('regra_violada', mensagem));
const semPermissao = (mensagem: string) => falha(new ErroDeDominio('sem_permissao', mensagem));

/** Editar o conteúdo ou a visibilidade (RF-K02). */
export function decidirEdicao(s: SinaisDoArtigo): Resultado<void> {
  if (s.estado === 'arquivado') return regra(M.arquivadoNaoMuda);
  if (!s.permissoes.editar) return semPermissao(M.semPermissaoParaEditar);
  return sucesso(undefined);
}

/**
 * Publicar (RF-K03, RN-720, RN-725). As guardas de dados vêm antes da
 * permissão: quem não escolheu a categoria lê o que falta, não "sem
 * permissão" (aceite da RN-720).
 */
export function decidirPublicacao(s: SinaisDoArtigo): Resultado<void> {
  if (s.estado === 'arquivado') return regra(M.arquivadoNaoMuda);
  if (s.estado === 'publicado' && !s.temProximaVersao) return regra(M.nadaAPublicar);
  if (s.categoriaId === null) return regra(M.categoriaObrigatoria);
  if (s.erroConhecido) {
    if (s.problema === null) return regra(M.problemaObrigatorio);
    if (s.problema.visivel && s.problema.estado === 'cancelado') return regra(M.problemaCancelado(s.problema.numero));
    if (s.problema.visivel && s.problema.erroConhecidoPublicado !== null && s.estado === 'rascunho') {
      return regra(M.erroConhecidoRepetido(s.problema.numero, s.problema.erroConhecidoPublicado));
    }
  }
  if (s.visibilidade !== 'interno' && !s.temPortais) return regra(M.portalObrigatorio);
  if (!s.permissoes.publicar) {
    if (s.erroConhecido) return semPermissao(M.semPermissaoParaErroConhecido);
    if (s.visibilidade === 'publico') return semPermissao(M.semPermissaoParaPublico);
    return semPermissao(M.semPermissaoParaPublicar);
  }
  return sucesso(undefined);
}

/** Arquivar ou descartar o rascunho (RF-K04, RN-729). */
export function decidirArquivamento(s: SinaisDoArtigo): Resultado<void> {
  if (s.estado === 'arquivado') return regra(M.arquivadoNaoMuda);
  if (!s.permissoes.arquivar) {
    const prbAberto = s.erroConhecido && s.estado === 'publicado' && s.problema?.visivel === true
      && s.problema.estado !== 'fechado' && s.problema.estado !== 'cancelado';
    return semPermissao(prbAberto ? M.semPermissaoParaArquivarErroConhecido : M.semPermissaoParaArquivar);
  }
  return sucesso(undefined);
}

/**
 * Visibilidade (RF-K05, RN-722, RN-723): portal e público pedem de 1 a 20
 * portais; tornar público pede a confirmação e o coordenador.
 */
export function decidirVisibilidade(
  s: SinaisDoArtigo, nova: Visibilidade, portais: readonly number[], confirmacao: boolean,
): Resultado<void> {
  const edicao = decidirEdicao(s);
  if (!edicao.ok) return edicao;
  if (s.estado === 'publicado' && !s.permissoes.publicar) {
    return semPermissao(s.visibilidade === 'publico' ? M.semPermissaoParaPublico : M.semPermissaoParaPublicar);
  }
  if (nova !== 'interno' && portais.length === 0) return falha(new ErroDeDominio('entrada_invalida', M.portalObrigatorio));
  if (portais.length > L.portaisMaximo) return falha(new ErroDeDominio('entrada_invalida', M.portaisDemais));
  if (nova === 'publico' && s.visibilidade !== 'publico') {
    if (!s.permissoes.tornarPublico) return semPermissao(M.semPermissaoParaPublico);
    if (!confirmacao) return falha(new ErroDeDominio('justificativa_obrigatoria', M.confirmeOPublico));
  }
  return sucesso(undefined);
}

/** Restaurar a versão `numero` (RF-K07, RF-287). */
export function decidirRestauracao(s: SinaisDoArtigo, numero: number): Resultado<void> {
  if (s.estado !== 'publicado') return regra(M.restaurarSoPublicado);
  if (s.versaoPublicada === null || numero < 1 || numero > s.versaoPublicada) {
    return falha(new ErroDeDominio('nao_encontrado', M.versaoInexistente));
  }
  if (!s.permissoes.publicar) return semPermissao(M.semPermissaoParaPublicar);
  return sucesso(undefined);
}

/** Vincular a um registro (RF-K12, RN-728). */
export function decidirVinculo(estadoDoArtigo: EstadoDeArtigo, tipoDoRegistro: string): Resultado<void> {
  if (!(TIPOS_VINCULAVEIS as readonly string[]).includes(tipoDoRegistro)) {
    return falha(new ErroDeDominio('entrada_invalida', M.tipoNaoVincula));
  }
  if (estadoDoArtigo !== 'publicado') return regra(M.vinculoSoPublicado);
  return sucesso(undefined);
}
