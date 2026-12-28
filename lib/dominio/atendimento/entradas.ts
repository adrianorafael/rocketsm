/**
 * Entradas das Server Actions do console (spec 0023, RF-Q29): allowlist com
 * Zod e mensagens em pt-BR. Este módulo importa o Zod: só o servidor o
 * importa (a CSP sem `unsafe-eval` recusa o Zod 4 no navegador).
 */
import { z } from 'zod';
import { EsquemaRegistrarIncidente, Id, MENSAGENS_DE_ENTRADA as E, opcional, Pessoa, Texto, Titulo, Versao } from '@/lib/dominio/registros/entradas';
import { LIMITES_DE_TEXTO as L, MOTIVOS_DE_ESPERA } from '@/lib/dominio/registros/tipos';
import { FILAS } from './fila';
import { CANAIS_DO_REGISTRO } from './registrar';
import { TIPOS_DE_VINCULO_DO_CONSOLE } from './vinculos';

export const MENSAGENS_DAS_ENTRADAS = {
  numero: 'Registro inválido.',
  outro: 'Descreva o motivo com pelo menos 10 caracteres.',
  motivoDaReabertura: 'Escreva o motivo da reabertura com pelo menos 10 caracteres.',
  pergunta: `A pergunta passa de ${L.notaMaxima} caracteres.`,
  cursor: 'Atualize a página e tente de novo.',
  motivoDoNaoConcluido: 'Escreva por que o item não foi concluído, com pelo menos 10 caracteres.',
  itens: 'Atualize a lista de itens e tente de novo.',
  motivoDoCancelamento: 'Escolha o motivo do cancelamento.',
  respostaAoSolicitante: 'Escreva a resposta ao solicitante, de 10 a 2.000 caracteres.',
  tipoDeVinculo: 'Escolha o tipo do vínculo.',
  canal: 'Escolha o canal.',
  prioridade: 'Escolha a prioridade.',
  motivoDoAjuste: 'Escreva o motivo do ajuste, de 10 a 500 caracteres.',
  impacto: 'Escolha o impacto.',
  urgencia: 'Escolha a urgência.',
  tipoDoEscalonamento: 'Escolha funcional ou hierárquico.',
  grupoDoEscalonamento: 'Escolha o grupo de destino.',
  nivelDoEscalonamento: 'Escolha o nível N2 ou N3.',
  motivoDoEscalonamento: 'Escreva o motivo do escalonamento, de 10 a 500 caracteres.',
  motivoDoGrave: 'Escreva o motivo, de 10 a 500 caracteres.',
  justificativa: 'Escreva a justificativa, de 20 a 1.000 caracteres.',
} as const;
const M = MENSAGENS_DAS_ENTRADAS;

/** Mínimo do texto do "Outro" e do motivo da reabertura (RF-Q21, divergência 10). */
export const MINIMO_DO_MOTIVO = 10;

const Numero = z.string({ error: M.numero }).regex(/^[A-Z]{3,6}[0-9]{7,19}$/, M.numero);
/** O número que a pessoa digita: aparado e em maiúsculas. */
const NumeroDigitado = z.string({ error: M.numero }).trim().toUpperCase().pipe(Numero);

export const EsquemaAssumir = z.object({ tarefaId: Id(E.id), numero: Numero });

/** Assumir pela TELA-115: com `esperado`, é a tomada de quem está com o registro (RF-384). */
export const EsquemaAssumirNaTela = EsquemaAssumir.extend({ esperado: opcional(Pessoa) });

/** Incluir ou retirar pessoa em cópia (spec 0024, leva C2): o incidente e a pessoa escolhida na lista. */
export const EsquemaCopia = EsquemaAssumir.extend({ pessoa: Pessoa, operacao: z.enum(['incluir', 'retirar']) });

/** Responder aos filhos abertos do pai (spec 0024, leva C2b): o texto da resposta pública. */
export const EsquemaResponderAosFilhos = EsquemaAssumir.extend({ corpo: Texto(L.notaMaxima, E.nota).min(1, E.notaVazia) });

/** Resolver os filhos abertos com a solução do pai, pela versão do pai que a pessoa viu. */
export const EsquemaResolverFilhos = EsquemaAssumir.extend({ versao: Versao });

/** Registro de incidente pelo console (TELA-112): o da spec 0004 com o canal e a causa. */
export const EsquemaRegistrarNoConsole = EsquemaRegistrarIncidente.extend({
  canal: z.enum(CANAIS_DO_REGISTRO, { error: M.canal }),
  mudancaId: opcional(Id(E.obrigatorio)),
});
export type EntradaRegistrarNoConsole = z.infer<typeof EsquemaRegistrarNoConsole>;

