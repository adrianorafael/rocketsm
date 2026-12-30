/**
 * Leituras das telas do portal do solicitante (spec 0015, RF-T05 a RF-T10,
 * RF-T13). Cada função recebe o contexto da sessão já aceita por
 * `exigirSessao` e devolve o que a página desenha; nenhuma regra de negócio
 * nova: o "pode ver" é a RLS, o "pode pedir" é `formulario_do_item`, e a
 * disponibilidade é `resumirCarrinho` (spec 0007).
 */
import { corAceita, corDoPortal, corNormalizada } from '@/lib/dominio/catalogo/marca';
import { prazoEmTexto } from '@/lib/dominio/catalogo/carrinho';
import type { Definicao } from '@/lib/dominio/catalogo/formulario';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import {
  dataEHora, dataEHoraNoFuso, estadoDe, type FiltroDeSolicitacoes, itensDoPedido, paraQuem, passaNoFiltro, resumoDasRespostas, resumoDosItens,
} from '@/lib/dominio/portal/apresentacao';
import type { CategoriaDoPortal, ItemDaLista } from '@/lib/dados/portal';
import type { FormularioDoItem } from '@/lib/dados/catalogo';
import { resumirCarrinho } from '@/lib/casos-de-uso/catalogo/carrinho';
import type { ContextoCatalogo } from '@/lib/casos-de-uso/catalogo/contexto';

/** Mensagem única para portal, categoria e item fora do alcance (inexistente e invisível são iguais). */
export const NAO_ENCONTRADO = 'Esta página não existe ou não está disponível para você.';

/**
 * Título e texto do 403 (`app/forbidden.tsx` e `app/(acesso)/forbidden.tsx`;
 * revisão da spec 0018, achado 2). Genérico (spec 0019, RF-G14, PEND-208):
 * o texto do link de senha mora só no 403 de `/redefinir-senha`.
 */
export const TITULO_DO_403 = 'Você não pode abrir esta página';
export const TEXTO_DO_403 = 'A sua conta não tem acesso a esta página. Se acha que deveria ter, fale com quem administra o FeedSM na sua empresa.';

/** 403 de `/redefinir-senha` (`app/(acesso)/redefinir-senha/forbidden.tsx`): a sessão não veio de um link de senha recente. */
export const TITULO_DO_403_DA_SENHA = 'Este link não vale mais'; // scan-secrets:allow (texto da página 403, não credencial)
export const TEXTO_DO_403_DA_SENHA = 'O link de criar a senha só pode ser usado uma vez e por 15 minutos. Peça um novo link.'; // scan-secrets:allow (texto da página 403, não credencial)

/** Id numérico de um segmento de rota; o resto é "não encontrado" (divergência 1 da spec). */
export function idDoSegmento(segmento: string): number | null {
  return /^[1-9]\d{0,17}$/.test(segmento) ? Number(segmento) : null;
}

export type Moldura = {
  portalId: number; slug: string; nomePortal: string; nomePessoa: string; linhasNoCarrinho: number;
  /** Spec 0032, seção 17: a cor do portal ou a herdada (`corDoPortal`), só a aceita; null fica com as cores do sistema. */
  corDaMarca: string | null;
  textoBoasVindas: string | null;
};

/**
 * O portal pelo slug, o nome da pessoa e as linhas do carrinho, para a
 * moldura (cabeçalho) de toda página do portal.
 *
 * @returns A moldura, `{ redirecionar }` para o slug atual (301 de slug antigo), ou o erro "não encontrado".
 */
export async function lerMoldura(contexto: ContextoCatalogo, slug: string): Promise<Resultado<Moldura | { redirecionar: string }>> {
  const p = await contexto.dados.catalogo.lerPortal(slug);
  if (!p) return falha(new ErroDeDominio('nao_encontrado', NAO_ENCONTRADO));
  if (p.tipo === 'redirecionar') return sucesso({ redirecionar: p.slug });
  const propria = corNormalizada(p.corPrimaria);
  const [nome, carrinho, daInstalacao] = await Promise.all([
    contexto.dados.portal.lerNomeDaPessoa(contexto.usuarioId),
    contexto.dados.catalogo.lerCarrinho(contexto.usuarioId, p.id),
    // A cor herdada é enfeite: a falha deixa as cores do sistema, sem barrar a página.
    propria ? Promise.resolve(null) : contexto.dados.catalogo.lerCorDaInstalacao().catch(() => null),
  ]);
  const cor = corDoPortal(propria, daInstalacao);
  return sucesso({
    portalId: p.id, slug: p.slug, nomePortal: p.nome, nomePessoa: nome ?? '', linhasNoCarrinho: carrinho?.linhas.length ?? 0,
    corDaMarca: cor && corAceita(cor) ? cor : null, textoBoasVindas: p.textoBoasVindas,
  });
}

/**
 * `/` (SD-027 reduzida, spec 0015, desvio 16): o portal por onde a pessoa
 * entra, destino das saídas do 404 e do erro da raiz (PEND-164).
 *
 * @returns O slug do portal, ou null quando a pessoa não alcança nenhum.
 */
