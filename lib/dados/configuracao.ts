/**
 * Acesso a dados da configuração da instalação e do processo (spec 0013,
 * RF-W01 a RF-W16). Tudo pelo cliente da pessoa (publishable key e
 * cookies), só por RPC da migração 20261213100100; nenhuma escrita direta
 * em tabela. As RPCs são `security definer` e conferem sessão, MFA e
 * papel; as guardas de dado são gatilhos que valem também para o dono.
 *
 * O SQLSTATE vira código de domínio com a mensagem do domínio; a do banco
 * nunca sai (CTRL-045). O formato de cada resposta é conferido pelo Zod;
 * resposta fora dele é falha de dependência.
 *
 * O texto cifrado e o nonce do Teams vão como texto `\x<hex>`, a forma de
 * entrada de `bytea` do Postgres, como o hash de lib/dados/origens.ts; a
 * passagem pelo PostgREST até o parâmetro `bytea` fica a verificar num
 * projeto (CT-W08).
 */
import 'server-only';
import { z } from 'zod';
import type { Resultado } from '@/lib/dominio/erros';
import { type IdentificacaoConferida, MENSAGENS_DA_IDENTIFICACAO } from '@/lib/dominio/configuracao/identificacao';
import type { CelulaDaMatriz } from '@/lib/dominio/configuracao/matriz';
import { MENSAGENS_DA_CONFIGURACAO as M } from '@/lib/dominio/configuracao/mensagens';
import { CRITICIDADES, ITENS_AUTOMATICOS, ITENS_MANUAIS, USOS_DE_MOTIVO } from '@/lib/dominio/configuracao/tipos';
import { IMPACTOS, PRIORIDADES, URGENCIAS } from '@/lib/dominio/registros/prioridade';
import { TRADUCOES_DA_REAUTENTICACAO } from './administracao';
import { chamarRpc, type ClienteRpc, formato, type Traducoes, traducoesPadrao } from './rpc';

export type ClienteConfiguracao = ClienteRpc;

const PADRAO = traducoesPadrao({
  semPermissao: M.semPermissao, naoEncontrado: M.naoEncontrado, conflitoDeVersao: M.conflitoDeVersao,
  regraViolada: M.recusadoPeloBanco, entradaInvalida: M.entradaInvalida,
});

async function chamar<S extends z.ZodType>(
  cliente: ClienteConfiguracao, nome: string, argumentos: Record<string, unknown>, esquema: S, traducoes: Traducoes = {},
): Promise<Resultado<z.infer<S>>> {
  const r = await chamarRpc(cliente, nome, argumentos, PADRAO, traducoes);
  return r.ok ? { ok: true, valor: formato(esquema, r.valor) } : r;
}

const t = (codigo: 'regra_violada' | 'entrada_invalida' | 'nao_encontrado', mensagem: string) => ({ codigo, mensagem });
const Data = z.string();
const DataOuNula = z.string().nullable();

// ---------------------------------------------------------------------
// Identificação da instalação (spec 0034, RF-AD08)
// ---------------------------------------------------------------------
const Identificacao = z.strictObject({
  nome_empresa: z.string(), dpo_nome: z.string().nullable(), dpo_email: z.string().nullable(), atualizado_em: Data,
});
export type Identificacao = z.infer<typeof Identificacao>;

/** Nome da empresa e encarregado (`public.ler_identificacao_da_instalacao`); `atualizado_em` é a trava. */
export function lerIdentificacao(cliente: ClienteConfiguracao): Promise<Resultado<Identificacao>> {
  return chamar(cliente, 'ler_identificacao_da_instalacao', {}, Identificacao);
}

