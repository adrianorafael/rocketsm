/**
 * Entradas dos casos de uso de mudança (spec 0009, RF-P09 a RF-P25; R6,
 * CTRL-010): allowlist com Zod, limites das colunas e mensagens em pt-BR.
 * As Server Actions de app/_acoes/mudancas.ts validam com estes esquemas.
 *
 * Num campo "alterável" de `salvar_mudanca`, ausente não muda e vazio
 * limpa (`p_campos` só leva as chaves que vieram).
 */
import { z } from 'zod';
import { Id, MENSAGENS_DE_ENTRADA as R, opcional, Pessoa, Texto, Titulo, Versao } from '@/lib/dominio/registros/entradas';
import { ESTADOS, LIMITES_DE_TEXTO as L, VARIANTES_DE_MUDANCA } from '@/lib/dominio/registros/tipos';
import { RESULTADOS_DE_MUDANCA, LICOES_MINIMAS } from './guardas';
import { conferirJanela, intervaloDeCalendarioValido } from './janela';
import { MENSAGENS_DE_MUDANCA as MM } from './mensagens';
import { PONTOS_POR_RESPOSTA, RISCOS } from './risco';

export const LIMITES_DE_MUDANCA = {
  justificativaMaxima: 5000,
  planoMaximo: 20000,
  justificativaCurtaMinima: 10,
  justificativaCurtaMaxima: 1000,
  justificativaRiscoMaxima: 500,
  tempoReversaoMaximo: 10080,
  servicosAfetadosMaximo: 20,
  licoesMaximas: 5000,
  revisaoMinima: 30,
  nomeMinimo: 3,
  nomeMaximo: 160,
  motivoCongelamentoMaximo: 500,
  servicosCongelamentoMaximo: 50,
  janelaModeloMinima: 5,
  janelaModeloMaxima: 4320,
  tarefasDoModeloMaximo: 50,
} as const;
const T = LIMITES_DE_MUDANCA;

export const MENSAGENS_DE_ENTRADA_DE_MUDANCA = {
  variante: 'Escolha o tipo de mudança.',
  modelo: 'Escolha um modelo ativo para a mudança padrão; os outros tipos não usam modelo.',
  justificativa: `A justificativa passa de ${T.justificativaMaxima} caracteres.`,
  plano: `O plano passa de ${T.planoMaximo} caracteres.`,
  planoObrigatorio: 'Escreva o plano.',
  curta: `Escreva de ${T.justificativaCurtaMinima} a ${T.justificativaCurtaMaxima} caracteres.`,
  curtaOpcional: `O texto passa de ${T.justificativaCurtaMaxima} caracteres.`,
  justificativaRisco: `Escreva a justificativa com ${T.justificativaCurtaMinima} a ${T.justificativaRiscoMaxima} caracteres.`,
  tempoReversao: `O tempo de reversão vai de 1 a ${T.tempoReversaoMaximo} minutos.`,
  data: 'Informe data e hora válidas.',
  servicos: `Escolha até ${T.servicosAfetadosMaximo} serviços da lista.`,
  servicosCongelamento: `Escolha até ${T.servicosCongelamentoMaximo} serviços da lista.`,
  resposta: 'Responda as quatro perguntas do questionário.',
  risco: 'Escolha a faixa de risco.',
  resultado: 'Escolha o resultado.',
  licoes: `Descreva o que aconteceu e o que aprendemos com ${LICOES_MINIMAS} a ${T.licoesMaximas} caracteres.`,
  revisao: `Escreva a revisão com ${T.revisaoMinima} a ${T.licoesMaximas} caracteres.`,
  reais: 'O fim real precisa ser depois do início real.',
  nome: `Escreva um nome de ${T.nomeMinimo} a ${T.nomeMaximo} caracteres.`,
  motivoCongelamento: `Escreva o motivo com ${T.nomeMinimo} a ${T.motivoCongelamentoMaximo} caracteres.`,
  janelaModelo: `A duração máxima vai de ${T.janelaModeloMinima} a ${T.janelaModeloMaxima} minutos.`,
  tarefas: `Até ${T.tarefasDoModeloMaximo} tarefas, cada uma com título de 5 a 160 caracteres, fase e grupo.`,
  situacao: 'Escolha a situação do modelo.',
} as const;
const M = MENSAGENS_DE_ENTRADA_DE_MUDANCA;

