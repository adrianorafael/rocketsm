/**
 * Direitos do titular (spec 0008, RF-L09, RF-L12 a RF-L15). Domínio puro.
 *
 * As regras repetem as das RPCs para a ação responder sem ir ao banco; o
 * banco continua sendo quem decide (titular, prazo e limite vêm dele). O
 * esquema da exportação é estrito: chave a mais vinda do banco é defeito, e
 * a ação não entrega o arquivo (RN-611, CT-LGPD-003).
 */
import { z } from 'zod';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';

/** Campos que o titular pede para corrigir (RN-610); o e-mail muda pelo administrador. */
export const CAMPOS_CORRIGIVEIS = ['nome', 'cargo', 'departamento', 'localidade'] as const;
export type CampoCorrigivel = (typeof CAMPOS_CORRIGIVEIS)[number];

export const TIPOS_DE_PEDIDO = ['correcao', 'eliminacao'] as const;
export type TipoDePedido = (typeof TIPOS_DE_PEDIDO)[number];

export const ESTADOS_DE_ATENDIMENTO = ['em_analise', 'atendida', 'negada'] as const;
export type EstadoDeAtendimento = (typeof ESTADOS_DE_ATENDIMENTO)[number];

/** Prazo do pedido em dias corridos (divergência 15 da spec: RN-608). */
export const PRAZO_DO_PEDIDO_DIAS = 15;
/** Exportações por titular numa janela (RN-753), contadas no banco. */
export const LIMITE_DE_EXPORTACOES = { quantidade: 3, janelaHoras: 24 } as const;
export const TAMANHO_CAMPO = { minimo: 1, maximo: 120 } as const;
export const TAMANHO_JUSTIFICATIVA = 2000;
export const TAMANHO_RESPOSTA = { minimo: 10, maximo: 2000 } as const;
export const TAMANHO_MOTIVO = { minimo: 10, maximo: 300 } as const;

export const MENSAGENS_DO_TITULAR = {
  correcaoSemCampos: 'Informe ao menos um dado para corrigir.',
  campoInvalido: 'Cada dado corrigido precisa ter de 1 a 120 caracteres.',
  justificativaLonga: 'A justificativa pode ter até 2.000 caracteres.',
  respostaObrigatoria: 'Escreva a resposta ao titular, com 10 a 2.000 caracteres.',
  motivoObrigatorio: 'Explique o motivo, com 10 a 300 caracteres.',
  confirmacaoNaoConfere: 'Digite o e-mail atual da pessoa para confirmar.',
  limiteDeExportacoes: 'Você já exportou seus dados 3 vezes nas últimas 24 horas. Tente mais tarde.',
  bloqueado: 'A pessoa ainda responde por registros abertos ou aprovações pendentes. Reatribua antes de anonimizar.',
  pedidoFechado: 'Este pedido já foi respondido.',
  jaAnonimizado: 'Esta pessoa já foi anonimizada.',
  eliminacaoPelaAnonimizacao: 'O pedido de eliminação é atendido pela anonimização.',
  naoEncontrado: 'Não encontramos este pedido ou esta pessoa.',
  semPermissao: 'Você não tem permissão para esta ação, ou precisa confirmar o segundo fator.',
  entradaInvalida: 'Confira os dados informados.',
} as const;

export type PedidoValidado =
  | { tipo: 'correcao'; campos: Partial<Record<CampoCorrigivel, string>>; justificativa: string | null }
  | { tipo: 'eliminacao'; campos: null; justificativa: string | null };

function invalida(mensagem: string): Resultado<never> {
  return falha(new ErroDeDominio('entrada_invalida', mensagem));
}

function justificativaDe(texto: string | null | undefined): Resultado<string | null> {
  const j = (texto ?? '').trim();
  if (j.length > TAMANHO_JUSTIFICATIVA) return invalida(MENSAGENS_DO_TITULAR.justificativaLonga);
  return sucesso(j === '' ? null : j);
}

