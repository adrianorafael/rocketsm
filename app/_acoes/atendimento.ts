'use server';
/**
 * Server Actions do console do atendimento (spec 0023, RF-Q29). Cada ação é
 * um adaptador fino (ADR 0025): confere o papel (`exigirPapel(ATENDENTES)`)
 * antes de ler o formulário, valida com Zod, chama o caso de uso com o
 * acesso a dados ligado ao cliente da pessoa (toda gravação e leitura passa
 * pela RLS) e devolve o estado. Nenhuma mensagem do banco chega ao retorno
 * (CTRL-045). CSRF: a conferência de Origin do Next (CTRL-023).
 *
 * As gravações da spec 0004 chamadas pelo console (mudar estado, atribuir,
 * nova tarefa, cancelar, nota) passam pelos mesmos casos de uso de
 * `registros.ts`; aqui só ganham o texto do conflito com o autor e a hora
 * (RF-Q23) e o despacho pós-commit (`after()`, RF-S12).
 */
import { after } from 'next/server';
import type { z } from 'zod';
import { lerPaginaDaFila, type PaginaApresentada } from '@/lib/casos-de-uso/atendimento/fila';
import {
  assumir as casoAssumir,
  classificar as casoClassificar,
  colocarEmEspera as casoEspera,
  explicarConflito,
  reabrir as casoReabrir,
  resolverComCategoria as casoResolver,
  type ResultadoComParcial,
} from '@/lib/casos-de-uso/atendimento/gravacoes';
import {
  adicionarNotaFormatada as casoNotaFormatada,
  editarNota as casoEditarNota,
  excluirNota as casoExcluirNota,
} from '@/lib/casos-de-uso/atendimento/notas';
import {
  ajustarPrioridade as casoAjustar,
  alterarImpactoEUrgencia as casoImpacto,
  definirIncidenteGrave as casoGrave,
  escalar as casoEscalar,
  justificarSemAnaliseDeCausa as casoJustificar,
  voltarPrioridadeCalculada as casoVoltar,
  type Gravado,
} from '@/lib/casos-de-uso/atendimento/prioridade-e-grave';
import { lerLinhaDoTempo, type PaginaDaLinhaDoTempo } from '@/lib/casos-de-uso/atendimento/registro';
import {
  cancelarPedido as casoCancelarPedido,
  naoConcluir as casoNaoConcluir,
  previaDoPedido,
  type Previa,
} from '@/lib/casos-de-uso/atendimento/ritm';
import {
  assumirNaTela as casoAssumirNaTela,
  buscarSolicitantes as casoBuscar,
  registrarIncidente as casoRegistrar,
} from '@/lib/casos-de-uso/atendimento/registrar';
import {
  desfazerVinculo as casoDesfazer,
  marcarDuplicado as casoDuplicado,
  vincularPorNumero as casoVincular,
} from '@/lib/casos-de-uso/atendimento/vinculos';
import { vincularArtigo as casoVincularArtigo } from '@/lib/casos-de-uso/conhecimento/artigos';
import { despacharAposCommit } from '@/lib/casos-de-uso/jobs/tique';
import { dependenciasDosJobs } from '@/lib/casos-de-uso/jobs/dependencias';
import { registrosAfetados } from '@/lib/casos-de-uso/jobs/registros-afetados';
import { atribuir as casoAtribuir } from '@/lib/casos-de-uso/registros/atribuicao';
import { cancelar as casoCancelar, mudarEstado as casoMudarEstado } from '@/lib/casos-de-uso/registros/estado';
import { criarTarefaFilha as casoTarefa } from '@/lib/casos-de-uso/registros/tarefa-filha';
import {
  EsquemaAjustarPrioridade,
  EsquemaAssumir, EsquemaCopia, EsquemaResolverFilhos, EsquemaResponderAosFilhos,
  EsquemaAssumirNaTela,
  EsquemaEscalar,
  EsquemaImpactoEUrgencia,
  EsquemaIncidenteGrave,
  EsquemaJustificativa,
  EsquemaVoltarPrioridade,
  EsquemaCancelarPedido,
  EsquemaClassificar,
  EsquemaDesfazerVinculo,
  EsquemaDuplicado,
  EsquemaEditarNota,
  EsquemaExcluirNota,
  EsquemaEspera,
  EsquemaLerMaisAtividade,
  EsquemaLerMaisDaFila,
  EsquemaNaoConcluir,
  EsquemaNumero,
  EsquemaReabrir,
  EsquemaRegistrarNoConsole,
  EsquemaResolucao,
  EsquemaVincularPorNumero,
} from '@/lib/dominio/atendimento/entradas';
import type { EstadoDoAtendimento } from '@/lib/dominio/atendimento/estado';
import { lerConsultaDaFila } from '@/lib/dominio/atendimento/fila';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { LIMITES, type Papel } from '@/lib/dominio/autenticacao';
import type { Gravacao } from '@/lib/dados/registros';
import { EsquemaVincularArtigo } from '@/lib/dominio/conhecimento/entradas';
import { ErroDeDominio, falha, FalhaDeDependencia, type Resultado } from '@/lib/dominio/erros';
import {
  EsquemaAdicionarNota,
  EsquemaAtribuir,
  EsquemaCancelar,
  EsquemaCriarTarefaFilha,
  EsquemaMudarEstado,
} from '@/lib/dominio/registros/entradas';
import { MENSAGENS_DE_REGISTRO as R } from '@/lib/dominio/registros/mensagens';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { exigirPapel, type Sessao } from '@/lib/sessao';

