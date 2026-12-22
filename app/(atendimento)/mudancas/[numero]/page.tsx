/**
 * TELA-108 Detalhe da mudança (spec 0026, RF-MU14 a RF-MU29). A guarda vem
 * antes de `params` e `searchParams` (RF-MU02); o número canônico e o 404
 * são os do atendimento. Quem tem o interno lê a visão completa; o aprovador
 * sem o interno lê só o que precisa para decidir; os demais, o resumo. As
 * abas são links (`?aba=`, lista fechada).
 */
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { AbaDoSla } from '@/components/atendimento/aba-do-sla';
import { EditorDeNota } from '@/components/atendimento/editor-de-nota';
import { LinhaDoTempo } from '@/components/atendimento/linha-do-tempo';
import { AcoesDaMudanca, ProvedorDaMudanca, type DadosDaMudanca } from '@/components/atendimento/mudancas/acoes';
import { Aprovacoes, type AprovacaoDaTela } from '@/components/atendimento/mudancas/aprovacoes';
import { ConflitosECongelamento, criticidadeDoPrincipal, DetalhesDaMudanca, type ComCabecalho } from '@/components/atendimento/mudancas/detalhes';
import { EditarDetalhes, type CamposEditaveis } from '@/components/atendimento/mudancas/editar';
import { Historico } from '@/components/atendimento/mudancas/historico';
import { Tarefas, type TarefaDaTela } from '@/components/atendimento/mudancas/tarefas';
import { Vincular } from '@/components/atendimento/mudancas/vinculos';
import { lerLinhaDoTempo, type RegistroDaTela } from '@/lib/casos-de-uso/atendimento/registro';
import type { ContextoDoAtendimento } from '@/lib/casos-de-uso/atendimento/fila';
import { lerHistoricoDeMudanca } from '@/lib/casos-de-uso/mudancas/atendimento';
import type { FiltroDaAtividade } from '@/lib/dados/atendimento';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import {
  acoesDaMudanca, campoDeBrasilia, justificativasDoAvanco, ROTULOS_DA_VARIANTE, ROTULOS_DO_RISCO, textoDaJanela, type JustificativasPedidas,
} from '@/lib/dominio/mudancas/tela';
import { dataEHora } from '@/lib/dominio/portal/apresentacao';
import { acharTransicao, aceitaTarefaFilha } from '@/lib/dominio/registros/maquina';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Esqueleto } from '@/components/ui/esqueleto';
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';
import { Faixa } from '@/components/ui/faixa';
import { Migalhas } from '@/components/ui/migalhas';
import { Selo } from '@/components/ui/selo';
import { numeroDaRota } from '../../_numero';
import { registroDoAtendimento, sessaoDoAtendimento } from '../../_sessao';

type Parametros = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ numero: string }>; searchParams: Promise<Parametros> };

const ABAS = ['detalhes', 'tarefas', 'atividade', 'vinculos', 'aprovacoes', 'sla', 'historico'] as const;
type Aba = (typeof ABAS)[number];
const ROTULOS_DAS_ABAS: Record<Aba, string> = {
  detalhes: 'Detalhes', tarefas: 'Tarefas', atividade: 'Atividade', vinculos: 'Vínculos', aprovacoes: 'Aprovações', sla: 'SLA', historico: 'Histórico',
};
const FILTROS: Record<FiltroDaAtividade, string> = { tudo: 'Tudo', notas: 'Só notas', mudancas: 'Só mudanças' };

function umDe<T extends string>(valor: string | string[] | undefined, lista: readonly T[], padrao: T): T {
  return typeof valor === 'string' && (lista as readonly string[]).includes(valor) ? (valor as T) : padrao;
}

async function mudancaDaRota(texto: string) {
  const r = await registroDoAtendimento(numeroDaRota(texto, 'mudanca'));
  if (r === null || (r.podeLerInterno ? r.registro.tipo : r.tipo) !== 'mudanca') return null;
  return r;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await sessaoDoAtendimento();
  const r = await mudancaDaRota((await params).numero);
  if (r === null) return { title: 'Página não encontrada' };
  return { title: r.podeLerInterno ? `${r.registro.numero} ${r.registro.titulo}` : `Mudança ${r.numero}` };
}

function migalhas(numero: string) {
  return <Migalhas itens={[{ rotulo: 'Mudanças', href: rota('mudancas.calendario') }, { rotulo: numero, mono: true }]} />;
}