/** Ausente fica ausente (não muda); vazio vira null (limpa). */
const alteravel = <S extends z.ZodType>(esquema: S) => z.preprocess((v) => (v === '' ? null : v), esquema.nullable().optional());

/** Lista de ids: do formulário como "1,2,3" ou de JSON como array. */
const ListaDeIds = (maximo: number, mensagem: string) =>
  z.preprocess(
    (v) => (typeof v === 'string' ? v.split(',').map((x) => x.trim()).filter((x) => x !== '') : v),
    z.array(Id(mensagem), { error: mensagem }).max(maximo, mensagem),
  );

const Data = z.coerce.date({ error: M.data }).refine((d) => !Number.isNaN(d.getTime()), M.data);
const Curta = Texto(T.justificativaCurtaMaxima, M.curta).min(T.justificativaCurtaMinima, M.curta);
// Vazia não vai; preenchida tem o mínimo da guarda, para a mensagem certa sair aqui e não do banco.
const CurtaOpcional = opcional(Texto(T.justificativaCurtaMaxima, M.curta).min(T.justificativaCurtaMinima, M.curta));
const Booleano = z.preprocess((v) => (v === 'true' ? true : v === 'false' ? false : v), z.boolean({ error: M.resposta }));
const Registro = { tarefaId: Id(R.id), versao: Versao };

export const EsquemaRegistrarMudanca = z
  .object({
    variante: z.enum(VARIANTES_DE_MUDANCA, { error: M.variante }),
    titulo: Titulo,
    descricao: opcional(Texto(L.descricaoMaxima, R.descricao)),
    grupoId: Id(R.grupo),
    responsavelId: opcional(Pessoa),
    servicoId: opcional(Id(R.obrigatorio)),
    modeloId: opcional(Id(M.modelo)),
  })
  .refine((e) => (e.variante === 'padrao') === (e.modeloId !== null), { message: M.modelo, path: ['modeloId'] });
export type EntradaRegistrarMudanca = z.infer<typeof EsquemaRegistrarMudanca>;

function janelaValida(inicio: Date | null | undefined, fim: Date | null | undefined, ctx: z.RefinementCtx): void {
  // Nenhuma das pontas veio, ou as duas vieram vazias (limpar a janela).
  if ((inicio ?? null) === null && (fim ?? null) === null) return;
  const problema = conferirJanela({ inicio: inicio ?? null, fim: fim ?? null });
  if (problema === 'incompleta') ctx.addIssue({ code: 'custom', message: MM.janelaIncompleta, path: ['janelaInicio'] });
  else if (problema === 'fim_antes_do_inicio') ctx.addIssue({ code: 'custom', message: MM.janelaInvertida, path: ['janelaFim'] });
  else if (problema === 'longa_demais') ctx.addIssue({ code: 'custom', message: MM.janelaLonga, path: ['janelaFim'] });
}

export const EsquemaSalvarMudanca = z
  .object({
    ...Registro,
    justificativa: alteravel(Texto(T.justificativaMaxima, M.justificativa)),
    planoImplementacao: alteravel(Texto(T.planoMaximo, M.plano)),
    planoTeste: alteravel(Texto(T.planoMaximo, M.plano)),
    planoReversao: alteravel(Texto(T.planoMaximo, M.plano)),
    tempoReversaoMinutos: alteravel(z.coerce.number({ error: M.tempoReversao }).int(M.tempoReversao).min(1, M.tempoReversao).max(T.tempoReversaoMaximo, M.tempoReversao)),
    justificativaSemTeste: alteravel(Texto(T.justificativaCurtaMaxima, M.curtaOpcional)),
    justificativaEmergencia: alteravel(Texto(T.justificativaCurtaMaxima, M.curtaOpcional)),
    janelaInicio: alteravel(Data),
    janelaFim: alteravel(Data),
    servicosAfetados: ListaDeIds(T.servicosAfetadosMaximo, M.servicos).optional(),
    usuarios: z.enum(Object.keys(PONTOS_POR_RESPOSTA.usuarios) as [keyof typeof PONTOS_POR_RESPOSTA.usuarios], { error: M.resposta }).optional(),
    indisponibilidade: Booleano.optional(),
    historico: z.enum(Object.keys(PONTOS_POR_RESPOSTA.historico) as [keyof typeof PONTOS_POR_RESPOSTA.historico], { error: M.resposta }).optional(),
    reversao: z.enum(Object.keys(PONTOS_POR_RESPOSTA.reversao) as [keyof typeof PONTOS_POR_RESPOSTA.reversao], { error: M.resposta }).optional(),
  })
  .superRefine((e, ctx) => {
    const respostas = [e.usuarios, e.indisponibilidade, e.historico, e.reversao].filter((r) => r !== undefined).length;
    if (respostas !== 0 && respostas !== 4) ctx.addIssue({ code: 'custom', message: M.resposta, path: ['usuarios'] });
    janelaValida(e.janelaInicio, e.janelaFim, ctx);
  });