/** Grava com a trava (`public.salvar_identificacao_da_instalacao`); exige a sessão em aal2 no banco. */
export function salvarIdentificacao(
  cliente: ClienteConfiguracao, v: IdentificacaoConferida, atualizadoEm: string, idCorrelacao: string,
): Promise<Resultado<Identificacao>> {
  return chamar(cliente, 'salvar_identificacao_da_instalacao', {
    p_nome_empresa: v.nomeEmpresa, p_dpo_nome: v.dpoNome, p_dpo_email: v.dpoEmail,
    p_atualizado_em: atualizadoEm, p_id_correlacao: idCorrelacao,
  }, Identificacao, { '23514': t('regra_violada', MENSAGENS_DA_IDENTIFICACAO.naoSeApaga) });
}

// ---------------------------------------------------------------------
// Parâmetros e fuso (RF-W01, RF-W02, RF-W11)
// ---------------------------------------------------------------------
const Parametros = z.object({
  parametros: z.array(z.object({ chave: z.string(), valor: z.unknown(), descricao: z.string().nullable(), atualizado_em: Data })),
  fuso: z.string(),
  idioma: z.string(),
  atualizado_em: Data,
});
export type Parametros = z.infer<typeof Parametros>;

/** As chaves, o fuso e o idioma (`public.ler_parametros`). */
export function lerParametros(cliente: ClienteConfiguracao): Promise<Resultado<Parametros>> {
  return chamar(cliente, 'ler_parametros', {}, Parametros);
}

const ParametroGravado = z.object({ chave: z.string(), valor: z.unknown(), atualizado_em: Data });

/** Grava uma chave existente com a trava (`public.salvar_parametro`); o gatilho confere o valor. */
export function salvarParametro(cliente: ClienteConfiguracao, chave: string, valor: unknown, atualizadoEm: string, idCorrelacao: string) {
  return chamar(cliente, 'salvar_parametro', {
    p_chave: chave, p_valor: valor, p_atualizado_em: atualizadoEm, p_id_correlacao: idCorrelacao,
  }, ParametroGravado, { P0002: t('nao_encontrado', M.parametroDesconhecido) });
}

const FusoGravado = z.object({ fuso: z.string(), atualizado_em: Data });

/** Fuso padrão da instalação (`public.salvar_fuso_padrao`). */
export function salvarFusoPadrao(cliente: ClienteConfiguracao, fuso: string, atualizadoEm: string, idCorrelacao: string) {
  return chamar(cliente, 'salvar_fuso_padrao', { p_fuso: fuso, p_atualizado_em: atualizadoEm, p_id_correlacao: idCorrelacao },
    FusoGravado, { '22023': t('entrada_invalida', M.fuso) });
}

// ---------------------------------------------------------------------
// Autenticação (spec 0033, emenda 2)
// ---------------------------------------------------------------------
const Autenticacao = z.strictObject({ mfa_obrigatorio_papeis: z.array(z.string()), login_senha_ativo: z.boolean(), atualizado_em: Data });
export type AutenticacaoLida = z.infer<typeof Autenticacao>;

/** A exigência da segunda etapa por papel (`public.ler_autenticacao_da_administracao`). */
export function lerAutenticacao(cliente: ClienteConfiguracao): Promise<Resultado<AutenticacaoLida>> {
  return chamar(cliente, 'ler_autenticacao_da_administracao', {}, Autenticacao);
}

const MfaGravado = z.strictObject({ mfa_obrigatorio_papeis: z.array(z.string()), atualizado_em: Data });

/** Grava os papéis que exigem a segunda etapa (`public.definir_mfa_obrigatorio`), com a reautenticação no banco. */
export function definirMfaObrigatorio(cliente: ClienteConfiguracao, papeis: readonly string[], atualizadoEm: string, idCorrelacao: string) {
  return chamar(cliente, 'definir_mfa_obrigatorio', { p_papeis: papeis, p_atualizado_em: atualizadoEm, p_id_correlacao: idCorrelacao },
    MfaGravado, TRADUCOES_DA_REAUTENTICACAO);
}

