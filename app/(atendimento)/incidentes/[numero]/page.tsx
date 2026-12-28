/**
 * TELA-106 Detalhe do incidente (spec 0023, RF-Q14 a RF-Q23). A guarda vem
 * antes de `params` e `searchParams` (RF-Q01); depois, o número canônico
 * (308 das minúsculas, RF-Q06) e a leitura que decide o 404 (registro que a
 * pessoa não vê, ou que não é incidente, SD-010). Quem vê sem o interno
 * recebe só a identificação e o link para o portal (G0023-06). As abas são
 * links (`?aba=`), e a linha do tempo carrega em `Suspense` (o resto da
 * página não espera por ela).
 */
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { AbaDoSla } from '@/components/atendimento/aba-do-sla';
import {
  AcoesDoCabecalho, BotaoAtribuir, BotaoCopia, BotaoDesfazerVinculo, FaixaDosFilhos, BotaoNovaTarefa, BotaoVincular, FaixaDeErroConhecido, ProvedorDoIncidente, type DadosDasAcoes,
} from '@/components/atendimento/acoes-do-incidente';
import { DetalhesDoIncidente } from '@/components/atendimento/detalhes-do-incidente';
import { EditorDeNota } from '@/components/atendimento/editor-de-nota';
import { AbaDoHistorico, cursorDoHistorico } from '@/components/atendimento/historico';
import { LinhaDoTempo } from '@/components/atendimento/linha-do-tempo';
import { hrefsDosTipos } from '@/components/atendimento/pagina-da-fila';
import { SemLeituraInterna } from '@/components/atendimento/sem-leitura-interna';
import { lerLinhaDoTempo, relogioPrincipal, type RegistroDaTela } from '@/lib/casos-de-uso/atendimento/registro';
import type { ContextoDoAtendimento } from '@/lib/casos-de-uso/atendimento/fila';
import { lerPortalDeEntrada } from '@/lib/casos-de-uso/portal/telas';
import type { AprovacaoDoRegistro, ErroConhecidoDoRegistro, FiltroDaAtividade, ReferenciasDoIncidente } from '@/lib/dados/atendimento';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { destinosDoMover } from '@/lib/dominio/atendimento/mover';
import { podeOferecerDesfazer, rotuloDoVinculo } from '@/lib/dominio/atendimento/vinculos';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { dataEHora } from '@/lib/dominio/portal/apresentacao';
import { aceitaTarefaFilha } from '@/lib/dominio/registros/maquina';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Faixa } from '@/components/ui/faixa';
import { Esqueleto } from '@/components/ui/esqueleto';
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';
import { Icone } from '@/components/ui/icone';
import { Migalhas } from '@/components/ui/migalhas';
import { Selo } from '@/components/ui/selo';
import { numeroDaRota } from '../../_numero';
import { registroDoAtendimento, sessaoDoAtendimento } from '../../_sessao';
import { rotuloDoCanal } from '@/lib/dominio/atendimento/registrar';

type Parametros = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ numero: string }>; searchParams: Promise<Parametros> };

const ABAS = ['detalhes', 'tarefas', 'atividade', 'vinculos', 'sla', 'aprovacoes', 'historico'] as const;
type Aba = (typeof ABAS)[number];
const ROTULOS_DAS_ABAS: Record<Aba, string> = {
  detalhes: 'Detalhes', tarefas: 'Tarefas', atividade: 'Atividade', vinculos: 'Vínculos', sla: 'SLA', aprovacoes: 'Aprovações', historico: 'Histórico',
};
const ROTULOS_DA_APROVACAO: Record<string, string> = {
  pendente: 'Pendente', aprovada: 'Aprovada', rejeitada: 'Rejeitada', cancelada: 'Cancelada',
};
const FILTROS: Record<FiltroDaAtividade, string> = { tudo: 'Tudo', notas: 'Só notas', mudancas: 'Só mudanças' };

function umDe<T extends string>(valor: string | string[] | undefined, lista: readonly T[], padrao: T): T {
  return typeof valor === 'string' && (lista as readonly string[]).includes(valor) ? (valor as T) : padrao;
}

