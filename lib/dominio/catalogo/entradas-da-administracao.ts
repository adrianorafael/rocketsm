/**
 * Entradas das Server Actions da administração do catálogo (spec 0032, R6,
 * CTRL-010): allowlist com Zod e mensagens em pt-BR. As listas (grupos,
 * níveis, variáveis, tarefas) chegam num campo JSON e são conferidas aqui
 * com teto; as regras (definição do formulário, lote, confirmações) ficam no
 * banco e na porta sem Zod (`definicao.ts`). Domínio puro (SD-005).
 */
import { z } from 'zod';
import { ICONES_DE_CATEGORIA, slugDoPortalValido } from './administracao';
import { MAXIMO_DE_VARIAVEIS, TIPOS_DA_DEFINICAO } from './definicao';

export const MENSAGENS_DE_ENTRADA_DO_CATALOGO = {
  id: 'Cadastro inválido.',
  versao: 'Atualize a página e tente de novo.',
  nomeCategoria: 'Informe o nome da categoria (até 80 caracteres).',
  descricaoCategoria: 'A descrição vai até 300 caracteres.',
  icone: 'Escolha um ícone da lista.',
  nomeItem: 'Informe o nome do item (até 160 caracteres).',
  descricaoCurta: 'A descrição curta vai até 300 caracteres.',
  descricao: 'A descrição vai até 10.000 caracteres.',
  categoria: 'Escolha a categoria.',
  quantidade: 'A quantidade máxima vai de 1 a 50.',
  grupos: 'Lista de grupos inválida.',
  pessoa: 'Pessoa inválida.',
  variaveis: `O formulário aceita até ${MAXIMO_DE_VARIAVEIS} perguntas.`,
  niveis: 'Um item aceita até 10 níveis, cada um com 1 a 20 regras.',
  prazo: 'O prazo vai de 1 a 720 horas.',
  nomeModelo: 'Informe o nome do modelo (até 120 caracteres).',
  descricaoModelo: 'A descrição vai até 500 caracteres.',
  tarefas: 'O modelo precisa de 1 a 100 tarefas, com título (até 160) e grupo.',
  nomePortal: 'Informe o nome do portal (até 120 caracteres).',
  slug: 'O endereço usa letras minúsculas, números e hífens (até 60), e não pode ser "novo".',
  descricaoPortal: 'A descrição vai até 500 caracteres.',
  direcao: 'Direção desconhecida.',
  json: 'A tela enviou dados fora do formato. Atualize a página.',
} as const;
const E = MENSAGENS_DE_ENTRADA_DO_CATALOGO;

const Id = z.coerce.number({ error: E.id }).int(E.id).positive(E.id).max(Number.MAX_SAFE_INTEGER, E.id);
const IdJson = z.number({ error: E.id }).int(E.id).positive(E.id).max(Number.MAX_SAFE_INTEGER, E.id);
const IdOpcional = z.preprocess((v) => (v === '' || v === undefined || v === null ? null : v), Id.nullable());
const Versao = z.string({ error: E.versao }).min(1, E.versao).max(64, E.versao);
const VersaoOpcional = z.preprocess((v) => (v === '' || v === undefined ? null : v), Versao.nullable());
const Booleano = z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean());
const Pessoa = z.guid({ error: E.pessoa });
const textoOuNulo = (max: number, mensagem: string) =>
  z.preprocess((v) => (v === undefined || (typeof v === 'string' && v.trim() === '') ? null : v), z.string().trim().max(max, mensagem).nullable());

/** Um campo de formulário com JSON, conferido pelo esquema. */
function json<S extends z.ZodType>(esquema: S) {
  return z.string({ error: E.json }).max(400_000, E.json).transform((texto, ctx) => {
    try {
      return JSON.parse(texto) as unknown;
    } catch {
      ctx.addIssue({ code: 'custom', message: E.json });
      return z.NEVER;
    }
  }).pipe(esquema);
}

