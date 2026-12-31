/**
 * Textos da base de conhecimento (spec 0010), em pt-BR, um por situação
 * (R17). As frases citadas por regra de negócio seguem o texto da regra.
 * Nenhuma mensagem do banco chega à pessoa (CTRL-045).
 */
import { LIMITES_DO_ARTIGO as L } from './tipos';

/** Lista "A, B e C" para as frases. */
export function listaEmTexto(itens: readonly string[]): string {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

export const MENSAGENS_DE_CONHECIMENTO = {
  naoEncontrado: 'Artigo não encontrado.',
  registroNaoEncontrado: 'Registro não encontrado.',
  conflitoDeVersao: 'O artigo mudou desde que você abriu. Atualize a página e tente de novo.',
  entradaInvalida: 'Confira os campos destacados.',
  recusadoPeloBanco: 'Não foi possível concluir. Atualize a página e tente de novo.',
  titulo: `Escreva um título de ${L.tituloMinimo} a ${L.tituloMaximo} caracteres.`,
  corpo: `Escreva o texto do artigo, com até ${L.corpoMaximo.toLocaleString('pt-BR')} caracteres.`,
  resumo: `O resumo passa de ${L.resumoMaximo} caracteres.`,
  campoDeErro: `Sintomas, causa e solução de contorno têm até ${L.campoDeErroMaximo.toLocaleString('pt-BR')} caracteres cada.`,
  palavrasChave: `Use até ${L.palavrasMaximo} palavras-chave de até ${L.palavraMaxima} caracteres.`,
  /** RN-720. */
  categoriaObrigatoria: 'Escolha uma categoria antes de publicar',
  /** RN-725, RF-284. */
  problemaObrigatorio: 'Ligue o erro conhecido a um problema',
  problemaCancelado: (prb: string) => `O problema ${prb} foi cancelado. Ligue o erro conhecido a outro problema.`,
  /** RN-725. */
  erroConhecidoRepetido: (prb: string, kb: string) => `O ${prb} já tem o erro conhecido ${kb}. Atualize o artigo existente.`,
  erroConhecidoJaPublicado: 'Este problema já tem um erro conhecido publicado. Atualize o artigo existente.',
  erroConhecidoFixo: 'O problema do erro conhecido não muda depois de publicado. Duplique o artigo para ligar a outro problema.',
  portalObrigatorio: 'Escolha ao menos um portal para esta visibilidade.',
  portaisDemais: `Escolha até ${L.portaisMaximo} portais.`,
  /** RN-723. */
  confirmacaoDePublico: (portais: readonly string[]) =>
    `Este artigo ficará visível para qualquer pessoa na internet no portal ${listaEmTexto(portais)}. ` +
    'Confirme que ele não contém nomes, endereços internos, senhas ou dados pessoais.',
  confirmeOPublico: 'Confirme que o artigo pode ficar visível sem login.',
  nadaAPublicar: 'Não há alterações para publicar.',
  /** RN-729. */
  arquivado: 'Este artigo foi arquivado',
  arquivadoNaoMuda: 'Este artigo foi arquivado e não volta a publicado. Use "Duplicar como rascunho" para reaproveitar o texto.',
  semPermissaoParaEditar: 'Você não edita artigos desta categoria.',
  semPermissaoParaPublicar: 'Você não publica artigos desta categoria.',
  semPermissaoParaPublico: 'Só o coordenador do grupo da categoria ou o administrador torna o artigo público.',
  semPermissaoParaErroConhecido: 'Só o coordenador do grupo do problema publica o erro conhecido.',
  semPermissaoParaArquivar: 'Só o autor, o coordenador do grupo da categoria ou o administrador arquiva este artigo.',
  semPermissaoParaArquivarErroConhecido: 'O problema ainda está aberto: só o coordenador do grupo dele arquiva o erro conhecido.',
  semPermissao: 'Você não pode fazer esta mudança neste artigo.',
  versaoInexistente: 'Versão não encontrada.',
  /** Spec 0035, RF-BC05. */
  reverAteForaDaFaixa: 'Escolha uma data de hoje até três anos à frente.',
  /** Spec 0035, RF-BC06. */
  muitasAvaliacoes: 'Muitas respostas em pouco tempo. Espere um minuto e tente de novo.',
  imagemGrande: 'A imagem passa de 3 MB. Reduza e envie de novo.',
  imagemInvalida: 'Envie uma imagem PNG, JPEG, GIF ou WebP.',
  imagensDemais: 'Este artigo já tem o máximo de 200 imagens.',
  muitasImagens: 'Muitas imagens em pouco tempo. Espere e tente de novo.',
  revisaoInexistente: 'Revisão não encontrada.',
  comentarioDaRevisaoLongo: 'O comentário da gravação tem no máximo 300 caracteres.',
  comentarioDaAvaliacaoLongo: 'O comentário tem no máximo 1.000 caracteres.',
  restaurarSoPublicado: 'Só um artigo publicado restaura uma versão.',
  /** RN-728. */
  vinculoSoPublicado: 'Só um artigo publicado se vincula a um registro.',
  tipoNaoVincula: 'Artigos se vinculam a incidentes, itens de requisição e problemas.',
  /** RN-728: o texto da regra. */
  artigoIlegivelNaNota: (referencias: readonly string[]) =>
    `Este artigo é interno e o solicitante não poderá abri-lo: ${listaEmTexto(referencias)}. Tire o link da nota pública.`,
  referenciasDemais: `A nota cita mais de ${L.referenciasMaximo} artigos.`,
  /** RN-760, RN-726. */
  termoDeBusca: `Digite de ${L.termoDeBuscaMinimo} a ${L.termoMaximo} caracteres para buscar.`,
  termoDeSugestao: `Digite ao menos ${L.termoDeSugestaoMinimo} caracteres.`,
  buscaSemCriterio: 'Digite o que procura ou escolha uma categoria.',
  problemaEncerrado: 'O problema está encerrado; não gera erro conhecido.',
  categoria: `Escreva o nome da categoria com até ${L.categoriaNomeMaximo} caracteres.`,
  /** RF-282. */
  categoriaDoisNiveis: 'A categoria pai não pode ser subcategoria, e uma categoria com subcategorias não vira subcategoria.',
  semPermissaoNaCategoria: 'Só o administrador ou o coordenador do grupo dono gerencia esta categoria.',
  falhaDoBanco: 'O serviço está indisponível agora. Tente de novo em instantes.',
} as const;