// ---------------------------------------------------------------------
// SLA e calendários (spec 0033, emenda 3; TELA-218 a 220)
// ---------------------------------------------------------------------
const DefinicaoLida = z.strictObject({
  id: z.number().int().positive(), nome: z.string(), tipo_registro: z.string(), nivel: z.string(), metrica: z.string(),
  prioridade: z.string().nullable(), item_catalogo_id: z.number().int().nullable(), duracao_minutos: z.number().int(),
  calendario_id: z.number().int(), estados_pausa: z.array(z.string()), alerta_percentuais: z.array(z.number().int()),
  padrao_itil: z.boolean(), reatribuir_coordenador: z.boolean(), ativo: z.boolean(), atualizado_em: Data,
  relogios_em_curso: z.number().int().nonnegative(), tem_relogios: z.boolean(),
});
const CalendarioLido = z.strictObject({
  id: z.number().int().positive(), nome: z.string(), fuso: z.string(), vinte_quatro_sete: z.boolean(), ativo: z.boolean(),
  atualizado_em: Data,
  horarios: z.array(z.strictObject({ dia_semana: z.number().int(), inicio: z.string(), fim: z.string() })),
  feriados: z.array(z.strictObject({ data: z.string(), nome: z.string() })),
  relogios_em_curso: z.number().int().nonnegative(), definicoes_ativas: z.number().int().nonnegative(),
});
const SlaLido = z.strictObject({ fuso_padrao: z.string(), definicoes: z.array(DefinicaoLida), calendarios: z.array(CalendarioLido) });
export type DefinicaoSlaLida = z.infer<typeof DefinicaoLida>;
export type CalendarioSlaLido = z.infer<typeof CalendarioLido>;
export type SlaLido = z.infer<typeof SlaLido>;

/** C5: a trava ocupada ou o impasse viram "tente de novo", nunca a falha genérica. */
const TRADUCOES_DO_SLA: Traducoes = {
  '23514': t('regra_violada', M.regraDoSla),
  '23505': t('regra_violada', M.slaRepetido),
  '40P01': { codigo: 'conflito_de_versao', mensagem: M.tenteDeNovo },
  '55P03': { codigo: 'conflito_de_versao', mensagem: M.tenteDeNovo },
};

/** Definições (sem as substituídas) e calendários (`public.ler_sla_da_administracao`). */
export function lerSla(cliente: ClienteConfiguracao): Promise<Resultado<SlaLido>> {
  return chamar(cliente, 'ler_sla_da_administracao', {}, SlaLido);
}

const PadraoCarregado = z.strictObject({ definicoes: z.number().int(), feriados: z.number().int() });

/** "Carregar padrão FeedSM" (`public.carregar_sla_padrao`); `23505` quando já há definição. */
export function carregarSlaPadrao(cliente: ClienteConfiguracao, idCorrelacao: string) {
  return chamar(cliente, 'carregar_sla_padrao', { p_id_correlacao: idCorrelacao }, PadraoCarregado,
    { ...TRADUCOES_DO_SLA, '23505': t('regra_violada', M.padraoJaCarregado) });
}

export type DefinicaoParaGravar = {
  nome: string; tipo: string; metrica: string; prioridade: string | null; minutos: number; calendarioId: number;
  pausaEmEspera: boolean; alertas: readonly number[]; reatribuir: boolean; ativo: boolean;
};
const DefinicaoGravada = z.strictObject({ id: z.number().int().positive(), nova_versao: z.boolean(), atualizado_em: Data });

/** Cria, edita ou versiona (`public.salvar_definicao_sla`, RF-PS08). Chaves de `p_dados` em lista fechada no banco. */
export function salvarDefinicaoSla(
  cliente: ClienteConfiguracao, id: number | null, atualizadoEm: string | null, d: DefinicaoParaGravar, idCorrelacao: string,
) {
  return chamar(cliente, 'salvar_definicao_sla', {
    p_id: id, p_atualizado_em: atualizadoEm, p_id_correlacao: idCorrelacao,
    p_dados: {
      nome: d.nome, tipo_registro: d.tipo, metrica: d.metrica, prioridade: d.prioridade, duracao_minutos: d.minutos,
      calendario_id: d.calendarioId, estados_pausa: d.pausaEmEspera ? ['em_espera'] : [], alerta_percentuais: d.alertas,
      reatribuir_coordenador: d.reatribuir, ativo: d.ativo,
    },
  }, DefinicaoGravada, TRADUCOES_DO_SLA);
}

