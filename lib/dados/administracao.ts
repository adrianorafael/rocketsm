/**
 * Acesso a dados da administração de pessoas e grupos (spec 0011, RF-U01 a
 * RF-U18; spec 0012, RF-V06 a RF-V13). Tudo pelo cliente da pessoa
 * (publishable key e cookies), só por RPC das migrações 20261211100000 a
 * 20261211100200 e 20261212100000 a 20261212100100; nenhuma chamada usa a
 * secret key e nenhuma fala com o Auth Admin (a conta no Auth é da etapa
 * `contas` do tique, lib/dados/contas.ts). As RPCs são `security definer` e
 * conferem sessão, MFA e papel; as guardas são gatilhos.
 *
 * O SQLSTATE vira código de domínio com a mensagem do domínio; a do banco
 * nunca sai (CTRL-045). O formato de cada resposta é conferido pelo Zod;
 * resposta fora dele é falha de dependência.
 *
 * Conferido em @supabase/postgrest-js (dentro de supabase-js 2.120.0):
 * `rpc(nome, argumentos)` devolve `{ data, error }` e `PostgrestError` traz
 * `code` (dist/index.d.mts), como em lib/dados/rpc.ts.
 */
import 'server-only';
import { z } from 'zod';
import type { Resultado } from '@/lib/dominio/erros';
import { Motivo } from '@/lib/dominio/administracao/explicacao';
import { MENSAGENS_DE_ADMINISTRACAO as M } from '@/lib/dominio/administracao/mensagens';
import {
  ESTADOS_DE_PESSOA, FINALIDADES_DE_GRUPO, CANAIS_DE_GRUPO, NIVEIS_DE_ACESSO, type CanalDeGrupo, type FinalidadeDeGrupo,
  type NivelDeAcesso, type PapelGravavel, type TipoDeAcesso,
} from '@/lib/dominio/administracao/tipos';
import { chamarRpc, type ClienteRpc, formato, type Traducoes, traducoesPadrao } from './rpc';

export type ClienteAdministracao = ClienteRpc;

/**
 * Os códigos próprios da reautenticação (spec 0021, RF-D23), de toda RPC da
 * tabela do RF-D20: `28R01` (a sessão não provou o código há pouco) vira
 * `reautenticacao_exigida`, que abre a reconfirmação; `28R02` (o fator de
 * quem pede não é o estabelecido) vira `fator_nao_estabelecido`, que nunca a
 * abre. A mensagem do `28R02` aqui é a sem data: o caso de uso a troca pela
 * da leitura que tiver.
 */
export const TRADUCOES_DA_REAUTENTICACAO: Traducoes = {
  '28R01': { codigo: 'reautenticacao_exigida', mensagem: M.reautenticacaoExigida },
  '28R02': { codigo: 'fator_nao_estabelecido', mensagem: M.reautenticacaoFatorRecenteSemData },
};

const PADRAO: Traducoes = {
  ...traducoesPadrao({
    semPermissao: M.semPermissao, naoEncontrado: M.pessoaNaoEncontrada, conflitoDeVersao: M.conflitoDeVersao,
    regraViolada: M.recusadoPeloBanco, entradaInvalida: M.entradaInvalida,
  }),
  ...TRADUCOES_DA_REAUTENTICACAO,
  // Spec 0031, C3 e C1: o lote de demonstração e a explicação do sensível.
  '22023:lote': { codigo: 'entrada_invalida', mensagem: M.outroLote },
  '28S01': { codigo: 'regra_violada', mensagem: M.explicacaoSensivel },
};

async function chamar<S extends z.ZodType>(
  cliente: ClienteAdministracao, nome: string, argumentos: Record<string, unknown>, esquema: S, traducoes: Traducoes = {},
): Promise<Resultado<z.infer<S>>> {
  const r = await chamarRpc(cliente, nome, argumentos, PADRAO, traducoes);
  return r.ok ? { ok: true, valor: formato(esquema, r.valor) } : r;
}

