/**
 * Acesso a dados de catálogo, carrinho, requisições e aprovações (spec 0007,
 * ADR 0025). Tudo pelo cliente da pessoa (publishable key e cookies): RPCs de
 * 20261207100000 e 20261207100200, e o carrinho pela Data API com a RLS
 * `carrinhos_proprios` e `itens_carrinho_proprios` e o gatilho de limite.
 * Nenhuma chamada usa a secret key.
 *
 * O SQLSTATE vira código de domínio com a mensagem da operação; a do banco
 * nunca sai (CTRL-045). O detalhe JSON de `submeter_carrinho` (linha, campo e
 * código do formulário recusado) é lido de `error.details`.
 *
 * Conferido em @supabase/postgrest-js (dentro de supabase-js 2.120.0):
 * `from(tabela).select(colunas).eq(coluna, valor).maybeSingle()`,
 * `insert(linha).select(colunas).single()`, `update(campos).eq()`,
 * `delete().eq()` devolvem `{ data, error }`, e `PostgrestError` traz `code`
 * e `details: string` (dist/index.d.mts da 2.120.0). 2026-12-06. O PostgREST real (recurso
 * embutido `itens_catalogo(por_pessoa)`, `error.details` da RPC) fica a verificar
 * no primeiro projeto (CT-C34).
 */
import 'server-only';
import { z } from 'zod';
import { type CodigoDeErro, ErroDeDominio, falha, FalhaDeDependencia, type Resultado, sucesso } from '@/lib/dominio/erros';
import { MENSAGENS_DE_APROVACAO } from '@/lib/dominio/aprovacoes/decisao';
import { MENSAGENS_DO_CARRINHO, MOTIVOS_DE_INDISPONIBILIDADE, type LinhaGravada, type PrazoDoItem } from '@/lib/dominio/catalogo/carrinho';
import { ErroDeFormulario } from '@/lib/dominio/catalogo/entradas';
import { CODIGOS_DE_CAMPO, type Definicao } from '@/lib/dominio/catalogo/formulario';
import { MENSAGENS_DE_REQUISICAO } from '@/lib/dominio/requisicoes/fluxo';
import { MENSAGENS_DE_REGISTRO as R } from '@/lib/dominio/registros/mensagens';

/** Resposta do PostgREST, como o construtor devolve ao ser aguardado. */
type Resposta = { data: unknown; error: unknown };
/** O mínimo do construtor de consulta que este módulo usa. */
export type Consulta = PromiseLike<Resposta> & {
  select(colunas: string): Consulta;
  eq(coluna: string, valor: unknown): Consulta;
  single(): PromiseLike<Resposta>;
  maybeSingle(): PromiseLike<Resposta>;
};
/** O mínimo do construtor de tabela que este módulo usa. */
type Tabela = {
  select(colunas: string): Consulta;
  insert(linha: Record<string, unknown>): Consulta;
  update(campos: Record<string, unknown>): Consulta;
  delete(): Consulta;
};
/**
 * O mínimo do cliente que este módulo usa; o cliente real satisfaz, os testes
 * passam um falso. `from` devolve `unknown` no tipo porque comparar o
 * construtor genérico do postgrest-js com `Tabela` estoura a profundidade do
 * TypeScript (TS2589); `tabela()` estreita, com a forma conferida no cabeçalho.
 */
export type ClienteCatalogo = {
  rpc(nome: string, argumentos?: Record<string, unknown>): PromiseLike<Resposta>;
  from(tabela: string): unknown;
};

function tabela(cliente: ClienteCatalogo, nome: 'carrinhos' | 'itens_carrinho'): Tabela {
  return cliente.from(nome) as Tabela;
}

type Traducao = { codigo: CodigoDeErro; mensagem: string };
type Traducoes = Partial<Record<string, Traducao>>;

const PADRAO: Record<string, Traducao> = {
  P0002: { codigo: 'nao_encontrado', mensagem: R.naoEncontrado },
  '42501': { codigo: 'sem_permissao', mensagem: R.naoEncontrado },
  '40001': { codigo: 'conflito_de_versao', mensagem: R.conflitoDeVersao },
  '23514': { codigo: 'regra_violada', mensagem: R.recusadoPeloBanco },
  '22023': { codigo: 'entrada_invalida', mensagem: R.entradaInvalida },
  '23503': { codigo: 'entrada_invalida', mensagem: R.entradaInvalida },
  '23502': { codigo: 'entrada_invalida', mensagem: R.entradaInvalida },
};