export const EsquemaSalvarCategoria = z.object({
  id: IdOpcional,
  atualizadoEm: VersaoOpcional,
  portalId: IdOpcional,
  nome: z.string().trim().min(1, E.nomeCategoria).max(80, E.nomeCategoria),
  descricao: textoOuNulo(300, E.descricaoCategoria),
  icone: z.preprocess((v) => (v === '' || v === undefined ? null : v), z.enum(ICONES_DE_CATEGORIA, { error: E.icone }).nullable()),
  ativo: Booleano,
});
export type EntradaSalvarCategoria = z.infer<typeof EsquemaSalvarCategoria>;

export const EsquemaMoverCategoria = z.object({
  id: Id, atualizadoEm: Versao, direcao: z.enum(['subir', 'descer'], { error: E.direcao }),
});
export type EntradaMoverCategoria = z.infer<typeof EsquemaMoverCategoria>;

const DadosDoItem = z.strictObject({
  nome: z.string().trim().min(1, E.nomeItem).max(160, E.nomeItem),
  descricao_curta: textoOuNulo(300, E.descricaoCurta),
  descricao: textoOuNulo(10_000, E.descricao),
  categoria_id: IdJson,
  grupo_padrao_id: IdJson.nullable(),
  modelo_tarefas_id: IdJson.nullable(),
  por_pessoa: z.boolean(),
  aceita_outra_pessoa: z.boolean(),
  quantidade_maxima: z.number({ error: E.quantidade }).int(E.quantidade).min(1, E.quantidade).max(50, E.quantidade),
  sensivel: z.boolean(),
  grupo_restrito_id: IdJson.nullable(),
  grupos_sensiveis: z.array(IdJson).max(50, E.grupos),
  publico_anonimo: z.boolean(),
  publico: z.discriminatedUnion('modo', [
    z.strictObject({ modo: z.literal('todos') }),
    z.strictObject({
      modo: z.literal('grupos'),
      grupos: z.array(z.strictObject({ grupo_id: IdJson, pode_solicitar: z.boolean() })).min(1, E.grupos).max(200, E.grupos),
    }),
  ], { error: E.grupos }),
  confirma_publico: z.boolean(),
  confirma_todos: z.boolean(),
});
export const EsquemaSalvarItem = z.object({ id: IdOpcional, atualizadoEm: VersaoOpcional, dados: json(DadosDoItem) });
export type EntradaSalvarItem = z.infer<typeof EsquemaSalvarItem>;

export const EsquemaPublicarItem = z.object({ id: Id, atualizadoEm: Versao, publicado: Booleano });
export type EntradaPublicarItem = z.infer<typeof EsquemaPublicarItem>;

// O rascunho pode estar incompleto (C3: a definição inteira é conferida na
// publicação); aqui só forma e teto.
const VariavelDoRascunho = z.record(z.string(), z.unknown()).refine(
  (v) => typeof v.nome_tecnico === 'string' && typeof v.tipo === 'string' && (TIPOS_DA_DEFINICAO as readonly string[]).includes(v.tipo),
  { message: E.variaveis },
);
export const EsquemaSalvarRascunho = z.object({
  itemId: Id, atualizadoEm: Versao, variaveis: json(z.array(VariavelDoRascunho).max(MAXIMO_DE_VARIAVEIS, E.variaveis)),
});
export type EntradaSalvarRascunho = z.infer<typeof EsquemaSalvarRascunho>;

export const EsquemaPublicarFormulario = z.object({ itemId: Id, atualizadoEm: Versao });
export type EntradaPublicarFormulario = z.infer<typeof EsquemaPublicarFormulario>;

