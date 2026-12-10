/**
 * Grupos (spec 0011, RF-U08 a RF-U11): gravar, membros, acesso por tipo e
 * acesso sensível do item. Membros também pelo coordenador do grupo (sem a
 * marca de coordenador, RN-522); o resto, só o administrador. O banco
 * confere de novo e guarda hierarquia, finalidade e grupo inativo.
 */
import type { FichaDoGrupo, GrupoGravado } from '@/lib/dados/administracao';
import type { EntradaDefinirAcessos, EntradaSalvarGrupo } from '@/lib/dominio/administracao/entradas';
import { conferirCanal, conferirConfirmacoesDoGrupo, type GrupoAtual } from '@/lib/dominio/administracao/grupos';
import { MENSAGENS_DE_ADMINISTRACAO as M } from '@/lib/dominio/administracao/mensagens';
import { type NivelDeAcesso, TIPOS_DE_ACESSO, type TipoDeAcesso } from '@/lib/dominio/administracao/tipos';
import { ErroDeDominio, falha, type Resultado } from '@/lib/dominio/erros';
import type { ContextoAdministracao } from './pessoas';

/**
 * Cria ou edita o grupo. Na edição, lê o grupo para decidir canal e
 * confirmações com a mensagem certa (o banco recusa do mesmo jeito).
 */
export async function salvarGrupo(contexto: ContextoAdministracao, e: EntradaSalvarGrupo): Promise<Resultado<GrupoGravado>> {
  let atual: (GrupoAtual & { canal: FichaDoGrupo['canal_chat'] }) | null = null;
  if (e.id !== null) {
    const f = await contexto.dados.administracao.lerGrupo(e.id);
    if (!f.ok) return f;
    atual = { restrito: f.valor.restrito, ativo: f.valor.ativo, registrosAbertos: f.valor.registros_abertos, canal: f.valor.canal_chat };
  }
  const c = conferirCanal(e.canal, e.canalSlackId, atual?.canal ?? null);
  if (!c.ok) return c;
  const k = conferirConfirmacoesDoGrupo(atual, e.restrito, e.ativo, e.confirmacao);
  if (!k.ok) return k;
  const { confirmacao, ...grupo } = e;
  return contexto.dados.administracao.salvarGrupo(grupo, confirmacao, contexto.idCorrelacao);
}

/** Inclui membro; o coordenador (sem o papel de administrador) não dá a marca de coordenador. */
export async function incluirMembro(contexto: ContextoAdministracao, e: { grupoId: number; usuarioId: string; coordenador: boolean }) {
  if (e.coordenador && !contexto.papeis.includes('administrador')) return falha(new ErroDeDominio('sem_permissao', M.coordenadorSemMarca));
  return contexto.dados.administracao.incluirMembroGrupo(e.grupoId, e.usuarioId, e.coordenador, contexto.idCorrelacao);
}

/** Retira o membro; 404 quando a pessoa não está no grupo. O coordenador só retira quem não tem a marca (banco). */
export async function retirarMembro(contexto: ContextoAdministracao, e: { grupoId: number; usuarioId: string }) {
  return contexto.dados.administracao.retirarMembroGrupo(e.grupoId, e.usuarioId, contexto.idCorrelacao);
}

/** Grava os níveis informados; tipo sem valor fica como está (RF-327). */
export async function definirAcessos(contexto: ContextoAdministracao, e: EntradaDefinirAcessos) {
  const acessos: Partial<Record<TipoDeAcesso, NivelDeAcesso>> = {};
  for (const tipo of TIPOS_DE_ACESSO) {
    const n = e[tipo];
    if (n !== null) acessos[tipo] = n;
  }
  if (Object.keys(acessos).length === 0) return falha(new ErroDeDominio('entrada_invalida', M.niveis));
  return contexto.dados.administracao.definirAcessosGrupo(e.grupoId, acessos, contexto.idCorrelacao);
}

/** Troca a lista de grupos com acesso sensível do item sensível (RF-330); a mudança fica em destaque na trilha. */
export async function definirGruposSensiveis(contexto: ContextoAdministracao, e: { itemId: number; grupos: readonly number[] }) {
  return contexto.dados.administracao.definirGruposSensiveisItem(e.itemId, e.grupos, contexto.idCorrelacao);
}
