/**
 * Casos de uso da administração do catálogo, dos modelos de tarefas e dos
 * portais (spec 0032, entrega A). Finos de propósito: o banco confere tudo
 * de novo em cada RPC (guarda única, lote, confirmações, versão do pai);
 * aqui só a tradução das entradas para a forma da RPC.
 */
import type { ContextoAdministracao } from './pessoas';
import type {
  EntradaMoverCategoria, EntradaPublicarFormulario, EntradaPublicarItem, EntradaSalvarAprovacoes, EntradaSalvarCategoria,
  EntradaSalvarItem, EntradaSalvarModelo, EntradaSalvarPortal, EntradaSalvarRascunho,
} from '@/lib/dominio/catalogo/entradas-da-administracao';

type Leitura = Pick<ContextoAdministracao, 'dados'>;
export type FiltroDoCatalogoNaTela = { busca: string | null; situacao: 'publicado' | 'rascunho' | null; portalId: number | null; pagina: number };

export function lerCatalogo(contexto: Leitura, filtro: FiltroDoCatalogoNaTela) {
  return contexto.dados.catalogoAdministracao.lerCatalogo(filtro);
}
export function lerItem(contexto: Leitura, id: number | null) {
  return contexto.dados.catalogoAdministracao.lerItem(id);
}
export function lerModelos(contexto: Leitura, id: number | null) {
  return contexto.dados.catalogoAdministracao.lerModelos(id);
}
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
export function moverCategoria(contexto: ContextoAdministracao, e: EntradaMoverCategoria) {
  return contexto.dados.catalogoAdministracao.moverCategoria(e.id, e.atualizadoEm, e.direcao, contexto.idCorrelacao);
}
export function salvarItem(contexto: ContextoAdministracao, e: EntradaSalvarItem) {
  return contexto.dados.catalogoAdministracao.salvarItem(e.id, e.atualizadoEm, e.dados, contexto.idCorrelacao);
}
export function publicarItem(contexto: ContextoAdministracao, e: EntradaPublicarItem) {
  return contexto.dados.catalogoAdministracao.publicarItem(e.id, e.atualizadoEm, e.publicado, contexto.idCorrelacao);
}
export function salvarRascunho(contexto: ContextoAdministracao, e: EntradaSalvarRascunho) {
  return contexto.dados.catalogoAdministracao.salvarRascunho(e.itemId, e.atualizadoEm, e.variaveis, contexto.idCorrelacao);
}
export function publicarFormulario(contexto: ContextoAdministracao, e: EntradaPublicarFormulario) {
  return contexto.dados.catalogoAdministracao.publicarFormulario(e.itemId, e.atualizadoEm, contexto.idCorrelacao);
}
export function salvarAprovacoes(contexto: ContextoAdministracao, e: EntradaSalvarAprovacoes) {
  return contexto.dados.catalogoAdministracao.salvarAprovacoes(
    e.itemId, e.atualizadoEm, e.niveis, e.substitutoId, e.confirmaSemAprovacao, contexto.idCorrelacao,
  );
}
export function salvarModelo(contexto: ContextoAdministracao, e: EntradaSalvarModelo) {
  return contexto.dados.catalogoAdministracao.salvarModelo(e.id, e.atualizadoEm, e.dados, contexto.idCorrelacao);
}
export function salvarPortal(contexto: ContextoAdministracao, e: EntradaSalvarPortal) {
  return contexto.dados.catalogoAdministracao.salvarPortal(e.id, e.atualizadoEm, e.dados, contexto.idCorrelacao);
}