function Cabecalho({ m }: { m: ComCabecalho }) {
  return (
    <div className="flex flex-col gap-2 min-w-0">
      <p className="t-mono-m text-texto-secundario">{m.numero}</p>
      <h1 className="t-titulo-2" tabIndex={-1}>{m.titulo}</h1>
      <div className="flex flex-wrap items-center gap-2">
        <Selo tom="neutro" icone="circle-dot">{ROTULOS_DA_VARIANTE[m.mudanca.tipo_mudanca]}</Selo>
        <EtiquetaEstado codigo={m.estado} />
        {m.mudanca.risco ? <Selo tom={m.mudanca.risco === 'alto' ? 'critico' : 'neutro'} icone="triangle-alert">{ROTULOS_DO_RISCO[m.mudanca.risco]}</Selo> : null}
      </div>
    </div>
  );
}

function aprovacoesDaTela(m: ComCabecalho, usuarioId: string): AprovacaoDaTela[] {
  return m.aprovacoes.map((a) => ({
    id: a.id, numero: a.numero, conjunto: a.conjunto, nivel: a.nivel, estado: a.estado, aprovadorNome: a.aprovador_nome, comentario: a.comentario,
    decididoEm: a.decidido_em ? a.decidido_em.toISOString() : null, exigeJustificativa: a.exige_justificativa, podeDecidir: a.pode_decidir,
    minha: a.aprovador_id === usuarioId,
  }));
}

/** Os botões e diálogos que não dependem da visão completa; o aprovador não tem ações. */
function dadosSemAcoes(m: ComCabecalho, aqui: string): DadosDaMudanca {
  return {
    id: m.id, numero: m.numero, versao: m.versao, estado: m.estado, variante: m.mudanca.tipo_mudanca, terminal: true, acoes: [], justificativas: {},
    motivosDeCancelamento: [], motivosDeCancelamentoDaTarefa: [], janelaInicio: '', janelaFim: '', servicos: [], abrirReagendar: false, aqui,
  };
}