export async function lerPortalDeEntrada(contexto: ContextoCatalogo): Promise<string | null> {
  return contexto.dados.portal.lerPortalDeEntrada();
}

/** TELA-010: categorias com contagem. */
export async function lerInicio(contexto: ContextoCatalogo, portalId: number): Promise<CategoriaDoPortal[]> {
  return contexto.dados.portal.lerCategorias(portalId);
}

/** TELA-013: a categoria e os itens. */
export async function lerCategoria(contexto: ContextoCatalogo, portalId: number, segmento: string): Promise<Resultado<{ categoria: CategoriaDoPortal; itens: ItemDaLista[] }>> {
  const id = idDoSegmento(segmento);
  const r = id === null ? null : await contexto.dados.portal.lerCategoria(portalId, id);
  return r ? sucesso(r) : falha(new ErroDeDominio('nao_encontrado', NAO_ENCONTRADO));
}

export type ItemParaTela = FormularioDoItem & { prazoTexto: string | null; categoria: { id: number; nome: string } | null };

/** TELA-014: o formulário vigente, o prazo típico em texto e a categoria do item no portal (migalha). */
export async function lerItem(contexto: ContextoCatalogo, portalId: number, segmento: string): Promise<Resultado<ItemParaTela>> {
  const id = idDoSegmento(segmento);
  if (id === null) return falha(new ErroDeDominio('nao_encontrado', NAO_ENCONTRADO));
  const [f, categoria] = await Promise.all([
    contexto.dados.catalogo.lerFormulario(id),
    contexto.dados.portal.lerCategoriaDoItem(portalId, id),
  ]);
  return f ? sucesso({ ...f, prazoTexto: prazoEmTexto(f.prazo), categoria }) : falha(new ErroDeDominio('nao_encontrado', NAO_ENCONTRADO));
}

export type LinhaParaTela = {
  id: number;
  itemId: number;
  nome: string;
  itens: number;
  /** Quem recebe: nesta spec, só a própria pessoa (PEND-120). */
  paraVoce: boolean;
  resumo: string | null;
  prazo: string | null;
  disponivel: boolean;
  aviso: string | null;
};
export type CarrinhoParaTela = { carrinhoId: number | null; linhas: LinhaParaTela[] };

/**
 * TELA-015: linhas com nome, resumo das respostas, prazo e disponibilidade.
 * A definição vem de `formulario_do_item` (uma leitura por item distinto),
 * só para o resumo; o item que a pessoa não vê mais sai sem resumo.
 */
export async function lerCarrinhoParaTela(contexto: ContextoCatalogo, portalId: number): Promise<Resultado<CarrinhoParaTela>> {
  const resumo = await resumirCarrinho(contexto, portalId);
  if (!resumo.ok) return resumo;
  const { carrinhoId, linhas } = resumo.valor;
  if (carrinhoId === null || linhas.length === 0) return sucesso({ carrinhoId, linhas: [] });
  const [carrinho, detalhes] = await Promise.all([
    contexto.dados.catalogo.lerCarrinho(contexto.usuarioId, portalId),
    contexto.dados.portal.lerDetalhesDasLinhas(carrinhoId),
  ]);
  const definicoes = new Map<number, Definicao | null>();
  for (const itemId of new Set(detalhes.map((d) => d.itemId))) {
    definicoes.set(itemId, (await contexto.dados.catalogo.lerFormulario(itemId))?.definicao ?? null);
  }
  const forma = new Map((carrinho?.linhas ?? []).map((l) => [l.id, l]));
  const detalhe = new Map(detalhes.map((d) => [d.id, d]));
  return sucesso({
    carrinhoId,
    linhas: linhas.map((l) => {
      const d = detalhe.get(l.linha);
      const f = forma.get(l.linha);
      const itens = f ? (f.porPessoa ? f.beneficiarios.length : f.quantidade) : 1;
      return {
        id: l.linha,
        itemId: l.item,
        nome: d?.nome ?? 'Item fora do catálogo',
        itens,
        paraVoce: f ? f.beneficiarios.every((b) => b === contexto.usuarioId) : true,
        resumo: d ? resumoDasRespostas(definicoes.get(l.item) ?? null, d.respostas) : null,
        prazo: l.prazo,
        disponivel: l.disponivel,
        aviso: l.aviso,
      };
    }),
  });
}

export const TAMANHO_DA_PAGINA = 20;

export type CartaoDeSolicitacao = { numero: string; titulo: string; estado: string; rotuloDoEstado: string; resumo: string | null };
export type SolicitacoesParaTela = {
  contagem: Record<FiltroDeSolicitacoes, number>;
  cartoes: CartaoDeSolicitacao[];
  pagina: number;
  paginas: number;
  total: number;
  primeiro: number;
  ultimo: number;
};

/**
 * TELA-017: filtro, contagem por aba, página de 20 e o resumo dos itens de
 * cada REQ. Página além da última volta para a última.
 */
