'use server';
/**
 * Server Actions da base de conhecimento (spec 0010, RF-K18), usadas pelas
 * telas da spec 0029 (TELA-126, 127 e 128) e, sem tela, pelas sugestões e
 * pelo portal. A assinatura `(estadoAnterior, formulario)` serve a
 * `useActionState`.
 *
 * Adaptador fino (ADR 0025): sessão, Zod (R6, CTRL-010), caso de uso e as
 * mensagens do domínio; nenhuma mensagem do banco chega ao retorno
 * (CTRL-045). A escrita pede um papel de atendimento; o grupo da categoria
 * é conferido no banco (RF-327). A leitura do portal e a busca aceitam
 * visitante: o cliente sem sessão usa o papel anon, e a RLS só mostra o
 * artigo público de portal público (RN-722).
 *
 * CSRF: Server Actions têm a conferência de Origin do Next (CTRL-023).
 */
import type { z } from 'zod';
import {
  arquivarArtigo as casoArquivar, type ContextoConhecimento, criarArtigo as casoCriar, definirVisibilidade as casoVisibilidade,
  duplicarArtigo as casoDuplicar, gerarErroConhecido as casoErroConhecido, publicarArtigo as casoPublicar,
  restaurarVersao as casoRestaurar, salvarArtigo as casoSalvar, salvarCategoria as casoCategoria, vincularArtigo as casoVincular,
} from '@/lib/casos-de-uso/conhecimento/artigos';
import {
  buscarNoPortal as casoBuscar, categoriasDoPortal as casoCategorias, compararVersoes as casoComparar,
  lerArtigo as casoLer, lerArtigoDoPortal as casoLerDoPortal, listarArtigos as casoListar,
  versoesDoArtigo as casoVersoes, vinculosDoArtigo as casoVinculos,
} from '@/lib/casos-de-uso/conhecimento/leitura';
import {
  acharProblema, acharRegistroVinculavel, previaDoTexto, type HtmlDaPrevia,
} from '@/lib/casos-de-uso/conhecimento/telas';
import {
  avaliarArtigo as casoAvaliar, conferirSelos as casoConferirSelos, definirReverAte as casoReverAte,
  restaurarRevisao as casoRestaurarRevisao,
} from '@/lib/casos-de-uso/conhecimento/revisoes';
import type { Papel } from '@/lib/dominio/autenticacao';
import {
  EsquemaAcaoNoArtigo, EsquemaArtigoDoPortal, EsquemaBuscarNoPortal, EsquemaCategoriasDoPortal, EsquemaCompararVersoes,
  EsquemaCriarArtigo, EsquemaDefinirVisibilidade, EsquemaGerarErroConhecido, EsquemaListarArtigos, EsquemaNumeroDoArtigo,
  EsquemaRestaurarVersao, EsquemaSalvarArtigo, EsquemaSalvarCategoria, EsquemaSugerirArtigos, EsquemaVincularArtigo,
  EsquemaNumeroDeRegistro, EsquemaPreviaDoArtigo, EsquemaVincularPorNumero,
  EsquemaAvaliarArtigo, EsquemaDefinirReverAte, EsquemaRestaurarRevisao,
} from '@/lib/dominio/conhecimento/entradas';
import { env } from '@/lib/env';
import { FalhaDeDependencia, type Resultado } from '@/lib/dominio/erros';
import { ESTADO_DE_FALHA, estadoDaValidacao, estadoDoResultado, type EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { contextoDaRequisicao, exigirPapel, exigirSessao } from '@/lib/sessao';
import { sugerirComLimite } from '@/lib/casos-de-uso/portal/solicitante';

/** Quem escreve na base (RF-327): o grupo da categoria decide no banco. */
const ATENDIMENTO: readonly Papel[] = ['agente', 'coordenador', 'gestor_de_mudancas', 'administrador'];
/** Quem lê a base interna: o atendimento e o auditor. */
const LEITURA_INTERNA: readonly Papel[] = [...ATENDIMENTO, 'auditor'];

function camposDe(formulario: FormData): Record<string, string | undefined> {
  const campos: Record<string, string | undefined> = {};
  for (const [nome, valor] of formulario.entries()) campos[nome] = typeof valor === 'string' ? valor : undefined;
  return campos;
}

type Porta = () => Promise<{ contexto: ContextoConhecimento }>;

/** Com sessão e um dos papéis (403 sem ele, P-035). */
const comPapel = (papeis: readonly Papel[]): Porta => async () => {
  const s = await exigirPapel(papeis);
  return { contexto: { dados: s.dados, idCorrelacao: s.idCorrelacao, agora: () => new Date() } };
};

/** Com sessão, qualquer papel (a avaliação vale no portal). */
const comSessao: Porta = async () => {
  const s = await exigirSessao();
  return { contexto: { dados: s.dados, idCorrelacao: s.idCorrelacao, agora: () => new Date() } };
};

/** Com ou sem sessão: o cliente da requisição (anon sem cookie). */
const daRequisicao: Porta = async () => {
  const r = await contextoDaRequisicao();
  return { contexto: { dados: r.dados, idCorrelacao: r.idCorrelacao, agora: () => new Date() } };
};

async function executar<S extends z.ZodType, T>(
  porta: Porta, esquema: S, formulario: FormData,
  caso: (contexto: ContextoConhecimento, entrada: z.infer<S>) => Promise<Resultado<T>>,
): Promise<EstadoDaAcaoDeRegistro<T>> {
  const { contexto } = await porta();
  const r = esquema.safeParse(camposDe(formulario));
  if (!r.success) return estadoDaValidacao(r.error);
  try {
    return estadoDoResultado(await caso(contexto, r.data));
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('conhecimento.acao_falhou', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
}

/** Novo rascunho (RF-K01). */
export async function criarArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(ATENDIMENTO), EsquemaCriarArtigo, formulario, casoCriar);
}

/** Salva o rascunho ou a próxima versão (RF-K02). */
export async function salvarArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(ATENDIMENTO), EsquemaSalvarArtigo, formulario, casoSalvar);
}

