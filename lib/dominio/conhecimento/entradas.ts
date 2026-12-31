/**
 * Entradas das Server Actions da base de conhecimento (spec 0010, RF-K18;
 * R6, CTRL-010): allowlist com Zod e mensagens em pt-BR. O Zod confere
 * forma e teto; o conteúdo do artigo passa depois por `validarArtigo`, que
 * normaliza como o banco. Domínio puro (SD-005).
 */
import { z } from 'zod';
import { MENSAGENS_DE_CONHECIMENTO as M } from './mensagens';
import { ESTADOS_DE_ARTIGO, LIMITES_DO_ARTIGO as L, VISIBILIDADES } from './tipos';

export const MENSAGENS_DE_ENTRADA_DO_CONHECIMENTO = {
  id: 'Registro inválido.',
  numero: 'Artigo inválido.',
  versao: 'Atualize a página e tente de novo.',
  slug: 'Endereço inválido.',
  visibilidade: 'Escolha interno, portal ou público.',
  estado: 'Escolha rascunho, publicado ou arquivado.',
  portais: M.portaisDemais,
  ordem: 'A ordem é um número de 0 a 1000.',
  icone: 'Ícone inválido.',
  pagina: 'Página inválida.',
} as const;
const E = MENSAGENS_DE_ENTRADA_DO_CONHECIMENTO;

const Id = (mensagem: string) => z.coerce.number({ error: mensagem }).int(mensagem).positive(mensagem).max(Number.MAX_SAFE_INTEGER, mensagem);
const Versao = z.coerce.number({ error: E.versao }).int(E.versao).min(1, E.versao).max(2_147_483_647, E.versao);
const vazioNulo = (v: unknown) => (v === '' || v === undefined ? null : v);
const opcional = <T extends z.ZodType>(esquema: T) => z.preprocess(vazioNulo, esquema.nullable());
/** Caixa de seleção: só `true` e `on` ligam. */
const Booleano = z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean());
/** Filtro de três valores: vazio é "tanto faz". */
const BooleanoOpcional = z.preprocess((v) => (v === 'true' || v === true ? true : v === 'false' || v === false ? false : null),
  z.boolean().nullable());
/** Texto bruto com teto (o domínio normaliza e confere o limite exato). */
const Bruto = (maximo: number, mensagem: string) => z.string({ error: mensagem }).max(maximo * 2, mensagem);
const BrutoOpcional = (maximo: number, mensagem: string) => opcional(Bruto(maximo, mensagem));

/** KB e o número, sem diferença de caixa. */
export const NumeroDeArtigo = z.string({ error: E.numero }).trim().regex(/^kb\d{7,12}$/i, E.numero).transform((s) => s.toUpperCase());
const Slug = z.string({ error: E.slug }).trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, E.slug).max(120, E.slug);

/** Lista "1, 2, 3" (ou array) de ids, sem repetição. */
const ListaDeIds = (maximo: number, mensagem: string) => z.preprocess(
  (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter((s) => s !== '') : v ?? []),
  z.array(Id(mensagem)).max(maximo, mensagem).transform((ids) => [...new Set(ids)]),
);
/** Palavras-chave separadas por vírgula (o domínio apara, põe em minúsculas e tira as repetidas). */
const PalavrasChave = z.preprocess(
  (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : v ?? []),
  z.array(z.string({ error: M.palavrasChave }).max(L.palavraMaxima * 2, M.palavrasChave)).max(L.palavrasMaximo * 2, M.palavrasChave),
);
const Pagina = z.coerce.number({ error: E.pagina }).int(E.pagina).min(1, E.pagina).max(100, E.pagina).default(1);

