/**
 * O tique (spec 0005 RF-S10, SD-101, SD-107): uma execução do agendador roda
 * em sequência o SLA, o despacho e o envio, e grava uma linha em
 * `execucoes_job` com as contagens por etapa. A mesma ocorrência entregue
 * duas vezes (mesmo `ce-id` do Vercel Schedules) não roda de novo.
 *
 * Erro numa etapa não impede as seguintes: a execução termina `parcial`.
 * Antes de começar, fecha como `abandonada` a execução anterior que ficou
 * presa em `em_execucao` (PEND-029) e conta em `detalhes.abandonadas_fechadas`.
 * A etapa `entregas_presas` (spec 0006) fecha como `erro` a entrega de webhook
 * presa em `processando`, sem reprocessar.
 * A etapa `retencao` (spec 0008) entrega as pendências externas da LGPD e,
 * uma vez por dia depois das 03:15 locais, roda a retenção
 * (lib/casos-de-uso/jobs/retencao.ts). Sem o repositório nas dependências,
 * fica `desligada` e não conta para o resultado.
 * A etapa `contas` (spec 0011) entrega ao Auth os pedidos de conta e os
 * pedidos `banir` e `desbanir` (lib/casos-de-uso/jobs/contas.ts); sem o
 * repositório, fica `desligada`.
 * A etapa `webhooks_saida` (spec 0014) entrega os webhooks de saída
 * (lib/casos-de-uso/jobs/webhooks-saida.ts) e a etapa `segredos` recifra o
 * que tem número de chave antigo (lib/casos-de-uso/jobs/segredos.ts); sem
 * as dependências, ficam `desligada`.
 * A etapa `dados_cifrados` (spec 0016) recifra as respostas sensíveis com
 * a chave de dados antiga (lib/casos-de-uso/jobs/dados-cifrados.ts); sem as
 * dependências, fica `desligada`.
 * A etapa `resumos_email` (spec 0017, RF-Z03) junta num resumo por endereço
 * e hora os e-mails retidos pelo limite de 20 por hora; sem o repositório,
 * fica `desligada`. Roda antes de `envios`, para o resumo sair no mesmo tique.
 * A etapa `fatores` (spec 0021, RF-D25) regrava o relógio do conjunto de
 * fatores, consolida as trocas de senha e enfileira os e-mails de texto fixo
 * (lib/casos-de-uso/jobs/fatores.ts), também antes de `envios`; sem o
 * repositório, fica `desligada`.
 * A etapa `fechamento` (spec 0024, RF-IN08) fecha os incidentes resolvidos
 * cujo prazo de confirmação venceu; sem o repositório, fica `desligada`.
 * Roda antes de `despacho`, para o aviso sair no mesmo tique.
 * As etapas de outras specs (entrada de e-mail e antivírus) ficam
 * registradas como `pendente_de_spec`.
 */
import type { RepositorioFilas, RepositorioIncidentes, RepositorioResumos, ResultadoDeExecucao } from '@/lib/dados/filas';
import type { CamposDoEvento } from '@/lib/observabilidade/log';
import { processarContas, type DependenciasContas } from './contas';
import { processarFatores, type DependenciasFatores } from './fatores';
import { despacharEventos, type DependenciasDespacho } from './despachar';
import { enviarPendentes, type DependenciasEnvio } from './enviar';
import { executarRetencaoDoDia, type DependenciasRetencao } from './retencao';
import { recifrarDadosCifrados, type DependenciasDadosCifrados } from './dados-cifrados';
import { recifrarSegredos, type DependenciasSegredos } from './segredos';
import { entregarWebhooks, type DependenciasWebhooksSaida } from './webhooks-saida';

/** O pedaço do log que os jobs usam (lib/observabilidade satisfaz). */
export type LogDeJob = {
  info(evento: string, campos?: CamposDoEvento): void;
  erro(evento: string, campos?: CamposDoEvento): void;
};