/** Quem atende registros (RN-506), a mesma lista de `registros.ts`. */
const ATENDENTES: readonly Papel[] = ['agente', 'coordenador', 'gestor_de_mudancas'];

const FALHA: EstadoDoAtendimento = { ok: false, codigo: 'falha_de_dependencia', mensagem: R.falhaDoBanco };

function camposDe(formulario: FormData): Record<string, string | undefined> {
  const campos: Record<string, string | undefined> = {};
  for (const [nome, valor] of formulario.entries()) campos[nome] = typeof valor === 'string' ? valor : undefined;
  return campos;
}

function invalido(erro: z.ZodError): EstadoDoAtendimento {
  const campos: Record<string, string> = {};
  for (const p of erro.issues) campos[String(p.path[0] ?? 'formulario')] ??= p.message;
  return { ok: false, codigo: 'entrada_invalida', mensagem: R.entradaInvalida, campos };
}

function contextoDe(sessao: Sessao) {
  return { dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date() };
}

/**
 * A vaga da pessoa no limite das escritas novas do console (spec 0024,
 * P-503): `null` quando cabe; senão a recusa. Com o limitador fora, recusa.
 */
async function semVaga(sessao: Sessao): Promise<EstadoDoAtendimento | null> {
  try {
    if ((await sessao.dados.limite.reservar(LIMITES.escritaDoConsole, sessao.usuarioId)).cabe) return null;
    return { ok: false, codigo: 'limite_de_taxa', mensagem: A.escritasDemais };
  } catch (erro) {
    log.erro('atendimento.limite_indisponivel', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return { ok: false, codigo: 'falha_de_dependencia', mensagem: A.limiteIndisponivel };
  }
}

/** Despacho pós-commit dos registros tocados (RF-S12). Nunca lança. */
function despacharDepois(ids: number | readonly number[], idCorrelacao: string): void {
  const lista = typeof ids === 'number' ? [ids] : ids;
  if (lista.length === 0) return;
  after(async () => {
    try {
      const dep = dependenciasDosJobs();
      for (const id of lista) await despacharAposCommit(dep, id);
    } catch (erro) {
      log.erro('job.pos_commit', { id_correlacao: idCorrelacao, codigo_erro: 'pos_commit_indisponivel', pilha: pilhaSemMensagem(erro) });
    }
  });
}

/** Converte o resultado; `FalhaDeDependencia` vira a mensagem genérica com o evento no log. */
async function proteger(sessao: Sessao, evento: string, f: () => Promise<EstadoDoAtendimento>): Promise<EstadoDoAtendimento> {
  try {
    return await f();
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro(evento, { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return FALHA;
  }
}

function deResultado<T extends { versao?: number; visivel?: boolean }>(r: Resultado<T>, mensagem: string): EstadoDoAtendimento {
  if (r.ok) {
    return {
      ok: true, mensagem,
      ...(r.valor.versao !== undefined && { versao: r.valor.versao }),
      ...(r.valor.visivel === false && { saiuDoAlcance: true }),
    };
  }
  return { ok: false, codigo: r.erro.codigo, mensagem: r.erro.message, ...(r.erro.codigo === 'conflito_de_versao' && { reler: true }) };
}

/** A falha de dependência da segunda gravação de um par (CT-Q17) vai ao log; a resposta continua parcial. */
function registrarFalhaDaSegunda(sessao: Sessao, evento: string, r: ResultadoComParcial): void {
  if (r.ok || !r.parcial?.falhaDoBanco) return;
  log.erro(evento, { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(r.parcial.falhaDoBanco) });
}

function deParcial(r: ResultadoComParcial, mensagem: string): EstadoDoAtendimento {
  if (r.ok) return { ok: true, mensagem, ...(r.gravacao.versao !== undefined && { versao: r.gravacao.versao }) };
  return {
    ok: false, codigo: r.erro.codigo, mensagem: r.erro.message,
    ...(r.parcial && { parcial: { gravado: r.parcial.gravado, versao: r.parcial.versao } }),
    ...((r.erro.codigo === 'conflito_de_versao' || r.parcial) && { reler: true }),
  };
}

/** A resposta do registro: o número e, com a causa que não entrou, o aviso. */
export type EstadoDoRegistro =
  | { ok: true; numero: string; causaFalhou: boolean }
  | { ok: false; mensagem: string; campos?: Partial<Record<string, string>> };

/** Registrar incidente pelo console (TELA-112). A recusa não apaga o que foi escrito. */
export async function registrarIncidenteNoConsole(_anterior: EstadoDoRegistro | null, formulario: FormData): Promise<EstadoDoRegistro> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaRegistrarNoConsole.safeParse(camposDe(formulario));
  if (!e.success) {
    const r = invalido(e.error) as Extract<EstadoDoAtendimento, { ok: false }>;
    return { ok: false, mensagem: r.mensagem, campos: r.campos };
  }
  const recusa = await semVaga(sessao);
  if (recusa && !recusa.ok) return { ok: false, mensagem: recusa.mensagem };
  try {
    const r = await casoRegistrar(contextoDe(sessao), e.data);
    if (!r.ok) return { ok: false, mensagem: r.erro.message };
    despacharDepois(r.valor.id, sessao.idCorrelacao);
    return { ok: true, numero: r.valor.numero, causaFalhou: r.valor.causa === 'falhou' };
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('atendimento.registro_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return { ok: false, mensagem: R.falhaDoBanco };
  }
}

/** Solicitantes pelo nome (combobox da TELA-112). Null quando a busca falha. */
export async function buscarSolicitantes(termo: string): Promise<{ id: string; nome: string; email: string | null }[] | null> {
  const sessao = await exigirPapel(ATENDENTES);
  try {
    return await casoBuscar(contextoDe(sessao), String(termo));
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('atendimento.busca_de_pessoa_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return null;
  }
}

/** Mudanças recentes do serviço escolhido (TELA-125). Falha vira lista vazia: a faixa é só ajuda. */
export async function lerMudancasDoServico(servicoId: number): Promise<{ id: number; numero: string; titulo: string }[]> {
  const sessao = await exigirPapel(ATENDENTES);
  if (!Number.isSafeInteger(servicoId) || servicoId <= 0) return [];
  try {
    const r = await sessao.dados.atendimento.lerMudancasRecentes(servicoId);
    return r.ok ? r.valor.mudancas.map((m) => ({ id: m.id, numero: m.numero, titulo: m.titulo })) : [];
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('atendimento.mudancas_recentes_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return [];
  }
}

/**
 * "Vincular" na faixa de erro conhecido (TELA-131, spec 0024 seção 18.2):
 * a mesma `vincular_artigo` da base, com a vaga das escritas do console.
 */
export async function vincularErroConhecido(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaVincularArtigo.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  const recusa = await semVaga(sessao);
  if (recusa) return recusa;
  return proteger(sessao, 'atendimento.vincular_erro_conhecido_falhou', async () => {
    const r = await casoVincularArtigo(contextoDe(sessao), e.data);
    if (!r.ok) return { ok: false, codigo: r.erro.codigo, mensagem: r.erro.message };
    return { ok: true, mensagem: A.erroConhecidoVinculado };
  });
}

/** Incluir ou retirar pessoa em cópia (spec 0024, leva C2, RF-IN32): o banco decide. */
export async function mudarCopiaNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaCopia.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  const recusa = await semVaga(sessao);
  if (recusa) return recusa;
  return proteger(sessao, 'atendimento.copia_falhou', async () => {
    const { tarefaId, pessoa, operacao } = e.data;
    if (operacao === 'retirar') {
      const r = await sessao.dados.atendimento.retirarDeCopia(tarefaId, pessoa, sessao.idCorrelacao);
      return r.ok ? { ok: true, mensagem: A.copiaRetirada } : { ok: false, codigo: r.erro.codigo, mensagem: r.erro.message };
    }
    const r = await sessao.dados.atendimento.incluirEmCopia(tarefaId, pessoa, sessao.idCorrelacao);
    if (!r.ok) return { ok: false, codigo: r.erro.codigo, mensagem: r.erro.message };
    return { ok: true, mensagem: r.valor.incluido ? A.copiaIncluida : A.copiaJaIncluida };
  });
}

/** A resposta pública do pai aos filhos abertos (spec 0024, leva C2b, RF-IN31). */
export async function responderAosFilhosNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaResponderAosFilhos.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  const recusa = await semVaga(sessao);
  if (recusa) return recusa;
  return proteger(sessao, 'atendimento.resposta_aos_filhos_falhou', async () => {
    const r = await sessao.dados.atendimento.responderAosFilhos(e.data.tarefaId, e.data.corpo, sessao.idCorrelacao);
    if (!r.ok) return { ok: false, codigo: r.erro.codigo, mensagem: r.erro.message };
    return { ok: true, mensagem: A.filhosRespondidos(r.valor.respondidos, r.valor.recusados) };
  });
}

/** Resolve os filhos abertos com a solução do pai já resolvido (spec 0024, leva C2b, RF-IN31). */
export async function resolverFilhosNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaResolverFilhos.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  const recusa = await semVaga(sessao);
  if (recusa) return recusa;
  return proteger(sessao, 'atendimento.resolucao_dos_filhos_falhou', async () => {
    const r = await sessao.dados.atendimento.resolverComFilhos(e.data.tarefaId, e.data.versao, sessao.idCorrelacao);
    if (!r.ok) return { ok: false, codigo: r.erro.codigo, mensagem: r.erro.message };
    return { ok: true, mensagem: A.filhosResolvidos(r.valor.resolvidos, r.valor.recusados) };
  });
}

/** Assumir pela TELA-115, com a tomada confirmada quando há outro responsável. */
export async function assumirPelaTela(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaAssumirNaTela.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  const recusa = await semVaga(sessao);
  if (recusa) return recusa;
  return proteger(sessao, 'atendimento.assumir_falhou', async () => {
    const r = await casoAssumirNaTela(contextoDe(sessao), e.data.tarefaId, e.data.numero, e.data.esperado);
    if (!r.ok) return { ok: false, codigo: r.erro.codigo, mensagem: r.erro.message };
    if (r.valor.tipo === 'mudou') return { ok: false, codigo: 'conflito_de_versao', mensagem: r.valor.mensagem, reler: true };
    despacharDepois(e.data.tarefaId, sessao.idCorrelacao);
    return { ok: true, mensagem: r.valor.mensagem };
  });
}

/** Assumir (RF-Q22): "Já assumido por" é sucesso com releitura. */
export async function assumir(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaAssumir.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  const recusa = await semVaga(sessao);
  if (recusa) return recusa;
  return proteger(sessao, 'atendimento.assumir_falhou', async () => {
    const r = await casoAssumir(contextoDe(sessao), e.data.tarefaId, e.data.numero);
    if (!r.ok) return { ok: false, codigo: r.erro.codigo, mensagem: r.erro.message };
    if (!r.valor.reler) despacharDepois(e.data.tarefaId, sessao.idCorrelacao);
    return { ok: true, mensagem: r.valor.mensagem, ...(r.valor.versao !== null && { versao: r.valor.versao }) };
  });
}

/** Título, descrição, categoria, serviço e sistema afetado (RF-Q24). */
export async function classificarRegistro(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaClassificar.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  return proteger(sessao, 'atendimento.classificar_falhou', async () => {
    const r = await casoClassificar(contextoDe(sessao), e.data);
    return deResultado(r, A.classificado);
  });
}

/** Espera com "Outro" e a pergunta opcional (TELA-132, divergência 11). */
export async function colocarEmEspera(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaEspera.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  return proteger(sessao, 'atendimento.espera_falhou', async () => {
    const r = await casoEspera(contextoDe(sessao), e.data);
    if (r.ok || r.parcial) despacharDepois(e.data.tarefaId, sessao.idCorrelacao);
    registrarFalhaDaSegunda(sessao, 'atendimento.pergunta_falhou', r);
    return deParcial(r, `${e.data.numero} está em espera.`);
  });
}

/** Resolução com a categoria antes, quando falta (TELA-132, divergência 12). */
export async function resolverNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaResolucao.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  return proteger(sessao, 'atendimento.resolucao_falhou', async () => {
    const r = await casoResolver(contextoDe(sessao), e.data);
    if (r.ok || r.parcial) despacharDepois(e.data.tarefaId, sessao.idCorrelacao);
    registrarFalhaDaSegunda(sessao, 'atendimento.resolucao_falhou', r);
    return deParcial(r, `${e.data.numero} foi resolvido.`);
  });
}

/** Reabertura com motivo (divergência 10). */
export async function reabrirNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaReabrir.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  return proteger(sessao, 'atendimento.reabertura_falhou', async () => {
    const r = await casoReabrir(contextoDe(sessao), e.data);
    if (r.ok) despacharDepois(e.data.tarefaId, sessao.idCorrelacao);
    return deResultado(r, `${e.data.numero} foi reaberto.`);
  });
}

