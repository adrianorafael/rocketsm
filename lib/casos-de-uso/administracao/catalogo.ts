/**
 * Casos de uso da administração do catálogo, dos modelos de tarefas e dos
 * portais (spec 0032, entrega A). Finos de propósito: o banco confere tudo
 * de novo em cada RPC (guarda única, lote, confirmações, versão do pai);
 * aqui só a tradução das entradas para a forma da RPC.
 */
import type { ContextoAdministracao } from './pessoas';
import type {
  EntradaSalvarIdentidade, EntradaSalvarMarca, EntradaMoverCategoria, EntradaPublicarFormulario, EntradaPublicarItem, EntradaSalvarAprovacoes, EntradaSalvarCategoria,
  EntradaSalvarItem, EntradaSalvarModelo, EntradaSalvarPortal, EntradaSalvarRascunho,
} from '@/lib/dominio/catalogo/entradas-da-administracao';

type Leitura = Pick<ContextoAdministracao, 'dados'>;
export type FiltroDoCatalogoNaTela = { busca: string | null; situacao: 'publicado' | 'rascunho' | null; portalId: number | null; pagina: number };

/** TELA-209: itens da página, categorias e portais; recusa do banco vem em `Resultado`, falha em `FalhaDeDependencia`. */
export function lerCatalogo(contexto: Leitura, filtro: FiltroDoCatalogoNaTela) {
  return contexto.dados.catalogoAdministracao.lerCatalogo(filtro);
}
/** TELA-210 a 212: o item e as opções (`null` só as opções); `valor` nulo é item inexistente. */
export function lerItem(contexto: Leitura, id: number | null) {
  return contexto.dados.catalogoAdministracao.lerItem(id);
}
/** TELA-213: a lista (`null`) ou um modelo; `valor` nulo é modelo inexistente. */
export function lerModelos(contexto: Leitura, id: number | null) {
  return contexto.dados.catalogoAdministracao.lerModelos(id);
}
/** TELA-214 e 215: a lista (`null`) ou um portal pelo slug; `valor` nulo é slug desconhecido. */
export function lerPortais(contexto: Leitura, slug: string | null) {
  return contexto.dados.catalogoAdministracao.lerPortais(slug);
}

/** RF-CA05: o portal só vai na criação (fixo depois). */
export function salvarCategoria(contexto: ContextoAdministracao, e: EntradaSalvarCategoria) {
  return contexto.dados.catalogoAdministracao.salvarCategoria(e.id, e.atualizadoEm, {
    ...(e.id === null && e.portalId !== null ? { portal_id: e.portalId } : {}),
    nome: e.nome, descricao: e.descricao, icone: e.icone, ativo: e.ativo,
  }, contexto.idCorrelacao);
}
/** RF-CA04: troca a categoria de posição com a vizinha; `movida` falso quando já está na ponta. */
export function moverCategoria(contexto: ContextoAdministracao, e: EntradaMoverCategoria) {
  return contexto.dados.catalogoAdministracao.moverCategoria(e.id, e.atualizadoEm, e.direcao, contexto.idCorrelacao);
}
/** RF-CA07: cria (`id` nulo) ou edita o item; o banco revalida o publicado e exige as confirmações. */
export function salvarItem(contexto: ContextoAdministracao, e: EntradaSalvarItem) {
  return contexto.dados.catalogoAdministracao.salvarItem(e.id, e.atualizadoEm, e.dados, contexto.idCorrelacao);
}
/** RF-CA09: publica (com os requisitos) ou retira do catálogo. */
export function publicarItem(contexto: ContextoAdministracao, e: EntradaPublicarItem) {
  return contexto.dados.catalogoAdministracao.publicarItem(e.id, e.atualizadoEm, e.publicado, contexto.idCorrelacao);
}
/** RF-CA13: grava o rascunho do formulário sem mudar a versão publicada. */
export function salvarRascunho(contexto: ContextoAdministracao, e: EntradaSalvarRascunho) {
  return contexto.dados.catalogoAdministracao.salvarRascunho(e.itemId, e.atualizadoEm, e.variaveis, contexto.idCorrelacao);
}
/** RF-CA13: publica o rascunho como a versão seguinte, com os avisos. */
export function publicarFormulario(contexto: ContextoAdministracao, e: EntradaPublicarFormulario) {
  return contexto.dados.catalogoAdministracao.publicarFormulario(e.itemId, e.atualizadoEm, contexto.idCorrelacao);
}
/** RF-CA16: grava níveis, regras e substituto; sem nível, exige a confirmação. */
export function salvarAprovacoes(contexto: ContextoAdministracao, e: EntradaSalvarAprovacoes) {
  return contexto.dados.catalogoAdministracao.salvarAprovacoes(
    e.itemId, e.atualizadoEm, e.niveis, e.substitutoId, e.confirmaSemAprovacao, contexto.idCorrelacao,
  );
}
/** RF-CA19: cria ou edita o modelo de tarefas, com as etapas contínuas. */
export function salvarModelo(contexto: ContextoAdministracao, e: EntradaSalvarModelo) {
  return contexto.dados.catalogoAdministracao.salvarModelo(e.id, e.atualizadoEm, e.dados, contexto.idCorrelacao);
}
/** RF-CA21 a 23: cria ou edita o portal, com as confirmações do público. */
export function salvarPortal(contexto: ContextoAdministracao, e: EntradaSalvarPortal) {
  return contexto.dados.catalogoAdministracao.salvarPortal(e.id, e.atualizadoEm, e.dados, contexto.idCorrelacao);
}

/** Spec 0032, seção 17: a cor e o texto do portal (TELA-216). */
export function lerIdentidadeDoPortal(contexto: Leitura, id: number) {
  return contexto.dados.catalogoAdministracao.lerIdentidadeDoPortal(id);
}

/** Grava a cor (vazia herda a da instalação) e o texto de boas-vindas. */
export function salvarIdentidadeDoPortal(contexto: ContextoAdministracao, e: EntradaSalvarIdentidade) {
  return contexto.dados.catalogoAdministracao.salvarIdentidadeDoPortal(e.id, e.atualizadoEm, e.cor, e.texto, contexto.idCorrelacao);
}

/** Spec 0032, seção 17: a cor da instalação (TELA-217). */
export function lerMarcaDaInstalacao(contexto: Leitura) {
  return contexto.dados.catalogoAdministracao.lerMarcaDaInstalacao();
}

/** Grava a cor da instalação; vazia volta à de fábrica. */
export function salvarMarcaDaInstalacao(contexto: ContextoAdministracao, e: EntradaSalvarMarca) {
  return contexto.dados.catalogoAdministracao.salvarMarcaDaInstalacao(e.atualizadoEm, e.cor, contexto.idCorrelacao);
}