/**
 * Pedido de correção (RF-L14): só os campos da lista, cada um aparado e de
 * 1 a 120 caracteres; campo ausente ou vazio fica de fora; ao menos um.
 *
 * @param campos - Valores digitados por campo.
 * @param justificativa - Texto livre opcional.
 */
export function validarCorrecao(
  campos: Partial<Record<CampoCorrigivel, string | null | undefined>>, justificativa?: string | null,
): Resultado<PedidoValidado> {
  const limpos: Partial<Record<CampoCorrigivel, string>> = {};
  for (const campo of CAMPOS_CORRIGIVEIS) {
    const v = (campos[campo] ?? '').trim();
    if (v === '') continue;
    if (v.length > TAMANHO_CAMPO.maximo) return invalida(MENSAGENS_DO_TITULAR.campoInvalido);
    limpos[campo] = v;
  }
  if (Object.keys(limpos).length === 0) return invalida(MENSAGENS_DO_TITULAR.correcaoSemCampos);
  const j = justificativaDe(justificativa);
  return j.ok ? sucesso({ tipo: 'correcao', campos: limpos, justificativa: j.valor }) : j;
}

/**
 * Pedido de eliminação (RF-L14): sem campos.
 *
 * @param justificativa - Texto livre opcional.
 */
export function validarEliminacao(justificativa?: string | null): Resultado<PedidoValidado> {
  const j = justificativaDe(justificativa);
  return j.ok ? sucesso({ tipo: 'eliminacao', campos: null, justificativa: j.valor }) : j;
}

/**
 * Prazo do pedido para exibir; o gravado vem do banco.
 *
 * @param criadoEm - Quando o pedido entrou.
 */
export function prazoDoPedido(criadoEm: Date): Date {
  return new Date(criadoEm.getTime() + PRAZO_DO_PEDIDO_DIAS * 86_400_000);
}

/** O pedido passou do prazo sem resposta. */
export function pedidoAtrasado(prazoEm: Date, agora: Date): boolean {
  return prazoEm.getTime() < agora.getTime();
}

/**
 * Atendimento pelo administrador (RF-L15): fechar exige resposta.
 *
 * @param estado - Estado novo.
 * @param resposta - Texto ao titular; aparado.
 */
export function validarAtendimento(estado: EstadoDeAtendimento, resposta?: string | null): Resultado<{ estado: EstadoDeAtendimento; resposta: string | null }> {
  const r = (resposta ?? '').trim();
  if (r.length > TAMANHO_RESPOSTA.maximo || (estado !== 'em_analise' && r.length < TAMANHO_RESPOSTA.minimo)) {
    return invalida(MENSAGENS_DO_TITULAR.respostaObrigatoria);
  }
  return sucesso({ estado, resposta: r === '' ? null : r });
}

/**
 * Confere o pedido de anonimização (RF-L09) antes de ir ao banco.
 *
 * @param motivo - Motivo do administrador.
 * @param confirmacao - O e-mail digitado; o banco compara com o atual, sem caixa.
 */
export function validarAnonimizacao(motivo: string, confirmacao: string): Resultado<{ motivo: string; confirmacao: string }> {
  const m = motivo.trim();
  if (m.length < TAMANHO_MOTIVO.minimo || m.length > TAMANHO_MOTIVO.maximo) return invalida(MENSAGENS_DO_TITULAR.motivoObrigatorio);
  const c = confirmacao.trim();
  if (c === '') return invalida(MENSAGENS_DO_TITULAR.confirmacaoNaoConfere);
  return sucesso({ motivo: m, confirmacao: c });
}

/** Anonimização recusada porque a pessoa ainda responde por registros abertos (RF-L08). */
export class ErroDeBloqueio extends ErroDeDominio {
  readonly registros: readonly string[];

  /** @param registros - Números dos registros e APRs que bloqueiam. */
  constructor(registros: readonly string[]) {
    super('regra_violada', MENSAGENS_DO_TITULAR.bloqueado);
    this.name = 'ErroDeBloqueio';
    this.registros = registros;
  }
}