const t = (codigo: 'regra_violada' | 'entrada_invalida' | 'nao_encontrado', mensagem: string) => ({ codigo, mensagem });
const Data = z.string().nullable();
const Nomeado = z.object({ id: z.union([z.string(), z.number().int()]), nome: z.string() }).nullable();
const Gravado = z.object({ id: z.number().int().positive(), atualizado_em: z.string() });
export type Gravado = z.infer<typeof Gravado>;
const Niveis = z.record(z.string(), z.enum(NIVEIS_DE_ACESSO));

// ---------------------------------------------------------------------
// Pessoas
// ---------------------------------------------------------------------

/** Campos do perfil comuns à edição e ao pedido de conta. */
export type CamposDaPessoa = {
  nome: string; telefone: string | null; cargo: string | null; departamentoId: number | null; localizacaoId: number | null;
  gestorId: string | null; fuso: string | null; vip: boolean;
};

function argumentosDaPessoa(p: CamposDaPessoa) {
  return {
    p_nome: p.nome, p_telefone: p.telefone, p_cargo: p.cargo, p_departamento_id: p.departamentoId,
    p_localizacao_id: p.localizacaoId, p_gestor_id: p.gestorId, p_fuso: p.fuso, p_vip: p.vip,
  };
}

const CAMPOS_DA_PESSOA: Traducoes = { '22023': t('entrada_invalida', M.camposDaPessoa) };

/** Edita a pessoa com a trava por `atualizado_em` (`public.salvar_usuario`). */
export function salvarUsuario(
  cliente: ClienteAdministracao, usuarioId: string, atualizadoEm: string, p: CamposDaPessoa, idCorrelacao: string,
): Promise<Resultado<Gravado>> {
  return chamar(cliente, 'salvar_usuario', {
    p_usuario: usuarioId, p_atualizado_em: atualizadoEm, ...argumentosDaPessoa(p), p_id_correlacao: idCorrelacao,
  }, Gravado, { ...CAMPOS_DA_PESSOA, '23514': t('regra_violada', M.cicloDeGestores) });
}

export type GrupoDoPedido = { grupoId: number; coordenador: boolean };
const PedidoGravado = z.object({ id: z.number().int().positive(), modo: z.enum(['convite', 'cadastro']), estado: z.string() });
export type PedidoGravado = z.infer<typeof PedidoGravado>;

/** Grava o pedido de conta (`public.convidar_usuario`); a conta nasce na etapa `contas`. */
export function convidarUsuario(
  cliente: ClienteAdministracao, p: CamposDaPessoa & { email: string; papeis: readonly PapelGravavel[]; grupos: readonly GrupoDoPedido[] },
  confirmacao: boolean, idCorrelacao: string,
): Promise<Resultado<PedidoGravado>> {
  return chamar(cliente, 'convidar_usuario', {
    ...argumentosDaPessoa(p), p_email: p.email, p_papeis: p.papeis,
    p_grupos: p.grupos.map((g) => ({ grupo_id: g.grupoId, coordenador: g.coordenador })),
    p_confirmacao: confirmacao, p_id_correlacao: idCorrelacao,
  }, PedidoGravado, { ...CAMPOS_DA_PESSOA, '23505': t('regra_violada', M.emailRepetido) });
}

const EstadoDoConvite = z.object({ id: z.number().int().positive(), estado: z.string() });
const CONVITE: Traducoes = { P0002: t('nao_encontrado', M.conviteNaoEncontrado), '23514': t('regra_violada', M.conviteEncerrado) };

/** Devolve o pedido à fila, do zero (`public.reenviar_convite`). */
export function reenviarConvite(cliente: ClienteAdministracao, conviteId: number, idCorrelacao: string) {
  return chamar(cliente, 'reenviar_convite', { p_convite: conviteId, p_id_correlacao: idCorrelacao }, EstadoDoConvite, CONVITE);
}

/** Cancela o pedido; com a conta já criada e a senha pendente, desativa e pede o banimento. */
export function cancelarConvite(cliente: ClienteAdministracao, conviteId: number, idCorrelacao: string) {
  return chamar(cliente, 'cancelar_convite', { p_convite: conviteId, p_id_correlacao: idCorrelacao }, EstadoDoConvite,
    { ...CONVITE, '23514': t('regra_violada', M.conviteAceito) });
}