export type CalendarioParaGravar = {
  nome: string; fuso: string; vinteQuatroSete: boolean; ativo: boolean;
  horarios: readonly { diaSemana: number; inicio: string; fim: string }[]; feriados: readonly { data: string; nome: string }[];
};
const CalendarioGravado = z.strictObject({ id: z.number().int().positive(), relogios_marcados: z.number().int(), atualizado_em: Data });

/** Cria ou edita o calendário com faixas e feriados inteiros (`public.salvar_calendario`, RF-PS09 a RF-PS11). */
export function salvarCalendario(
  cliente: ClienteConfiguracao, id: number | null, atualizadoEm: string | null, c: CalendarioParaGravar, idCorrelacao: string,
) {
  return chamar(cliente, 'salvar_calendario', {
    p_id: id, p_atualizado_em: atualizadoEm, p_id_correlacao: idCorrelacao,
    p_dados: {
      nome: c.nome, fuso: c.fuso, vinte_quatro_sete: c.vinteQuatroSete, ativo: c.ativo,
      horarios: c.horarios.map((h) => ({ dia_semana: h.diaSemana, inicio: h.inicio, fim: h.fim })),
      feriados: c.feriados.map((f) => ({ data: f.data, nome: f.nome })),
    },
  }, CalendarioGravado, TRADUCOES_DO_SLA);
}

// ---------------------------------------------------------------------
// Matriz de prioridade (RF-W03, RF-W12)
// ---------------------------------------------------------------------
const Celula = z.object({ impacto: z.enum(IMPACTOS), urgencia: z.enum(URGENCIAS), prioridade: z.enum(PRIORIDADES) });
const Matriz = z.object({
  celulas: z.array(Celula),
  hash: z.string(),
  versoes: z.array(z.object({ versao: z.number().int().positive(), celulas: z.array(Celula), criado_em: Data, autor: z.string().nullable() })),
});
export type MatrizLida = z.infer<typeof Matriz>;

/** As nove células, o hash e as últimas versões (`public.ler_matriz_prioridade`). */
export function lerMatrizPrioridade(cliente: ClienteConfiguracao): Promise<Resultado<MatrizLida>> {
  return chamar(cliente, 'ler_matriz_prioridade', {}, Matriz);
}

const MatrizGravada = z.object({ alteradas: z.number().int().min(0), hash: z.string(), versoes: z.number().int().min(0) });
export type MatrizGravada = z.infer<typeof MatrizGravada>;

/** Troca a matriz inteira com a trava pelo hash (`public.definir_matriz_prioridade`). */
export function definirMatrizPrioridade(
  cliente: ClienteConfiguracao, celulas: readonly CelulaDaMatriz[], hash: string, idCorrelacao: string,
): Promise<Resultado<MatrizGravada>> {
  return chamar(cliente, 'definir_matriz_prioridade', { p_celulas: celulas, p_hash: hash, p_id_correlacao: idCorrelacao },
    MatrizGravada, { '22023': t('entrada_invalida', M.matrizIncompleta) });
}

// ---------------------------------------------------------------------
// Estados, motivos e códigos (RF-W04 a RF-W06, RF-W13)
// ---------------------------------------------------------------------
const Listas = z.object({
  estados: z.array(z.object({
    tipo: z.string(), estado: z.string(), rotulo: z.string(), terminal: z.boolean(), ordem: z.number().int(), atualizado_em: Data,
  })),
  motivos_espera: z.array(z.object({
    codigo: z.string(), rotulo: z.string(), pausa_sla: z.boolean(), ativo: z.boolean(), atualizado_em: Data,
  })),
  codigos_resolucao: z.array(z.object({
    codigo: z.string(), tipo: z.string(), rotulo: z.string(), de_sistema: z.boolean(), ativo: z.boolean(), ordem: z.number().int(),
    atualizado_em: Data,
  })),
  motivos_cancelamento: z.array(z.object({
    id: z.number().int().positive(), tipo: z.string(), rotulo: z.string(), uso: z.enum(USOS_DE_MOTIVO), exige_texto: z.boolean(),
    ativo: z.boolean(), ordem: z.number().int(), atualizado_em: Data,
  })),
});
export type EstadosEMotivos = z.infer<typeof Listas>;