/**
 * As gravações da spec 0004 pelo console: o mesmo esquema e o mesmo caso de
 * uso de `registros.ts`, mais o número para reler no conflito.
 */
async function daSpec0004<S extends z.ZodType>(
  formulario: FormData, esquema: S, evento: string, mensagem: (numero: string) => string,
  caso: (contexto: ReturnType<typeof contextoDe>, entrada: z.infer<S>) => Promise<Resultado<Gravacao>>,
  limitada = false,
): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const campos = camposDe(formulario);
  const n = EsquemaNumero.safeParse(campos);
  if (!n.success) return invalido(n.error);
  const e = esquema.safeParse(campos);
  if (!e.success) return invalido(e.error);
  const recusa = limitada ? await semVaga(sessao) : null;
  if (recusa) return recusa;
  return proteger(sessao, evento, async () => {
    const contexto = contextoDe(sessao);
    const r = await explicarConflito(contexto, n.data.numero, await caso(contexto, e.data));
    // Cancelar leva as filhas abertas; a tarefa nova toca o pai (registrosAfetados, como registros.ts).
    if (r.ok) despacharDepois(registrosAfetados(e.data, r.valor), sessao.idCorrelacao);
    return deResultado(r, mensagem(n.data.numero));
  });
}

/** Destino sem diálogo do "Mover para" (RF-Q19). */
export async function moverNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  return daSpec0004(formulario, EsquemaMudarEstado, 'atendimento.estado_falhou', (n) => `${n} mudou de estado.`, casoMudarEstado);
}