export type DependenciasTique = DependenciasDespacho & DependenciasEnvio & {
  filas: RepositorioFilas;
  /** `FEEDSM_PLANO_VERCEL`: define a cadência registrada (SD-108). */
  plano: 'pro' | 'hobby';
  log: LogDeJob;
  /** Spec 0008: repositório da retenção e porta externa; ausente nos testes antigos. */
  retencao?: Pick<DependenciasRetencao, 'retencao' | 'porta'>;
  /** Spec 0011: fila de contas e porta do Auth; ausente nos testes antigos. */
  contas?: DependenciasContas;
  /** Spec 0021: relógio dos fatores e avisos de senha; ausente nos testes antigos. */
  fatores?: DependenciasFatores;
  /** Spec 0024: fechamento automático dos incidentes; ausente nos testes antigos. */
  incidentes?: RepositorioIncidentes;
  /** Spec 0014: entrega dos webhooks de saída; ausente nos testes antigos. */
  webhooksSaida?: DependenciasWebhooksSaida;
  /** Spec 0014: recifragem dos segredos; ausente nos testes antigos. */
  segredos?: DependenciasSegredos;
  /** Spec 0016: recifragem da chave de dados (PEND-103); ausente nos testes antigos. */
  dadosCifrados?: DependenciasDadosCifrados;
  /** Spec 0017: resumo dos e-mails retidos (RF-Z03); ausente nos testes antigos. */
  resumosEmail?: Pick<RepositorioResumos, 'gerarResumosEmail'>;
};

export type ResultadoDoTique =
  | { status: 'repetido' }
  | { status: ResultadoDeExecucao; execucaoId: number; etapas: Record<string, Record<string, unknown>> };

/** Cadência do agendador por plano: 1 min no Pro, 15 min no Hobby (P-032, D-012). */
export const CADENCIA_SEGUNDOS = { pro: 60, hobby: 900 } as const;
/** Etapas de outras specs, registradas para o painel saber que ainda não rodam. */
export const ETAPAS_PENDENTES = ['entradas', 'antivirus'] as const;
const LOTES_DE_DESPACHO = 5;
/** Incidentes fechados por tique, o mesmo padrão de `fechar_incidentes_confirmados`. */
export const LOTE_DE_FECHAMENTO = 200;
/**
 * Idade a partir da qual uma execução do tique ainda `em_execucao` é dada como
 * abandonada: 3 vezes o `maxDuration` de 120 s da rota (SD-107; PEND-029).
 */
export const IDADE_EXECUCAO_PRESA_SEG = 3 * 120;
/**
 * Spec 0006: entrega de webhook em `processando` há mais de 15 minutos
 * (três vezes o teto de 300 s da função na Vercel) vira `erro`. A prova da
 * origem não pode ser refeita, então a entrega não é reprocessada: a origem reenvia.
 */
export const IDADE_ENTREGA_PRESA_SEG = 15 * 60;
/** Prazo do envio no `after()`, menor que a reserva de 120 s de `reservar_envios`. */
const PRAZO_POS_COMMIT_MS = 60_000;

function codigoDe(erro: unknown): string {
  if (erro && typeof erro === 'object' && 'code' in erro && typeof erro.code === 'string') return erro.code.slice(0, 40);
  return erro instanceof Error ? erro.name.slice(0, 40) : 'desconhecido';
}

/**
 * Roda um tique.
 *
 * @param opcoes.chaveExecucao - `ce-id` da ocorrência, quando o agendador mandar.
 * @param opcoes.prazoMs - Tempo total disponível; o envio devolve o que não couber.
 */