/** Estados por tipo, motivos de espera, códigos de resolução e motivos de cancelamento (`public.ler_estados_e_motivos`). */
export function lerEstadosEMotivos(cliente: ClienteConfiguracao): Promise<Resultado<EstadosEMotivos>> {
  return chamar(cliente, 'ler_estados_e_motivos', {}, Listas);
}

const RotuloGravado = z.object({ tipo: z.string(), estado: z.string(), rotulo: z.string(), atualizado_em: Data });

/** Muda só o rótulo do estado (`public.salvar_rotulo_estado`). */
export function salvarRotuloEstado(
  cliente: ClienteConfiguracao, tipo: string, estado: string, rotulo: string, atualizadoEm: string, idCorrelacao: string,
) {
  return chamar(cliente, 'salvar_rotulo_estado', {
    p_tipo: tipo, p_estado: estado, p_rotulo: rotulo, p_atualizado_em: atualizadoEm, p_id_correlacao: idCorrelacao,
  }, RotuloGravado, { '22023': t('entrada_invalida', M.rotulo(60)) });
}

const CodigoGravado = z.object({ codigo: z.string(), atualizado_em: Data });
const IdGravado = z.object({ id: z.number().int().positive(), atualizado_em: Data });
export type IdGravado = z.infer<typeof IdGravado>;

export type MotivoDeEspera = { codigo: string; rotulo: string; pausaSla: boolean; ativo: boolean; atualizadoEm: string };

/** Rótulo, pausa do SLA e ativação do motivo de espera (`public.salvar_motivo_espera`). */
export function salvarMotivoEspera(cliente: ClienteConfiguracao, m: MotivoDeEspera, idCorrelacao: string) {
  return chamar(cliente, 'salvar_motivo_espera', {
    p_codigo: m.codigo, p_rotulo: m.rotulo, p_pausa_sla: m.pausaSla, p_ativo: m.ativo, p_atualizado_em: m.atualizadoEm,
    p_id_correlacao: idCorrelacao,
  }, CodigoGravado, { '22023': t('entrada_invalida', M.rotulo(60)) });
}

export type CodigoDeResolucao = {
  codigo: string; atualizadoEm: string | null; tipo: string; rotulo: string; ativo: boolean; ordem: number;
};

/** Cria (sem `atualizadoEm`) ou edita o código de resolução (`public.salvar_codigo_resolucao`). */
export function salvarCodigoResolucao(cliente: ClienteConfiguracao, c: CodigoDeResolucao, idCorrelacao: string) {
  return chamar(cliente, 'salvar_codigo_resolucao', {
    p_codigo: c.codigo, p_atualizado_em: c.atualizadoEm, p_tipo: c.tipo, p_rotulo: c.rotulo, p_ativo: c.ativo, p_ordem: c.ordem,
    p_id_correlacao: idCorrelacao,
  }, CodigoGravado, {
    '23505': t('regra_violada', M.codigoRepetido), '23514': t('regra_violada', M.codigoDeSistema),
    P0002: t('nao_encontrado', M.naoEncontrado),
  });
}

export type MotivoDeCancelamento = {
  id: number | null; atualizadoEm: string | null; tipo: string; rotulo: string; uso: (typeof USOS_DE_MOTIVO)[number];
  exigeTexto: boolean; ativo: boolean; ordem: number;
};