/** Visibilidade e portais; público pede `confirmacao` (RF-K05). */
export async function definirVisibilidadeDoArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(ATENDIMENTO), EsquemaDefinirVisibilidade, formulario, casoVisibilidade);
}

/** Publica (RF-K03). */
export async function publicarArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(ATENDIMENTO), EsquemaAcaoNoArtigo, formulario, casoPublicar);
}

/** Arquiva (RF-K04). */
export async function arquivarArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(ATENDIMENTO), EsquemaAcaoNoArtigo, formulario, casoArquivar);
}

/** Duplica como rascunho (RF-K04). */
export async function duplicarArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(ATENDIMENTO), EsquemaNumeroDoArtigo, formulario, casoDuplicar);
}

/** Restaura uma versão (RF-K07). */
export async function restaurarVersaoDoArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(ATENDIMENTO), EsquemaRestaurarVersao, formulario, casoRestaurar);
}

/** Rascunho de erro conhecido a partir do PRB (RF-K10). */
export async function gerarErroConhecido(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(ATENDIMENTO), EsquemaGerarErroConhecido, formulario, casoErroConhecido);
}

/** Vincula o artigo ao registro (RF-K12). */
export async function vincularArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(ATENDIMENTO), EsquemaVincularArtigo, formulario, casoVincular);
}

/** Cria ou altera a categoria (RF-K08): administrador ou coordenador do grupo dono, conferido no banco. */
export async function salvarCategoriaDeConhecimento(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(['coordenador', 'administrador']), EsquemaSalvarCategoria, formulario, casoCategoria);
}

/** O artigo para quem atende, com o HTML seguro (RF-K14). */
export async function lerArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(LEITURA_INTERNA), EsquemaNumeroDoArtigo, formulario, casoLer);
}

/** A base interna com filtros (RF-K17). */
export async function listarArtigos(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(LEITURA_INTERNA), EsquemaListarArtigos, formulario, casoListar);
}

/** Histórico de versões (RF-K07). */
export async function versoesDoArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(LEITURA_INTERNA), EsquemaNumeroDoArtigo, formulario, casoVersoes);
}

/** Comparação de duas versões (RF-K07). */
export async function compararVersoesDoArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(LEITURA_INTERNA), EsquemaCompararVersoes, formulario, casoComparar);
}

/** Registros ligados ao artigo (RF-K12). */
export async function vinculosDoArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(LEITURA_INTERNA), EsquemaNumeroDoArtigo, formulario, casoVinculos);
}

/**
 * Sugestão ao abrir o chamado (RF-K16): qualquer pessoa com sessão. Desde a
 * spec 0025 (RF-O08), passa pelo limite `sugestao` (60 por minuto por
 * pessoa) antes do banco; sem vaga ou com o limitador fora, lista vazia.
 */