export async function executarTique(
  dep: DependenciasTique, opcoes: { chaveExecucao?: string; prazoMs?: number } = {},
): Promise<ResultadoDoTique> {
  const agora = dep.agora ?? (() => new Date());
  const inicio = agora().getTime();
  // PEND-029: execução presa (função derrubada no maxDuration, conclusão que
  // falhou) é fechada antes de a nova começar. Falha aqui não impede o tique.
  let abandonadas = 0;
  try {
    abandonadas = await dep.filas.fecharExecucoesPresas('tique', IDADE_EXECUCAO_PRESA_SEG);
  } catch (erro) {
    dep.log.erro('job.etapa', { job: 'tique.fecho', codigo_erro: codigoDe(erro) });
  }
  const reservada = await dep.filas.iniciarExecucao('tique', 'schedule', opcoes.chaveExecucao);
  if (reservada === null) {
    dep.log.info('job.tique', { job: 'tique', status: 409 });
    return { status: 'repetido' };
  }
  const execucaoId = reservada;

  const etapas: Record<string, Record<string, unknown>> = {};
  let erros = 0;
  let itens = 0;
  // `itens` de cada etapa: relógios tocados, eventos despachados, linhas reservadas.
  async function etapa(nome: string, fn: () => Promise<{ itens: number; contagem: Record<string, unknown> }>) {
    try {
      const r = await fn();
      etapas[nome] = { resultado: 'ok', ...r.contagem };
      itens += r.itens;
    } catch (erro) {
      erros++;
      etapas[nome] = { resultado: 'erro', codigo: codigoDe(erro) };
      dep.log.erro('job.etapa', { job: `tique.${nome}`, execucao_id: execucaoId, codigo_erro: codigoDe(erro) });
    }
  }

  await etapa('sla', async () => {
    const c = await dep.filas.avaliarSlas(500);
    const n = (k: string) => (typeof c[k] === 'number' ? c[k] : 0);
    // PEND-605: o relógio com erro não derruba a etapa; vai ao log (só o código, a lista fica na execução).
    if (Array.isArray(c.relogios_com_falha) && c.relogios_com_falha.length > 0) {
      dep.log.erro('job.sla_relogio_falhou', { job: 'tique.sla', execucao_id: execucaoId, codigo_erro: 'relogio_com_falha' });
    }
    return { itens: n('recalculados') + n('alertas') + n('violacoes'), contagem: c };
  });
  const incidentes = dep.incidentes;
  if (incidentes) {
    await etapa('fechamento', async () => {
      const c = await incidentes.fecharConfirmados(LOTE_DE_FECHAMENTO);
      return { itens: c.fechados, contagem: c };
    });
  } else {
    etapas.fechamento = { resultado: 'desligada' };
  }
  await etapa('despacho', async () => {
    const total: Record<string, number> = {};
    for (let i = 0; i < LOTES_DE_DESPACHO; i++) {
      const c = await despacharEventos(dep, { lote: 100 });
      for (const [k, v] of Object.entries(c)) total[k] = (total[k] ?? 0) + v;
      if (c.eventos < 100) break;
    }
    return { itens: total.eventos ?? 0, contagem: total };
  });
  const resumosEmail = dep.resumosEmail;
  if (resumosEmail) {
    await etapa('resumos_email', async () => {
      const c = await resumosEmail.gerarResumosEmail(agora());
      return { itens: c.resumos, contagem: c };
    });
  } else {
    etapas.resumos_email = { resultado: 'desligada' };
  }
  // Antes dos envios: os e-mails de texto fixo saem na mesma passada.
  const fatores = dep.fatores;
  if (fatores) {
    await etapa('fatores', () => processarFatores(fatores, { log: dep.log, execucaoId }));
  } else {
    etapas.fatores = { resultado: 'desligada' };
  }
  // Reserva o suficiente para o prazo restante; o resto é devolvido sem gastar tentativa.
  const prazo = opcoes.prazoMs === undefined ? undefined : new Date(inicio + opcoes.prazoMs);
  await etapa('envios', async () => {
    const c = await enviarPendentes(dep, { lote: 50, prazo });
    return { itens: c.reservados, contagem: c };
  });
  await etapa('entregas_presas', async () => {
    const fechadas = await dep.filas.fecharEntregasPresas(IDADE_ENTREGA_PRESA_SEG);
    return { itens: fechadas, contagem: { fechadas } };
  });
  const retencao = dep.retencao;
  if (retencao) {
    await etapa('retencao', () => executarRetencaoDoDia({ ...retencao, filas: dep.filas, agora }, prazo));
  } else {
    etapas.retencao = { resultado: 'desligada' };
  }
  const contas = dep.contas;
  if (contas) {
    await etapa('contas', () => processarContas(contas));
  } else {
    etapas.contas = { resultado: 'desligada' };
  }
  // Por último entre as que falam com a rede: cada entrega pode levar até 10 s.
  const webhooksSaida = dep.webhooksSaida;
  if (webhooksSaida) {
    await etapa('webhooks_saida', async () => {
      const c = await entregarWebhooks({ agora, aleatorio: dep.aleatorio, ...webhooksSaida }, { lote: 25, prazo });
      return { itens: c.reservadas, contagem: c };
    });
  } else {
    etapas.webhooks_saida = { resultado: 'desligada' };
  }
  const segredos = dep.segredos;
  if (segredos) {
    await etapa('segredos', async () => {
      const c = await recifrarSegredos(segredos);
      return { itens: c.recifrados, contagem: c };
    });
  } else {
    etapas.segredos = { resultado: 'desligada' };
  }
  const dadosCifrados = dep.dadosCifrados;
  if (dadosCifrados) {
    await etapa('dados_cifrados', async () => {
      const c = await recifrarDadosCifrados(dadosCifrados);
      return { itens: c.recifrados, contagem: c };
    });
  } else {
    etapas.dados_cifrados = { resultado: 'desligada' };
  }
  for (const nome of ETAPAS_PENDENTES) etapas[nome] = { resultado: 'pendente_de_spec' };

  const executadas = Object.values(etapas).filter((e) => e.resultado !== 'pendente_de_spec' && e.resultado !== 'desligada').length;
  const status: ResultadoDeExecucao = erros === 0 ? 'ok' : erros === executadas ? 'erro' : 'parcial';
  const detalhes = { cadencia_segundos: CADENCIA_SEGUNDOS[dep.plano], abandonadas_fechadas: abandonadas, etapas };
  await dep.filas.concluirExecucao(execucaoId, status, itens, detalhes, erros ? `${erros} etapa(s) com erro` : undefined);
  dep.log.info('job.tique', { job: 'tique', execucao_id: execucaoId, duracao_ms: agora().getTime() - inicio, status: erros ? 500 : 200 });
  return { status, execucaoId, etapas };
}

/**
 * Despacho e envio de um registro logo após o commit da ação (RF-S12,
 * SD-102), chamado dentro de `after()`. Passa pelas mesmas reservas do tique:
 * nunca envia o que não foi reservado, e o que falhar fica para o tique.
 * O envio para em 60 s, antes de vencer a reserva de 120 s: linha não
 * alcançada volta a `pendente` e não corre o risco de sair duas vezes.
 * Nunca lança: erro vai para o log.
 */
export async function despacharAposCommit(dep: DependenciasTique, tarefaId: number): Promise<void> {
  try {
    const d = await despacharEventos(dep, { lote: 20, tarefaId });
    const agora = dep.agora ?? (() => new Date());
    const e = await enviarPendentes(dep, { lote: 20, tarefaId, prazo: new Date(agora().getTime() + PRAZO_POS_COMMIT_MS) });
    dep.log.info('job.pos_commit', { job: 'pos_commit', tarefa_id: tarefaId, status: d.eventos + e.enviados > 0 ? 200 : 204 });
  } catch (erro) {
    dep.log.erro('job.pos_commit', { job: 'pos_commit', tarefa_id: tarefaId, codigo_erro: codigoDe(erro) });
  }
}
