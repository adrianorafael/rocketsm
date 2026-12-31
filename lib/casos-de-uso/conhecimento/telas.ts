/**
 * Casos de uso das telas da base de conhecimento (spec 0029, fase A): a
 * lista, as opções do editor, a prévia e a resolução de números de
 * registro. Adaptadores finos sobre lib/dados; o banco decide o que cada
 * pessoa vê (RLS e RPCs).
 */
import 'server-only';
import type { ContextoExecucao } from '@/lib/casos-de-uso/contexto';
import type { FiltrosDaBase, ItemDaBase, OpcoesDoEditor, VersaoInteira } from '@/lib/dados/conhecimento';
import { LIMITES } from '@/lib/dominio/autenticacao';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { renderizarMarkdown, type HtmlSeguro } from '@/lib/dominio/conhecimento/markdown';
import { mapaDosCitados } from './leitura';
import { ARTIGOS_POR_PAGINA, MENSAGEM_DO_TETO_DA_PREVIA, TETO_DA_PREVIA } from '@/lib/dominio/conhecimento/telas';
import { TIPOS_VINCULAVEIS } from '@/lib/dominio/conhecimento/tipos';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';

type Contexto = Pick<ContextoExecucao, 'dados' | 'idCorrelacao' | 'agora'>;

export type FiltrosDaTela = Omit<FiltrosDaBase, 'limite' | 'deslocamento'> & { pagina: number };

/** A lista da TELA-126 pela página da URL, 25 por página. */
export function listarBase(contexto: Contexto, f: FiltrosDaTela): Promise<Resultado<{ total: number; itens: ItemDaBase[] }>> {
  const { pagina, ...filtros } = f;
  return contexto.dados.conhecimento.listarBase({ ...filtros, limite: ARTIGOS_POR_PAGINA, deslocamento: (pagina - 1) * ARTIGOS_POR_PAGINA });
}

/** O que a pessoa pode escolher no editor (categorias, portais e serviços). */
export function opcoesDoEditor(contexto: Contexto): Promise<Resultado<OpcoesDoEditor>> {
  return contexto.dados.conhecimento.opcoesDoEditor();
}

/** A prévia pronta para `ConteudoDoArtigo` (o apelido evita a forma que o CT-O07 lê como conversão de tipo). */
export type HtmlDaPrevia = HtmlSeguro;

export type AvisoDaPrevia = 'conhecimento.previa_limitada' | 'conhecimento.previa_sem_limite';

/**
 * A prévia do texto em edição (RF-CO05). O teto vem antes de tudo (nada é
 * renderizado acima dele); depois o limite por pessoa, que falha fechado.
 * Imagem externa vira link.
 */
export async function previaDoTexto(
  contexto: Contexto & { usuarioId: string }, corpo: string, origemDeImagens: string | null, avisar: (e: AvisoDaPrevia) => void,
): Promise<Resultado<HtmlDaPrevia>> {
  if (corpo.length > TETO_DA_PREVIA) return falha(new ErroDeDominio('entrada_invalida', MENSAGEM_DO_TETO_DA_PREVIA));
  let cabe: boolean;
  try {
    cabe = (await contexto.dados.limite.reservar(LIMITES.previaArtigo, contexto.usuarioId)).cabe;
  } catch {
    avisar('conhecimento.previa_sem_limite');
    return falha(new ErroDeDominio('limite_de_taxa', 'A prévia está indisponível agora. Tente de novo em instantes.'));
  }
  if (!cabe) {
    avisar('conhecimento.previa_limitada');
    return falha(new ErroDeDominio('limite_de_taxa', 'Muitas prévias em pouco tempo. Espere um minuto e tente de novo.'));
  }
  // O link recém-ligado pelo `[[` aparece como link na prévia (spec 0035, RF-BC11).
  const artigos = await mapaDosCitados(contexto, [corpo]);
  return sucesso(renderizarMarkdown(corpo, { imagensExternas: 'link', origemDeImagens, ...(artigos ? { artigos } : {}) }));
}

export type RegistroAchado = { id: number; numero: string; titulo: string };

const naoAchado = () => falha(new ErroDeDominio('nao_encontrado', M.registroNaoEncontrado));
const numeroDeRegistro = (texto: string) => {
  const n = texto.trim().toUpperCase();
  return /^[A-Z]{3,6}\d{7,19}$/.test(n) ? n : null;
};

/**
 * O problema do erro conhecido pelo número (RF-CO09): invisível,
 * inexistente e de outro tipo respondem igual.
 */
export async function acharProblema(contexto: Contexto, numero: string): Promise<Resultado<RegistroAchado>> {
  const n = numeroDeRegistro(numero);
  if (n === null) return naoAchado();
  const r = await contexto.dados.conhecimento.acharRegistroPorNumero(n);
  if (r === null || r.tipo !== 'problema') return naoAchado();
  return sucesso({ id: r.id, numero: r.numero, titulo: r.titulo });
}

/**
 * O registro a vincular pelo número (RF-CO13). Quem não o vê recebe a mesma
 * resposta do inexistente; o tipo só aparece na mensagem de um registro que a
 * pessoa vê.
 */
export async function acharRegistroVinculavel(contexto: Contexto, numero: string): Promise<Resultado<RegistroAchado>> {
  const n = numeroDeRegistro(numero);
  if (n === null) return naoAchado();
  const r = await contexto.dados.conhecimento.acharRegistroPorNumero(n);
  if (r === null) return naoAchado();
  if (!(TIPOS_VINCULAVEIS as readonly string[]).includes(r.tipo)) {
    return falha(new ErroDeDominio('entrada_invalida', M.tipoNaoVincula));
  }
  return sucesso({ id: r.id, numero: r.numero, titulo: r.titulo });
}

/** Uma versão inteira do artigo (RF-CO14), pelo id já lido da pessoa. */
export function lerVersaoDoArtigo(contexto: Contexto, artigoId: number, numeroVersao: number): Promise<Resultado<VersaoInteira>> {
  return contexto.dados.conhecimento.lerVersao(artigoId, numeroVersao);
}