const RegraDoNivel = z.discriminatedUnion('tipo_aprovador', [
  z.strictObject({ tipo_aprovador: z.literal('gestor_beneficiario') }),
  z.strictObject({ tipo_aprovador: z.literal('gestor_solicitante') }),
  z.strictObject({ tipo_aprovador: z.literal('dono_servico'), servico_id: IdJson }),
  z.strictObject({ tipo_aprovador: z.literal('grupo'), grupo_id: IdJson }),
  z.strictObject({ tipo_aprovador: z.literal('pessoa_fixa'), pessoa_id: Pessoa }),
], { error: E.niveis });
const Nivel = z.strictObject({
  modo: z.enum(['todos', 'qualquer_um'], { error: E.niveis }),
  prazo_horas: z.number({ error: E.prazo }).int(E.prazo).min(1, E.prazo).max(720, E.prazo),
  exige_justificativa: z.boolean(),
  regras: z.array(RegraDoNivel).min(1, E.niveis).max(20, E.niveis),
});
export const EsquemaSalvarAprovacoes = z.object({
  itemId: Id,
  atualizadoEm: Versao,
  niveis: json(z.array(Nivel).max(10, E.niveis)),
  substitutoId: z.preprocess((v) => (v === '' || v === undefined ? null : v), Pessoa.nullable()),
  confirmaSemAprovacao: Booleano,
});
export type EntradaSalvarAprovacoes = z.infer<typeof EsquemaSalvarAprovacoes>;

const Tarefa = z.strictObject({
  id: IdJson.optional(),
  ordem: z.number().int().min(1, E.tarefas).max(50, E.tarefas),
  titulo: z.string().trim().min(1, E.tarefas).max(160, E.tarefas),
  descricao: textoOuNulo(2000, E.tarefas),
  grupo_id: IdJson,
  condicao: z.array(z.record(z.string(), z.unknown())).max(10, E.tarefas).nullable(),
});
const DadosDoModelo = z.strictObject({
  nome: z.string().trim().min(1, E.nomeModelo).max(120, E.nomeModelo),
  descricao: textoOuNulo(500, E.descricaoModelo),
  ativo: z.boolean(),
  etapas: z.array(Tarefa).min(1, E.tarefas).max(100, E.tarefas),
});
export const EsquemaSalvarModelo = z.object({ id: IdOpcional, atualizadoEm: VersaoOpcional, dados: json(DadosDoModelo) });
export type EntradaSalvarModelo = z.infer<typeof EsquemaSalvarModelo>;

const DadosDoPortal = z.strictObject({
  nome: z.string().trim().min(1, E.nomePortal).max(120, E.nomePortal),
  slug: z.string().refine(slugDoPortalValido, E.slug),
  descricao: textoOuNulo(500, E.descricaoPortal),
  publico: z.boolean(),
  ativo: z.boolean(),
  padrao: z.boolean(),
  acesso: z.discriminatedUnion('modo', [
    z.strictObject({ modo: z.literal('todos') }),
    z.strictObject({ modo: z.literal('grupos'), grupos: z.array(IdJson).min(1, E.grupos).max(200, E.grupos) }),
  ], { error: E.grupos }),
  confirma_publico: z.boolean(),
  confirma_todos: z.boolean(),
});
export const EsquemaSalvarPortal = z.object({ id: IdOpcional, atualizadoEm: VersaoOpcional, dados: json(DadosDoPortal) });
export type EntradaSalvarPortal = z.infer<typeof EsquemaSalvarPortal>;

// Spec 0032, seção 17 (entrega B): a cor (vazia herda) e o texto do portal;
// a cor da instalação. O formato e o contraste o banco confere de novo.
const CorOpcional = z.preprocess((v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null),
  z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Escreva a cor no formato #RRGGBB, por exemplo #14603A.').nullable());
const TextoDeBoasVindas = z.preprocess((v) => (typeof v === 'string' && v.trim() !== '' ? v.replace(/\r\n/g, '\n').trim() : null),
  z.string().max(1000, 'O texto de boas-vindas tem até 1.000 caracteres.').nullable());
export const EsquemaSalvarIdentidade = z.object({ id: Id, atualizadoEm: Versao, cor: CorOpcional, texto: TextoDeBoasVindas });
export type EntradaSalvarIdentidade = z.infer<typeof EsquemaSalvarIdentidade>;
export const EsquemaSalvarMarca = z.object({ atualizadoEm: Versao, cor: CorOpcional });
export type EntradaSalvarMarca = z.infer<typeof EsquemaSalvarMarca>;