const Desativado = z.object({
  id: z.string(), ativo: z.literal(false), registros_abertos: z.number().int().min(0), aprovacoes_pendentes: z.number().int().min(0),
  // Spec 0012 (RF-V07): o repasse das aprovações; opcionais para a RPC da 0011.
  aprovacoes_repassadas: z.number().int().min(0).default(0),
  aprovacoes_sem_substituto: z.number().int().min(0).default(0),
});
export type Desativado = z.infer<typeof Desativado>;
const ULTIMO_ADMINISTRADOR: Traducoes = { '23514': t('regra_violada', M.ultimoAdministrador) };

/** Desativa, corta as sessões e pede o banimento (`public.desativar_usuario`). */
export function desativarUsuario(cliente: ClienteAdministracao, usuarioId: string, idCorrelacao: string): Promise<Resultado<Desativado>> {
  return chamar(cliente, 'desativar_usuario', { p_usuario: usuarioId, p_id_correlacao: idCorrelacao }, Desativado, ULTIMO_ADMINISTRADOR);
}

/** Reativa com os mesmos papéis e pede o desbanimento. */
export function reativarUsuario(cliente: ClienteAdministracao, usuarioId: string, idCorrelacao: string) {
  return chamar(cliente, 'reativar_usuario', { p_usuario: usuarioId, p_id_correlacao: idCorrelacao },
    z.object({ id: z.string(), ativo: z.literal(true) }));
}

/** Encerra as sessões de outra pessoa (RF-349). */
export function encerrarSessoesUsuario(cliente: ClienteAdministracao, usuarioId: string, idCorrelacao: string) {
  return chamar(cliente, 'encerrar_sessoes_usuario', { p_usuario: usuarioId, p_id_correlacao: idCorrelacao },
    z.object({ id: z.string(), encerradas_em: z.string() }));
}

/** Pede a troca do e-mail (`public.trocar_email_usuario`, RF-V08); o Auth manda o link na etapa `contas`. */
export function trocarEmailUsuario(cliente: ClienteAdministracao, usuarioId: string, novoEmail: string, idCorrelacao: string) {
  return chamar(cliente, 'trocar_email_usuario', { p_usuario: usuarioId, p_novo_email: novoEmail, p_id_correlacao: idCorrelacao },
    z.object({ id: z.number().int().positive(), estado: z.string() }),
    { '22023': t('entrada_invalida', M.email), '23505': t('regra_violada', M.emailRepetido) });
}

/** Redefine o MFA de outra pessoa (`public.redefinir_mfa_usuario`, RF-V09): o banco exige aal2. */
export function redefinirMfaUsuario(cliente: ClienteAdministracao, usuarioId: string, idCorrelacao: string) {
  return chamar(cliente, 'redefinir_mfa_usuario', { p_usuario: usuarioId, p_id_correlacao: idCorrelacao },
    z.object({ id: z.string(), encerradas_em: z.string() }), { '42501': t('regra_violada', M.mfaPedeSegundoFator) });
}

/**
 * Desbloqueia o segundo fator de outra pessoa (`public.desbloquear_segundo_fator_usuario`,
 * reconferência da spec 0019, PEND-226): apaga as tentativas de código das
 * duas chaves de limite e grava a trilha. O banco exige aal2. Desde a 0.19.2
 * (migração 20261219100500, PEND-251), o banco também avisa a pessoa no app
 * e por e-mail; a resposta continua a mesma. Desde a 0.20.3 (migração
 * 20261222100400, PEND-285), o texto é fixo, a janela é a do tipo, e o
 * desbloqueio que não removeu tentativa não manda e-mail.
 */
export function desbloquearSegundoFatorUsuario(cliente: ClienteAdministracao, usuarioId: string, idCorrelacao: string) {
  return chamar(cliente, 'desbloquear_segundo_fator_usuario', { p_usuario: usuarioId, p_id_correlacao: idCorrelacao },
    z.object({ id: z.string(), tentativas_removidas: z.number().int().nonnegative() }), { '42501': t('regra_violada', M.desbloqueioPedeSegundoFator) });
}