const Conteudo = {
  titulo: Bruto(L.tituloMaximo, M.titulo),
  corpo: Bruto(L.corpoMaximo, M.corpo),
  resumo: BrutoOpcional(L.resumoMaximo, M.resumo),
  categoriaId: opcional(Id(E.id)),
  servicoId: opcional(Id(E.id)),
  palavrasChave: PalavrasChave,
  erroConhecido: Booleano,
  problemaId: opcional(Id(E.id)),
  sintomas: BrutoOpcional(L.campoDeErroMaximo, M.campoDeErro),
  causa: BrutoOpcional(L.campoDeErroMaximo, M.campoDeErro),
  contorno: BrutoOpcional(L.campoDeErroMaximo, M.campoDeErro),
};

export const EsquemaCriarArtigo = z.object(Conteudo);
export type EntradaCriarArtigo = z.infer<typeof EsquemaCriarArtigo>;

/** Comentário da gravação (spec 0035, RF-BC01): até 300 caracteres, vazio é nenhum. */
const ComentarioDaRevisao = z.preprocess((v) => (typeof v === 'string' ? v.trim() : v),
  z.string({ error: M.comentarioDaRevisaoLongo }).max(300, M.comentarioDaRevisaoLongo).optional()
    .transform((v) => (v === undefined || v === '' ? null : v)));

export const EsquemaSalvarArtigo = z.object({ numero: NumeroDeArtigo, versao: Versao, comentario: ComentarioDaRevisao.optional(), ...Conteudo });
export type EntradaSalvarArtigo = z.infer<typeof EsquemaSalvarArtigo>;

export const EsquemaAcaoNoArtigo = z.object({ numero: NumeroDeArtigo, versao: Versao });
export type EntradaAcaoNoArtigo = z.infer<typeof EsquemaAcaoNoArtigo>;

export const EsquemaDefinirVisibilidade = z.object({
  numero: NumeroDeArtigo,
  versao: Versao,
  visibilidade: z.enum(VISIBILIDADES, { error: E.visibilidade }),
  portais: ListaDeIds(L.portaisMaximo, E.portais),
  confirmacao: Booleano,
});
export type EntradaDefinirVisibilidade = z.infer<typeof EsquemaDefinirVisibilidade>;

export const EsquemaNumeroDoArtigo = z.object({ numero: NumeroDeArtigo });
export type EntradaNumeroDoArtigo = z.infer<typeof EsquemaNumeroDoArtigo>;

export const EsquemaRestaurarVersao = z.object({ numero: NumeroDeArtigo, versao: Versao, numeroVersao: Versao });
export type EntradaRestaurarVersao = z.infer<typeof EsquemaRestaurarVersao>;

export const EsquemaCompararVersoes = z.object({ numero: NumeroDeArtigo, de: Versao, para: Versao });
export type EntradaCompararVersoes = z.infer<typeof EsquemaCompararVersoes>;

export const EsquemaGerarErroConhecido = z.object({ problemaId: Id(E.id) });
export type EntradaGerarErroConhecido = z.infer<typeof EsquemaGerarErroConhecido>;

export const EsquemaVincularArtigo = z.object({ numero: NumeroDeArtigo, tarefaId: Id(E.id), usadoNaResolucao: Booleano });
export type EntradaVincularArtigo = z.infer<typeof EsquemaVincularArtigo>;

/** Prévia do texto em edição (spec 0029, RF-CO05); o teto de 30.000 é conferido no caso de uso. */
export const EsquemaPreviaDoArtigo = z.object({ corpo: Bruto(L.corpoMaximo, M.corpo) });

/** Número digitado de um registro (o problema do erro conhecido). */
export const EsquemaNumeroDeRegistro = z.object({ registro: z.string({ error: M.registroNaoEncontrado }).max(40, M.registroNaoEncontrado) });

export const EsquemaVincularPorNumero = z.object({
  numero: NumeroDeArtigo,
  registro: z.string({ error: M.registroNaoEncontrado }).max(40, M.registroNaoEncontrado),
  usadoNaResolucao: Booleano,
});