/** Cria ou edita o motivo de cancelamento (`public.salvar_motivo_cancelamento`). */
export function salvarMotivoCancelamento(cliente: ClienteConfiguracao, m: MotivoDeCancelamento, idCorrelacao: string) {
  return chamar(cliente, 'salvar_motivo_cancelamento', {
    p_id: m.id, p_atualizado_em: m.atualizadoEm, p_tipo: m.tipo, p_rotulo: m.rotulo, p_uso: m.uso, p_exige_texto: m.exigeTexto,
    p_ativo: m.ativo, p_ordem: m.ordem, p_id_correlacao: idCorrelacao,
  }, IdGravado, { '23505': t('regra_violada', M.motivoRepetido) });
}

// ---------------------------------------------------------------------
// Categorias e serviços (RF-W07, RF-W08, RF-W14)
// ---------------------------------------------------------------------
const CategoriasEServicos = z.object({
  categorias: z.array(z.object({
    id: z.number().int().positive(), tipo: z.string(), nome: z.string(), pai_id: z.number().int().nullable(),
    nivel: z.number().int().positive(), sensivel: z.boolean(), grupo_restrito_id: z.number().int().nullable(), ativo: z.boolean(),
    atualizado_em: Data, em_uso: z.boolean(),
  })),
  servicos: z.array(z.object({
    id: z.number().int().positive(), nome: z.string(), descricao: z.string().nullable(), criticidade: z.enum(CRITICIDADES),
    grupo_suporte_id: z.number().int().nullable(), grupo_suporte: z.string().nullable(), dono_id: z.string().nullable(),
    dono: z.string().nullable(), janela_manutencao: z.string().nullable(), sistemas: z.array(z.string()), ativo: z.boolean(),
    atualizado_em: Data,
  })),
});
export type CategoriasEServicos = z.infer<typeof CategoriasEServicos>;

/** A árvore com nível e uso, e os serviços com grupo, dono e sistemas (`public.ler_categorias_e_servicos`). */
export function lerCategoriasEServicos(cliente: ClienteConfiguracao): Promise<Resultado<CategoriasEServicos>> {
  return chamar(cliente, 'ler_categorias_e_servicos', {}, CategoriasEServicos);
}

const UsoDasCategorias = z.array(z.strictObject({ id: z.number().int().positive(), registros: z.number().int().positive() }));
export type UsoDasCategorias = z.infer<typeof UsoDasCategorias>;

/**
 * Quantos registros comuns usam cada categoria comum (spec 0031, seção 6,
 * `public.contar_uso_de_categorias`, migração 20270110100000). Sensível
 * fica fora: a tela diz "ao menos" (C4).
 */
export function contarUsoDeCategorias(cliente: ClienteConfiguracao): Promise<Resultado<UsoDasCategorias>> {
  return chamar(cliente, 'contar_uso_de_categorias', {}, UsoDasCategorias);
}

export type CategoriaAGravar = {
  id: number | null; atualizadoEm: string | null; tipo: string; nome: string; paiId: number | null; sensivel: boolean;
  grupoRestritoId: number | null; ativo: boolean;
};

/**
 * Cria ou edita a categoria (`public.salvar_categoria`). O caso de uso já
 * conferiu a hierarquia pela árvore lida; o 23514 que sobra é o grupo da
 * categoria sensível (ou a árvore que mudou entre a leitura e a gravação).
 */
export function salvarCategoria(cliente: ClienteConfiguracao, c: CategoriaAGravar, idCorrelacao: string): Promise<Resultado<IdGravado>> {
  return chamar(cliente, 'salvar_categoria', {
    p_id: c.id, p_atualizado_em: c.atualizadoEm, p_tipo: c.tipo, p_nome: c.nome, p_pai_id: c.paiId, p_sensivel: c.sensivel,
    p_grupo_restrito_id: c.grupoRestritoId, p_ativo: c.ativo, p_id_correlacao: idCorrelacao,
  }, IdGravado, {
    '23505': t('regra_violada', M.nomeRepetido), '23503': t('entrada_invalida', M.paiInexistente),
    '23514': t('regra_violada', M.grupoSensivel), '22023:lote': t('entrada_invalida', M.outroLote),
  });
}