/**
 * Um campo que o formulário pode não mandar: ausente quer dizer "não mudei"
 * (fica o valor gravado); vazio quer dizer "apagar".
 */
const soSeMudou = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((v) => (v === '' ? null : v), esquema.nullable()).optional();

/**
 * Título, descrição, categoria, serviço e sistema afetado (RF-Q24). Só vêm
 * os campos que a pessoa mudou (R0231-01).
 */
export const EsquemaClassificar = z.object({
  tarefaId: Id(E.id),
  numero: Numero,
  versao: Versao,
  titulo: Titulo.optional(),
  descricao: soSeMudou(Texto(L.descricaoMaxima, E.descricao)),
  categoriaId: soSeMudou(Id(E.obrigatorio)),
  servicoId: soSeMudou(Id(E.obrigatorio)),
  sistemasAfetados: soSeMudou(Texto(L.sistemasAfetadosMaximo, E.sistemas)),
});
export type EntradaClassificar = z.infer<typeof EsquemaClassificar>;

export const EsquemaEspera = z.object({
  tarefaId: Id(E.id),
  numero: Numero,
  versao: Versao,
  motivoEspera: z.enum(MOTIVOS_DE_ESPERA, { error: E.motivoEspera }),
  outro: opcional(Texto(L.notaMaxima, E.nota)),
  pergunta: opcional(Texto(L.notaMaxima, M.pergunta)),
}).superRefine((v, ctx) => {
  if (v.motivoEspera === 'outro' && (v.outro ?? '').length < MINIMO_DO_MOTIVO) {
    ctx.addIssue({ code: 'custom', path: ['outro'], message: M.outro });
  }
});
export type EntradaEspera = z.infer<typeof EsquemaEspera>;

export const EsquemaReabrir = z.object({
  tarefaId: Id(E.id),
  numero: Numero,
  versao: Versao,
  motivo: Texto(L.notaMaxima, E.nota).min(MINIMO_DO_MOTIVO, M.motivoDaReabertura),
});
export type EntradaReabrir = z.infer<typeof EsquemaReabrir>;

export const EsquemaResolucao = z.object({
  tarefaId: Id(E.id),
  numero: Numero,
  versao: Versao,
  codigo: z.string({ error: E.codigo }).regex(/^[a-z][a-z0-9_]{2,59}$/, E.codigo),
  solucao: z.string({ error: E.solucao }).trim().min(L.solucaoMinima, E.solucao).max(L.solucaoMaxima, E.solucao),
  categoriaId: opcional(Id(E.obrigatorio)),
});
export type EntradaResolucao = z.infer<typeof EsquemaResolucao>;

/** Vínculo criado pelo console (RF-IN02): o destino vem pelo número. */
export const EsquemaVincularPorNumero = z.object({
  tarefaId: Id(E.id),
  numero: Numero,
  tipo: z.enum(TIPOS_DE_VINCULO_DO_CONSOLE, { error: M.tipoDeVinculo }),
  destino: NumeroDigitado,
});
export type EntradaVincularPorNumero = z.infer<typeof EsquemaVincularPorNumero>;

export const EsquemaDesfazerVinculo = z.object({ tarefaId: Id(E.id), numero: Numero, vinculoId: Id(E.id) });

export const EsquemaDuplicado = z.object({ tarefaId: Id(E.id), numero: Numero, versao: Versao, original: NumeroDigitado });
export type EntradaDuplicado = z.infer<typeof EsquemaDuplicado>;

// ---------------------------------------------------------------------
// Spec 0024, entrega B2: prioridade, impacto e urgência, escalonamento e
// incidente grave (RF-IN22 a RF-IN25). Os limites repetem as funções do banco.
// ---------------------------------------------------------------------

const Motivo = (minimo: number, maximo: number, mensagem: string) => z.string({ error: mensagem }).trim().min(minimo, mensagem).max(maximo, mensagem);

export const EsquemaAjustarPrioridade = z.object({
  tarefaId: Id(E.id), numero: Numero, versao: Versao,
  prioridade: z.enum(['P1', 'P2', 'P3', 'P4'], { error: M.prioridade }),
  motivo: Motivo(10, 500, M.motivoDoAjuste),
});
export type EntradaAjustarPrioridade = z.infer<typeof EsquemaAjustarPrioridade>;

export const EsquemaVoltarPrioridade = z.object({ tarefaId: Id(E.id), numero: Numero, versao: Versao });
export type EntradaVoltarPrioridade = z.infer<typeof EsquemaVoltarPrioridade>;

export const EsquemaImpactoEUrgencia = z.object({
  tarefaId: Id(E.id), numero: Numero, versao: Versao,
  impacto: z.enum(['alto', 'medio', 'baixo'], { error: M.impacto }),
  urgencia: z.enum(['alta', 'media', 'baixa'], { error: M.urgencia }),
});
export type EntradaImpactoEUrgencia = z.infer<typeof EsquemaImpactoEUrgencia>;

