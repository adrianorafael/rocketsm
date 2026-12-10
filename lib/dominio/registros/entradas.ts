/**
 * Entradas dos casos de uso de registros (R6, CTRL-010): allowlist com Zod,
 * limites de LIMITES_DE_TEXTO e mensagens em pt-BR (spec 0004, RF-N07 a
 * RF-N15). As Server Actions de app/_acoes/registros.ts validam com estes
 * esquemas antes de chamar o caso de uso.
 */
import { z } from 'zod';
import { IMPACTOS, URGENCIAS } from './prioridade';
import { LIMITES_DE_TEXTO as L, MOTIVOS_DE_ESPERA, TIPOS_DE_VINCULO } from './tipos';

export const MENSAGENS_DE_ENTRADA = {
  id: 'Registro inválido.',
  versao: 'Atualize a página e tente de novo.',
  titulo: `Escreva um título de ${L.tituloMinimo} a ${L.tituloMaximo} caracteres.`,
  descricao: `A descrição passa de ${L.descricaoMaxima} caracteres.`,
  obrigatorio: 'Preencha este campo.',
  pessoa: 'Escolha uma pessoa da lista.',
  grupo: 'Escolha o grupo atribuído.',
  impacto: 'Escolha o impacto.',
  urgencia: 'Escolha a urgência.',
  estado: 'Escolha o novo estado.',
  motivoEspera: 'Escolha o motivo da espera.',
  nota: `A nota passa de ${L.notaMaxima} caracteres.`,
  notaVazia: 'Escreva a nota.',
  motivo: `Escreva o motivo com até ${L.motivoMaximo} caracteres.`,
  solucao: `Escreva a solução com ${L.solucaoMinima} a ${L.solucaoMaxima} caracteres.`,
  codigo: 'Escolha o código de fechamento.',
  motivoCancelamento: 'Escolha o motivo do cancelamento.',
  observacao: `A observação passa de ${L.observacaoCancelamentoMaxima} caracteres.`,
  sistemas: `Os sistemas afetados passam de ${L.sistemasAfetadosMaximo} caracteres.`,
  fase: 'Escolha a fase da tarefa de mudança.',
  vinculo: 'Escolha o tipo de vínculo.',
} as const;
const M = MENSAGENS_DE_ENTRADA;

/** Inteiro positivo vindo de formulário (texto) ou de JSON (número). Exportado para as entradas da spec 0009. */
export const Id = (mensagem: string) => z.coerce.number({ error: mensagem }).int(mensagem).positive(mensagem).max(Number.MAX_SAFE_INTEGER, mensagem);
/** Versão lida pela tela (RN-018), de 1 ao máximo do integer do banco. */
export const Versao = z.coerce.number({ error: M.versao }).int(M.versao).min(1, M.versao).max(2_147_483_647, M.versao);
/** Campo opcional: vazio vira null. */
export const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((v) => (v === '' || v === undefined ? null : v), esquema.nullable());
/** Id de pessoa (uuid). */
export const Pessoa = z.guid({ error: M.pessoa });
/** Texto aparado com tamanho máximo e mensagem própria. */
export const Texto = (maximo: number, mensagem: string) => z.string({ error: mensagem }).trim().max(maximo, mensagem);
/** Título de registro, de 5 a 160 caracteres. */
export const Titulo = z.string({ error: M.titulo }).trim().min(L.tituloMinimo, M.titulo).max(L.tituloMaximo, M.titulo);

export const EsquemaRegistrarIncidente = z.object({
  titulo: Titulo,
  descricao: Texto(L.descricaoMaxima, M.descricao).min(1, M.obrigatorio),
  solicitanteId: Pessoa,
  impacto: z.enum(IMPACTOS, { error: M.impacto }),
  urgencia: z.enum(URGENCIAS, { error: M.urgencia }),
  grupoId: Id(M.grupo),
  categoriaId: opcional(Id(M.obrigatorio)),
  servicoId: opcional(Id(M.obrigatorio)),
  sistemasAfetados: opcional(Texto(L.sistemasAfetadosMaximo, M.sistemas)),
  responsavelId: opcional(Pessoa),
});
export type EntradaRegistrarIncidente = z.infer<typeof EsquemaRegistrarIncidente>;

export const EsquemaMudarEstado = z.object({
  tarefaId: Id(M.id),
  versao: Versao,
  para: z.string({ error: M.estado }).regex(/^[a-z_]{3,40}$/, M.estado),
  motivoEspera: opcional(z.enum(MOTIVOS_DE_ESPERA, { error: M.motivoEspera })),
  nota: opcional(Texto(L.notaMaxima, M.nota)),
  notaPublica: z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean()),
});
export type EntradaMudarEstado = z.infer<typeof EsquemaMudarEstado>;

export const EsquemaAtribuir = z.object({
  tarefaId: Id(M.id),
  versao: Versao,
  grupoId: Id(M.grupo),
  responsavelId: opcional(Pessoa),
  motivo: opcional(Texto(L.motivoMaximo, M.motivo)),
});
export type EntradaAtribuir = z.infer<typeof EsquemaAtribuir>;

export const EsquemaCriarTarefaFilha = z.object({
  paiId: Id(M.id),
  titulo: Titulo,
  descricao: opcional(Texto(L.descricaoMaxima, M.descricao)),
  grupoId: Id(M.grupo),
  responsavelId: opcional(Pessoa),
  fase: opcional(z.enum(['planejamento', 'implementacao', 'teste', 'revisao'], { error: M.fase })),
});
export type EntradaCriarTarefaFilha = z.infer<typeof EsquemaCriarTarefaFilha>;

export const EsquemaAdicionarNota = z.object({
  tarefaId: Id(M.id),
  corpo: Texto(L.notaMaxima, M.nota).min(1, M.notaVazia),
  privada: z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean()),
});
export type EntradaAdicionarNota = z.infer<typeof EsquemaAdicionarNota>;

export const EsquemaVincular = z.object({
  origemId: Id(M.id),
  destinoId: Id(M.id),
  tipo: z.enum(TIPOS_DE_VINCULO, { error: M.vinculo }),
});
export type EntradaVincular = z.infer<typeof EsquemaVincular>;

export const EsquemaResolverIncidente = z.object({
  tarefaId: Id(M.id),
  versao: Versao,
  codigo: z.string({ error: M.codigo }).regex(/^[a-z][a-z0-9_]{2,59}$/, M.codigo),
  solucao: z.string({ error: M.solucao }).trim().min(L.solucaoMinima, M.solucao).max(L.solucaoMaxima, M.solucao),
});
export type EntradaResolverIncidente = z.infer<typeof EsquemaResolverIncidente>;

export const EsquemaCancelar = z.object({
  tarefaId: Id(M.id),
  versao: Versao,
  motivoId: Id(M.motivoCancelamento),
  observacao: opcional(Texto(L.observacaoCancelamentoMaxima, M.observacao)),
});
export type EntradaCancelar = z.infer<typeof EsquemaCancelar>;

export const EsquemaResponderSolucao = z.object({
  tarefaId: Id(M.id),
  versao: Versao,
  resolvido: z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean()),
  motivo: opcional(Texto(L.notaMaxima, M.nota)),
});
export type EntradaResponderSolucao = z.infer<typeof EsquemaResponderSolucao>;