/** Atribuir grupo e responsável (RF-Q21); `visivel` falso devolve a pessoa à fila (divergência 13). */
export async function atribuirNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  return daSpec0004(formulario, EsquemaAtribuir, 'atendimento.atribuicao_falhou', (n) => `${n} foi atribuído.`, casoAtribuir);
}

/** Cancelar (TELA-121). */
export async function cancelarNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  return daSpec0004(formulario, EsquemaCancelar, 'atendimento.cancelamento_falhou', (n) => `${n} foi cancelad${n.startsWith('ITASK') ? 'a' : 'o'}.`, async (contexto, e) => {
    const r = await casoCancelar(contexto, e);
    // Spec 0024, RF-IN48: o banco recusa o reaberto a quem não coordena o grupo.
    if (!r.ok && r.erro.codigo === 'sem_permissao' && (await contexto.dados.atendimento.lerReaberturas(e.tarefaId)) > 0) {
      return falha(new ErroDeDominio('sem_permissao', A.cancelarReaberto));
    }
    return r;
  });
}

/** Vincular pelo número (spec 0024, RF-IN02). */
export async function vincularNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaVincularPorNumero.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  const recusa = await semVaga(sessao);
  if (recusa) return recusa;
  return proteger(sessao, 'atendimento.vinculo_falhou', async () => {
    const r = await casoVincular(contextoDe(sessao), e.data);
    if (r.ok) despacharDepois(e.data.tarefaId, sessao.idCorrelacao);
    return deResultado(r, A.vinculoCriado(e.data.destino));
  });
}