export type ServicoAGravar = {
  id: number | null; atualizadoEm: string | null; nome: string; descricao: string | null; criticidade: (typeof CRITICIDADES)[number];
  grupoSuporteId: number | null; donoId: string | null; janelaManutencao: string | null; sistemas: readonly string[]; ativo: boolean;
};

/** Cria ou edita o serviço (`public.salvar_servico`). */
export function salvarServico(cliente: ClienteConfiguracao, s: ServicoAGravar, idCorrelacao: string): Promise<Resultado<IdGravado>> {
  return chamar(cliente, 'salvar_servico', {
    p_id: s.id, p_atualizado_em: s.atualizadoEm, p_nome: s.nome, p_descricao: s.descricao, p_criticidade: s.criticidade,
    p_grupo_suporte_id: s.grupoSuporteId, p_dono_id: s.donoId, p_janela_manutencao: s.janelaManutencao, p_sistemas: s.sistemas,
    p_ativo: s.ativo, p_id_correlacao: idCorrelacao,
  }, IdGravado, {
    '23505': t('regra_violada', M.nomeRepetido), '23514': t('regra_violada', M.grupoOuDono),
    '23503': t('entrada_invalida', M.grupoOuDono), '22023:lote': t('entrada_invalida', M.outroLote),
  });
}

// ---------------------------------------------------------------------
// Checklist de go-live (RF-W09, RF-W15)
// ---------------------------------------------------------------------
const Checklist = z.object({
  itens: z.array(z.object({
    item: z.enum([...ITENS_AUTOMATICOS, ...ITENS_MANUAIS]), tipo: z.enum(['automatico', 'manual']), ok: z.boolean(),
  })),
  concluivel: z.boolean(),
  confirmacoes: z.array(z.object({
    item: z.enum(ITENS_MANUAIS), confirmado_em: Data, observacao: z.string().nullable(), confirmado_por: z.string().nullable(),
  })),
  concluido_em: DataOuNula,
});
export type ChecklistLido = z.infer<typeof Checklist>;

/**
 * Cada item com tipo e situação (`public.ler_checklist_go_live`). `permiteDemo`
 * segue na chamada por compatibilidade (R10), sem efeito: o banco lê `instalacao.permite_demo`.
 */
export function lerChecklistGoLive(cliente: ClienteConfiguracao, permiteDemo: boolean): Promise<Resultado<ChecklistLido>> {
  return chamar(cliente, 'ler_checklist_go_live', { p_permite_demo: permiteDemo }, Checklist);
}

const Confirmacao = z.object({ item: z.enum(ITENS_MANUAIS), confirmado: z.boolean() });

/** Confirma ou desfaz um item manual (`public.confirmar_item_go_live`). */
export function confirmarItemGoLive(
  cliente: ClienteConfiguracao, item: string, confirmado: boolean, observacao: string | null, idCorrelacao: string,
) {
  return chamar(cliente, 'confirmar_item_go_live', {
    p_item: item, p_confirmado: confirmado, p_observacao: observacao, p_id_correlacao: idCorrelacao,
  }, Confirmacao, { '22023': t('entrada_invalida', M.itemDesconhecido) });
}

const Conclusao = z.object({ concluido_em: Data });

/** Marca o go-live só com todos os itens aprovados (`public.concluir_go_live`); `permiteDemo` sem efeito no banco. */
export function concluirGoLive(cliente: ClienteConfiguracao, permiteDemo: boolean, idCorrelacao: string) {
  return chamar(cliente, 'concluir_go_live', { p_permite_demo: permiteDemo, p_id_correlacao: idCorrelacao }, Conclusao, {
    '23514': t('regra_violada', M.checklistIncompleto),
  });
}

// ---------------------------------------------------------------------
// Canal do Teams por grupo (RF-W10, RF-W16; ADR 0023)
// ---------------------------------------------------------------------
const CanalTeams = z.object({
  id: z.number().int().positive(), canal_chat: z.string(), definido: z.boolean(), final: z.string().nullable(),
  versao_chave: z.number().int().nullable(), atualizado_em: Data,
});
export type CanalTeams = z.infer<typeof CanalTeams>;
const GRUPO: Traducoes = { P0002: t('nao_encontrado', M.grupoNaoEncontrado) };