export const EsquemaSalvarCategoria = z.object({
  id: opcional(Id(E.id)),
  nome: z.string({ error: M.categoria }).trim().min(1, M.categoria).max(L.categoriaNomeMaximo, M.categoria),
  paiId: opcional(Id(E.id)),
  ordem: z.coerce.number({ error: E.ordem }).int(E.ordem).min(0, E.ordem).max(1000, E.ordem).default(0),
  icone: opcional(z.string({ error: E.icone }).trim().regex(/^[a-z0-9-]{1,40}$/, E.icone)),
  grupoId: opcional(Id(E.id)),
  portais: ListaDeIds(L.portaisMaximo, E.portais),
  /** Ausente vale ativa: só a caixa "inativa" desliga. */
  ativo: z.preprocess((v) => v !== 'false' && v !== false, z.boolean()),
});
export type EntradaSalvarCategoria = z.infer<typeof EsquemaSalvarCategoria>;

export const EsquemaListarArtigos = z.object({
  termo: opcional(z.string().max(L.termoMaximo * 2, M.termoDeBusca)),
  estado: opcional(z.enum(ESTADOS_DE_ARTIGO, { error: E.estado })),
  categoriaId: opcional(Id(E.id)),
  visibilidade: opcional(z.enum(VISIBILIDADES, { error: E.visibilidade })),
  erroConhecido: BooleanoOpcional,
  pagina: Pagina,
});
export type EntradaListarArtigos = z.infer<typeof EsquemaListarArtigos>;

export const EsquemaBuscarNoPortal = z.object({
  portalId: Id(E.id),
  termo: opcional(z.string().max(L.termoMaximo * 2, M.termoDeBusca)),
  categoriaId: opcional(Id(E.id)),
  pagina: Pagina,
});
export type EntradaBuscarNoPortal = z.infer<typeof EsquemaBuscarNoPortal>;

export const EsquemaSugerirArtigos = z.object({
  portalId: opcional(Id(E.id)),
  servicoId: opcional(Id(E.id)),
  termo: z.string({ error: M.termoDeSugestao }).max(L.termoMaximo * 2, M.termoDeSugestao),
});
export type EntradaSugerirArtigos = z.infer<typeof EsquemaSugerirArtigos>;

export const EsquemaArtigoDoPortal = z.object({ portal: Slug, artigo: Slug });
export type EntradaArtigoDoPortal = z.infer<typeof EsquemaArtigoDoPortal>;

export const EsquemaCategoriasDoPortal = z.object({ portalId: Id(E.id) });
export type EntradaCategoriasDoPortal = z.infer<typeof EsquemaCategoriasDoPortal>;

// Spec 0035, entrega A.

export const EsquemaRestaurarRevisao = z.object({ numero: NumeroDeArtigo, versao: Versao, revisao: Versao });
export type EntradaRestaurarRevisao = z.infer<typeof EsquemaRestaurarRevisao>;

/** Data `AAAA-MM-DD`, ou vazio para tirar (RF-BC05). A faixa é do banco. */
const DataOpcional = z.preprocess(vazioNulo,
  z.string({ error: M.reverAteForaDaFaixa }).regex(/^\d{4}-\d{2}-\d{2}$/, M.reverAteForaDaFaixa).nullable());
export const EsquemaDefinirReverAte = z.object({ numero: NumeroDeArtigo, data: DataOpcional });
export type EntradaDefinirReverAte = z.infer<typeof EsquemaDefinirReverAte>;

/** "Ajudou?" (RF-BC06): sim ou não; o comentário só vale no não. */
export const EsquemaAvaliarArtigo = z.object({
  numero: NumeroDeArtigo,
  ajudou: z.enum(['sim', 'nao'], { error: E.numero }).transform((v) => v === 'sim'),
  comentario: z.preprocess((v) => (typeof v === 'string' ? v.trim() : v),
    z.string().max(1000, M.comentarioDaAvaliacaoLongo).optional().transform((v) => (v === undefined || v === '' ? null : v))),
});
export type EntradaAvaliarArtigo = z.infer<typeof EsquemaAvaliarArtigo>;