export type EntradaSalvarMudanca = z.infer<typeof EsquemaSalvarMudanca>;

/** As chaves de `p_campos` de `public.salvar_mudanca`: só o que veio. */
export function camposDaMudanca(e: EntradaSalvarMudanca): Record<string, unknown> {
  const campos: Record<string, unknown> = {};
  const pares: [string, unknown][] = [
    ['justificativa', e.justificativa],
    ['plano_implementacao', e.planoImplementacao],
    ['plano_teste', e.planoTeste],
    ['plano_reversao', e.planoReversao],
    ['tempo_reversao_minutos', e.tempoReversaoMinutos],
    ['justificativa_sem_teste', e.justificativaSemTeste],
    ['justificativa_emergencia', e.justificativaEmergencia],
    ['janela_inicio', e.janelaInicio instanceof Date ? e.janelaInicio.toISOString() : e.janelaInicio],
    ['janela_fim', e.janelaFim instanceof Date ? e.janelaFim.toISOString() : e.janelaFim],
    ['servicos_afetados', e.servicosAfetados],
  ];
  for (const [chave, valor] of pares) if (valor !== undefined) campos[chave] = valor;
  if (e.usuarios !== undefined) {
    campos.respostas_risco = { usuarios: e.usuarios, indisponibilidade: e.indisponibilidade, historico: e.historico, reversao: e.reversao };
  }
  return campos;
}

export const EsquemaAvancarMudanca = z.object({
  ...Registro,
  para: z.enum(ESTADOS.mudanca as [string, ...string[]], { error: R.estado }),
  nota: opcional(Texto(L.notaMaxima, R.nota)),
  justificativaConflito: CurtaOpcional,
  justificativaForaDoPrazo: CurtaOpcional,
  justificativaInicio: CurtaOpcional,
});
export type EntradaAvancarMudanca = z.infer<typeof EsquemaAvancarMudanca>;

export const EsquemaReprogramarMudanca = z
  .object({ ...Registro, janelaInicio: Data, janelaFim: Data, justificativaConflito: CurtaOpcional })
  .superRefine((e, ctx) => janelaValida(e.janelaInicio, e.janelaFim, ctx));
export type EntradaReprogramarMudanca = z.infer<typeof EsquemaReprogramarMudanca>;

export const EsquemaElevarRisco = z.object({
  ...Registro,
  risco: z.enum(RISCOS, { error: M.risco }),
  justificativa: Texto(T.justificativaRiscoMaxima, M.justificativaRisco).min(T.justificativaCurtaMinima, M.justificativaRisco),
});
export type EntradaElevarRisco = z.infer<typeof EsquemaElevarRisco>;

export const EsquemaRegistroDeMudanca = z.object(Registro);
export type EntradaRegistroDeMudanca = z.infer<typeof EsquemaRegistroDeMudanca>;

export const EsquemaExcecaoCongelamento = z.object({ ...Registro, justificativa: Curta });
export type EntradaExcecaoCongelamento = z.infer<typeof EsquemaExcecaoCongelamento>;

export const EsquemaReverterMudanca = z.object({ ...Registro, motivo: Curta });
export type EntradaReverterMudanca = z.infer<typeof EsquemaReverterMudanca>;

export const EsquemaResultadoMudanca = z
  .object({
    ...Registro,
    resultado: z.enum(RESULTADOS_DE_MUDANCA, { error: M.resultado }),
    licoes: opcional(Texto(T.licoesMaximas, M.licoes)),
    inicioReal: opcional(Data),
    fimReal: opcional(Data),
  })
  .superRefine((e, ctx) => {
    if (e.resultado !== 'sucesso' && (e.licoes ?? '').length < LICOES_MINIMAS) ctx.addIssue({ code: 'custom', message: M.licoes, path: ['licoes'] });
    if (e.inicioReal && e.fimReal && e.fimReal < e.inicioReal) ctx.addIssue({ code: 'custom', message: M.reais, path: ['fimReal'] });
  });