export async function sugerirArtigos(_anterior: unknown, formulario: FormData) {
  const s = await exigirSessao();
  const porta: Porta = async () => ({ contexto: { dados: s.dados, idCorrelacao: s.idCorrelacao, agora: () => new Date() } });
  return executar(porta, EsquemaSugerirArtigos, formulario, (contexto, entrada) =>
    sugerirComLimite({ ...contexto, usuarioId: s.usuarioId }, entrada, (evento) =>
      log.aviso(evento, { id_correlacao: s.idCorrelacao, codigo_erro: evento === 'conhecimento.sugestao_limitada' ? 'limite_de_taxa' : 'limite_indisponivel' })));
}

/** O artigo no portal (RF-K06), com ou sem sessão. */
export async function lerArtigoDoPortal(_anterior: unknown, formulario: FormData) {
  return executar(daRequisicao, EsquemaArtigoDoPortal, formulario, casoLerDoPortal);
}

/** Busca no portal (RF-K15), com ou sem sessão. */
export async function buscarNoPortal(_anterior: unknown, formulario: FormData) {
  return executar(daRequisicao, EsquemaBuscarNoPortal, formulario, casoBuscar);
}

/** Categorias do portal (RF-K09), com ou sem sessão. */
export async function categoriasDoPortal(_anterior: unknown, formulario: FormData) {
  return executar(daRequisicao, EsquemaCategoriasDoPortal, formulario, casoCategorias);
}

/**
 * Prévia do texto em edição (spec 0029, RF-CO05): só quem escreve, teto de
 * 30.000 caracteres antes de renderizar e 20 por minuto por pessoa.
 */
export async function previaDoArtigo(_anterior: unknown, formulario: FormData): Promise<EstadoDaAcaoDeRegistro<HtmlDaPrevia>> {
  const s = await exigirPapel(ATENDIMENTO);
  const porta: Porta = async () => ({ contexto: { dados: s.dados, idCorrelacao: s.idCorrelacao, agora: () => new Date() } });
  return executar(porta, EsquemaPreviaDoArtigo, formulario, (contexto, entrada) =>
    previaDoTexto({ ...contexto, usuarioId: s.usuarioId }, entrada.corpo, new URL(env.NEXT_PUBLIC_SUPABASE_URL).origin, (evento) =>
      log.aviso(evento, { id_correlacao: s.idCorrelacao, codigo_erro: evento === 'conhecimento.previa_limitada' ? 'limite_de_taxa' : 'limite_indisponivel' })));
}

/** O problema do erro conhecido pelo número, com o título para conferir (RF-CO09). */
export async function conferirProblemaDoArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(ATENDIMENTO), EsquemaNumeroDeRegistro, formulario, (contexto, entrada) => acharProblema(contexto, entrada.registro));
}

/** Vincula o artigo a um registro pelo número (RF-CO13). */
export async function vincularArtigoPorNumero(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(ATENDIMENTO), EsquemaVincularPorNumero, formulario, async (contexto, entrada) => {
    const r = await acharRegistroVinculavel(contexto, entrada.registro);
    if (!r.ok) return r;
    return casoVincular(contexto, { numero: entrada.numero, tarefaId: r.valor.id, usadoNaResolucao: entrada.usadoNaResolucao });
  });
}

// Spec 0035, entrega A: revisões, rever até e avaliação.

/** Grava o conteúdo de uma revisão como revisão nova (RF-BC04). */
export async function restaurarRevisaoDoArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(ATENDIMENTO), EsquemaRestaurarRevisao, formulario, casoRestaurarRevisao);
}

/** Recalcula os selos do artigo (RF-BC03): o banco exige administrador em aal2. */
export async function conferirSelosDoArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(['administrador']), EsquemaNumeroDoArtigo, formulario, casoConferirSelos);
}

/** Data de rever (RF-BC05). */
export async function definirReverAteDoArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comPapel(ATENDIMENTO), EsquemaDefinirReverAte, formulario, casoReverAte);
}

/** "Este artigo ajudou?" (RF-BC06): qualquer pessoa com sessão que lê o artigo, conferido no banco. */
export async function avaliarArtigo(_anterior: unknown, formulario: FormData) {
  return executar(comSessao, EsquemaAvaliarArtigo, formulario, casoAvaliar);
}
