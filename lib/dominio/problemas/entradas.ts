/**
 * Entradas dos casos de uso de problema (spec 0009, RF-P01 a RF-P08; R6,
 * CTRL-010): allowlist com Zod, limites das colunas e mensagens em pt-BR.
 * As Server Actions de app/_acoes/problemas.ts validam com estes esquemas.
 *
 * Na análise, campo ausente mantém o gravado e campo vazio limpa, como
 * `public.registrar_analise_problema` (nulo mantém, texto vazio limpa).
 */
import { z } from 'zod';
import { Id, MENSAGENS_DE_ENTRADA as R, opcional, Pessoa, Texto, Titulo, Versao } from '@/lib/dominio/registros/entradas';
import { IMPACTOS, URGENCIAS } from '@/lib/dominio/registros/prioridade';
import { LIMITES_DE_TEXTO as L } from '@/lib/dominio/registros/tipos';

export const METODOS_DE_ANALISE = ['cinco_porques', 'ishikawa', 'linha_do_tempo', 'outro'] as const;
export type MetodoDeAnalise = (typeof METODOS_DE_ANALISE)[number];

export const LIMITES_DE_PROBLEMA = {
  analiseMaxima: 10000,
  justificativaMaxima: 1000,
  incidentesMaximo: 50,
  textoDosIncidentesMinimo: 20,
  textoDosIncidentesMaximo: 5000,
} as const;
const T = LIMITES_DE_PROBLEMA;

export const MENSAGENS_DE_ENTRADA_DE_PROBLEMA = {
  analise: `O texto passa de ${T.analiseMaxima} caracteres.`,
  solucao: `Escreva a solução definitiva com 30 a ${T.analiseMaxima} caracteres.`,
  justificativaCurta: `Escreva a justificativa com 10 a ${T.justificativaMaxima} caracteres.`,
  metodo: 'Escolha o método de análise.',
  justificativa: `A justificativa passa de ${T.justificativaMaxima} caracteres.`,
  incidentes: `Escolha de 1 a ${T.incidentesMaximo} incidentes.`,
  artigo: 'Escolha o artigo de erro conhecido.',
  estado: 'Escolha entre em análise, causa identificada e erro conhecido.',
  textoDosIncidentes: `O texto para os incidentes tem de ${T.textoDosIncidentesMinimo} a ${T.textoDosIncidentesMaximo} caracteres.`,
} as const;
const M = MENSAGENS_DE_ENTRADA_DE_PROBLEMA;

const ListaDeIncidentes = z.preprocess(
  (v) => (typeof v === 'string' ? v.split(',').map((x) => x.trim()).filter((x) => x !== '') : v),
  z.array(Id(M.incidentes), { error: M.incidentes }).min(1, M.incidentes).max(T.incidentesMaximo, M.incidentes),
);
/** Ausente vira null (mantém); vazio fica vazio (limpa). */
const daAnalise = <S extends z.ZodType>(esquema: S) => z.preprocess((v) => (v === undefined ? null : v), esquema.nullable());
const Registro = { tarefaId: Id(R.id), versao: Versao };

export const EsquemaRegistrarProblema = z
  .object({
    titulo: opcional(Titulo),
    descricao: opcional(Texto(L.descricaoMaxima, R.descricao)),
    impacto: z.enum(IMPACTOS, { error: R.impacto }),
    urgencia: z.enum(URGENCIAS, { error: R.urgencia }),
    grupoId: Id(R.grupo),
    servicoId: opcional(Id(R.obrigatorio)),
    categoriaId: opcional(Id(R.obrigatorio)),
    sistemasAfetados: opcional(Texto(L.sistemasAfetadosMaximo, R.sistemas)),
    responsavelId: opcional(Pessoa),
    incidentes: ListaDeIncidentes.optional(),
  })
  // Sem incidente, o título vem da pessoa; com incidentes, o vazio copia o do primeiro (RF-P02).
  .refine((e) => e.titulo !== null || e.incidentes !== undefined, { message: R.titulo, path: ['titulo'] });
export type EntradaRegistrarProblema = z.infer<typeof EsquemaRegistrarProblema>;

export const EsquemaAnaliseProblema = z.object({
  ...Registro,
  causaRaiz: daAnalise(Texto(T.analiseMaxima, M.analise)),
  metodo: daAnalise(z.enum([...METODOS_DE_ANALISE, ''], { error: M.metodo })),
  contorno: daAnalise(Texto(T.analiseMaxima, M.analise)),
  solucaoDefinitiva: daAnalise(Texto(T.analiseMaxima, M.analise)),
  justificativaSemMudanca: daAnalise(Texto(T.justificativaMaxima, M.justificativa)),
});
export type EntradaAnaliseProblema = z.infer<typeof EsquemaAnaliseProblema>;

export const EsquemaVincularErroConhecido = z.object({ ...Registro, artigoId: Id(M.artigo) });
export type EntradaVincularErroConhecido = z.infer<typeof EsquemaVincularErroConhecido>;

/** Os avanços pela RPC genérica; resolver e fechar têm ação própria, cancelar é o da spec 0004. */
export const EsquemaAvancarProblema = z.object({
  ...Registro,
  para: z.enum(['em_analise', 'causa_identificada', 'erro_conhecido'], { error: M.estado }),
  nota: opcional(Texto(L.notaMaxima, R.nota)),
});
export type EntradaAvancarProblema = z.infer<typeof EsquemaAvancarProblema>;

export const EsquemaResolverProblema = z.object({
  ...Registro,
  // Preenchidas, com o mínimo da guarda (RN-213), para a mensagem certa sair aqui e não do banco.
  solucao: opcional(Texto(T.analiseMaxima, M.solucao).min(30, M.solucao)),
  justificativaSemMudanca: opcional(Texto(T.justificativaMaxima, M.justificativaCurta).min(10, M.justificativaCurta)),
  // Ausente: todos os vinculados (RN-215).
  incidentes: ListaDeIncidentes.optional(),
  texto: opcional(Texto(T.textoDosIncidentesMaximo, M.textoDosIncidentes).min(T.textoDosIncidentesMinimo, M.textoDosIncidentes)),
});
export type EntradaResolverProblema = z.infer<typeof EsquemaResolverProblema>;

export const EsquemaFecharProblema = z.object({
  ...Registro,
  justificativa: opcional(Texto(T.justificativaMaxima, M.justificativaCurta).min(10, M.justificativaCurta)),
});
export type EntradaFecharProblema = z.infer<typeof EsquemaFecharProblema>;