/** Desfazer um vínculo (spec 0024, RF-IN04). */
export async function desfazerVinculoNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaDesfazerVinculo.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  return proteger(sessao, 'atendimento.desfazer_falhou', async () => {
    const r = await casoDesfazer(contextoDe(sessao), e.data.vinculoId);
    if (r.ok) despacharDepois(e.data.tarefaId, sessao.idCorrelacao);
    return deResultado(r.ok ? { ok: true as const, valor: {} } : r, A.vinculoDesfeito);
  });
}

/** Fechar como duplicado (spec 0024, RF-IN05). */
export async function marcarDuplicadoNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaDuplicado.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  const recusa = await semVaga(sessao);
  if (recusa) return recusa;
  return proteger(sessao, 'atendimento.duplicado_falhou', async () => {
    const r = await casoDuplicado(contextoDe(sessao), e.data);
    if (r.ok) despacharDepois(e.data.tarefaId, sessao.idCorrelacao);
    return deResultado(r, r.ok ? A.duplicadoFechado(e.data.numero, r.valor.original.numero, r.valor.tarefas_canceladas) : '');
  });
}

/** Nova tarefa (TELA-123). */
export async function novaTarefaNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  return daSpec0004(formulario, EsquemaCriarTarefaFilha, 'atendimento.tarefa_falhou', () => 'Tarefa criada.', casoTarefa);
}