/**
 * Lê os números do bloqueio que a RPC devolve no detalhe (JSON) do 23514.
 *
 * @param detalhe - `error.details` do PostgREST.
 * @returns Os números, ou lista vazia quando o detalhe não é a lista esperada.
 */
export function registrosDoBloqueio(detalhe: unknown): string[] {
  if (typeof detalhe !== 'string') return [];
  try {
    const v: unknown = JSON.parse(detalhe);
    return Array.isArray(v) && v.every((x) => typeof x === 'string') ? v : [];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------
// Exportação (RF-L12): esquema estrito, formato feedsm.meus-dados.v1
// ---------------------------------------------------------------------

const Data = z.string().min(1);
const Pessoa = z.enum(['voce', 'outra_pessoa']);

const NotaExportada = z.strictObject({ criado_em: Data, corpo: z.string(), autoria: z.enum(['voce', 'atendimento']) });

const RegistroExportado = z.strictObject({
  numero: z.string(),
  tipo: z.enum(['incidente', 'requisicao', 'item_requisicao', 'problema', 'mudanca']),
  estado: z.string(),
  titulo: z.string(),
  descricao: z.string().nullable(),
  prioridade: z.string().nullable(),
  criado_em: Data,
  resolvido_em: Data.nullable(),
  fechado_em: Data.nullable(),
  seu_papel: z.array(z.enum(['solicitante', 'beneficiario'])).min(1),
  solicitante: Pessoa.nullable(),
  beneficiario: Pessoa.nullable(),
  item: z.string().nullable(),
  respostas: z.record(z.string(), z.unknown()).nullable(),
  notas_publicas: z.array(NotaExportada),
});

export const EsquemaDaExportacao = z.strictObject({
  formato: z.literal('feedsm.meus-dados.v1'),
  gerado_em: Data,
  perfil: z.strictObject({
    id: z.string(),
    nome: z.string(),
    email: z.string(),
    telefone: z.string().nullable(),
    cargo: z.string().nullable(),
    departamento: z.string().nullable(),
    localidade: z.string().nullable(),
    nome_exibicao: z.string().nullable(),
    tem_gestor: z.boolean(),
    vip: z.boolean().nullable(),
    criado_em: Data.nullable(),
  }),
  preferencias: z.strictObject({
    pagina_inicial: z.string().nullable(),
    painel_inicial: z.string().nullable(),
    tema: z.string().nullable(),
    densidade: z.string().nullable(),
    fuso: z.string().nullable(),
  }),
  papeis: z.array(z.string()),
  grupos: z.array(z.string()),
  registros: z.array(RegistroExportado),
  pedidos: z.array(z.strictObject({
    tipo: z.string(),
    estado: z.string(),
    campos: z.record(z.string(), z.string()).nullable(),
    justificativa: z.string().nullable(),
    resposta: z.string().nullable(),
    criado_em: Data,
    prazo_em: Data,
    atendida_em: Data.nullable(),
  })),
  acessos_de_terceiros: z.array(z.strictObject({ recurso: z.string(), acessado_em: Data })),
});
export type Exportacao = z.infer<typeof EsquemaDaExportacao>;

/** Fuso usado quando a pessoa não escolheu um (o padrão da instalação, RN-701). */
export const FUSO_PADRAO = 'America/Sao_Paulo';

/**
 * Nome do arquivo baixado: `meus-dados-AAAA-MM-DD.json`, no dia local.
 *
 * @param geradoEm - Instante da exportação.
 * @param fuso - Fuso IANA da pessoa; nulo ou inválido usa o padrão.
 */
export function nomeDoArquivo(geradoEm: Date, fuso: string | null): string {
  const formatar = (f: string) => new Intl.DateTimeFormat('en-CA', { timeZone: f, year: 'numeric', month: '2-digit', day: '2-digit' }).format(geradoEm);
  let dia: string;
  try {
    dia = formatar(fuso ?? FUSO_PADRAO);
  } catch {
    dia = formatar(FUSO_PADRAO);
  }
  return `meus-dados-${dia}.json`;
}
