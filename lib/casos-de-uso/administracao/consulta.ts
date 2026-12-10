/**
 * Consultas da administração de pessoas (spec 0011, RF-U13 a RF-U18):
 * administrador e auditor. Lista paginada, fichas, estrutura, as três
 * matrizes (papel, grupo e pessoas por papel) e o "por que vê", com as
 * frases do domínio.
 */
import type { Explicacao, ListaDePessoas } from '@/lib/dados/administracao';
import type { EntradaExplicarAcesso, EntradaListarUsuarios } from '@/lib/dominio/administracao/entradas';
import { explicarAcesso as frasesDoAcesso } from '@/lib/dominio/administracao/explicacao';
import { MATRIZ_DE_PERMISSOES, matrizEmCsv } from '@/lib/dominio/administracao/matriz';
import { LIMITES_DA_ADMINISTRACAO as L } from '@/lib/dominio/administracao/tipos';
import { type Resultado, sucesso } from '@/lib/dominio/erros';
import type { ContextoAdministracao } from './pessoas';

/** Lista de pessoas, 20 por página (TELA-202). */
export async function listarUsuarios(contexto: ContextoAdministracao, e: EntradaListarUsuarios): Promise<Resultado<ListaDePessoas & { pagina: number }>> {
  const r = await contexto.dados.administracao.listarUsuarios({
    termo: e.termo, papel: e.papel, grupoId: e.grupoId, estado: e.estado, origem: e.origem,
    limite: L.porPagina, deslocamento: (e.pagina - 1) * L.porPagina,
  });
  return r.ok ? sucesso({ ...r.valor, pagina: e.pagina }) : r;
}

/** Ficha da pessoa (TELA-203); 404 quando não existe. */
export async function lerUsuario(contexto: ContextoAdministracao, e: { usuarioId: string }) {
  return contexto.dados.administracao.lerUsuario(e.usuarioId);
}

/** Grupos com pai, membros, coordenadores, restrito e ativo (TELA-206). */
export async function listarGrupos(contexto: ContextoAdministracao) {
  return contexto.dados.administracao.listarGrupos();
}

/** Ficha do grupo com membros, os dez níveis e os itens sensíveis (TELA-207); 404 quando não existe. */
export async function lerGrupo(contexto: ContextoAdministracao, e: { grupoId: number }) {
  return contexto.dados.administracao.lerGrupo(e.grupoId);
}

/** Departamentos e localizações com as contagens (TELA-241). */
export async function listarEstrutura(contexto: ContextoAdministracao) {
  return contexto.dados.administracao.listarEstrutura();
}

/** As três vistas da TELA-208: papel por funcionalidade (com o CSV), grupo por tipo e pessoas por papel. */
export async function matrizDePermissoes(contexto: ContextoAdministracao) {
  const grupos = await contexto.dados.administracao.matrizDeAcessos();
  if (!grupos.ok) return grupos;
  const contagem = await contexto.dados.administracao.contagemPorPapel();
  if (!contagem.ok) return contagem;
  return sucesso({ papeis: MATRIZ_DE_PERMISSOES, csv: matrizEmCsv(), grupos: grupos.valor, pessoasPorPapel: contagem.valor });
}

/** "Por que esta pessoa vê este registro?" (RF-329), com as frases. */
export async function explicarAcesso(
  contexto: ContextoAdministracao, e: EntradaExplicarAcesso,
): Promise<Resultado<Explicacao & { frases: string[] }>> {
  const r = await contexto.dados.administracao.explicarAcesso(e.pessoaId, e.numero);
  return r.ok ? sucesso({ ...r.valor, frases: frasesDoAcesso(r.valor.ve, r.valor.motivos) }) : r;
}