/** Nota privada ou resposta ao solicitante (RF-Q20). */
export async function notaNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  return daSpec0004(formulario, EsquemaAdicionarNota, 'atendimento.nota_falhou',
    () => (formulario.get('privada') === 'true' ? 'Nota privada salva.' : 'Resposta enviada.'),
    // Spec 0024: a nota do console é gravada com o formato `markdown_nota`.
    (contexto, e) => casoNotaFormatada(contexto, e), true);
}

/** Editar a própria nota (spec 0024, RF-IN15). */
export async function editarNotaNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaEditarNota.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  const recusa = await semVaga(sessao);
  if (recusa) return recusa;
  return proteger(sessao, 'atendimento.nota_edicao_falhou', async () => {
    const r = await casoEditarNota(contextoDe(sessao), e.data);
    return deResultado(r.ok ? { ok: true as const, valor: {} } : r, A.notaEditada);
  });
}

/** Excluir a própria nota (spec 0024, RF-IN15). */
export async function excluirNotaNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaExcluirNota.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  const recusa = await semVaga(sessao);
  if (recusa) return recusa;
  return proteger(sessao, 'atendimento.nota_exclusao_falhou', async () => {
    const r = await casoExcluirNota(contextoDe(sessao), e.data);
    return deResultado(r.ok ? { ok: true as const, valor: {} } : r, A.notaExcluida);
  });
}

