/**
 * Grupos (spec 0011, RF-U08 a RF-U11): hierarquia de um nível, canal,
 * confirmações e níveis de acesso por tipo. `hierarquiaDeGrupoValida` é a
 * porta TypeScript de `privado.hierarquia_de_grupo_valida`, provada pelas
 * mesmas fixtures (bloco `hierarquia`). Domínio puro (SD-005).
 */
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import { MENSAGENS_DE_ADMINISTRACAO as M } from './mensagens';
import { type CanalDeGrupo, NIVEIS_DE_ACESSO, NIVEL_PADRAO, type NivelDeAcesso, TIPOS_DE_ACESSO, type TipoDeAcesso } from './tipos';

/** RN-523, P-017: com pai, o pai não tem pai, está ativo e o grupo não é pai de ninguém. */
export function hierarquiaDeGrupoValida(temPai: boolean, paiTemPai: boolean, paiAtivo: boolean, temFilhos: boolean): boolean {
  return !temPai || (!paiTemPai && paiAtivo && !temFilhos);
}

/** O id do Slack: letras maiúsculas e números, de 8 a 20 (o mesmo do banco). */
export const ID_DE_CANAL_SLACK = /^[A-Z0-9]{8,20}$/;

/**
 * Canal do grupo. Teams só se mantém (a URL vem das integrações, spec 0012);
 * Slack exige o id.
 */
export function conferirCanal(canal: CanalDeGrupo, idSlack: string | null, canalAtual: CanalDeGrupo | null): Resultado<void> {
  if (canal === 'teams' && canalAtual !== 'teams') return falha(new ErroDeDominio('entrada_invalida', M.canalTeams));
  if (canal === 'slack' && !ID_DE_CANAL_SLACK.test(idSlack ?? '')) return falha(new ErroDeDominio('entrada_invalida', M.canalSlack));
  return sucesso(undefined);
}

/** Estado do grupo antes da gravação (nulo quando é novo). */
export type GrupoAtual = { restrito: boolean; ativo: boolean; registrosAbertos: number };

/**
 * Confirmações do painel 3.2: ligar "restrito" e desativar com registros
 * abertos (RN-520).
 */
export function conferirConfirmacoesDoGrupo(
  atual: GrupoAtual | null, restrito: boolean, ativo: boolean, confirmacao: boolean,
): Resultado<void> {
  if (confirmacao) return sucesso(undefined);
  if (restrito && !(atual?.restrito ?? false)) return falha(new ErroDeDominio('entrada_invalida', M.confirmeORestrito));
  if (atual && atual.ativo && !ativo && atual.registrosAbertos > 0) {
    return falha(new ErroDeDominio('entrada_invalida', M.confirmeADesativacaoDoGrupo(atual.registrosAbertos)));
  }
  return sucesso(undefined);
}

/** Os dez tipos com o nível efetivo: o padrão onde não há linha. */
export function niveisEfetivos(linhas: Partial<Record<string, string>>): Record<TipoDeAcesso, NivelDeAcesso> {
  const r = {} as Record<TipoDeAcesso, NivelDeAcesso>;
  for (const tipo of TIPOS_DE_ACESSO) {
    const n = linhas[tipo];
    r[tipo] = n !== undefined && (NIVEIS_DE_ACESSO as readonly string[]).includes(n) ? (n as NivelDeAcesso) : NIVEL_PADRAO;
  }
  return r;
}