export type EntradaResultadoMudanca = z.infer<typeof EsquemaResultadoMudanca>;

export const EsquemaRevisaoPosImplementacao = z.object({
  ...Registro,
  texto: Texto(T.licoesMaximas, M.revisao).min(T.revisaoMinima, M.revisao),
});
export type EntradaRevisaoPosImplementacao = z.infer<typeof EsquemaRevisaoPosImplementacao>;

const Nome = Texto(T.nomeMaximo, M.nome).min(T.nomeMinimo, M.nome);

export const EsquemaCriarCongelamento = z
  .object({
    nome: Nome,
    inicio: Data,
    fim: Data,
    servicos: ListaDeIds(T.servicosCongelamentoMaximo, M.servicosCongelamento).default([]),
    motivo: Texto(T.motivoCongelamentoMaximo, M.motivoCongelamento).min(T.nomeMinimo, M.motivoCongelamento),
  })
  .refine((e) => e.fim > e.inicio, { message: MM.janelaInvertida, path: ['fim'] });
export type EntradaCriarCongelamento = z.infer<typeof EsquemaCriarCongelamento>;

const TarefaDoModelo = z.object({
  titulo: z.string({ error: M.tarefas }).trim().min(5, M.tarefas).max(160, M.tarefas),
  fase: z.enum(['planejamento', 'implementacao', 'teste', 'revisao'], { error: M.tarefas }),
  grupoId: Id(M.tarefas),
});
const Plano = Texto(T.planoMaximo, M.plano).min(1, M.planoObrigatorio);

export const EsquemaSalvarModelo = z.object({
  id: opcional(Id(MM.modeloNaoEncontrado)),
  nome: Nome,
  descricao: opcional(Texto(L.descricaoMaxima, R.descricao)),
  servicoId: opcional(Id(R.obrigatorio)),
  grupoId: opcional(Id(R.grupo)),
  planoImplementacao: Plano,
  planoTeste: Plano,
  planoReversao: Plano,
  tempoReversaoMinutos: z.coerce.number({ error: M.tempoReversao }).int(M.tempoReversao).min(1, M.tempoReversao).max(T.tempoReversaoMaximo, M.tempoReversao),
  janelaMaximaMinutos: z.coerce.number({ error: M.janelaModelo }).int(M.janelaModelo).min(T.janelaModeloMinima, M.janelaModelo).max(T.janelaModeloMaxima, M.janelaModelo),
  // Do formulário, JSON; ausente mantém as tarefas do modelo.
  tarefas: z
    .preprocess((v) => {
      if (typeof v !== 'string') return v;
      try {
        return JSON.parse(v) as unknown;
      } catch {
        return null;
      }
    }, z.array(TarefaDoModelo, { error: M.tarefas }).max(T.tarefasDoModeloMaximo, M.tarefas))
    .optional(),
});
export type EntradaSalvarModelo = z.infer<typeof EsquemaSalvarModelo>;

export const EsquemaSituacaoModelo = z.object({
  id: Id(MM.modeloNaoEncontrado),
  situacao: z.enum(['ativo', 'suspenso', 'inativo'], { error: M.situacao }),
  justificativa: opcional(Texto(T.justificativaRiscoMaxima, M.justificativaRisco)),
});
export type EntradaSituacaoModelo = z.infer<typeof EsquemaSituacaoModelo>;

export const EsquemaCalendario = z
  .object({ de: Data, ate: Data })
  .refine((e) => intervaloDeCalendarioValido(e.de, e.ate), { message: MM.intervaloDoCalendario, path: ['ate'] });
export type EntradaCalendario = z.infer<typeof EsquemaCalendario>;

// ---------------------------------------------------------------------
// Spec 0026 (RF-MU09, RF-MU36, Emenda do G1, G0026-08): registro completo
// pela TELA-117, numa chamada só a `public.registrar_mudanca_completa`.
// ---------------------------------------------------------------------

/**
 * As chaves de `p_dados` que `public.registrar_mudanca_completa` aceita
 * (lista fechada da migração 20261228100100; outra chave dá 22023).
 * `tests/unit/mudancas-atendimento.test.ts` compara com o texto da migração.
 */
