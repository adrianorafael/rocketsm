/**
 * Leituras das telas do portal do solicitante (spec 0015, RF-T13). Só a
 * Data API com a RLS da sessão (publishable key e cookies): nenhuma RPC
 * nova, nenhuma migração. As políticas que respondem por cada leitura estão
 * na seção 6 da spec.
 *
 * Conferido em @supabase/postgrest-js (dentro de supabase-js 2.120.0,
 * dist/index.d.mts): `select(colunas)`, `eq`, `in`, `order(coluna, { ascending })`,
 * `limit(n)` e `maybeSingle()`; filtro em recurso embutido por
 * `eq('recurso.coluna', valor)` com `!inner` no select. 2026-12-11. O
 * comportamento do PostgREST real (embutido `!inner` sob a RLS) fica a
 * verificar num projeto (CT-T09).
 */
import 'server-only';
import { z } from 'zod';
import { FalhaDeDependencia, type Resultado, sucesso } from '@/lib/dominio/erros';
import { chamarRpc, type ClienteRpc, formato, type Traducao, traducoesPadrao } from './rpc';

type Resposta = { data: unknown; error: unknown };
/** O mínimo do construtor de consulta que este módulo usa. */
export type ConsultaDoPortal = PromiseLike<Resposta> & {
  eq(coluna: string, valor: unknown): ConsultaDoPortal;
  in(coluna: string, valores: readonly unknown[]): ConsultaDoPortal;
  order(coluna: string, opcoes: { ascending: boolean }): ConsultaDoPortal;
  limit(n: number): ConsultaDoPortal;
  maybeSingle(): PromiseLike<Resposta>;
};
/**
 * O cliente visto por este módulo. `from` devolve `unknown` pelo mesmo motivo
 * de lib/dados/catalogo.ts (TS2589); `tabela()` estreita.
 */
export type ClientePortal = { from(tabela: string): unknown };

type Tabela = 'portais' | 'categorias_catalogo' | 'itens_catalogo_portais' | 'itens_carrinho' | 'tarefas' | 'itens_requisicao' | 'perfis'
  | 'servicos' | 'motivos_cancelamento';

function consulta(cliente: ClientePortal, nome: Tabela, colunas: string): ConsultaDoPortal {
  return (cliente.from(nome) as { select(c: string): ConsultaDoPortal }).select(colunas);
}

/** Teto de linhas por leitura de lista; acima disso a tela mostra os mais recentes (desvio 3 da spec). */
export const TETO_DA_LISTA = 500;