async function aguardar(p: () => PromiseLike<Resposta>): Promise<Resposta> {
  try {
    return await p();
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
}

function codigoDe(erro: unknown): string | undefined {
  const c = (erro as { code?: unknown }).code;
  return typeof c === 'string' ? c : undefined;
}

/** Erro do PostgREST para Resultado: SQLSTATE conhecido vira erro de domínio, o resto lança. */
function traduzir(erro: unknown, traducoes: Traducoes): Resultado<never> {
  const codigo = codigoDe(erro);
  const t = codigo === undefined ? undefined : (traducoes[codigo] ?? PADRAO[codigo]);
  if (!t) throw new FalhaDeDependencia('banco', erro);
  return falha(new ErroDeDominio(t.codigo, t.mensagem));
}

async function chamar(cliente: ClienteCatalogo, nome: string, argumentos: Record<string, unknown>, traducoes: Traducoes = {}): Promise<Resultado<unknown>> {
  const r = await aguardar(() => cliente.rpc(nome, argumentos));
  return r.error ? traduzir(r.error, traducoes) : sucesso(r.data);
}

function formato<S extends z.ZodType>(esquema: S, valor: unknown): z.infer<S> {
  const v = esquema.safeParse(valor);
  if (!v.success) throw new FalhaDeDependencia('banco', v.error);
  return v.data;
}

// ---------------------------------------------------------------------
// Portal e item (RF-C01, RF-C03)
// ---------------------------------------------------------------------

const Portal = z.object({
  id: z.number().int(),
  slug: z.string(),
  nome: z.string(),
  descricao: z.string().nullable(),
  publico: z.boolean(),
  texto_boas_vindas: z.string().nullable(),
  cor_primaria: z.string().nullable(),
  cor_secundaria: z.string().nullable(),
});
export type PortalLido =
  | { tipo: 'portal'; id: number; slug: string; nome: string; descricao: string | null; publico: boolean; textoBoasVindas: string | null; corPrimaria: string | null; corSecundaria: string | null }
  | { tipo: 'redirecionar'; slug: string };

/**
 * Lê o portal pelo slug (`public.portal_por_slug`), como anônimo ou logado.
 *
 * @returns O portal, o slug atual para o 301, ou null (inexistente e fora do alcance são iguais).
 * @throws FalhaDeDependencia quando o banco falha ou o formato não confere.
 */
export async function lerPortal(cliente: ClienteCatalogo, slug: string): Promise<PortalLido | null> {
  const r = await chamar(cliente, 'portal_por_slug', { p_slug: slug });
  if (!r.ok || r.valor === null) return null;
  const redirecionar = z.object({ redirecionar: z.string() }).safeParse(r.valor);
  if (redirecionar.success) return { tipo: 'redirecionar', slug: redirecionar.data.redirecionar };
  const p = formato(Portal, r.valor);
  return {
    tipo: 'portal', id: p.id, slug: p.slug, nome: p.nome, descricao: p.descricao, publico: p.publico,
    textoBoasVindas: p.texto_boas_vindas, corPrimaria: p.cor_primaria, corSecundaria: p.cor_secundaria,
  };
}

const Prazo = z.object({ minutos: z.number().int(), minutos_por_dia: z.number().int(), vinte_quatro_sete: z.boolean() }).nullable();
function prazo(p: z.infer<typeof Prazo>): PrazoDoItem | null {
  return p === null ? null : { minutos: p.minutos, minutosPorDia: p.minutos_por_dia, vinteQuatroSete: p.vinte_quatro_sete };
}

const Formulario = z.object({
  id: z.number().int(),
  nome: z.string(),
  descricao_curta: z.string().nullable(),
  descricao: z.string().nullable(),
  por_pessoa: z.boolean(),
  aceita_outra_pessoa: z.boolean(),
  quantidade_maxima: z.number().int(),
  versao_formulario_id: z.number().int().nullable(),
  versao: z.number().int().nullable(),
  definicao: z.array(z.record(z.string(), z.unknown())),
  pode_solicitar: z.boolean(),
  prazo: Prazo,
  hoje: z.string(),
});
export type FormularioDoItem = {
  id: number;
  nome: string;
  descricaoCurta: string | null;
  descricao: string | null;
  porPessoa: boolean;
  aceitaOutraPessoa: boolean;
  quantidadeMaxima: number;
  versaoFormularioId: number | null;
  versao: number | null;
  definicao: Definicao;
  podeSolicitar: boolean;
  prazo: PrazoDoItem | null;
  /** Data de hoje no fuso da instalação, a mesma que o banco usa nos limites de data. */
  hoje: string;
};

/**
 * Lê o formulário vigente do item (`public.formulario_do_item`).
 *
 * @returns O formulário com as marcas, `podeSolicitar` e o prazo típico, ou null quando a pessoa não vê o item.
 * @throws FalhaDeDependencia quando o banco falha ou o formato não confere.
 */
export async function lerFormulario(cliente: ClienteCatalogo, itemId: number): Promise<FormularioDoItem | null> {
  const r = await chamar(cliente, 'formulario_do_item', { p_item_id: itemId });
  if (!r.ok || r.valor === null) return null;
  const f = formato(Formulario, r.valor);
  return {
    id: f.id, nome: f.nome, descricaoCurta: f.descricao_curta, descricao: f.descricao,
    porPessoa: f.por_pessoa, aceitaOutraPessoa: f.aceita_outra_pessoa, quantidadeMaxima: f.quantidade_maxima,
    versaoFormularioId: f.versao_formulario_id, versao: f.versao,
    // O banco guarda a definição validada pelo painel; a porta trata o que não conhece como recusa.
    definicao: f.definicao as unknown as Definicao,
    podeSolicitar: f.pode_solicitar, prazo: prazo(f.prazo), hoje: f.hoje,
  };
}

// ---------------------------------------------------------------------
// Carrinho (RF-C06 a RF-C08), pela Data API com RLS
// ---------------------------------------------------------------------

const Linha = z.object({
  id: z.number().int(),
  item_catalogo_id: z.number().int(),
  beneficiario_id: z.string(),
  beneficiarios: z.array(z.string()).nullable(),
  quantidade: z.number().int(),
  itens_catalogo: z.object({ por_pessoa: z.boolean() }).nullable(),
});
export type LinhaDoCarrinho = LinhaGravada & { itemId: number };
export type Carrinho = { id: number; linhas: LinhaDoCarrinho[] };

function linhaDoCarrinho(l: z.infer<typeof Linha>): LinhaDoCarrinho {
  const porPessoa = l.itens_catalogo?.por_pessoa ?? false;
  return {
    id: l.id,
    itemId: l.item_catalogo_id,
    porPessoa,
    beneficiarios: porPessoa && l.beneficiarios !== null ? l.beneficiarios : [l.beneficiario_id],
    quantidade: l.quantidade,
  };
}

const COLUNAS_DA_LINHA = 'id, item_catalogo_id, beneficiario_id, beneficiarios, quantidade, itens_catalogo(por_pessoa)';

/**
 * Lê o carrinho da pessoa no portal, com as linhas (RLS: só o próprio).
 *
 * @returns O carrinho, ou null quando ainda não existe.
 * @throws FalhaDeDependencia quando o banco falha ou o formato não confere.
 */
export async function lerCarrinho(cliente: ClienteCatalogo, usuarioId: string, portalId: number): Promise<Carrinho | null> {
  const c = await aguardar(() => tabela(cliente, 'carrinhos').select('id').eq('usuario_id', usuarioId).eq('portal_id', portalId).maybeSingle());
  if (c.error) throw new FalhaDeDependencia('banco', c.error);
  if (c.data === null) return null;
  const { id } = formato(z.object({ id: z.number().int() }), c.data);
  return { id, linhas: await lerLinhas(cliente, id) };
}

async function lerLinhas(cliente: ClienteCatalogo, carrinhoId: number): Promise<LinhaDoCarrinho[]> {
  const l = await aguardar(() => tabela(cliente, 'itens_carrinho').select(COLUNAS_DA_LINHA).eq('carrinho_id', carrinhoId));
  if (l.error) throw new FalhaDeDependencia('banco', l.error);
  return formato(z.array(Linha), l.data).map(linhaDoCarrinho).sort((a, b) => a.id - b.id);
}

/**
 * Lê a linha e o carrinho dela (RLS: só do próprio carrinho).
 *
 * @returns A linha com o carrinho e as outras linhas, ou null quando não existe ou é de outra pessoa.
 */
export async function lerLinha(cliente: ClienteCatalogo, linhaId: number): Promise<(Carrinho & { linha: LinhaDoCarrinho }) | null> {
  const r = await aguardar(() => tabela(cliente, 'itens_carrinho').select('carrinho_id').eq('id', linhaId).maybeSingle());
  if (r.error) throw new FalhaDeDependencia('banco', r.error);
  if (r.data === null) return null;
  const { carrinho_id: carrinhoId } = formato(z.object({ carrinho_id: z.number().int() }), r.data);
  const linhas = await lerLinhas(cliente, carrinhoId);
  const linha = linhas.find((x) => x.id === linhaId);
  return linha ? { id: carrinhoId, linhas, linha } : null;
}

/**
 * Cria o carrinho da pessoa no portal (RN-068: um por pessoa e portal). Se
 * outro pedido o criou ao mesmo tempo, lê o existente.
 *
 * @returns O id do carrinho.
 */
export async function criarCarrinho(cliente: ClienteCatalogo, usuarioId: string, portalId: number): Promise<number> {
  const r = await aguardar(() => tabela(cliente, 'carrinhos').insert({ usuario_id: usuarioId, portal_id: portalId }).select('id').single());
  if (!r.error) return formato(z.object({ id: z.number().int() }), r.data).id;
  if (codigoDe(r.error) !== '23505') throw new FalhaDeDependencia('banco', r.error);
  const existente = await lerCarrinho(cliente, usuarioId, portalId);
  if (!existente) throw new FalhaDeDependencia('banco', r.error);
  return existente.id;
}

/** A linha como é gravada; `beneficiarios` só no item por pessoa (RN-081). */
export type LinhaAGravar = {
  versaoFormularioId: number;
  beneficiarios: readonly string[];
  porPessoa: boolean;
  quantidade: number;
  respostas: Record<string, unknown>;
};

const LIMITE: Traducoes = {
  '23514': { codigo: 'regra_violada', mensagem: MENSAGENS_DO_CARRINHO.limite },
  '42501': { codigo: 'nao_encontrado', mensagem: MENSAGENS_DO_CARRINHO.linhaNaoEncontrada },
};

function camposDaLinha(l: LinhaAGravar): Record<string, unknown> {
  return {
    versao_formulario_id: l.versaoFormularioId,
    beneficiario_id: l.beneficiarios[0],
    beneficiarios: l.porPessoa ? [...l.beneficiarios] : null,
    quantidade: l.quantidade,
    respostas: l.respostas,
  };
}

/**
 * Acrescenta a linha (RF-C06). O gatilho `trg_itens_carrinho_limite` recusa
 * acima do limite (23514).
 *
 * @returns O id da linha, ou o erro de domínio.
 */
export async function acrescentarLinha(cliente: ClienteCatalogo, carrinhoId: number, itemId: number, l: LinhaAGravar): Promise<Resultado<{ id: number }>> {
  const r = await aguardar(() => tabela(cliente, 'itens_carrinho').insert({ carrinho_id: carrinhoId, item_catalogo_id: itemId, ...camposDaLinha(l) }).select('id').single());
  if (r.error) return traduzir(r.error, LIMITE);
  return sucesso(formato(z.object({ id: z.number().int() }), r.data));
}

/**
 * Altera a linha (RF-C06): beneficiários, quantidade, respostas e a versão vigente.
 *
 * @returns O id da linha; linha que sumiu vira `nao_encontrado`.
 */
export async function alterarLinha(cliente: ClienteCatalogo, linhaId: number, l: LinhaAGravar): Promise<Resultado<{ id: number }>> {
  const r = await aguardar(() => tabela(cliente, 'itens_carrinho').update(camposDaLinha(l)).eq('id', linhaId).select('id').maybeSingle());
  if (r.error) return traduzir(r.error, LIMITE);
  if (r.data === null) return falha(new ErroDeDominio('nao_encontrado', MENSAGENS_DO_CARRINHO.linhaNaoEncontrada));
  return sucesso({ id: linhaId });
}

/**
 * Remove a linha (RF-C06). Linha que não existe (ou de outra pessoa, pela
 * RLS) vira `nao_encontrado`.
 */
export async function removerLinha(cliente: ClienteCatalogo, linhaId: number): Promise<Resultado<{ id: number }>> {
  const r = await aguardar(() => tabela(cliente, 'itens_carrinho').delete().eq('id', linhaId).select('id').maybeSingle());
  if (r.error) return traduzir(r.error, LIMITE);
  if (r.data === null) return falha(new ErroDeDominio('nao_encontrado', MENSAGENS_DO_CARRINHO.linhaNaoEncontrada));
  return sucesso({ id: linhaId });
}

const Disponibilidade = z.array(z.object({
  linha: z.number().int(),
  item: z.number().int(),
  motivo: z.enum(MOTIVOS_DE_INDISPONIBILIDADE).nullable(),
  prazo: Prazo,
}));
export type DisponibilidadeDaLinha = { linha: number; item: number; motivo: (typeof MOTIVOS_DE_INDISPONIBILIDADE)[number] | null; prazo: PrazoDoItem | null };

/**
 * Motivo de indisponibilidade e prazo típico de cada linha
 * (`public.disponibilidade_carrinho`, RF-C08, RF-C10).
 */
export async function lerDisponibilidade(cliente: ClienteCatalogo, carrinhoId: number): Promise<Resultado<DisponibilidadeDaLinha[]>> {
  const r = await chamar(cliente, 'disponibilidade_carrinho', { p_carrinho_id: carrinhoId });
  if (!r.ok) return r;
  return sucesso(formato(Disponibilidade, r.valor).map((d) => ({ linha: d.linha, item: d.item, motivo: d.motivo, prazo: prazo(d.prazo) })));
}

// ---------------------------------------------------------------------
// Submissão (RF-C09)
// ---------------------------------------------------------------------

const Envio = z.object({
  requisicao: z.string(),
  itens: z.array(z.string()),
  detalhes: z.array(z.object({
    numero: z.string(),
    item: z.string(),
    beneficiario: z.string(),
    estado: z.string(),
    prazo: z.string().nullable(),
    proximo: z.string().nullable(),
  })),
  ignoradas: z.array(z.number().int()),
  repetido: z.boolean().optional(),
});
export type PedidoEnviado = {
  requisicao: string;
  itens: string[];
  detalhes: { numero: string; item: string; beneficiario: string; estado: string; prazo: Date | null; proximo: string | null }[];
  ignoradas: number[];
  repetido: boolean;
};
export type Envio = { carrinhoId: number; titulo: string | null; chave: string; comentario: string | null };

const FormularioRecusado = z.object({ linha: z.number().int(), campo: z.string(), codigo: z.enum(CODIGOS_DE_CAMPO) });

/**
 * Submete o carrinho (`public.submeter_carrinho`). Formulário recusado vira
 * `ErroDeFormulario` com a linha e o campo; nenhuma linha disponível,
 * carrinho vazio e limite viram a mensagem do carrinho.
 *
 * @returns A REQ, os RITMs com prazo e próximo passo, e as linhas puladas.
 * @throws FalhaDeDependencia quando o banco falha ou o formato não confere.
 */
export async function submeterCarrinho(cliente: ClienteCatalogo, e: Envio): Promise<Resultado<PedidoEnviado>> {
  const r = await aguardar(() => cliente.rpc('submeter_carrinho', { p_carrinho_id: e.carrinhoId, p_titulo: e.titulo, p_chave: e.chave, p_comentario: e.comentario }));
  if (r.error) {
    if (codigoDe(r.error) === '22023') {
      const detalhe = formularioRecusado((r.error as { details?: unknown }).details);
      if (detalhe) return falha(new ErroDeFormulario([{ campo: detalhe.campo, mensagem: MENSAGENS_DO_CARRINHO.formularioMudou }], detalhe.linha));
    }
    return traduzir(r.error, {
      P0002: { codigo: 'nao_encontrado', mensagem: MENSAGENS_DO_CARRINHO.carrinhoNaoEncontrado },
      '42501': { codigo: 'regra_violada', mensagem: MENSAGENS_DO_CARRINHO.nenhumaDisponivel },
      '23514': { codigo: 'regra_violada', mensagem: MENSAGENS_DO_CARRINHO.limite },
      '22023': { codigo: 'entrada_invalida', mensagem: MENSAGENS_DO_CARRINHO.naoPodeSerPedido },
    });
  }
  const v = formato(Envio, r.data);
  return sucesso({
    requisicao: v.requisicao,
    itens: v.itens,
    detalhes: v.detalhes.map((d) => ({ ...d, prazo: d.prazo === null ? null : new Date(d.prazo) })),
    ignoradas: v.ignoradas,
    repetido: v.repetido ?? false,
  });
}

function formularioRecusado(detalhes: unknown): z.infer<typeof FormularioRecusado> | null {
  if (typeof detalhes !== 'string') return null;
  try {
    const v = FormularioRecusado.safeParse(JSON.parse(detalhes));
    return v.success ? v.data : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------
// Aprovações e delegação (RF-C12, RF-C13)
// ---------------------------------------------------------------------

/** 22023 na rejeição é motivo curto; na aprovação, justificativa que faltou (RN-408, RN-426). */
function traducoesDaDecisao(decisao: 'aprovada' | 'rejeitada'): Traducoes {
  return {
    P0002: { codigo: 'nao_encontrado', mensagem: MENSAGENS_DE_APROVACAO.naoEncontrada },
    '42501': { codigo: 'nao_encontrado', mensagem: MENSAGENS_DE_APROVACAO.naoEncontrada },
    // Decidir e cancelar o último item ao mesmo tempo (spec 0028, emenda, E2).
    '40P01': { codigo: 'conflito_de_versao', mensagem: MENSAGENS_DE_APROVACAO.simultanea },
    '22023': { codigo: 'entrada_invalida', mensagem: decisao === 'rejeitada' ? MENSAGENS_DE_APROVACAO.motivoCurto : MENSAGENS_DE_APROVACAO.justificativa },
  };
}

/**
 * Decide a aprovação (`public.decidir_aprovacao`). O efeito no RITM vem do
 * gatilho em `aprovacoes`.
 */
export async function decidirAprovacao(cliente: ClienteCatalogo, aprovacaoId: number, decisao: 'aprovada' | 'rejeitada', comentario: string | null): Promise<Resultado<{ id: number }>> {
  const r = await chamar(cliente, 'decidir_aprovacao', { p_aprovacao_id: aprovacaoId, p_decisao: decisao, p_comentario: comentario }, traducoesDaDecisao(decisao));
  return r.ok ? sucesso({ id: aprovacaoId }) : r;
}

export type DelegacaoAGravar = { delegadoId: string; inicio: Date; fim: Date; escopo: string; itens: readonly number[] | null; incluiPendentes: boolean; motivo: string | null };

/** Cria a delegação do próprio delegante (`public.criar_delegacao`). */
export async function criarDelegacao(cliente: ClienteCatalogo, d: DelegacaoAGravar): Promise<Resultado<{ id: number }>> {
  const r = await chamar(cliente, 'criar_delegacao', {
    p_delegado_id: d.delegadoId, p_inicio: d.inicio.toISOString(), p_fim: d.fim.toISOString(), p_escopo: d.escopo,
    p_itens: d.itens === null ? null : [...d.itens], p_inclui_pendentes: d.incluiPendentes, p_motivo: d.motivo,
  }, { '22023': { codigo: 'entrada_invalida', mensagem: MENSAGENS_DE_APROVACAO.delegadoInvalido } });
  if (!r.ok) return r;
  return sucesso({ id: formato(z.number().int(), r.valor) });
}

const Pendente = z.object({
  id: z.number().int(),
  numero: z.string(),
  registro: z.string(),
  titulo: z.string(),
  tipo: z.string(),
  nivel: z.number().int(),
  prazo_em: z.string().nullable(),
  exige_justificativa: z.boolean(),
  titular: z.string().nullable(),
});
export type AprovacaoPendente = {
  id: number; numero: string; registro: string; titulo: string; tipo: string; nivel: number;
  prazoEm: Date | null; exigeJustificativa: boolean; titular: string | null;
};

/** "Minhas aprovações": as próprias e as delegadas no escopo (`public.minhas_aprovacoes`). */
export async function minhasAprovacoes(cliente: ClienteCatalogo): Promise<Resultado<AprovacaoPendente[]>> {
  const r = await chamar(cliente, 'minhas_aprovacoes', {});
  if (!r.ok) return r;
  return sucesso(formato(z.array(Pendente), r.valor).map((a) => ({
    id: a.id, numero: a.numero, registro: a.registro, titulo: a.titulo, tipo: a.tipo, nivel: a.nivel,
    prazoEm: a.prazo_em === null ? null : new Date(a.prazo_em), exigeJustificativa: a.exige_justificativa, titular: a.titular,
  })));
}

// ---------------------------------------------------------------------
// Ações do solicitante (RF-C17, RF-C18)
// ---------------------------------------------------------------------

const GravacaoDoItem = z.object({ id: z.number().int(), estado: z.string(), versao: z.number().int() });
const MOTIVO_INVALIDO: Traducao = { codigo: 'entrada_invalida', mensagem: 'Escolha o motivo do cancelamento.' };

/** O cancelamento que cruzou com uma decisão (R0231-07): pede tentar de novo. */
const CRUZOU_COM_OUTRA_GRAVACAO: Traducao = { codigo: 'conflito_de_versao', mensagem: MENSAGENS_DE_APROVACAO.simultanea };

/** Cancela o próprio RITM (`public.cancelar_meu_item`, RN-118, RN-119). */
export async function cancelarMeuItem(cliente: ClienteCatalogo, tarefaId: number, versao: number, motivoId: number, observacao: string | null, idCorrelacao: string) {
  const r = await chamar(cliente, 'cancelar_meu_item', { p_tarefa_id: tarefaId, p_versao: versao, p_motivo_id: motivoId, p_observacao: observacao, p_id_correlacao: idCorrelacao }, {
    '23514': { codigo: 'regra_violada', mensagem: MENSAGENS_DE_REQUISICAO.naoCancelaSozinho },
    '22023': MOTIVO_INVALIDO,
    '40P01': CRUZOU_COM_OUTRA_GRAVACAO,
  });
  return r.ok ? sucesso(formato(GravacaoDoItem, r.valor)) : r;
}

const CancelamentoDaRequisicao = z.object({ requisicao: z.string(), cancelados: z.array(z.string()), pedidos: z.array(z.string()), estado: z.string() });
export type RequisicaoCancelada = z.infer<typeof CancelamentoDaRequisicao>;

/** Cancela a REQ inteira (`public.cancelar_minha_requisicao`, RN-120, RN-121). */
export async function cancelarMinhaRequisicao(cliente: ClienteCatalogo, requisicaoId: number, motivoId: number, observacao: string | null, idCorrelacao: string): Promise<Resultado<RequisicaoCancelada>> {
  const r = await chamar(cliente, 'cancelar_minha_requisicao', { p_requisicao_id: requisicaoId, p_motivo_id: motivoId, p_observacao: observacao, p_id_correlacao: idCorrelacao }, {
    '23514': { codigo: 'regra_violada', mensagem: MENSAGENS_DE_REQUISICAO.requisicaoEncerrada },
    '22023': MOTIVO_INVALIDO,
    '40P01': CRUZOU_COM_OUTRA_GRAVACAO,
  });
  return r.ok ? sucesso(formato(CancelamentoDaRequisicao, r.valor)) : r;
}

/** Informa que não foi atendido (`public.informar_nao_atendido`, RN-012, RN-122). */
export async function informarNaoAtendido(cliente: ClienteCatalogo, tarefaId: number, versao: number, motivo: string, idCorrelacao: string) {
  const r = await chamar(cliente, 'informar_nao_atendido', { p_tarefa_id: tarefaId, p_versao: versao, p_motivo: motivo, p_id_correlacao: idCorrelacao }, {
    '23514': { codigo: 'regra_violada', mensagem: MENSAGENS_DE_REQUISICAO.prazoEsgotado },
    '22023': { codigo: 'entrada_invalida', mensagem: MENSAGENS_DE_REQUISICAO.motivoCurto },
  });
  return r.ok ? sucesso(formato(GravacaoDoItem, r.valor)) : r;
}

type ConsultaDaInstalacao = { select(c: string): { eq(c: string, v: boolean): { maybeSingle(): PromiseLike<Resposta> } } };
const CorDaInstalacao = z.strictObject({ cor_primaria: z.string() });

/**
 * A cor primária da instalação (spec 0032, seção 17), herdada pelo portal
 * sem cor própria. Coluna do grant de `anon` e `authenticated`.
 *
 * @returns a cor gravada, ou null sem a linha.
 * @throws FalhaDeDependencia quando o banco recusa, falha ou devolve outra forma.
 */
export async function lerCorDaInstalacao(cliente: ClienteCatalogo): Promise<string | null> {
  let r: Resposta;
  try {
    r = await (cliente.from('instalacao') as ConsultaDaInstalacao).select('cor_primaria').eq('id', true).maybeSingle();
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (r.error) throw new FalhaDeDependencia('banco', r.error);
  if (r.data === null) return null;
  return formato(CorDaInstalacao, r.data).cor_primaria;
}