export const EsquemaEscalar = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('funcional'), tarefaId: Id(E.id), numero: Numero, versao: Versao,
    grupoId: Id(M.grupoDoEscalonamento), nivel: z.enum(['N2', 'N3'], { error: M.nivelDoEscalonamento }),
    motivo: Motivo(10, 500, M.motivoDoEscalonamento),
  }),
  z.object({
    tipo: z.literal('hierarquico'), tarefaId: Id(E.id), numero: Numero, versao: Versao,
    motivo: Motivo(10, 500, M.motivoDoEscalonamento),
  }),
], { error: M.tipoDoEscalonamento });
export type EntradaEscalar = z.infer<typeof EsquemaEscalar>;

export const EsquemaIncidenteGrave = z.object({
  tarefaId: Id(E.id), numero: Numero, versao: Versao,
  grave: z.enum(['true', 'false']).transform((v) => v === 'true'),
  motivo: Motivo(10, 500, M.motivoDoGrave),
});
export type EntradaIncidenteGrave = z.infer<typeof EsquemaIncidenteGrave>;

export const EsquemaJustificativa = z.object({
  tarefaId: Id(E.id), numero: Numero, versao: Versao,
  justificativa: Motivo(20, 1000, M.justificativa),
});
export type EntradaJustificativa = z.infer<typeof EsquemaJustificativa>;

/** O número que acompanha as ações da spec 0004 chamadas pelo console (para reler no conflito). */
export const EsquemaNumero = z.object({ numero: Numero });

/** O cursor vem como JSON no formulário; fora da forma, a leitura é recusada. */
function json(v: unknown): unknown {
  if (typeof v !== 'string' || v === '') return null;
  try {
    return JSON.parse(v);
  } catch {
    return undefined;
  }
}

const CursorDaFila = z.preprocess(json, z.array(z.string().max(80)).length(4).nullable());

export const EsquemaLerMaisDaFila = z.object({
  fila: z.enum(FILAS),
  grupoId: opcional(Id(E.grupo)),
  /** A query string da página, lida pelo mesmo parse (`lerConsultaDaFila`). */
  consulta: z.string().max(500),
  cursor: CursorDaFila,
});

const CursorDaAtividade = z.preprocess(json, z.array(z.string().max(64)).length(3).nullable());

export const EsquemaLerMaisAtividade = z.object({
  tarefaId: Id(E.id),
  filtro: z.enum(['tudo', 'notas', 'mudancas']),
  cursor: CursorDaAtividade,
  /** "Mostrar notas das tarefas" (RN-366). */
  tarefas: opcional(z.enum(['1'])),
});

const Sim = z.preprocess((v) => v === 'true', z.boolean());

/** Edição de nota (spec 0024, RF-IN15); `tarefaId` é o registro da tela. */
export const EsquemaEditarNota = z.object({
  tarefaId: Id(E.id),
  notaId: Id(E.id),
  privada: Sim,
  corpo: Texto(L.notaMaxima, E.nota).min(1, E.notaVazia),
});

export const EsquemaExcluirNota = z.object({ tarefaId: Id(E.id), notaId: Id(E.id), privada: Sim });

/** Limites da resposta ao solicitante no cancelamento do pedido (spec 0028, RF-RA24). */
export const RESPOSTA_DO_CANCELAMENTO = { minimo: 10, maximo: 2000 } as const;

const ItensDoPedido = z.preprocess(json, z.array(z.object({
  numero: z.string().regex(/^RITM[0-9]{7,19}$/),
  versao: z.number().int().positive(),
})).min(1, M.itens).max(100, M.itens));

export const EsquemaCancelarPedido = z.object({
  numero: Numero,
  itens: ItensDoPedido,
  motivoId: Id(M.motivoDoCancelamento),
  resposta: z.string({ error: M.respostaAoSolicitante }).trim()
    .min(RESPOSTA_DO_CANCELAMENTO.minimo, M.respostaAoSolicitante).max(RESPOSTA_DO_CANCELAMENTO.maximo, M.respostaAoSolicitante),
});
export type EntradaCancelarPedido = z.infer<typeof EsquemaCancelarPedido>;

export const EsquemaNaoConcluir = z.object({
  tarefaId: Id(E.id),
  numero: Numero,
  versao: Versao,
  motivo: Texto(L.notaMaxima, E.nota).min(MINIMO_DO_MOTIVO, M.motivoDoNaoConcluido),
});
export type EntradaNaoConcluir = z.infer<typeof EsquemaNaoConcluir>;