export const CHAVES_DA_MUDANCA_COMPLETA = [
  'variante', 'titulo', 'descricao', 'grupo_id', 'responsavel_id', 'servico_id', 'modelo_id',
  'justificativa', 'plano_implementacao', 'plano_teste', 'plano_reversao', 'tempo_reversao_minutos',
  'justificativa_sem_teste', 'justificativa_emergencia', 'janela_inicio', 'janela_fim', 'respostas_risco',
  'servicos_afetados', 'justificativa_conflito', 'incidente', 'problema',
] as const;
export type ChaveDaMudancaCompleta = (typeof CHAVES_DA_MUDANCA_COMPLETA)[number];

export const MENSAGENS_DA_MUDANCA_COMPLETA = {
  incidente: 'Informe o número do incidente no formato INC0000123.',
  problema: 'Informe o número do problema no formato PRB0000123.',
  enviar: 'Só a mudança emergencial é enviada para aprovação no registro.',
} as const;

/** Número de registro digitado: aparado e em maiúsculas, com o prefixo do tipo. */
const NumeroDe = (prefixo: 'INC' | 'PRB', mensagem: string) =>
  opcional(z.string({ error: mensagem }).trim().toUpperCase().regex(new RegExp(`^${prefixo}[0-9]{7,19}$`), mensagem));

const OpcionalCurto = opcional(Texto(T.justificativaCurtaMaxima, M.curtaOpcional));

export const EsquemaRegistrarMudancaCompleta = z
  .object({
    variante: z.enum(VARIANTES_DE_MUDANCA, { error: M.variante }),
    titulo: Titulo,
    descricao: opcional(Texto(L.descricaoMaxima, R.descricao)),
    grupoId: Id(R.grupo),
    responsavelId: opcional(Pessoa),
    servicoId: opcional(Id(R.obrigatorio)),
    modeloId: opcional(Id(M.modelo)),
    justificativa: opcional(Texto(T.justificativaMaxima, M.justificativa)),
    planoImplementacao: opcional(Texto(T.planoMaximo, M.plano)),
    planoTeste: opcional(Texto(T.planoMaximo, M.plano)),
    planoReversao: opcional(Texto(T.planoMaximo, M.plano)),
    tempoReversaoMinutos: opcional(z.coerce.number({ error: M.tempoReversao }).int(M.tempoReversao).min(1, M.tempoReversao).max(T.tempoReversaoMaximo, M.tempoReversao)),
    justificativaSemTeste: OpcionalCurto,
    justificativaEmergencia: OpcionalCurto,
    janelaInicio: opcional(Data),
    janelaFim: opcional(Data),
    servicosAfetados: ListaDeIds(T.servicosAfetadosMaximo, M.servicos).optional(),
    usuarios: z.enum(Object.keys(PONTOS_POR_RESPOSTA.usuarios) as [keyof typeof PONTOS_POR_RESPOSTA.usuarios], { error: M.resposta }).optional(),
    indisponibilidade: Booleano.optional(),
    historico: z.enum(Object.keys(PONTOS_POR_RESPOSTA.historico) as [keyof typeof PONTOS_POR_RESPOSTA.historico], { error: M.resposta }).optional(),
    reversao: z.enum(Object.keys(PONTOS_POR_RESPOSTA.reversao) as [keyof typeof PONTOS_POR_RESPOSTA.reversao], { error: M.resposta }).optional(),
    justificativaConflito: CurtaOpcional,
    incidente: NumeroDe('INC', MENSAGENS_DA_MUDANCA_COMPLETA.incidente),
    problema: NumeroDe('PRB', MENSAGENS_DA_MUDANCA_COMPLETA.problema),
    enviar: Booleano.optional(),
  })
  .superRefine((e, ctx) => {
    if ((e.variante === 'padrao') !== (e.modeloId !== null)) ctx.addIssue({ code: 'custom', message: M.modelo, path: ['modeloId'] });
    const respostas = [e.usuarios, e.indisponibilidade, e.historico, e.reversao].filter((r) => r !== undefined).length;
    if (respostas !== 0 && respostas !== 4) ctx.addIssue({ code: 'custom', message: M.resposta, path: ['usuarios'] });
    janelaValida(e.janelaInicio, e.janelaFim, ctx);
    if (e.enviar === true && e.variante !== 'emergencial') {
      ctx.addIssue({ code: 'custom', message: MENSAGENS_DA_MUDANCA_COMPLETA.enviar, path: ['enviar'] });
    }
  });