/** Uma linha já validada pelo domínio, na forma que `public.importar_usuarios` lê. */
export type LinhaParaImportar = {
  linha: number; nome: string; email: string; cargo: string | null; departamento: string | null; localidade: string | null;
  email_gestor: string | null; grupos: readonly string[]; papeis: readonly PapelGravavel[];
};
const Importacao = z.object({
  criadas: z.number().int().min(0), atualizadas: z.number().int().min(0), ignoradas: z.number().int().min(0), erros: z.number().int().min(0),
  erros_por_linha: z.array(z.object({ linha: z.number().int(), codigo: z.string() })),
  convites: z.array(z.number().int().positive()),
  envio_liberado: z.boolean(),
});
export type Importacao = z.infer<typeof Importacao>;

/** Importa as linhas numa transação (`public.importar_usuarios`, RF-V10, RF-V13); a linha recusada volta com o código. */
export function importarUsuarios(
  cliente: ClienteAdministracao, linhas: readonly LinhaParaImportar[], modo: 'criar' | 'criar_e_atualizar', enviar: boolean,
  confirmacao: boolean, idCorrelacao: string,
): Promise<Resultado<Importacao>> {
  return chamar(cliente, 'importar_usuarios', {
    p_linhas: linhas, p_modo: modo, p_enviar: enviar, p_confirmacao: confirmacao, p_id_correlacao: idCorrelacao,
  }, Importacao, { '22023': t('entrada_invalida', M.entradaInvalida) });
}

/** Libera o envio dos convites guardados da importação (`public.liberar_convites`, RF-V11). */
export function liberarConvites(cliente: ClienteAdministracao, convites: readonly number[], idCorrelacao: string) {
  return chamar(cliente, 'liberar_convites', { p_convites: convites, p_id_correlacao: idCorrelacao },
    z.object({ liberados: z.number().int().min(0) }), { '22023': t('entrada_invalida', M.conviteNaoLiberado) });
}

const PapeisDefinidos = z.object({ id: z.string(), papeis: z.array(z.string()), sessoes_encerradas: z.boolean() });
export type PapeisDefinidos = z.infer<typeof PapeisDefinidos>;

/** Troca o conjunto de papéis (`public.definir_papeis_usuario`). */
export function definirPapeisUsuario(
  cliente: ClienteAdministracao, usuarioId: string, papeis: readonly PapelGravavel[], confirmacao: boolean, idCorrelacao: string,
): Promise<Resultado<PapeisDefinidos>> {
  return chamar(cliente, 'definir_papeis_usuario', {
    p_usuario: usuarioId, p_papeis: papeis, p_confirmacao: confirmacao, p_id_correlacao: idCorrelacao,
  }, PapeisDefinidos, { ...ULTIMO_ADMINISTRADOR, '22023': t('entrada_invalida', M.auditorSemEscrita) });
}

/**
 * Troca o conjunto de papéis só se os do banco ainda forem os carregados
 * (`public.definir_papeis_usuario_conferidos`, migração 20261223200200;
 * spec 0021, emenda da PEND-283). O banco trava a linha do perfil, compara
 * os papéis atuais com `esperados` e, se mudaram, recusa com `40001`, que
 * vira `conflito_de_versao`; senão, delega a `definir_papeis_usuario`.
 */
export function definirPapeisConferidos(
  cliente: ClienteAdministracao, usuarioId: string, esperados: readonly string[], papeis: readonly PapelGravavel[],
  confirmacao: boolean, idCorrelacao: string,
): Promise<Resultado<PapeisDefinidos>> {
  return chamar(cliente, 'definir_papeis_usuario_conferidos', {
    p_usuario: usuarioId, p_papeis_esperados: esperados, p_papeis: papeis, p_confirmacao: confirmacao, p_id_correlacao: idCorrelacao,
  }, PapeisDefinidos, { ...ULTIMO_ADMINISTRADOR, '22023': t('entrada_invalida', M.auditorSemEscrita) });
}