async function incidenteDaRota(texto: string) {
  const r = await registroDoAtendimento(numeroDaRota(texto, 'incidente'));
  if (r === null || (r.podeLerInterno ? r.registro.tipo : r.tipo) !== 'incidente') return null;
  return r;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await sessaoDoAtendimento();
  const r = await incidenteDaRota((await params).numero);
  if (r === null) return { title: 'Página não encontrada' };
  return { title: r.podeLerInterno ? `${r.registro.numero}: ${r.registro.titulo}` : r.numero };
}

function data(iso: string | null): string {
  return iso ? (dataEHora(iso) ?? 'Não informado') : 'Não informado';
}

function enderecoDaAtividade(base: string, filtro: FiltroDaAtividade, tarefas: boolean): string {
  return `${base}?aba=atividade&filtro=${filtro}${tarefas ? '&tarefas=1' : ''}`;
}

async function AbaDaAtividade({ contexto, t, filtro, tarefas, base }: {
  contexto: ContextoDoAtendimento; t: RegistroDaTela['registro']; filtro: FiltroDaAtividade; tarefas: boolean; base: string;
}) {
  let pagina: Awaited<ReturnType<typeof lerLinhaDoTempo>> | null = null;
  try {
    pagina = await lerLinhaDoTempo(contexto, t.id, filtro, null, true, { notasDasTarefas: tarefas });
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('atendimento.atividade_falhou', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  }
  if (pagina === null || !pagina.ok) {
    return <EstadoVazio erro icone="circle-alert" titulo="A linha do tempo não carregou" texto={A.falhaDaLeitura} acao={<BotaoLink href={enderecoDaAtividade(base, filtro, tarefas)}>Tentar de novo</BotaoLink>} />;
  }
  return (
    <LinhaDoTempo
      key={`${filtro}-${tarefas}`} tarefaId={t.id} numero={t.numero} filtro={filtro} notasDasTarefas={tarefas} itensIniciais={pagina.valor.itens} cursorInicial={pagina.valor.cursor}
      vazio="As notas e as mudanças do incidente aparecem aqui, da mais nova para a mais antiga."
    />
  );
}

export default async function Incidente({ params, searchParams }: Props) {
  const { sessao, contexto } = await sessaoDoAtendimento();
  const texto = (await params).numero;
  const lido = await incidenteDaRota(texto);
  if (lido === null) notFound();
  const parametros = await searchParams;

  if (!lido.podeLerInterno) {
    // Sem portal (ou com a leitura dele falha), a tela sai sem o link.
    const portal = lido.ehSolicitante
      ? await lerPortalDeEntrada({ dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId }).catch(() => null)
      : null;
    return (
      <>
        <Migalhas itens={[{ rotulo: 'Filas', href: rota('filas.do-meu-grupo') }, { rotulo: lido.numero, mono: true }]} />
        <div className="flex flex-col gap-2">
          <p className="t-mono-m text-texto-secundario">{lido.numero}</p>
          <h1 className="t-titulo-2" tabIndex={-1}>{lido.titulo}</h1>
          <EtiquetaEstado codigo={lido.estado} />
        </div>
        <SemLeituraInterna ehSolicitante={lido.ehSolicitante} portal={portal} />
      </>
    );
  }

  const t = lido.registro;
  const base = rota('incidente', { numero: t.numero });
  const aba = umDe(parametros.aba, ABAS, 'atividade');
  const filtro = umDe(parametros.filtro, ['tudo', 'notas', 'mudancas'] as const, 'tudo');
  const agora = contexto.agora();
  const notasDasTarefas = parametros.tarefas === '1';

  // Leva C1 da spec 0024: a falha das duas leituras só esconde a aba e a faixa.
  const falhou = (evento: string) => (erro: unknown) => {
    log.erro(evento, { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return undefined;
  };
  const [acao, referencias, reaberturas, b2, aprovacoes, errosConhecidos, filhos] = await Promise.all([
    sessao.dados.registros.lerContexto(t.id),
    sessao.dados.atendimento.lerReferenciasDoIncidente(),
    sessao.dados.atendimento.lerReaberturas(t.id),
    // Spec 0024, B2: a falha desta leitura só esconde as ações novas.
    sessao.dados.atendimento.lerEstadoDaB2(t.id, t.prioridade_ajustada).catch((erro: unknown) => {
      log.erro('atendimento.estado_b2_falhou', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
      return null;
    }),
    sessao.dados.atendimento.lerAprovacoesDoRegistro(t.id).catch(falhou('atendimento.aprovacoes_falharam')),
    t.terminal ? Promise.resolve([] as ErroConhecidoDoRegistro[])
      : sessao.dados.atendimento.lerErrosConhecidosDoRegistro(t.id).catch(falhou('atendimento.erros_conhecidos_falharam')),
    // Spec 0024, C2b: os filhos que a pessoa não lê também contam, então a
    // leitura não depende dos vínculos da página.
    t.pode_atender && !t.terminal
      ? sessao.dados.atendimento.lerFilhosAbertos(t.id).catch(falhou('atendimento.filhos_falharam'))
      : Promise.resolve(null),
  ]);
  const abasVisiveis = ABAS.filter((a) => a !== 'aprovacoes' || aba === 'aprovacoes' || (aprovacoes?.length ?? 0) > 0);
  const faixas = errosConhecidos ?? [];
  const temProblema = t.vinculos.some((v) => v.tipo === 'causado_por' && v.sentido === 'saida' && v.numero.startsWith('PRB'));
  const destinos = acao ? destinosDoMover(acao, agora) : [];
  const h = hrefsDosTipos();
  const filhasAbertas = t.filhas.filter((f) => !f.terminal).map((f) => ({ numero: f.numero, href: `${h[f.tipo] ?? h.registro}/${f.numero}` }));
  const resolver = destinos.find((d) => d.para === 'resolvido' && d.habilitado);
  const dados: DadosDasAcoes = {
    id: t.id, numero: t.numero, versao: t.versao, estado: t.estado, terminal: t.terminal, grupoId: t.grupo_id, categoriaId: t.categoria_id,
    filhasAbertas, destinos,
    principal: t.pode_assumir && t.responsavel_id === null && !t.terminal ? 'assumir' : resolver ? 'resolver' : null,
    // Quem não é do grupo é recusado na TELA-115, pelo banco.
    assumirDeOutro: t.pode_atender && !t.terminal && t.grupo_id !== null && t.responsavel_id !== null && t.responsavel_id !== sessao.usuarioId
      ? rota('incidente.assumir', { numero: t.numero }) : null,
    podeCancelar: destinos.some((d) => d.para === 'cancelado' && d.habilitado),
    aceitaTarefa: t.pode_atender && aceitaTarefaFilha('incidente', t.estado),
    // RF-PB09: aberto ou resolvido, atendido e sem problema ligado.
    podeCriarProblema: t.pode_atender && !['fechado', 'cancelado'].includes(t.estado) && !temProblema,
    referencias: referencias satisfies ReferenciasDoIncidente,
    fila: rota('filas.do-meu-grupo'),
    aqui: base,
    // Spec 0024, leva C2: a cópia só no incidente aberto e não restrito que a pessoa atende.
    ...(t.pode_atender && !t.terminal && b2 && !b2.sensivel && { copia: t.em_copia }),
    ...(filhos && { filhos }),
    ...(b2 && t.pode_atender && {
      b2: {
        coordena: acao?.coordena ?? false, grupoNome: t.grupo_nome, prioridade: t.prioridade, ajustada: t.prioridade_ajustada,
        ajustadaPor: b2.ajustadaPor, grave: t.incidente_grave, semAnaliseDeCausa: b2.semAnaliseDeCausa, temProblema, sensivel: b2.sensivel,
      },
    }),
  };
  const relogio = relogioPrincipal(lido, agora, t.motivo_espera ? (referencias.motivosDeEspera.find((m) => m.codigo === t.motivo_espera)?.rotulo ?? null) : null);
  const contagens: Partial<Record<Aba, number>> = {
    tarefas: t.filhas.length, vinculos: t.vinculos.length, sla: t.relogios.length, aprovacoes: aprovacoes?.length ?? 0,
  };

  return (
    <ProvedorDoIncidente dados={dados} destinoInicial={parametros.responder === '1' && !t.terminal ? 'publica' : 'privada'}>
      <Migalhas itens={[{ rotulo: 'Filas', href: rota('filas.do-meu-grupo') }, { rotulo: t.numero, mono: true }]} />
      <div className="atd-cabecalho">
        <div className="flex flex-col gap-2 min-w-0">
          <p className="t-mono-m text-texto-secundario">{t.numero}</p>
          <h1 className="t-titulo-2" tabIndex={-1}>{t.titulo}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <EtiquetaEstado codigo={t.estado} />
            {t.prioridade ? (
              <Selo tom="neutro" icone="circle-dot">
                {t.prioridade_ajustada ? (b2?.ajustadaPor ? `${t.prioridade}, ajustada por ${b2.ajustadaPor}` : `${t.prioridade} (ajustada)`) : t.prioridade}
              </Selo>
            ) : null}
            {t.incidente_grave ? <Selo tom="critico" icone="triangle-alert">Incidente grave</Selo> : null}
            {b2?.escalonamento ? (
              <Selo tom="alerta" icone="triangle-alert">{b2.escalonamento.tipo === 'funcional' ? `Escalado (${b2.escalonamento.nivel ?? 'N2'})` : 'Escalado para coordenação'}</Selo>
            ) : null}
            {reaberturas >= 2 ? <Selo tom="alerta" icone="triangle-alert">Reincidente</Selo> : null}
            <span className={`etiqueta tom-${relogio.tom}`}><Icone nome={relogio.icone} tamanho={16} />{relogio.texto}</span>
          </div>
        </div>
        {t.pode_atender ? <AcoesDoCabecalho /> : null}
      </div>
      {parametros.causa === 'falhou' ? <Faixa tom="alerta" viva={false}>{A.causaFalhou}</Faixa> : null}
      {t.pode_atender ? <FaixaDosFilhos /> : null}
      {faixas.length > 0 ? (
        <FaixaDeErroConhecido
          artigos={faixas}
          hrefDoArtigo={Object.fromEntries(faixas.map((a) => [a.numero, rota('conhecimento.artigo', { numero: a.numero })]))}
          hrefDaResposta={`${base}?aba=atividade&responder=1`}
        />
      ) : null}
      <div className="atd-detalhe">
        <div className="flex flex-col gap-4 min-w-0">
          <nav className="abas" aria-label="Seções do incidente">
            {abasVisiveis.map((a) => (
              <Link key={a} className="aba" href={`${base}?aba=${a}`} aria-current={a === aba ? 'page' : undefined}>
                {ROTULOS_DAS_ABAS[a]}
                {contagens[a] ? <span className="contador">{contagens[a]}</span> : null}
              </Link>
            ))}
          </nav>
          {aba === 'atividade' ? (
            <section aria-labelledby="titulo-aba" className="flex flex-col gap-4">
              <h2 id="titulo-aba" className="visualmente-oculto">Atividade</h2>
              {t.pode_atender ? <EditorDeNota solicitante={t.solicitante_nome} emCopia={t.em_copia.length} /> : null}
              <nav className="atd-fichas" aria-label="Filtro da linha do tempo">
                {(Object.keys(FILTROS) as FiltroDaAtividade[]).map((f) => (
                  <Link key={f} className="atd-ficha" href={enderecoDaAtividade(base, f, notasDasTarefas)} aria-current={f === filtro ? 'page' : undefined}>{FILTROS[f]}</Link>
                ))}
                {t.filhas.length > 0 ? (
                  <Link className="atd-ficha" href={enderecoDaAtividade(base, filtro, !notasDasTarefas)} aria-current={notasDasTarefas ? 'true' : undefined}>
                    Mostrar notas das tarefas
                  </Link>
                ) : null}
              </nav>
              <Suspense fallback={<Esqueleto cartoes={3} rotulo="Carregando a linha do tempo" cabecalho={<></>} />}>
                <AbaDaAtividade contexto={contexto} t={t} filtro={filtro} tarefas={notasDasTarefas} base={base} />
              </Suspense>
            </section>
          ) : aba === 'detalhes' ? (
            <section aria-labelledby="titulo-aba">
              <h2 id="titulo-aba" className="visualmente-oculto">Detalhes</h2>
              <DetalhesDoIncidente
                podeEditar={t.pode_atender && !t.terminal}
                campos={{
                  versao: t.versao, titulo: t.titulo, descricao: t.descricao, sistemasAfetados: t.sistemas_afetados, impacto: t.impacto, urgencia: t.urgencia,
                  categoria: t.categoria_id === null ? null : { id: t.categoria_id, nome: t.categoria_nome ?? 'Categoria' },
                  servico: t.servico_id === null ? null : { id: t.servico_id, nome: t.servico_nome ?? 'Serviço' },
                }}
              />
            </section>
          ) : aba === 'tarefas' ? (
            <section aria-labelledby="titulo-aba" className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 id="titulo-aba" className="t-titulo-4">Tarefas</h2>
                <BotaoNovaTarefa />
              </div>
              {t.filhas.length === 0 ? <p className="t-corpo-m text-texto-secundario">As tarefas criadas para este incidente aparecem aqui.</p> : (
                <ul className="flex flex-col gap-2">
                  {t.filhas.map((f) => (
                    <li key={f.id} className="flex flex-wrap items-center gap-3">
                      <Link className="atd-link t-mono-m" href={`${h[f.tipo] ?? h.registro}/${f.numero}`}>{f.numero}</Link>
                      <span>{f.titulo}</span>
                      <EtiquetaEstado codigo={f.estado} />
                      <span className="t-rotulo-p text-texto-secundario">{f.grupo_nome ?? 'Sem grupo'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : aba === 'vinculos' ? (
            <section aria-labelledby="titulo-aba" className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 id="titulo-aba" className="t-titulo-4">Vínculos</h2>
                {t.pode_atender ? <BotaoVincular /> : null}
              </div>
              {t.vinculos.some((v) => v.tipo === 'causado_por' && v.sentido === 'saida' && ['em_implementacao', 'em_revisao'].includes(v.estado)) ? (
                <Faixa tom="informacao" viva={false}>
                  Uma mudança em andamento causou este incidente. O responsável pela mudança e o gestor de mudanças foram avisados.
                </Faixa>
              ) : null}
              {t.vinculos.length === 0 ? <p className="t-corpo-m text-texto-secundario">Os problemas, mudanças e incidentes ligados a este aparecem aqui.</p> : (
                <ul className="flex flex-col gap-2">
                  {t.vinculos.map((v) => (
                    <li key={v.id} className="flex flex-wrap items-center gap-3">
                      <span className="t-rotulo-p text-texto-secundario">{rotuloDoVinculo(v.tipo, v.sentido)}</span>
                      <Link className="atd-link t-mono-m" href={rota('registro', { numero: v.numero })}>{v.numero}</Link>
                      <span>{v.titulo}</span>
                      <EtiquetaEstado codigo={v.estado} />
                      {t.pode_atender && podeOferecerDesfazer(v, t.estado) ? <BotaoDesfazerVinculo vinculoId={v.id} numero={v.numero} /> : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : aba === 'aprovacoes' ? (
            <section aria-labelledby="titulo-aba" className="flex flex-col gap-4">
              <h2 id="titulo-aba" className="t-titulo-4">Aprovações</h2>
              <ListaDeAprovacoes aprovacoes={aprovacoes} />
            </section>
          ) : aba === 'historico' ? (
            <section aria-labelledby="titulo-aba" className="flex flex-col gap-4">
              <h2 id="titulo-aba" className="t-titulo-4">Histórico</h2>
              <Suspense key={String(parametros.antes ?? '')} fallback={<Esqueleto cartoes={3} rotulo="Carregando o histórico" cabecalho={<></>} />}>
                <AbaDoHistorico contexto={contexto} tarefaId={t.id} antes={cursorDoHistorico(parametros.antes)} base={base} />
              </Suspense>
            </section>
          ) : (
            <section aria-labelledby="titulo-aba" className="flex flex-col gap-4">
              <h2 id="titulo-aba" className="t-titulo-4">SLA</h2>
              <AbaDoSla tela={lido} agora={agora} termo="incidente" />
            </section>
          )}
        </div>
        <aside className="atd-resumo" aria-labelledby="titulo-resumo">
          <h2 id="titulo-resumo" className="t-titulo-4">Resumo</h2>
          <dl>
            <div><dt>Solicitante</dt><dd>{t.solicitante_nome ?? 'Não informado'}</dd></div>
            {t.em_copia.length > 0 || dados.copia ? (
              <div>
                <dt>Em cópia</dt>
                <dd className="flex flex-wrap items-center gap-2">
                  {t.em_copia.length > 0 ? t.em_copia.map((p) => p.nome).join(', ') : 'Ninguém'}
                  <BotaoCopia />
                </dd>
              </div>
            ) : null}
            <div><dt>Grupo</dt><dd>{t.grupo_nome ?? 'Sem grupo'}</dd></div>
            <div>
              <dt>Responsável</dt>
              <dd className="flex flex-wrap items-center gap-2">{t.responsavel_nome ?? 'Sem responsável'}{t.pode_atender ? <BotaoAtribuir /> : null}</dd>
            </div>
            <div><dt>Canal</dt><dd>{rotuloDoCanal(t.canal_abertura)}</dd></div>
            <div><dt>Categoria</dt><dd>{t.categoria_nome ?? 'Sem categoria'}</dd></div>
            <div><dt>Serviço</dt><dd>{t.servico_nome ?? 'Sem serviço'}</dd></div>
            <div><dt>Sistema afetado</dt><dd>{t.sistemas_afetados ?? 'Não informado'}</dd></div>
            <div><dt>Aberto em</dt><dd>{data(t.criado_em)}</dd></div>
            <div><dt>Atualizado em</dt><dd>{data(t.atualizado_em)}</dd></div>
            <div><dt>SLA</dt><dd>{relogio.texto}</dd></div>
          </dl>
        </aside>
      </div>
    </ProvedorDoIncidente>
  );
}

/** Aba Aprovações (RF-IN35): só leitura, sem o comentário da decisão (seção 18.5, decisão 2). */
function ListaDeAprovacoes({ aprovacoes }: { aprovacoes: readonly AprovacaoDoRegistro[] | null | undefined }) {
  if (aprovacoes === undefined) return <Faixa tom="critico" viva={false}>{A.aprovacoesFalharam}</Faixa>;
  if (!aprovacoes || aprovacoes.length === 0) return <p className="t-corpo-m text-texto-secundario">{A.semAprovacoes}</p>;
  return (
    <div className="cartao overflow-x-auto" tabIndex={0} role="region" aria-label="Aprovações do incidente">
      <table className="tabela-adm">
        <caption className="visualmente-oculto">Aprovações do incidente, por nível</caption>
        <thead>
          <tr><th scope="col">Aprovação</th><th scope="col">Nível</th><th scope="col">Aprovador</th><th scope="col">Situação</th><th scope="col">Decidida em</th></tr>
        </thead>
        <tbody>
          {aprovacoes.map((a) => (
            <tr key={a.numero}>
              <td data-rotulo="Aprovação" className="t-mono-m">{a.numero}</td>
              <td data-rotulo="Nível">{a.nivel}</td>
              <td data-rotulo="Aprovador">{a.aprovador ?? 'Não informado'}{a.delegado_de ? ` (em nome de ${a.delegado_de})` : ''}</td>
              <td data-rotulo="Situação">{ROTULOS_DA_APROVACAO[a.estado] ?? a.estado}</td>
              <td data-rotulo="Decidida em">{a.decidido_em ? data(a.decidido_em) : 'Ainda não'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