/** "Não concluído" do RITM (spec 0028, RF-RA16): o motivo é a resposta ao solicitante. */
export async function naoConcluirNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaNaoConcluir.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  return proteger(sessao, 'atendimento.nao_concluir_falhou', async () => {
    const r = await casoNaoConcluir(contextoDe(sessao), e.data);
    if (r.ok) despacharDepois(e.data.tarefaId, sessao.idCorrelacao);
    return deResultado(r, `${e.data.numero} não foi concluído.`);
  });
}

export type LeituraDaPrevia = { ok: true; previa: Previa } | { ok: false; mensagem: string };

/** O que o diálogo "Cancelar o pedido" mostra (spec 0028, TELA-130); leitura por POST. */
export async function lerPreviaDoPedido(numero: string): Promise<LeituraDaPrevia> {
  const sessao = await exigirPapel(ATENDENTES);
  const n = EsquemaNumero.safeParse({ numero });
  if (!n.success) return { ok: false, mensagem: A.falhaDaLeitura };
  try {
    const r = await previaDoPedido(contextoDe(sessao), n.data.numero);
    return r.ok ? { ok: true, previa: r.valor } : { ok: false, mensagem: r.erro.message };
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('atendimento.previa_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return { ok: false, mensagem: A.falhaDaLeitura };
  }
}

/** Cancelar o pedido (spec 0028, TELA-130): tudo ou nada, com o conjunto que o diálogo mostrou. */
export async function cancelarPedidoNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaCancelarPedido.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  return proteger(sessao, 'atendimento.cancelamento_do_pedido_falhou', async () => {
    const contexto = contextoDe(sessao);
    const ritm = await sessao.dados.atendimento.lerRitm(e.data.numero);
    const r = await casoCancelarPedido(contexto, e.data);
    if (!r.ok) return { ok: false, codigo: r.erro.codigo, mensagem: r.erro.message, ...(r.erro.codigo === 'conflito_de_versao' && { reler: true }) };
    if (ritm) despacharDepois(ritm.id, sessao.idCorrelacao);
    const n = r.valor.cancelados.length;
    return { ok: true, mensagem: `${n === 1 ? 'Item cancelado' : 'Itens cancelados'}: ${r.valor.cancelados.join(', ')}.` };
  });
}

export type MaisDaFila = { ok: true; pagina: PaginaApresentada } | { ok: false; mensagem: string };

/** "Carregar mais 50" (RF-Q12): leitura por POST, com o mesmo parse da página. */
export async function lerMaisDaFila(formulario: FormData): Promise<MaisDaFila> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = EsquemaLerMaisDaFila.safeParse(camposDe(formulario));
  if (!e.success) return { ok: false, mensagem: A.falhaDaFila };
  const parametros = Object.fromEntries(new URLSearchParams(e.data.consulta));
  try {
    const r = await lerPaginaDaFila(contextoDe(sessao), e.data.fila, e.data.grupoId, lerConsultaDaFila(parametros), e.data.cursor,
      parametros.responsavel === 'nenhum');
    return r.ok ? { ok: true, pagina: r.valor } : { ok: false, mensagem: A.falhaDaFila };
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('atendimento.fila_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return { ok: false, mensagem: A.falhaDaFila };
  }
}

export type MaisAtividade = { ok: true; pagina: PaginaDaLinhaDoTempo } | { ok: false; mensagem: string };

/**
 * "Carregar anteriores" (RF-Q18). Quem lê o interno vem da releitura do
 * registro pelo banco, nunca do formulário.
 */