// ---------------------------------------------------------------------
// Estrutura organizacional
// ---------------------------------------------------------------------

const ESTRUTURA: Traducoes = {
  P0002: t('nao_encontrado', M.estruturaNaoEncontrada), '23505': t('regra_violada', M.nomeRepetido),
  '23514': t('regra_violada', M.gestorInativo),
};

export type Departamento = { id: number | null; atualizadoEm: string | null; nome: string; gestorId: string | null; ativo: boolean };
export type Localizacao = { id: number | null; atualizadoEm: string | null; nome: string; ativo: boolean };

export function salvarDepartamento(cliente: ClienteAdministracao, d: Departamento, idCorrelacao: string): Promise<Resultado<Gravado>> {
  return chamar(cliente, 'salvar_departamento', {
    p_id: d.id, p_atualizado_em: d.atualizadoEm, p_nome: d.nome, p_gestor_id: d.gestorId, p_ativo: d.ativo, p_id_correlacao: idCorrelacao,
  }, Gravado, ESTRUTURA);
}

export function salvarLocalizacao(cliente: ClienteAdministracao, l: Localizacao, idCorrelacao: string): Promise<Resultado<Gravado>> {
  return chamar(cliente, 'salvar_localizacao', {
    p_id: l.id, p_atualizado_em: l.atualizadoEm, p_nome: l.nome, p_ativo: l.ativo, p_id_correlacao: idCorrelacao,
  }, Gravado, ESTRUTURA);
}

// ---------------------------------------------------------------------
// Grupos
// ---------------------------------------------------------------------

export type GrupoAGravar = {
  id: number | null; atualizadoEm: string | null; nome: string; descricao: string | null; finalidade: FinalidadeDeGrupo;
  email: string | null; paiId: number | null; visivelParaGrupoPai: boolean; restrito: boolean; calendarioId: number | null;
  slaPadraoId: number | null; canal: CanalDeGrupo; canalSlackId: string | null; ativo: boolean;
};
const GrupoGravado = z.object({ id: z.number().int().positive(), atualizado_em: z.string(), registros_abertos: z.number().int().min(0) });
export type GrupoGravado = z.infer<typeof GrupoGravado>;

/** Cria ou edita o grupo (`public.salvar_grupo`). */
export function salvarGrupo(cliente: ClienteAdministracao, g: GrupoAGravar, confirmacao: boolean, idCorrelacao: string): Promise<Resultado<GrupoGravado>> {
  return chamar(cliente, 'salvar_grupo', {
    p_id: g.id, p_atualizado_em: g.atualizadoEm, p_nome: g.nome, p_descricao: g.descricao, p_finalidade: g.finalidade,
    p_email: g.email, p_pai_id: g.paiId, p_visivel_para_grupo_pai: g.visivelParaGrupoPai, p_restrito: g.restrito,
    p_calendario_id: g.calendarioId, p_definicao_sla_padrao_id: g.slaPadraoId, p_canal_chat: g.canal,
    p_canal_slack_id: g.canalSlackId, p_ativo: g.ativo, p_confirmacao: confirmacao, p_id_correlacao: idCorrelacao,
  }, GrupoGravado, {
    P0002: t('nao_encontrado', M.grupoNaoEncontrado), '23505': t('regra_violada', M.nomeRepetido),
    '23514': t('regra_violada', M.hierarquia), '55000': t('regra_violada', M.finalidadeEmUso),
  });
}

const Membro = z.object({ grupo_id: z.number().int(), usuario_id: z.string() });
const MEMBROS: Traducoes = {
  P0002: t('nao_encontrado', M.grupoNaoEncontrado), '22023': t('entrada_invalida', M.grupoInativo),
};

/** Inclui ou atualiza a marca de coordenador (`public.incluir_membro_grupo`). */
export function incluirMembroGrupo(cliente: ClienteAdministracao, grupoId: number, usuarioId: string, coordenador: boolean, idCorrelacao: string) {
  return chamar(cliente, 'incluir_membro_grupo', {
    p_grupo: grupoId, p_usuario: usuarioId, p_coordenador: coordenador, p_id_correlacao: idCorrelacao,
  }, Membro.extend({ coordenador: z.boolean() }), MEMBROS);
}

