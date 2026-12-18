/**
 * Entradas das Server Actions da administração de pessoas e grupos (spec
 * 0011, RF-U19; spec 0012, RF-V08 a RF-V13; R6, CTRL-010): allowlist com Zod e mensagens em pt-BR. O Zod
 * confere forma e teto; as regras (combinação de papéis, confirmações,
 * canal) ficam em papeis.ts e grupos.ts, e o banco confere de novo.
 * Domínio puro (SD-005).
 */
import { z } from 'zod';
import { LIMITES_DA_IMPORTACAO, MENSAGENS_DA_IMPORTACAO, MODOS_DE_IMPORTACAO } from './importacao';
import { MENSAGENS_DE_ADMINISTRACAO as M } from './mensagens';
import {
  CANAIS_DE_GRUPO, ESTADOS_DE_PESSOA, FINALIDADES_DE_GRUPO, LIMITES_DA_ADMINISTRACAO as L, NIVEIS_DE_ACESSO, ORIGENS_DE_PESSOA,
  PAPEIS_GRAVAVEIS, TIPOS_DE_ACESSO,
} from './tipos';

export const MENSAGENS_DE_ENTRADA_DA_ADMINISTRACAO = {
  id: 'Cadastro inválido.',
  pessoa: 'Pessoa inválida.',
  versao: 'Atualize a página e tente de novo.',
  papeis: 'Escolha papéis da lista.',
  finalidade: 'Escolha atendimento, aprovação ou CAB.',
  canal: 'Escolha nenhum, Slack ou Teams.',
  estado: 'Estado inválido.',
  origem: 'Origem inválida.',
  pagina: 'Página inválida.',
  numero: 'Informe o número do registro, como INC0001234.',
  grupos: `Escolha até ${L.gruposPorPedido} grupos.`,
  modo: 'Escolha criar ou criar e atualizar.',
} as const;
const E = MENSAGENS_DE_ENTRADA_DA_ADMINISTRACAO;

const Id = z.coerce.number({ error: E.id }).int(E.id).positive(E.id).max(Number.MAX_SAFE_INTEGER, E.id);
const Pessoa = z.guid({ error: E.pessoa });
/** O `atualizado_em` lido pela tela (trava otimista, RN-533). */
const Versao = z.string({ error: E.versao }).trim().min(1, E.versao).max(40, E.versao);
const vazioNulo = (v: unknown) => (v === '' || v === undefined ? null : v);
const opcional = <T extends z.ZodType>(esquema: T) => z.preprocess(vazioNulo, esquema.nullable());
/** Caixa de seleção: só `true` e `on` ligam. */
const Booleano = z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean());
const Texto = (maximo: number, mensagem: string) => z.string({ error: mensagem }).trim().max(maximo, mensagem);
const Nome = Texto(L.nomeMaximo, M.nome).min(1, M.nome);
const TextoOpcional = (maximo: number, mensagem: string) => z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? null : vazioNulo(v)), Texto(maximo, mensagem).nullable());
/** E-mail em minúsculas, aparado; o banco confere de novo o formato e a unicidade. */
const Email = z.string({ error: M.email }).trim().toLowerCase().max(L.emailMaximo, M.email).regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, M.email);

/** Lista "a, b" (ou array), sem vazios e sem repetição. */
const lista = (v: unknown) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter((s) => s !== '') : v ?? []);
const ListaDeIds = (maximo: number, mensagem: string) =>
  z.preprocess(lista, z.array(Id, { error: mensagem }).max(maximo, mensagem).transform((ids) => [...new Set(ids)]));
/** Papéis pedidos: qualquer texto curto; quem decide se vale é `decidirPapeis`. */
const Papeis = z.preprocess(lista, z.array(z.string({ error: E.papeis }).max(40, E.papeis), { error: E.papeis }).max(PAPEIS_GRAVAVEIS.length * 2, E.papeis));

const CamposDaPessoa = {
  nome: Nome,
  telefone: TextoOpcional(L.telefoneMaximo, M.telefone),
  cargo: TextoOpcional(L.cargoMaximo, M.cargo),
  departamentoId: opcional(Id),
  localizacaoId: opcional(Id),
  gestorId: opcional(Pessoa),
  fuso: TextoOpcional(64, M.fuso),
  vip: Booleano,
};

export const EsquemaSalvarUsuario = z.object({ usuarioId: Pessoa, atualizadoEm: Versao, ...CamposDaPessoa });
export type EntradaSalvarUsuario = z.infer<typeof EsquemaSalvarUsuario>;

export const EsquemaConvidarUsuario = z.object({
  ...CamposDaPessoa,
  email: Email,
  papeis: Papeis,
  grupos: ListaDeIds(L.gruposPorPedido, E.grupos),
  /** Os grupos (entre `grupos`) em que a pessoa entra como coordenadora. */
  coordenadorDe: ListaDeIds(L.gruposPorPedido, E.grupos),
  confirmacao: Booleano,
});
export type EntradaConvidarUsuario = z.infer<typeof EsquemaConvidarUsuario>;

/**
 * "Salvar alterações" da ficha (spec 0021, RF-D12): os dados, o e-mail e os
 * papéis, com o que foi carregado (`papeisCarregados`, `emailCarregado`)
 * para a ação saber o que mudou.
 */
export const EsquemaSalvarFicha = z.object({
  usuarioId: Pessoa, atualizadoEm: Versao, ...CamposDaPessoa,
  email: Email, emailCarregado: z.string({ error: M.email }).trim().toLowerCase().max(L.emailMaximo, M.email),
  papeis: Papeis, papeisCarregados: Papeis, confirmacao: Booleano,
});
export type EntradaSalvarFicha = z.infer<typeof EsquemaSalvarFicha>;