async function AbaDaAtividade({ contexto, id, numero, filtro, base }: { contexto: ContextoDoAtendimento; id: number; numero: string; filtro: FiltroDaAtividade; base: string }) {
  let pagina: Awaited<ReturnType<typeof lerLinhaDoTempo>> | null = null;
  try {
    pagina = await lerLinhaDoTempo(contexto, id, filtro, null, true);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('mudancas.atividade_falhou', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  }
  if (pagina === null || !pagina.ok) {
    return <EstadoVazio erro icone="circle-alert" titulo="A linha do tempo não carregou" texto={A.falhaDaLeitura} acao={<BotaoLink href={`${base}?aba=atividade&filtro=${filtro}`}>Tentar de novo</BotaoLink>} />;
  }
  return (
    <LinhaDoTempo key={filtro} tarefaId={id} numero={numero} filtro={filtro} itensIniciais={pagina.valor.itens} cursorInicial={pagina.valor.cursor}
      vazio="As notas e as mudanças de estado aparecem aqui, da mais nova para a mais antiga." />
  );
}

async function AbaDoHistorico({ contexto, id, cursor, base }: { contexto: ContextoDoAtendimento; id: number; cursor: number | null; base: string }) {
  let pagina: Awaited<ReturnType<typeof lerHistoricoDeMudanca>> | null = null;
  try {
    pagina = await lerHistoricoDeMudanca(contexto, id, cursor);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('mudancas.historico_falhou', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  }
  if (pagina === null || !pagina.ok) {
    return <EstadoVazio erro icone="circle-alert" titulo="O histórico não carregou" texto={A.falhaDaLeitura} acao={<BotaoLink href={`${base}?aba=historico`}>Tentar de novo</BotaoLink>} />;
  }
  return <Historico pagina={pagina.valor} base={base} />;
}

/** Visão do aprovador (RF-MU25): cabeçalho, detalhes, risco, janela e aprovações; nada mais. */
function VisaoDoAprovador({ m, usuarioId }: { m: Extract<ComCabecalho, { visao: 'aprovador' }>; usuarioId: string }) {
  return (
    <ProvedorDaMudanca dados={dadosSemAcoes(m, rota('mudanca', { numero: m.numero }))} mensagemInicial={null}>
      {migalhas(m.numero)}
      <Faixa tom="informacao" viva={false}>Você está vendo esta mudança como aprovador.</Faixa>
      <Cabecalho m={m} />
      <section aria-labelledby="titulo-detalhes" className="flex flex-col gap-4">
        <h2 id="titulo-detalhes" className="t-titulo-4">Detalhes</h2>
        <DetalhesDaMudanca m={m} motivoSemEdicao={null} />
      </section>
      <section aria-labelledby="titulo-aprovacoes" className="flex flex-col gap-4">
        <h2 id="titulo-aprovacoes" className="t-titulo-4">Aprovações</h2>
        <Aprovacoes itens={aprovacoesDaTela(m, usuarioId)} />
      </section>
    </ProvedorDaMudanca>
  );
}

const SEM_EDICAO: Record<string, string> = {
  avaliacao: 'Os planos só mudam no rascunho.', aguardando_aprovacao: 'Os planos só mudam no rascunho; o questionário, no rascunho e na avaliação.',
  agendada: 'Os planos só mudam no rascunho. A janela muda por "Reagendar".',
};

export default async function Mudanca({ params, searchParams }: Props) {
  const { sessao, contexto } = await sessaoDoAtendimento();
  const texto = (await params).numero;
  const lido = await mudancaDaRota(texto);
  if (lido === null) notFound();
  const parametros = await searchParams;
  const numero = lido.podeLerInterno ? lido.registro.numero : lido.numero;
  const id = lido.podeLerInterno ? lido.registro.id : lido.id;
  const leitura = await sessao.dados.mudancas.lerDoAtendimento(id);
  if (leitura === null) notFound();

  if (leitura.visao === 'resumo' || (leitura.visao === 'completa' && !lido.podeLerInterno)) {
    const titulo = lido.podeLerInterno ? lido.registro.titulo : lido.titulo;
    const estado = lido.podeLerInterno ? lido.registro.estado : lido.estado;
    return (
      <>
        {migalhas(numero)}
        <div className="flex flex-col gap-2">
          <p className="t-mono-m text-texto-secundario">{numero}</p>
          <h1 className="t-titulo-2" tabIndex={-1}>{titulo}</h1>
          <EtiquetaEstado codigo={estado} />
        </div>
        <EstadoVazio icone="lock" titulo="Você pode ver esta mudança, mas não o atendimento interno." texto="O atendimento interno é do grupo responsável." acao={<BotaoLink href={rota('inicio')}>Ir para o portal</BotaoLink>} />
      </>
    );
  }
  if (leitura.visao === 'aprovador') return <VisaoDoAprovador m={leitura} usuarioId={sessao.usuarioId} />;
  if (!lido.podeLerInterno) notFound();

  const m = leitura;
  const t: RegistroDaTela['registro'] = lido.registro;
  const base = rota('mudanca', { numero });
  const aba = umDe(parametros.aba, ABAS, 'detalhes');
  const filtro = umDe(parametros.filtro, ['tudo', 'notas', 'mudancas'] as const, 'tudo');
  const cursor = typeof parametros.cursor === 'string' && /^\d{1,15}$/.test(parametros.cursor) ? Number(parametros.cursor) : null;
  const gestor = sessao.autorizacao.papeis.includes('gestor_de_mudancas');
  const [ctx, referencias] = await Promise.all([
    sessao.dados.mudancas.lerContexto(id),
    sessao.dados.mudancas.lerReferencias(sessao.usuarioId, gestor),
  ]);
  if (ctx === null) notFound();

  const agora = contexto.agora();
  const quem = { atende: t.pode_atender, gestor, responsavel: m.responsavel_id === sessao.usuarioId, solicitante: m.solicitante_id === sessao.usuarioId };
  const acoes = acoesDaMudanca({ estado: m.estado, variante: m.mudanca.tipo_mudanca, quem, contexto: ctx, agora });
  const justificativas: Record<string, JustificativasPedidas> = {};
  for (const para of ['avaliacao', 'aguardando_aprovacao', 'agendada', 'em_implementacao', 'em_revisao', 'fechada']) {
    justificativas[para] = justificativasDoAvanco(ctx, m.estado, para, m.conflitos.length, m.conflitos_ocultos);
  }
  const doTipo = (tipo: string) => referencias.motivos.filter((x) => x.tipo === tipo);
  const dados: DadosDaMudanca = {
    id: m.id, numero: m.numero, versao: m.versao, estado: m.estado, variante: m.mudanca.tipo_mudanca, terminal: t.terminal, acoes, justificativas,
    motivosDeCancelamento: doTipo('mudanca'), motivosDeCancelamentoDaTarefa: doTipo('tarefa_mudanca'),
    janelaInicio: campoDeBrasilia(m.mudanca.janela_inicio), janelaFim: campoDeBrasilia(m.mudanca.janela_fim),
    servicos: m.servicos.map((s) => s.id), abrirReagendar: parametros.acao === 'reagendar', aqui: base,
  };

  const podeEditar = !t.terminal && (quem.atende || quem.gestor);
  const modoDeEdicao = !podeEditar ? null : m.estado === 'rascunho' ? 'tudo' : m.estado === 'avaliacao' && m.mudanca.tipo_mudanca !== 'padrao' ? 'questionario' : null;
  const respostas = m.mudanca.respostas_risco ?? {};
  const campos: CamposEditaveis = {
    justificativa: m.mudanca.justificativa ?? '', planoImplementacao: m.mudanca.plano_implementacao ?? '', planoTeste: m.mudanca.plano_teste ?? '',
    planoReversao: m.mudanca.plano_reversao ?? '', tempoReversaoMinutos: m.mudanca.tempo_reversao_minutos?.toString() ?? '',
    justificativaSemTeste: m.mudanca.justificativa_sem_teste ?? '', justificativaEmergencia: m.mudanca.justificativa_emergencia ?? '',
    janelaInicio: dados.janelaInicio, janelaFim: dados.janelaFim,
  };

  const nomeDoGrupo = (g: number | null) => (g === null ? 'Sem grupo' : (referencias.grupos.find((x) => x.id === g)?.nome ?? 'Grupo'));
  const nomes = new Map<string, string>();
  if (aba === 'tarefas') {
    const grupos = [...new Set(m.tarefas.flatMap((c) => (c.responsavel_id && c.grupo_id ? [c.grupo_id] : [])))];
    const membros = await Promise.all(grupos.map((g) => sessao.dados.atendimento.lerMembrosDoGrupo(g)));
    for (const p of membros.flat()) nomes.set(p.id, p.nome);
  }
  const tarefas: TarefaDaTela[] = m.tarefas.map((c) => ({
    id: c.id, numero: c.numero, titulo: c.titulo, estado: c.estado, versao: c.versao, fase: c.fase, grupo: nomeDoGrupo(c.grupo_id),
    responsavel: c.responsavel_id ? (nomes.get(c.responsavel_id) ?? 'com responsável') : null,
    acoes: !c.pode_atender ? [] : ([
      { para: 'em_atendimento', rotulo: 'Começar' }, { para: 'concluida', rotulo: 'Concluir' },
      { para: 'nao_concluida', rotulo: 'Não concluída' }, { para: 'cancelada', rotulo: 'Cancelar' },
    ] as const).filter((a) => (a.para !== 'em_atendimento' || c.estado === 'aberta') && acharTransicao('tarefa_mudanca', null, c.estado, a.para) !== undefined),
  }));
  const contagens: Partial<Record<Aba, number>> = { tarefas: m.tarefas.length, vinculos: t.vinculos.length, aprovacoes: m.aprovacoes.length, sla: t.relogios.length };
  const registrada = parametros.registrada === 'rascunho' ? `Mudança ${m.numero} registrada como rascunho.`
    : parametros.registrada === 'enviada' ? `Mudança ${m.numero} registrada e enviada para aprovação.` : null;
  const responsavel = m.responsavel_id === null ? 'Sem responsável' : (t.responsavel_nome ?? 'Com responsável');

  return (
    <ProvedorDaMudanca dados={dados} mensagemInicial={registrada}>
      {migalhas(m.numero)}
      <div className="atd-cabecalho">
        <Cabecalho m={m} />
        <AcoesDaMudanca />
      </div>
      <div className="atd-detalhe">
        <div className="flex flex-col gap-4 min-w-0">
          <nav className="abas" aria-label="Seções da mudança">
            {ABAS.map((a) => (
              <Link key={a} className="aba" href={`${base}?aba=${a}`} aria-current={a === aba ? 'page' : undefined}>
                {ROTULOS_DAS_ABAS[a]}
                {contagens[a] ? <span className="contador">{contagens[a]}</span> : null}
              </Link>
            ))}
          </nav>
          <section aria-labelledby="titulo-aba" className="flex flex-col gap-4">
            <h2 id="titulo-aba" className={aba === 'atividade' || aba === 'detalhes' ? 'visualmente-oculto' : 't-titulo-4'}>{ROTULOS_DAS_ABAS[aba]}</h2>
            {aba === 'detalhes' ? (
              <>
                {modoDeEdicao ? <EditarDetalhes modo={modoDeEdicao} campos={campos} criticidade={criticidadeDoPrincipal(m)}
                  respostas={Object.fromEntries(Object.entries(respostas).map(([k, v]) => [k, String(v)]))} /> : null}
                <DetalhesDaMudanca m={m} motivoSemEdicao={podeEditar ? (SEM_EDICAO[m.estado] ?? null) : null} />
                <ConflitosECongelamento m={m} contexto={ctx} />
              </>
            ) : aba === 'tarefas' ? (
              <Tarefas itens={tarefas} novaTarefa={t.pode_atender && aceitaTarefaFilha('mudanca', m.estado)
                ? { grupos: referencias.grupos, grupoPadrao: m.grupo_id === null ? '' : String(m.grupo_id) } : null} />
            ) : aba === 'atividade' ? (
              <>
                {t.pode_atender ? <EditorDeNota solicitante={t.solicitante_nome} emCopia={t.em_copia.length} /> : null}
                <nav className="atd-fichas" aria-label="Filtro da linha do tempo">
                  {(Object.keys(FILTROS) as FiltroDaAtividade[]).map((f) => (
                    <Link key={f} className="atd-ficha" href={`${base}?aba=atividade&filtro=${f}`} aria-current={f === filtro ? 'page' : undefined}>{FILTROS[f]}</Link>
                  ))}
                </nav>
                <Suspense fallback={<Esqueleto cartoes={3} rotulo="Carregando a linha do tempo" cabecalho={<></>} />}>
                  <AbaDaAtividade contexto={contexto} id={m.id} numero={m.numero} filtro={filtro} base={base} />
                </Suspense>
              </>
            ) : aba === 'vinculos' ? (
              <>
                {t.vinculos.length === 0 ? <p className="t-corpo-m text-texto-secundario">Os incidentes e problemas ligados a esta mudança aparecem aqui.</p> : (
                  <ul className="flex flex-col gap-2">
                    {t.vinculos.map((v) => (
                      <li key={v.id} className="flex flex-wrap items-center gap-3">
                        <span className="t-rotulo-p text-texto-secundario">{v.tipo}</span>
                        <Link className="atd-link t-mono-m" href={rota('registro', { numero: v.numero })}>{v.numero}</Link>
                        <span>{v.titulo}</span>
                        <EtiquetaEstado codigo={v.estado} />
                      </li>
                    ))}
                  </ul>
                )}
                {t.pode_atender ? <Vincular /> : null}
              </>
            ) : aba === 'aprovacoes' ? (
              <Aprovacoes itens={aprovacoesDaTela(m, sessao.usuarioId)} />
            ) : aba === 'sla' ? (
              <AbaDoSla tela={lido} agora={agora} titulo="Mudanças não têm SLA de fábrica." vazio="Quando uma definição de SLA valer para a mudança, os prazos aparecem aqui." />
            ) : (
              <Suspense key={cursor ?? 0} fallback={<Esqueleto cartoes={3} rotulo="Carregando o histórico" cabecalho={<></>} />}>
                <AbaDoHistorico contexto={contexto} id={m.id} cursor={cursor} base={base} />
              </Suspense>
            )}
          </section>
        </div>
        <aside className="atd-resumo" aria-labelledby="titulo-resumo">
          <h2 id="titulo-resumo" className="t-titulo-4">Resumo</h2>
          <dl>
            <div><dt>Janela</dt><dd>{textoDaJanela(m.mudanca.janela_inicio, m.mudanca.janela_fim)}</dd></div>
            <div><dt>Conflito</dt><dd>{m.conflitos.length + m.conflitos_ocultos === 0 ? 'Sem conflito' : `${m.conflitos.length + m.conflitos_ocultos} em conflito`}</dd></div>
            <div><dt>Tipo</dt><dd>{ROTULOS_DA_VARIANTE[m.mudanca.tipo_mudanca]}</dd></div>
            <div><dt>Risco</dt><dd>{m.mudanca.risco ? ROTULOS_DO_RISCO[m.mudanca.risco] : 'Sem avaliação'}</dd></div>
            <div><dt>Grupo</dt><dd>{t.grupo_nome ?? 'Sem grupo'}</dd></div>
            <div><dt>Responsável</dt><dd>{responsavel}</dd></div>
            <div><dt>Serviço</dt><dd>{m.servicos.find((s) => s.principal)?.nome ?? 'Sem serviço'}</dd></div>
            <div><dt>Aprovação</dt><dd>{m.aprovacoes.length === 0 ? 'Não iniciada' : m.aprovacoes.some((a) => a.estado === 'pendente') ? 'Aguardando' : 'Decidida'}</dd></div>
            <div><dt>Tarefas</dt><dd>{m.tarefas.length}</dd></div>
            <div><dt>Aberta em</dt><dd>{dataEHora(m.criado_em.toISOString()) ?? ''}</dd></div>
          </dl>
        </aside>
      </div>
    </ProvedorDaMudanca>
  );
}