export function retirarMembroGrupo(cliente: ClienteAdministracao, grupoId: number, usuarioId: string, idCorrelacao: string) {
  return chamar(cliente, 'retirar_membro_grupo', { p_grupo: grupoId, p_usuario: usuarioId, p_id_correlacao: idCorrelacao }, Membro,
    { P0002: t('nao_encontrado', M.membroNaoEncontrado) });
}

/** Grava os níveis por tipo (`public.definir_acessos_grupo`); devolve os dez efetivos. */
export function definirAcessosGrupo(
  cliente: ClienteAdministracao, grupoId: number, acessos: Partial<Record<TipoDeAcesso, NivelDeAcesso>>, idCorrelacao: string,
) {
  return chamar(cliente, 'definir_acessos_grupo', { p_grupo: grupoId, p_acessos: acessos, p_id_correlacao: idCorrelacao },
    z.object({ grupo_id: z.number().int(), niveis: Niveis }),
    { P0002: t('nao_encontrado', M.grupoNaoEncontrado), '22023': t('entrada_invalida', M.niveis) });
}

/** Lista de grupos com acesso sensível do item (`public.definir_grupos_sensiveis_item`). */
export function definirGruposSensiveisItem(cliente: ClienteAdministracao, itemId: number, grupos: readonly number[], idCorrelacao: string) {
  return chamar(cliente, 'definir_grupos_sensiveis_item', { p_item: itemId, p_grupos: grupos, p_id_correlacao: idCorrelacao },
    z.object({ item_id: z.number().int(), grupos: z.array(z.number().int()) }), {
      P0002: t('nao_encontrado', M.itemNaoEncontrado), '23514': t('regra_violada', M.itemNaoSensivel),
      '22023': t('entrada_invalida', M.gruposSensiveis),
    });
}

// ---------------------------------------------------------------------
// Consulta (administrador e auditor)
// ---------------------------------------------------------------------

const PessoaNaLista = z.object({
  id: z.string().nullable(), convite_id: z.number().int().nullable(), nome: z.string(), email: z.string().nullable(),
  estado: z.enum(ESTADOS_DE_PESSOA), origem: z.string(), departamento: z.string().nullable(), papeis: z.array(z.string()),
  grupos: z.array(z.number().int()),
});
const ListaDePessoas = z.object({ total: z.number().int().min(0), itens: z.array(PessoaNaLista) });
export type ListaDePessoas = z.infer<typeof ListaDePessoas>;
export type FiltrosDePessoas = {
  termo: string | null; papel: string | null; grupoId: number | null; estado: string | null; origem: string | null;
  limite: number; deslocamento: number;
};

export function listarUsuarios(cliente: ClienteAdministracao, f: FiltrosDePessoas): Promise<Resultado<ListaDePessoas>> {
  return chamar(cliente, 'listar_usuarios', {
    p_termo: f.termo, p_papel: f.papel, p_grupo: f.grupoId, p_estado: f.estado, p_origem: f.origem,
    p_limite: f.limite, p_deslocamento: f.deslocamento,
  }, ListaDePessoas, { '22023': t('entrada_invalida', M.filtros) });
}

const FichaDaPessoa = z.object({
  id: z.string(), nome: z.string(), email: z.string().nullable(), telefone: z.string().nullable(), cargo: z.string().nullable(),
  departamento_id: z.number().int().nullable(), departamento: z.string().nullable(),
  localizacao_id: z.number().int().nullable(), localidade: z.string().nullable(), gestor: Nomeado,
  fuso: z.string().nullable(), vip: z.boolean(), ativo: z.boolean(), estado: z.enum(ESTADOS_DE_PESSOA), origem: z.string(),
  desativado_em: Data, sessoes_encerradas_em: Data, atualizado_em: z.string(), papeis: z.array(z.string()),
  grupos: z.array(z.object({ id: z.number().int(), nome: z.string(), coordenador: z.boolean() })),
  convite: z.object({ id: z.number().int(), estado: z.string(), modo: z.string(), criado_em: z.string(), enviado_em: Data }).nullable(),
  ultimo_administrador: z.boolean(), registros_abertos: z.number().int().min(0), aprovacoes_pendentes: z.number().int().min(0),
});
export type FichaDaPessoa = z.infer<typeof FichaDaPessoa>;