export async function lerSolicitacoes(contexto: ContextoCatalogo, filtro: FiltroDeSolicitacoes, pagina: number, portalId: number): Promise<SolicitacoesParaTela> {
  const todos = await contexto.dados.portal.lerMinhasSolicitacoes(contexto.usuarioId, portalId);
  const contagem = {
    abertas: todos.filter((r) => passaNoFiltro(r.estado, 'abertas')).length,
    concluidas: todos.filter((r) => passaNoFiltro(r.estado, 'concluidas')).length,
    todas: todos.length,
  };
  const filtrados = todos.filter((r) => passaNoFiltro(r.estado, filtro));
  const paginas = Math.max(1, Math.ceil(filtrados.length / TAMANHO_DA_PAGINA));
  const atual = Math.min(pagina, paginas);
  const daPagina = filtrados.slice((atual - 1) * TAMANHO_DA_PAGINA, atual * TAMANHO_DA_PAGINA);
  const estados = await contexto.dados.portal.lerEstadosDosItens(daPagina.filter((r) => r.tipo === 'requisicao').map((r) => r.id));
  const primeiro = daPagina.length === 0 ? 0 : (atual - 1) * TAMANHO_DA_PAGINA + 1;
  return {
    contagem,
    cartoes: daPagina.map((r) => ({
      numero: r.numero,
      titulo: r.titulo,
      estado: r.estado,
      rotuloDoEstado: estadoDe(r.estado).rotulo,
      resumo: r.tipo === 'requisicao' ? resumoDosItens(estados.get(r.id) ?? []) : null,
    })),
    pagina: atual,
    paginas,
    total: filtrados.length,
    primeiro,
    ultimo: primeiro === 0 ? 0 : primeiro + daPagina.length - 1,
  };
}

/** Número de REQ aceito no segmento da TELA-018; o resto é "não encontrado". */
const NUMERO_DE_PEDIDO = /^REQ\d{4,10}$/;

export type ItemDoPedidoParaTela = { numero: string; titulo: string; estado: string; paraQuem: string | null };
export type PedidoParaTela = {
  /** O id da REQ, para a prévia e o cancelamento da TELA-038 (spec 0025). */
  id: number;
  numero: string;
  /** A pessoa é a solicitante (só ela vê "Cancelar pedido", RF-O23). */
  souSolicitante: boolean;
  estado: string;
  pedidoPor: string;
  enviadoEm: string | null;
  itens: ItemDoPedidoParaTela[];
  resumoDosItens: string;
};

/**
 * TELA-018 só de leitura (spec 0018, RF-E12): a REQ, os itens com estado e
 * para quem, e o resumo. "Minhas solicitações" mostra só o que é da pessoa
 * (revisão da spec 0018, achado 8): a REQ precisa ser deste portal e a
 * pessoa, a solicitante ou a beneficiária de algum item, como a lista. A REQ
 * que a RLS mostra a atendente, gestor, administrador ou auditor fica para o
 * espaço de trabalho deles. Número que não é de REQ, REQ que a RLS esconde,
 * de outro portal ou de outra pessoa dão a mesma resposta de não encontrado
 * (RN-006).
 *
 * @param nomePessoa - Nome da moldura, para "Carla Mendes (você)".
 * @param portalId - O portal da moldura.
 * @param fuso - O fuso da pessoa (spec 0025, RF-O22); sem ele, o de Brasília.
 */
export async function lerPedidoParaTela(
  contexto: ContextoCatalogo, numero: string, nomePessoa: string, portalId: number, fuso: string | null = null,
): Promise<Resultado<PedidoParaTela>> {
  if (!NUMERO_DE_PEDIDO.test(numero)) return falha(new ErroDeDominio('nao_encontrado', NAO_ENCONTRADO));
  const lido = await contexto.dados.portal.lerPedido(numero, portalId);
  if (!lido) return falha(new ErroDeDominio('nao_encontrado', NAO_ENCONTRADO));
  const { pedido, itens } = lido;
  const daPessoa = pedido.solicitanteId === contexto.usuarioId || itens.some((i) => i.beneficiarioId === contexto.usuarioId);
  if (!daPessoa) return falha(new ErroDeDominio('nao_encontrado', NAO_ENCONTRADO));
  return sucesso({
    id: pedido.id,
    numero: pedido.numero,
    souSolicitante: pedido.solicitanteId === contexto.usuarioId,
    estado: pedido.estado,
    pedidoPor: paraQuem(pedido.solicitanteId, contexto.usuarioId, nomePessoa) ?? 'Outra pessoa',
    enviadoEm: fuso === null ? dataEHora(pedido.criadoEm) : dataEHoraNoFuso(pedido.criadoEm, fuso),
    itens: itens.map((i) => ({ numero: i.numero, titulo: i.titulo, estado: i.estado, paraQuem: paraQuem(i.beneficiarioId, contexto.usuarioId, nomePessoa) })),
    resumoDosItens: itensDoPedido(itens.map((i) => i.estado)),
  });
}