export type EntradaRegistrarMudancaCompleta = z.infer<typeof EsquemaRegistrarMudancaCompleta>;

/**
 * O `p_dados` de `public.registrar_mudanca_completa`: só as chaves da lista
 * fechada, e só as que vieram preenchidas (no registro, vazio é ausente).
 */
export function dadosDaMudancaCompleta(e: EntradaRegistrarMudancaCompleta): Partial<Record<ChaveDaMudancaCompleta, unknown>> {
  const dados: Partial<Record<ChaveDaMudancaCompleta, unknown>> = {};
  const pares: [ChaveDaMudancaCompleta, unknown][] = [
    ['variante', e.variante],
    ['titulo', e.titulo],
    ['descricao', e.descricao],
    ['grupo_id', e.grupoId],
    ['responsavel_id', e.responsavelId],
    ['servico_id', e.servicoId],
    ['modelo_id', e.modeloId],
    ['justificativa', e.justificativa],
    ['plano_implementacao', e.planoImplementacao],
    ['plano_teste', e.planoTeste],
    ['plano_reversao', e.planoReversao],
    ['tempo_reversao_minutos', e.tempoReversaoMinutos],
    ['justificativa_sem_teste', e.justificativaSemTeste],
    ['justificativa_emergencia', e.justificativaEmergencia],
    ['janela_inicio', e.janelaInicio instanceof Date ? e.janelaInicio.toISOString() : e.janelaInicio],
    ['janela_fim', e.janelaFim instanceof Date ? e.janelaFim.toISOString() : e.janelaFim],
    ['servicos_afetados', e.servicosAfetados],
    ['justificativa_conflito', e.justificativaConflito],
    ['incidente', e.incidente],
    ['problema', e.problema],
  ];
  for (const [chave, valor] of pares) if (valor !== undefined && valor !== null) dados[chave] = valor;
  if (e.usuarios !== undefined) {
    dados.respostas_risco = { usuarios: e.usuarios, indisponibilidade: e.indisponibilidade, historico: e.historico, reversao: e.reversao };
  }
  return dados;
}

// ---------------------------------------------------------------------
// Spec 0026 (RF-MU08, G0026-10): conferência da janela pela tela. O limite
// de taxa é o do banco; aqui só a forma da entrada (21 serviços, 72 horas).
// ---------------------------------------------------------------------

/** O principal mais os 20 afetados (G0026-10). */
export const SERVICOS_DA_CONFERENCIA_MAXIMO = T.servicosAfetadosMaximo + 1;

export const EsquemaConferirJanela = z
  .object({
    servicos: ListaDeIds(SERVICOS_DA_CONFERENCIA_MAXIMO, M.servicos).refine((l) => l.length > 0, M.servicos),
    inicio: Data,
    fim: Data,
    tarefaId: opcional(Id(R.id)),
  })
  .superRefine((e, ctx) => janelaValida(e.inicio, e.fim, ctx));
export type EntradaConferirJanela = z.infer<typeof EsquemaConferirJanela>;

// ---------------------------------------------------------------------
// Spec 0027: a tela de configuração de mudanças
// ---------------------------------------------------------------------

/** O modelo com a conferência de quem gravou depois (RF-PB25); `atualizadoEm` volta como veio. */
export const EsquemaSalvarModeloConferido = EsquemaSalvarModelo.extend({
  atualizadoEm: opcional(z.string().max(50)),
  situacao: opcional(z.enum(['ativo', 'suspenso', 'inativo'], { error: M.situacao })),
  justificativa: opcional(Texto(T.justificativaRiscoMaxima, M.justificativaRisco)),
});
export type EntradaSalvarModeloConferido = z.infer<typeof EsquemaSalvarModeloConferido>;

const Congelamento = { id: Id(MM.congelamentoNaoEncontrado), versao: Versao };

export const EsquemaAlterarCongelamento = z.intersection(EsquemaCriarCongelamento, z.object(Congelamento));
export type EntradaAlterarCongelamento = z.infer<typeof EsquemaAlterarCongelamento>;

export const EsquemaRemoverCongelamento = z.object(Congelamento);
export type EntradaRemoverCongelamento = z.infer<typeof EsquemaRemoverCongelamento>;