export function lerUsuario(cliente: ClienteAdministracao, usuarioId: string): Promise<Resultado<FichaDaPessoa>> {
  return chamar(cliente, 'ler_usuario', { p_usuario: usuarioId }, FichaDaPessoa);
}

const GrupoNaLista = z.object({
  id: z.number().int(), nome: z.string(), finalidade: z.enum(FINALIDADES_DE_GRUPO), pai_id: z.number().int().nullable(),
  visivel_para_grupo_pai: z.boolean(), restrito: z.boolean(), ativo: z.boolean(), membros: z.number().int(), coordenadores: z.number().int(),
});
export type GrupoNaLista = z.infer<typeof GrupoNaLista>;

export function listarGrupos(cliente: ClienteAdministracao): Promise<Resultado<GrupoNaLista[]>> {
  return chamar(cliente, 'listar_grupos', {}, z.array(GrupoNaLista));
}

const FichaDoGrupo = z.object({
  id: z.number().int(), nome: z.string(), descricao: z.string().nullable(), finalidade: z.enum(FINALIDADES_DE_GRUPO),
  email: z.string().nullable(), pai_id: z.number().int().nullable(), visivel_para_grupo_pai: z.boolean(), restrito: z.boolean(),
  ativo: z.boolean(), calendario_id: z.number().int().nullable(), definicao_sla_padrao_id: z.number().int().nullable(),
  canal_chat: z.enum(CANAIS_DE_GRUPO), canal_slack_id: z.string().nullable(), atualizado_em: z.string(), tem_filhos: z.boolean(),
  registros_abertos: z.number().int().min(0),
  membros: z.array(z.object({ id: z.string(), nome: z.string(), ativo: z.boolean(), coordenador: z.boolean() })),
  niveis: Niveis, itens_sensiveis: z.array(z.object({ id: z.number().int(), nome: z.string() })),
});
export type FichaDoGrupo = z.infer<typeof FichaDoGrupo>;

export function lerGrupo(cliente: ClienteAdministracao, grupoId: number): Promise<Resultado<FichaDoGrupo>> {
  return chamar(cliente, 'ler_grupo', { p_grupo: grupoId }, FichaDoGrupo, { P0002: t('nao_encontrado', M.grupoNaoEncontrado) });
}

const Estrutura = z.object({
  departamentos: z.array(z.object({
    id: z.number().int(), nome: z.string(), ativo: z.boolean(), atualizado_em: z.string(), gestor: Nomeado, pessoas: z.number().int(),
  })),
  localizacoes: z.array(z.object({ id: z.number().int(), nome: z.string(), ativo: z.boolean(), atualizado_em: z.string(), pessoas: z.number().int() })),
});
export type Estrutura = z.infer<typeof Estrutura>;

export function listarEstrutura(cliente: ClienteAdministracao): Promise<Resultado<Estrutura>> {
  return chamar(cliente, 'listar_estrutura', {}, Estrutura);
}

const MatrizDeGrupos = z.array(z.object({ id: z.number().int(), nome: z.string(), ativo: z.boolean(), niveis: Niveis }));
export type MatrizDeGrupos = z.infer<typeof MatrizDeGrupos>;

export function matrizDeAcessos(cliente: ClienteAdministracao): Promise<Resultado<MatrizDeGrupos>> {
  return chamar(cliente, 'matriz_de_acessos', {}, MatrizDeGrupos);
}

export function contagemPorPapel(cliente: ClienteAdministracao): Promise<Resultado<Record<string, number>>> {
  return chamar(cliente, 'contagem_por_papel', {}, z.record(z.string(), z.number().int().min(0)));
}