export async function lerMaisAtividade(formulario: FormData): Promise<MaisAtividade> {
  const sessao = await exigirPapel(ATENDENTES);
  const campos = camposDe(formulario);
  const e = EsquemaLerMaisAtividade.safeParse(campos);
  const n = EsquemaNumero.safeParse(campos);
  if (!e.success || !n.success) return { ok: false, mensagem: A.falhaDaLeitura };
  try {
    const lido = await sessao.dados.atendimento.lerRegistro(n.data.numero);
    if (lido === null || lido.id !== e.data.tarefaId) return { ok: false, mensagem: A.falhaDaLeitura };
    const r = await lerLinhaDoTempo(contextoDe(sessao), e.data.tarefaId, e.data.filtro, e.data.cursor, lido.pode_ler_interno,
      { notasDasTarefas: e.data.tarefas === '1' });
    return r.ok ? { ok: true, pagina: r.valor } : { ok: false, mensagem: A.falhaDaLeitura };
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('atendimento.atividade_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return { ok: false, mensagem: A.falhaDaLeitura };
  }
}

/** Membros ativos do grupo escolhido no diálogo de atribuição e na nova tarefa. */
export async function lerMembrosDoGrupo(grupoId: number): Promise<{ id: string; nome: string }[]> {
  const sessao = await exigirPapel(ATENDENTES);
  if (!Number.isSafeInteger(grupoId) || grupoId <= 0) return [];
  try {
    return await sessao.dados.atendimento.lerMembrosDoGrupo(grupoId);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('atendimento.membros_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return [];
  }
}

// ---------------------------------------------------------------------
// Spec 0024, entrega B2 (TELA-119, 120 e 122). Toda escrita gasta a vaga
// do console (falha fechada) e relê o registro.
// ---------------------------------------------------------------------

async function daB2<S extends z.ZodType<{ tarefaId: number }>>(
  formulario: FormData, esquema: S, evento: string, caso: (contexto: ReturnType<typeof contextoDe>, e: z.infer<S>) => Promise<Resultado<Gravado>>,
): Promise<EstadoDoAtendimento> {
  const sessao = await exigirPapel(ATENDENTES);
  const e = esquema.safeParse(camposDe(formulario));
  if (!e.success) return invalido(e.error);
  const recusa = await semVaga(sessao);
  if (recusa) return recusa;
  return proteger(sessao, evento, async () => {
    const r = await caso(contextoDe(sessao), e.data);
    if (r.ok) despacharDepois(e.data.tarefaId, sessao.idCorrelacao);
    return deResultado(r.ok ? { ok: true as const, valor: { versao: r.valor.versao, visivel: !r.valor.saiuDoAlcance } } : r, r.ok ? r.valor.mensagem : '');
  });
}

/** Ajustar a prioridade fora da matriz (TELA-119, só coordenador). */
export async function ajustarPrioridadeNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  return daB2(formulario, EsquemaAjustarPrioridade, 'atendimento.ajuste_falhou', casoAjustar);
}

/** Voltar à prioridade calculada (TELA-119). */
export async function voltarPrioridadeNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  return daB2(formulario, EsquemaVoltarPrioridade, 'atendimento.ajuste_falhou', casoVoltar);
}

/** Impacto e urgência da aba Detalhes. */
export async function alterarImpactoNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  return daB2(formulario, EsquemaImpactoEUrgencia, 'atendimento.impacto_falhou', casoImpacto);
}

/** Escalar (TELA-120). */
export async function escalarNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  return daB2(formulario, EsquemaEscalar, 'atendimento.escalonamento_falhou', casoEscalar);
}

/** Declarar ou retirar o incidente grave (TELA-122). */
export async function incidenteGraveNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  return daB2(formulario, EsquemaIncidenteGrave, 'atendimento.grave_falhou', casoGrave);
}

/** Justificar o encerramento do grave sem análise de causa (TELA-122). */
export async function justificarNoConsole(_anterior: EstadoDoAtendimento | null, formulario: FormData): Promise<EstadoDoAtendimento> {
  return daB2(formulario, EsquemaJustificativa, 'atendimento.justificativa_falhou', casoJustificar);
}