/** Canal, se há URL, os quatro últimos caracteres e a versão da chave (`public.ler_canal_teams_grupo`). */
export function lerCanalTeamsGrupo(cliente: ClienteConfiguracao, grupoId: number): Promise<Resultado<CanalTeams>> {
  return chamar(cliente, 'ler_canal_teams_grupo', { p_grupo: grupoId }, CanalTeams, GRUPO);
}

const CanalGravado = z.object({ id: z.number().int().positive(), atualizado_em: Data, final: z.string().nullable() });
export type CanalGravado = z.infer<typeof CanalGravado>;

/** A URL já cifrada (lib/cifragem.ts), com os bytes em hexadecimal. */
export type CanalCifrado = { cifradoHex: string; nonceHex: string; versaoChave: number; final: string };

/** Grava a URL cifrada e liga o Teams (`public.definir_canal_teams_grupo`). */
export function definirCanalTeamsGrupo(
  cliente: ClienteConfiguracao, grupoId: number, atualizadoEm: string, c: CanalCifrado, idCorrelacao: string,
): Promise<Resultado<CanalGravado>> {
  return chamar(cliente, 'definir_canal_teams_grupo', {
    p_grupo: grupoId, p_atualizado_em: atualizadoEm, p_cifrada: `\\x${c.cifradoHex}`, p_nonce: `\\x${c.nonceHex}`,
    p_versao_chave: c.versaoChave, p_final: c.final, p_id_correlacao: idCorrelacao,
  }, CanalGravado, { ...GRUPO, '22023': t('entrada_invalida', M.urlDoTeams) });
}

// Spec 0016 (RF-Y04): os eventos do canal do grupo.
const EventosDoCanal = z.object({
  id: z.number().int().positive(), canal_chat: z.string(), definido: z.boolean(),
  eventos: z.array(z.string()), permitidos: z.array(z.string()), atualizado_em: Data,
});
export type EventosDoCanal = z.infer<typeof EventosDoCanal>;

/** Canal, eventos ligados e a lista permitida (`public.ler_eventos_canal_grupo`). */
export function lerEventosCanalGrupo(cliente: ClienteConfiguracao, grupoId: number): Promise<Resultado<EventosDoCanal>> {
  return chamar(cliente, 'ler_eventos_canal_grupo', { p_grupo: grupoId }, EventosDoCanal, GRUPO);
}

const EventosGravados = z.object({ id: z.number().int().positive(), eventos: z.array(z.string()), atualizado_em: Data });
export type EventosGravados = z.infer<typeof EventosGravados>;

/** Grava os eventos com a trava (`public.definir_eventos_canal_grupo`); 22023 é grupo sem canal. */
export function definirEventosCanalGrupo(
  cliente: ClienteConfiguracao, grupoId: number, eventos: readonly string[], atualizadoEm: string, idCorrelacao: string,
): Promise<Resultado<EventosGravados>> {
  return chamar(cliente, 'definir_eventos_canal_grupo', {
    p_grupo: grupoId, p_eventos: eventos, p_atualizado_em: atualizadoEm, p_id_correlacao: idCorrelacao,
  }, EventosGravados, { ...GRUPO, '22023': t('regra_violada', M.grupoSemCanal), '23514': t('entrada_invalida', M.eventosDoCanal) });
}

/** Apaga a URL e volta o canal a `nenhum` (`public.remover_canal_teams_grupo`). */
export function removerCanalTeamsGrupo(cliente: ClienteConfiguracao, grupoId: number, atualizadoEm: string, idCorrelacao: string) {
  return chamar(cliente, 'remover_canal_teams_grupo', {
    p_grupo: grupoId, p_atualizado_em: atualizadoEm, p_id_correlacao: idCorrelacao,
  }, CanalGravado, GRUPO);
}