export const EsquemaConvite = z.object({ conviteId: Id });
export const EsquemaUsuario = z.object({ usuarioId: Pessoa });

export const EsquemaDefinirPapeis = z.object({ usuarioId: Pessoa, papeis: Papeis, confirmacao: Booleano });
export type EntradaDefinirPapeis = z.infer<typeof EsquemaDefinirPapeis>;

export const EsquemaSalvarDepartamento = z.object({
  id: opcional(Id), atualizadoEm: opcional(Versao), nome: Nome, gestorId: opcional(Pessoa), ativo: Booleano,
});
export type EntradaSalvarDepartamento = z.infer<typeof EsquemaSalvarDepartamento>;

export const EsquemaSalvarLocalizacao = z.object({ id: opcional(Id), atualizadoEm: opcional(Versao), nome: Nome, ativo: Booleano });
export type EntradaSalvarLocalizacao = z.infer<typeof EsquemaSalvarLocalizacao>;

export const EsquemaSalvarGrupo = z.object({
  id: opcional(Id),
  atualizadoEm: opcional(Versao),
  nome: Nome,
  descricao: TextoOpcional(L.descricaoMaximo, M.descricao),
  finalidade: z.enum(FINALIDADES_DE_GRUPO, { error: E.finalidade }),
  email: z.preprocess(vazioNulo, Email.nullable()),
  paiId: opcional(Id),
  visivelParaGrupoPai: Booleano,
  restrito: Booleano,
  calendarioId: opcional(Id),
  slaPadraoId: opcional(Id),
  canal: z.preprocess((v) => vazioNulo(v) ?? 'nenhum', z.enum(CANAIS_DE_GRUPO, { error: E.canal })),
  canalSlackId: TextoOpcional(20, M.canalSlack),
  ativo: Booleano,
  confirmacao: Booleano,
});
export type EntradaSalvarGrupo = z.infer<typeof EsquemaSalvarGrupo>;

export const EsquemaMembro = z.object({ grupoId: Id, usuarioId: Pessoa, coordenador: Booleano });
export const EsquemaRetirarMembro = z.object({ grupoId: Id, usuarioId: Pessoa });

/** Um campo por tipo (`incidente=ler_todos`); tipo ausente fica como está. */
const Nivel = opcional(z.enum(NIVEIS_DE_ACESSO, { error: M.niveis }));
export const EsquemaDefinirAcessos = z.object({
  grupoId: Id,
  requisicao: Nivel, item_requisicao: Nivel, tarefa_catalogo: Nivel, incidente: Nivel, tarefa_incidente: Nivel,
  problema: Nivel, tarefa_problema: Nivel, mudanca: Nivel, tarefa_mudanca: Nivel, artigo: Nivel,
} satisfies Record<'grupoId' | (typeof TIPOS_DE_ACESSO)[number], z.ZodType>);
export type EntradaDefinirAcessos = z.infer<typeof EsquemaDefinirAcessos>;

export const EsquemaGruposSensiveis = z.object({ itemId: Id, grupos: ListaDeIds(L.gruposSensiveis, M.gruposSensiveis) });

export const EsquemaListarUsuarios = z.object({
  termo: TextoOpcional(L.termoMaximo, M.filtros),
  papel: opcional(z.enum(['solicitante', ...PAPEIS_GRAVAVEIS], { error: E.papeis })),
  grupoId: opcional(Id),
  estado: opcional(z.enum(ESTADOS_DE_PESSOA, { error: E.estado })),
  origem: opcional(z.enum(ORIGENS_DE_PESSOA, { error: E.origem })),
  pagina: z.preprocess(vazioNulo, z.coerce.number({ error: E.pagina }).int(E.pagina).min(1, E.pagina).max(10_000, E.pagina).nullable())
    .transform((p) => p ?? 1),
});
export type EntradaListarUsuarios = z.infer<typeof EsquemaListarUsuarios>;

export const EsquemaGrupo = z.object({ grupoId: Id });
export const EsquemaNada = z.object({});

/** Número de registro (INC, RITM, SCTASK, PRB, CHG...), sem diferença de caixa. */
export const EsquemaExplicarAcesso = z.object({
  pessoaId: Pessoa,
  numero: z.string({ error: E.numero }).trim().regex(/^[a-z]{2,8}\d{4,12}$/i, E.numero).transform((s) => s.toUpperCase()),
});
export type EntradaExplicarAcesso = z.infer<typeof EsquemaExplicarAcesso>;

// ---------------------------------------------------------------------
// Spec 0012: troca de e-mail, MFA e importação (RF-V08 a RF-V14)
// ---------------------------------------------------------------------

export const EsquemaTrocarEmail = z.object({ usuarioId: Pessoa, email: Email });
export type EntradaTrocarEmail = z.infer<typeof EsquemaTrocarEmail>;

/**
 * O arquivo chega como texto (a ação lê o `File` até o teto mais um byte);
 * o teto em bytes e o resto da leitura são de `lerCsvDePessoas`.
 */
export const EsquemaImportacao = z.object({
  texto: z.string({ error: MENSAGENS_DA_IMPORTACAO.vazio }).max(LIMITES_DA_IMPORTACAO.bytes + 1, MENSAGENS_DA_IMPORTACAO.grande),
  modo: z.preprocess((v) => vazioNulo(v) ?? 'criar', z.enum(MODOS_DE_IMPORTACAO, { error: E.modo })),
  enviar: Booleano,
  confirmacao: Booleano,
  soValidas: Booleano,
});
export type EntradaImportacao = z.infer<typeof EsquemaImportacao>;

export const EsquemaLiberarConvites = z.object({ convites: ListaDeIds(LIMITES_DA_IMPORTACAO.linhas, M.conviteNaoLiberado) });