async function ler<S extends z.ZodType>(esquema: S, p: () => PromiseLike<Resposta>): Promise<z.infer<S>> {
  let r: Resposta;
  try {
    r = await p();
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (r.error) throw new FalhaDeDependencia('banco', r.error);
  const v = esquema.safeParse(r.data);
  if (!v.success) throw new FalhaDeDependencia('banco', v.error);
  return v.data;
}

// ---------------------------------------------------------------------
// Portal de entrada (`/`, SD-027 reduzida; spec 0015, desvio 16)
// ---------------------------------------------------------------------

const PortalDeEntrada = z.object({ slug: z.string(), padrao: z.boolean() });

/**
 * O portal ativo por onde a pessoa entra: o padrão, se ela o alcança; senão o
 * primeiro por nome (RLS `portais_select`: só os que ela alcança).
 *
 * Duas chamadas de `order` somam critérios (`order=padrao.desc,nome.asc`):
 * conferido em @supabase/postgrest-js, dist/index.mjs, `order()` concatena ao
 * `order` existente, 2026-12-11.
 *
 * @returns O slug, ou null quando a pessoa não alcança nenhum portal ativo.
 * @throws FalhaDeDependencia quando o banco falha ou o formato não confere.
 */
export async function lerPortalDeEntrada(cliente: ClientePortal): Promise<string | null> {
  const linhas = await ler(z.array(PortalDeEntrada), () =>
    consulta(cliente, 'portais', 'slug, padrao').eq('ativo', true).order('padrao', { ascending: false }).order('nome', { ascending: true }).limit(1));
  return linhas[0]?.slug ?? null;
}

// ---------------------------------------------------------------------
// Categorias e itens (TELA-010, TELA-013)
// ---------------------------------------------------------------------

const Categoria = z.object({ id: z.number().int(), nome: z.string(), descricao: z.string().nullable(), icone: z.string().nullable(), ordem: z.number().int() });
const ItemNoPortal = z.object({
  item_catalogo_id: z.number().int(),
  itens_catalogo: z.object({ id: z.number().int(), nome: z.string(), descricao_curta: z.string().nullable(), categoria_id: z.number().int().nullable() }),
});

export type CategoriaDoPortal = { id: number; nome: string; descricao: string | null; icone: string | null; quantidade: number };
export type ItemDaLista = { id: number; nome: string; descricaoCurta: string | null };

/** Itens que a pessoa vê no portal (RLS de `itens_catalogo` no `!inner`). */
async function itensVisiveis(cliente: ClientePortal, portalId: number) {
  return ler(z.array(ItemNoPortal), () =>
    consulta(cliente, 'itens_catalogo_portais', 'item_catalogo_id, itens_catalogo!inner(id, nome, descricao_curta, categoria_id)')
      .eq('portal_id', portalId)
      .limit(TETO_DA_LISTA));
}

/**
 * Categorias ativas do portal com ao menos um item visível, na ordem do
 * administrador, com a contagem (RF-005).
 *
 * @throws FalhaDeDependencia quando o banco falha ou o formato não confere.
 */
export async function lerCategorias(cliente: ClientePortal, portalId: number): Promise<CategoriaDoPortal[]> {
  const [categorias, itens] = await Promise.all([
    ler(z.array(Categoria), () =>
      consulta(cliente, 'categorias_catalogo', 'id, nome, descricao, icone, ordem').eq('portal_id', portalId).eq('ativo', true).order('ordem', { ascending: true })),
    itensVisiveis(cliente, portalId),
  ]);
  const porCategoria = new Map<number, number>();
  for (const i of itens) {
    const c = i.itens_catalogo.categoria_id;
    if (c !== null) porCategoria.set(c, (porCategoria.get(c) ?? 0) + 1);
  }
  return categorias
    .map((c) => ({ id: c.id, nome: c.nome, descricao: c.descricao, icone: c.icone, quantidade: porCategoria.get(c.id) ?? 0 }))
    .filter((c) => c.quantidade > 0);
}

/**
 * A categoria (ativa, do portal) e os itens visíveis dela, por nome.
 *
 * @returns null quando a categoria não existe, é de outro portal ou está inativa.
 */
export async function lerCategoria(cliente: ClientePortal, portalId: number, categoriaId: number): Promise<{ categoria: CategoriaDoPortal; itens: ItemDaLista[] } | null> {
  const [linha, itens] = await Promise.all([
    ler(Categoria.nullable(), () =>
      consulta(cliente, 'categorias_catalogo', 'id, nome, descricao, icone, ordem').eq('id', categoriaId).eq('portal_id', portalId).eq('ativo', true).maybeSingle()),
    itensVisiveis(cliente, portalId),
  ]);
  if (!linha) return null;
  const daCategoria = itens
    .filter((i) => i.itens_catalogo.categoria_id === categoriaId)
    .map((i) => ({ id: i.itens_catalogo.id, nome: i.itens_catalogo.nome, descricaoCurta: i.itens_catalogo.descricao_curta }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return { categoria: { id: linha.id, nome: linha.nome, descricao: linha.descricao, icone: linha.icone, quantidade: daCategoria.length }, itens: daCategoria };
}

const ItemComCategoria = z.object({ itens_catalogo: z.object({ categoria_id: z.number().int().nullable() }) });

/**
 * A categoria ativa do item neste portal, para a migalha da TELA-014
 * (revisão das telas, achado 7). Duas leituras simples sob a RLS: o item no
 * portal e a categoria do portal.
 *
 * @returns Id e nome da categoria, ou null quando o item não tem categoria ativa no portal.
 */
export async function lerCategoriaDoItem(cliente: ClientePortal, portalId: number, itemId: number): Promise<{ id: number; nome: string } | null> {
  const [vinculo] = await ler(z.array(ItemComCategoria), () =>
    consulta(cliente, 'itens_catalogo_portais', 'itens_catalogo!inner(categoria_id)').eq('portal_id', portalId).eq('item_catalogo_id', itemId).limit(1));
  const categoriaId = vinculo?.itens_catalogo.categoria_id ?? null;
  if (categoriaId === null) return null;
  const c = await ler(Categoria.nullable(), () =>
    consulta(cliente, 'categorias_catalogo', 'id, nome, descricao, icone, ordem').eq('id', categoriaId).eq('portal_id', portalId).eq('ativo', true).maybeSingle());
  return c ? { id: c.id, nome: c.nome } : null;
}

// ---------------------------------------------------------------------
// Carrinho (TELA-015): nome do item e respostas de cada linha
// ---------------------------------------------------------------------

const LinhaComItem = z.object({
  id: z.number().int(),
  item_catalogo_id: z.number().int(),
  quantidade: z.number().int(),
  respostas: z.record(z.string(), z.unknown()),
  itens_catalogo: z.object({ nome: z.string() }).nullable(),
});
export type DetalheDaLinha = { id: number; itemId: number; nome: string | null; respostas: Record<string, unknown> };

/** Nome do item e respostas de cada linha do carrinho (RLS: só o próprio carrinho). */
export async function lerDetalhesDasLinhas(cliente: ClientePortal, carrinhoId: number): Promise<DetalheDaLinha[]> {
  const linhas = await ler(z.array(LinhaComItem), () =>
    consulta(cliente, 'itens_carrinho', 'id, item_catalogo_id, quantidade, respostas, itens_catalogo(nome)').eq('carrinho_id', carrinhoId));
  return linhas.map((l) => ({ id: l.id, itemId: l.item_catalogo_id, nome: l.itens_catalogo?.nome ?? null, respostas: l.respostas }));
}

// ---------------------------------------------------------------------
// Minhas solicitações (TELA-017, RF-015)
// ---------------------------------------------------------------------

const Registro = z.object({
  id: z.number().int(),
  numero: z.string(),
  tipo: z.enum(['requisicao', 'item_requisicao', 'incidente']),
  estado: z.string(),
  titulo: z.string(),
  criado_em: z.string(),
  pai_id: z.number().int().nullable(),
});
const ItemComTarefa = z.object({ id: z.number().int(), tarefas: Registro });
const Filho = z.object({ pai_id: z.number().int(), estado: z.string() });

export type RegistroDoSolicitante = { id: number; numero: string; tipo: 'requisicao' | 'item_requisicao' | 'incidente'; estado: string; titulo: string; criadoEm: string; paiId: number | null };
const COLUNAS_DO_REGISTRO = 'id, numero, tipo, estado, titulo, criado_em, pai_id';

function registro(r: z.infer<typeof Registro>): RegistroDoSolicitante {
  return { id: r.id, numero: r.numero, tipo: r.tipo, estado: r.estado, titulo: r.titulo, criadoEm: r.criado_em, paiId: r.pai_id };
}

const Proprio = Registro.extend({ portal_id: z.number().int().nullable() });

/**
 * REQ e INC de que a pessoa é solicitante e RITM de que é beneficiária, os
 * mais recentes primeiro (até `TETO_DA_LISTA` de cada fonte). Nunca SCTASK:
 * o tipo é filtrado aqui e a RLS esconde o resto. A REQ só entra no portal
 * em que foi pedida (`portal_id`, revisão da spec 0018, achado 8; P-246): o
 * detalhe (TELA-018) só abre a REQ do próprio portal, e o cartão não pode
 * levar a um "não encontrado". INC e RITM de outra pessoa aparecem em todo
 * portal, como antes (o detalhe deles ainda não lê nada).
 */
export async function lerMinhasSolicitacoes(cliente: ClientePortal, usuarioId: string, portalId: number): Promise<RegistroDoSolicitante[]> {
  const [proprios, beneficiario] = await Promise.all([
    ler(z.array(Proprio), () =>
      consulta(cliente, 'tarefas', `${COLUNAS_DO_REGISTRO}, portal_id`)
        .eq('solicitante_id', usuarioId)
        .in('tipo', ['requisicao', 'incidente'])
        .order('criado_em', { ascending: false })
        .limit(TETO_DA_LISTA)),
    ler(z.array(ItemComTarefa), () =>
      consulta(cliente, 'itens_requisicao', `id, tarefas!inner(${COLUNAS_DO_REGISTRO}, solicitante_id)`)
        .eq('beneficiario_id', usuarioId)
        .limit(TETO_DA_LISTA)),
  ]);
  // O RITM de um pedido próprio já aparece dentro da REQ (de qualquer portal); só entra o de pedido de outra pessoa.
  const meus = new Set(proprios.map((r) => r.id));
  const doPortal = proprios.filter((r) => r.tipo !== 'requisicao' || r.portal_id === portalId);
  const deOutros = beneficiario.map((i) => i.tarefas).filter((t) => t.tipo === 'item_requisicao' && (t.pai_id === null || !meus.has(t.pai_id)));
  return [...doPortal, ...deOutros].map(registro).sort((a, b) => (a.criadoEm < b.criadoEm ? 1 : a.criadoEm > b.criadoEm ? -1 : 0));
}

/** Estados dos RITM das REQ indicadas, agrupados pela REQ. */
export async function lerEstadosDosItens(cliente: ClientePortal, requisicoes: readonly number[]): Promise<Map<number, string[]>> {
  const mapa = new Map<number, string[]>();
  if (requisicoes.length === 0) return mapa;
  const filhos = await ler(z.array(Filho), () =>
    consulta(cliente, 'tarefas', 'pai_id, estado').in('pai_id', requisicoes).eq('tipo', 'item_requisicao').limit(TETO_DA_LISTA));
  for (const f of filhos) mapa.set(f.pai_id, [...(mapa.get(f.pai_id) ?? []), f.estado]);
  return mapa;
}

// ---------------------------------------------------------------------
// Detalhe do pedido (TELA-018; spec 0018, RF-E12)
// ---------------------------------------------------------------------

const Pedido = Registro.extend({ solicitante_id: z.string() });
const ItemDoPedido = z.object({ id: z.number().int(), numero: z.string(), estado: z.string(), titulo: z.string() });
const Beneficiario = z.object({ id: z.number().int(), beneficiario_id: z.string() });

export type ItemDoPedidoLido = { numero: string; titulo: string; estado: string; beneficiarioId: string | null };
export type PedidoLido = { pedido: RegistroDoSolicitante & { solicitanteId: string }; itens: ItemDoPedidoLido[] };

/**
 * A REQ pelo número, do portal indicado, e os RITM dela, em ordem de número.
 * A RLS decide o que a pessoa vê, e o portal filtra mais (revisão da spec
 * 0018, achado 8): REQ de outro portal volta `null` como a inexistente
 * (RN-006). Quem é solicitante ou beneficiário confere o caso de uso. O
 * beneficiário vem de `itens_requisicao`; item que a RLS não mostra fica
 * sem beneficiário.
 */
export async function lerPedido(cliente: ClientePortal, numero: string, portalId: number): Promise<PedidoLido | null> {
  const r = await ler(Pedido.nullable(), () =>
    consulta(cliente, 'tarefas', `${COLUNAS_DO_REGISTRO}, solicitante_id`).eq('numero', numero).eq('tipo', 'requisicao').eq('portal_id', portalId).maybeSingle());
  if (!r) return null;
  const filhos = await ler(z.array(ItemDoPedido), () =>
    consulta(cliente, 'tarefas', 'id, numero, estado, titulo').eq('pai_id', r.id).eq('tipo', 'item_requisicao').order('numero', { ascending: true }).limit(TETO_DA_LISTA));
  const beneficiarios = filhos.length === 0
    ? []
    : await ler(z.array(Beneficiario), () => consulta(cliente, 'itens_requisicao', 'id, beneficiario_id').in('id', filhos.map((f) => f.id)));
  const de = new Map(beneficiarios.map((b) => [b.id, b.beneficiario_id]));
  return {
    pedido: { ...registro(r), solicitanteId: r.solicitante_id },
    itens: filhos.map((f) => ({ numero: f.numero, titulo: f.titulo, estado: f.estado, beneficiarioId: de.get(f.id) ?? null })),
  };
}

// ---------------------------------------------------------------------
// A própria pessoa (boas-vindas, avatar)
// ---------------------------------------------------------------------

const Perfil = z.object({ nome: z.string(), nome_exibicao: z.string().nullable() });

/** Nome de exibição da pessoa da sessão (RLS `perfis_select`: o próprio). */
export async function lerNomeDaPessoa(cliente: ClientePortal, usuarioId: string): Promise<string | null> {
  const p = await ler(Perfil.nullable(), () => consulta(cliente, 'perfis', 'nome, nome_exibicao').eq('id', usuarioId).maybeSingle());
  if (!p) return null;
  return p.nome_exibicao?.trim() || p.nome;
}

// ---------------------------------------------------------------------
// Spec 0025: busca, base, relato, INC do solicitante, prévia e demonstração.
// RPCs de forma fixa (migrações 20261227100000 a 20261227100300), lidas por
// esquema estrito: chave nova numa RPC exige a chave aqui no mesmo commit.
// ---------------------------------------------------------------------

const Numero = z.number().int();
const Texto = z.string();

const ResultadoDaBusca = z.strictObject({
  servicos: z.array(z.strictObject({ id: Numero, nome: Texto, descricao_curta: Texto.nullable() })),
  artigos: z.array(z.strictObject({ numero: Texto, slug: Texto, titulo: Texto, resumo: Texto.nullable() })),
  total_servicos: Numero,
  total_artigos: Numero,
  registro: z.strictObject({ numero: Texto }).nullable(),
});
export type ResultadoDaBuscaNoPortal = {
  servicos: { id: number; nome: string; descricaoCurta: string | null }[];
  artigos: { numero: string; slug: string; titulo: string; resumo: string | null }[];
  totalServicos: number;
  totalArtigos: number;
  registro: string | null;
};

const ListaDaBase = z.strictObject({
  artigos: z.array(z.strictObject({
    numero: Texto, slug: Texto, titulo: Texto, resumo: Texto.nullable(), erro_conhecido: z.boolean(),
    categoria_id: Numero.nullable(), categoria: Texto.nullable(), revisado_em: Texto.nullable(), minutos_de_leitura: Numero,
  })),
  total: Numero,
});
export type ArtigoDaBase = {
  numero: string; slug: string; titulo: string; resumo: string | null; erroConhecido: boolean;
  categoriaId: number | null; categoria: string | null; revisadoEm: string | null; minutosDeLeitura: number;
};

const Relatado = z.strictObject({
  id: Numero, numero: Texto, estado: Texto, versao: Numero, primeira_resposta_em: Texto.nullable(), fuso: Texto,
});
export type Relatado = { id: number; numero: string; primeiraRespostaEm: string | null; fuso: string };

/** Tipos do andamento: a lista fechada de M4 (tipo novo entra lá e aqui juntos). */
export const TIPOS_DO_ANDAMENTO = [
  'aberto', 'reaberto', 'em_atendimento', 'aguardando_voce', 'em_espera', 'resolvido', 'fechado', 'cancelado', 'mensagem',
] as const;

const IncidenteLido = z.strictObject({
  id: Numero,
  numero: Texto,
  estado: Texto,
  motivo_espera_do_solicitante: z.enum(['aguardando_voce', 'outro']).nullable(),
  titulo: Texto,
  descricao: Texto.nullable(),
  urgencia: Texto.nullable(),
  servico: Texto.nullable(),
  criado_em: Texto,
  resolvido_em: Texto.nullable(),
  fechado_em: Texto.nullable(),
  versao: Numero,
  reaberturas: Numero,
  demonstracao: z.boolean(),
  equipe: Texto.nullable(),
  responsavel: Texto.nullable(),
  resolucao: z.strictObject({ codigo: Texto.nullable(), texto: Texto.nullable(), responder_ate: Texto.nullable() }).nullable(),
  cancelamento: z.strictObject({ motivo: Texto.nullable(), observacao: Texto.nullable() }).nullable(),
  prazo: z.strictObject({
    situacao: z.enum(['em_curso', 'pausado']), previsto_em: Texto.nullable(), aguardando_voce: z.boolean(),
  }).nullable(),
  notas: z.array(z.strictObject({
    id: Numero, autor: z.enum(['voce', 'atendimento', 'participante', 'sistema']), nome: Texto.nullable(),
    criado_em: Texto, editada: z.boolean(), corpo: Texto,
  })),
  andamento: z.array(z.strictObject({ tipo: z.enum(TIPOS_DO_ANDAMENTO), texto: Texto, criado_em: Texto })),
  acoes: z.strictObject({
    pode_escrever: z.boolean(), pode_responder: z.boolean(), pode_cancelar: z.boolean(), pode_relatar_de_novo: z.boolean(),
  }),
  fuso: Texto,
});
export type IncidenteDoSolicitante = z.infer<typeof IncidenteLido>;

const Previa = z.strictObject({
  aberta: z.boolean(),
  itens: z.array(z.strictObject({ numero: Texto, titulo: Texto, para_voce: z.boolean(), sera_cancelado: z.boolean() })),
});
export type PreviaDoCancelamento = { aberta: boolean; itens: { numero: string; titulo: string; paraVoce: boolean; seraCancelado: boolean }[] };

const MENSAGENS_DO_PORTAL = {
  semPermissao: 'Você não pode fazer isso.',
  naoEncontrado: 'Este portal não está disponível para você.',
  conflitoDeVersao: 'Este registro mudou enquanto você respondia. Confira e tente de novo.',
  regraViolada: 'Não foi possível relacionar ao registro antigo. Envie sem ele ou volte ao registro.',
  entradaInvalida: 'Confira os campos e tente de novo.',
} as const;
const PADRAO_DO_PORTAL = traducoesPadrao(MENSAGENS_DO_PORTAL);
const OCUPADO: Traducao = { codigo: 'limite_de_taxa', mensagem: 'Não foi possível enviar agora. Tente de novo em alguns segundos.' };

/**
 * TELA-012 (M1): serviços e artigos do portal sob a RLS e o registro pelo
 * número, só quando é da pessoa. `22023` (termo, faixa ou portal) vira
 * `entrada_invalida`.
 */
export async function buscarNoPortal(
  cliente: ClienteRpc, portalId: number, termo: string, tipo: 'servicos' | 'artigos' | null, limite: number, deslocamento: number,
): Promise<Resultado<ResultadoDaBuscaNoPortal>> {
  const r = await chamarRpc(cliente, 'buscar_no_portal', {
    p_portal_id: portalId, p_termo: termo, p_tipo: tipo, p_limite: limite, p_deslocamento: deslocamento,
  }, PADRAO_DO_PORTAL);
  if (!r.ok) return r;
  const b = formato(ResultadoDaBusca, r.valor);
  return sucesso({
    servicos: b.servicos.map((s) => ({ id: s.id, nome: s.nome, descricaoCurta: s.descricao_curta })),
    artigos: b.artigos,
    totalServicos: b.total_servicos,
    totalArtigos: b.total_artigos,
    registro: b.registro?.numero ?? null,
  });
}

/** TELA-020 (M2): artigos publicados do portal, com total e tempo de leitura. */
export async function listarArtigosDoPortal(
  cliente: ClienteRpc, portalId: number, termo: string | null, categoriaId: number | null, limite: number, deslocamento: number,
): Promise<Resultado<{ artigos: ArtigoDaBase[]; total: number }>> {
  const r = await chamarRpc(cliente, 'listar_artigos_do_portal', {
    p_portal_id: portalId, p_termo: termo, p_categoria_id: categoriaId, p_limite: limite, p_deslocamento: deslocamento,
  }, PADRAO_DO_PORTAL);
  if (!r.ok) return r;
  const l = formato(ListaDaBase, r.valor);
  return sucesso({
    total: l.total,
    artigos: l.artigos.map((a) => ({
      numero: a.numero, slug: a.slug, titulo: a.titulo, resumo: a.resumo, erroConhecido: a.erro_conhecido,
      categoriaId: a.categoria_id, categoria: a.categoria, revisadoEm: a.revisado_em, minutosDeLeitura: a.minutos_de_leitura,
    })),
  });
}

export type RelatoAGravar = {
  portalId: number; titulo: string; descricao: string; urgencia: string; servicoId: number | null; relacionado: string | null;
};

/**
 * TELA-019 (M3). `54000` é o limite de 30 por minuto; `55P03` e `25000`, a
 * trava do limite ocupada ou a transação fora de READ COMMITTED (mesma
 * faixa, "tente de novo em alguns segundos"); com relacionado, `P0002` e
 * `23514` dizem que o vínculo não serve.
 */
export async function relatarProblema(cliente: ClienteRpc, r: RelatoAGravar, idCorrelacao: string): Promise<Resultado<Relatado>> {
  const vinculo: Traducao = { codigo: 'regra_violada', mensagem: MENSAGENS_DO_PORTAL.regraViolada };
  const res = await chamarRpc(cliente, 'relatar_problema', {
    p_portal_id: r.portalId, p_titulo: r.titulo, p_descricao: r.descricao, p_urgencia: r.urgencia,
    p_servico_id: r.servicoId, p_relacionado_numero: r.relacionado, p_id_correlacao: idCorrelacao,
  }, PADRAO_DO_PORTAL, {
    '54000': { codigo: 'limite_de_taxa', mensagem: 'Muitas solicitações em pouco tempo. Aguarde um minuto.' },
    '55P03': OCUPADO,
    '25000': OCUPADO,
    ...(r.relacionado === null ? {} : { P0002: vinculo, '23514': vinculo }),
  });
  if (!res.ok) return res;
  const g = formato(Relatado, res.valor);
  return sucesso({ id: g.id, numero: g.numero, primeiraRespostaEm: g.primeira_resposta_em, fuso: g.fuso });
}

/**
 * TELA-037 (M4): o INC pelo número, só para a solicitante; `null` para
 * qualquer recusa (a função nunca é oráculo).
 */
export async function lerIncidenteDoSolicitante(cliente: ClienteRpc, numero: string): Promise<IncidenteDoSolicitante | null> {
  const r = await chamarRpc(cliente, 'ler_incidente_do_solicitante', { p_numero: numero }, {});
  if (!r.ok) throw new FalhaDeDependencia('banco', r.erro);
  return formato(IncidenteLido.nullable(), r.valor);
}

/**
 * Spec 0024 (RF-IN14): os ids das notas do INC gravadas com formatação, com
 * as mesmas recusas da leitura do INC (`null` para qualquer uma).
 */
export async function lerFormatosDasNotas(cliente: ClienteRpc, numero: string): Promise<number[]> {
  const r = await chamarRpc(cliente, 'formatos_das_notas_do_incidente', { p_numero: numero }, {});
  if (!r.ok) throw new FalhaDeDependencia('banco', r.erro);
  return formato(z.strictObject({ ids: z.array(Numero) }).nullable(), r.valor)?.ids ?? [];
}

/** TELA-038 (M4): o que o cancelamento faria em cada item; `null` para qualquer recusa. */
export async function previaDoCancelamento(cliente: ClienteRpc, requisicaoId: number): Promise<PreviaDoCancelamento | null> {
  const r = await chamarRpc(cliente, 'previa_do_cancelamento_do_pedido', { p_requisicao_id: requisicaoId }, {});
  if (!r.ok) throw new FalhaDeDependencia('banco', r.erro);
  const p = formato(Previa.nullable(), r.valor);
  return p === null ? null : {
    aberta: p.aberta,
    itens: p.itens.map((i) => ({ numero: i.numero, titulo: i.titulo, paraVoce: i.para_voce, seraCancelado: i.sera_cancelado })),
  };
}

/** TELA-036 (M4): há lote de demonstração ativo. */
export async function modoDemonstracaoAtivo(cliente: ClienteRpc): Promise<boolean> {
  const r = await chamarRpc(cliente, 'modo_demonstracao_ativo', {}, {});
  if (!r.ok) throw new FalhaDeDependencia('banco', r.erro);
  return formato(z.boolean(), r.valor);
}

const Servico = z.object({ id: Numero, nome: Texto });
const Motivo = z.object({ id: Numero, rotulo: Texto, exige_texto: z.boolean(), ordem: Numero });
export type MotivoDoSolicitante = { id: number; rotulo: string; exigeTexto: boolean };

/** Serviços ativos por nome, para "Serviço afetado" (RLS `servicos_select_logado`). */
export async function lerServicosAtivos(cliente: ClientePortal): Promise<{ id: number; nome: string }[]> {
  return ler(z.array(Servico), () =>
    consulta(cliente, 'servicos', 'id, nome').eq('ativo', true).order('nome', { ascending: true }).limit(TETO_DA_LISTA));
}

/**
 * Motivos ativos do tipo para o solicitante (`uso` `solicitante` ou
 * `ambos`), por `ordem` (RLS `motivos_cancelamento_select_logado`).
 */
export async function lerMotivosDoSolicitante(cliente: ClientePortal, tipo: 'requisicao' | 'incidente'): Promise<MotivoDoSolicitante[]> {
  const linhas = await ler(z.array(Motivo), () =>
    consulta(cliente, 'motivos_cancelamento', 'id, rotulo, exige_texto, ordem')
      .eq('tipo', tipo).in('uso', ['solicitante', 'ambos']).eq('ativo', true).order('ordem', { ascending: true }).limit(TETO_DA_LISTA));
  return linhas.map((m) => ({ id: m.id, rotulo: m.rotulo, exigeTexto: m.exige_texto }));
}

/** O fuso da própria pessoa, ou nulo (RLS `perfis_select`). */
export async function lerFusoDaPessoa(cliente: ClientePortal, usuarioId: string): Promise<string | null> {
  const p = await ler(z.object({ fuso: Texto.nullable() }).nullable(), () => consulta(cliente, 'perfis', 'fuso').eq('id', usuarioId).maybeSingle());
  return p?.fuso ?? null;
}

/** Os números de REQ e INC do lote de demonstração, para o selo na lista (coluna já legível). */
export async function lerNumerosDeDemonstracao(cliente: ClientePortal, numeros: readonly string[]): Promise<Set<string>> {
  if (numeros.length === 0) return new Set();
  const linhas = await ler(z.array(z.object({ numero: Texto, lote_demo_id: Texto.nullable() })), () =>
    consulta(cliente, 'tarefas', 'numero, lote_demo_id').in('numero', numeros).limit(TETO_DA_LISTA));
  return new Set(linhas.filter((l) => l.lote_demo_id !== null).map((l) => l.numero));
}