const Explicacao = z.object({
  numero: z.string(), tipo: z.string(), estado: z.string(), sensivel: z.boolean(), titulo: z.string().nullable(),
  ve: z.boolean(), atende: z.boolean(), motivos: z.array(Motivo),
});
export type Explicacao = z.infer<typeof Explicacao>;

/** "Por que esta pessoa vê este registro?" (`public.explicar_acesso`). */
export function explicarAcesso(cliente: ClienteAdministracao, pessoaId: string, numero: string): Promise<Resultado<Explicacao>> {
  return chamar(cliente, 'explicar_acesso', { p_pessoa: pessoaId, p_numero: numero }, Explicacao,
    { P0002: t('nao_encontrado', M.registroNaoEncontrado) });
}

// ---------------------------------------------------------------------
// Leituras das telas de pessoas (spec 0021, migração 20261220100000):
// só o administrador ativo com MFA satisfeito. Esquemas estritos: chave nova
// na RPC exige a chave aqui no mesmo commit.
// ---------------------------------------------------------------------

const Contagem = z.number().int().min(0);
const PessoasPorEstado = z.strictObject({ ativo: Contagem, convidado: Contagem, desativado: Contagem, anonimizado: Contagem });
export type PessoasPorEstado = z.infer<typeof PessoasPorEstado>;

/** Quantas pessoas há em cada estado (`public.contar_pessoas_por_estado`, RF-D05). */
export function contarPessoasPorEstado(cliente: ClienteAdministracao): Promise<Resultado<PessoasPorEstado>> {
  return chamar(cliente, 'contar_pessoas_por_estado', {}, PessoasPorEstado);
}

const UltimosAcessos = z.strictObject({
  pessoas: z.array(z.strictObject({ id: z.string(), ultimo_acesso: Data, convite_enviado_em: Data })),
  convites: z.array(z.strictObject({ convite_id: z.number().int().positive(), estado: z.enum(['pendente', 'falhou']) })),
});
export type UltimosAcessos = z.infer<typeof UltimosAcessos>;

/**
 * Último acesso, envio do convite e estado do convite sem conta, só dos ids
 * da página (`public.ultimos_acessos_de_usuarios`, RF-D06; até 20 de cada).
 */
export function ultimosAcessosDeUsuarios(
  cliente: ClienteAdministracao, usuarios: readonly string[], convites: readonly number[],
): Promise<Resultado<UltimosAcessos>> {
  return chamar(cliente, 'ultimos_acessos_de_usuarios', { p_usuarios: usuarios, p_convites: convites }, UltimosAcessos,
    { '22023': t('entrada_invalida', M.filtros) });
}

const ModoDeCadastro = z.strictObject({ convites_ativos: z.boolean() });
export type ModoDeCadastroLido = z.infer<typeof ModoDeCadastro>;

/**
 * O modo de cadastro da instalação (`public.ler_modo_de_cadastro`, PEND-308;
 * migração 20261222100500): `instalacao.convites_ativos`, só para o
 * administrador com o MFA satisfeito, para os textos da TELA-204.
 */
export function lerModoDeCadastro(cliente: ClienteAdministracao): Promise<Resultado<ModoDeCadastroLido>> {
  return chamar(cliente, 'ler_modo_de_cadastro', {}, ModoDeCadastro);
}

const AcessoDaPessoa = z.strictObject({
  cadastrado_em: z.string(), ultimo_acesso: Data, sessoes_abertas: Contagem, fator_desde: Data, segundo_fator_bloqueado: z.boolean(),
});
export type AcessoDaPessoa = z.infer<typeof AcessoDaPessoa>;

/** O cartão "Acesso e sessões" da ficha (`public.ler_acesso_de_usuario`, RF-D14); 404 quando não existe. */
export function lerAcessoDeUsuario(cliente: ClienteAdministracao, usuarioId: string): Promise<Resultado<AcessoDaPessoa>> {
  return chamar(cliente, 'ler_acesso_de_usuario', { p_usuario: usuarioId }, AcessoDaPessoa);
}
