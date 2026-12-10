/**
 * Vocabulário da administração de pessoas e grupos (spec 0011): papéis que
 * se gravam, tipos de registro e níveis de acesso do grupo, finalidades,
 * canais e estados da pessoa na lista. Os mesmos valores das restrições do
 * banco (migrações 20261205120100 e 20261211100000). Domínio puro (SD-005).
 */
import type { Papel } from '@/lib/dominio/autenticacao';

/** Papéis que se gravam: `solicitante` é implícito (RN-515) e nunca vai para `papeis_usuario` por aqui. */
export const PAPEIS_GRAVAVEIS = ['agente', 'coordenador', 'gestor_de_mudancas', 'administrador', 'auditor'] as const satisfies readonly Papel[];
export type PapelGravavel = (typeof PAPEIS_GRAVAVEIS)[number];

/** Papéis de escrita que não combinam com `auditor` (RN-516). */
export const PAPEIS_DE_ESCRITA = ['agente', 'coordenador', 'gestor_de_mudancas', 'administrador'] as const satisfies readonly PapelGravavel[];

/** Papéis cuja concessão pede a confirmação (painel de administração 3.1). */
export const PAPEIS_COM_CONFIRMACAO = ['administrador', 'auditor'] as const satisfies readonly PapelGravavel[];

/** Os dez tipos do acesso do grupo por tipo de registro (RF-327). */
export const TIPOS_DE_ACESSO = [
  'requisicao', 'item_requisicao', 'tarefa_catalogo', 'incidente', 'tarefa_incidente',
  'problema', 'tarefa_problema', 'mudanca', 'tarefa_mudanca', 'artigo',
] as const;
export type TipoDeAcesso = (typeof TIPOS_DE_ACESSO)[number];

/** Os quatro níveis (RN-524); `atender_atribuidos` é o padrão e não ocupa linha. */
export const NIVEIS_DE_ACESSO = ['nenhum', 'ler_atribuidos', 'atender_atribuidos', 'ler_todos'] as const;
export type NivelDeAcesso = (typeof NIVEIS_DE_ACESSO)[number];
export const NIVEL_PADRAO: NivelDeAcesso = 'atender_atribuidos';

export const FINALIDADES_DE_GRUPO = ['atendimento', 'aprovacao', 'cab'] as const;
export type FinalidadeDeGrupo = (typeof FINALIDADES_DE_GRUPO)[number];

/** Canal do grupo gravável por aqui; o Teams vem da tela de integrações (spec 0012). */
export const CANAIS_DE_GRUPO = ['nenhum', 'slack', 'teams'] as const;
export type CanalDeGrupo = (typeof CANAIS_DE_GRUPO)[number];

export const ESTADOS_DE_PESSOA = ['ativo', 'desativado', 'convidado', 'anonimizado'] as const;
export type EstadoDePessoa = (typeof ESTADOS_DE_PESSOA)[number];

export const ORIGENS_DE_PESSOA = ['manual', 'convite', 'csv', 'sso_jit', 'seed', 'demo'] as const;
export type OrigemDePessoa = (typeof ORIGENS_DE_PESSOA)[number];

/** Limites de texto e de lista, os mesmos das RPCs. */
export const LIMITES_DA_ADMINISTRACAO = {
  nomeMaximo: 120,
  emailMaximo: 254,
  telefoneMaximo: 30,
  cargoMaximo: 120,
  descricaoMaximo: 500,
  gruposPorPedido: 50,
  gruposSensiveis: 50,
  porPagina: 20,
  paginaMaxima: 100,
  termoMaximo: 120,
} as const;
