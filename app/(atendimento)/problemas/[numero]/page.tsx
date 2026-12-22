/**
 * TELA-107 Detalhe do problema (spec 0027, RF-PB11 a RF-PB20). A guarda vem
 * antes de `params` e `searchParams` (RF-PB01); número inválido ou invisível
 * é 404. Quem não lê o interno recebe só número, título e estado (RF-PB03).
 * As abas são links (`?aba=`, lista fechada).
 */
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { AbaDoSla } from '@/components/atendimento/aba-do-sla';
import { EditorDeNota } from '@/components/atendimento/editor-de-nota';
import { LinhaDoTempo } from '@/components/atendimento/linha-do-tempo';
import { AcoesDoProblema, type AcaoDaTela, type DadosDasAcoesDoProblema } from '@/components/problemas/acoes';
import { Analise, ROTULOS_DOS_METODOS } from '@/components/problemas/analise';
import { ErroConhecido, type DadosDoErroConhecido } from '@/components/problemas/erro-conhecido';
import { ProvedorDoProblema } from '@/components/problemas/provedor';
import { NovaTarefa, Vincular } from '@/components/problemas/vinculos';
import { lerLinhaDoTempo, type RegistroDaTela } from '@/lib/casos-de-uso/atendimento/registro';
import type { ContextoDoAtendimento } from '@/lib/casos-de-uso/atendimento/fila';
import type { ProblemaDoAtendimento } from '@/lib/dados/problemas';
import type { FiltroDaAtividade } from '@/lib/dados/atendimento';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { dataEHora } from '@/lib/dominio/portal/apresentacao';
import { conferirAvancoDeProblema, DIAS_DE_OBSERVACAO, type ContextoDeProblema } from '@/lib/dominio/problemas/guardas';
import { MENSAGENS_DE_PROBLEMA as M } from '@/lib/dominio/problemas/mensagens';
import {
  acoesDoProblema, analiseEditavel, incidenteAberto, motivoParaNaoPublicar, resumoDosIncidentes, ROTULOS_DA_PRIORIDADE, ROTULOS_DA_URGENCIA,
  ROTULOS_DO_IMPACTO,
} from '@/lib/dominio/problemas/telas';
import { aceitaTarefaFilha } from '@/lib/dominio/registros/maquina';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Esqueleto } from '@/components/ui/esqueleto';
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';
import { Faixa } from '@/components/ui/faixa';
import { Migalhas } from '@/components/ui/migalhas';
import { numeroDaRota } from '../../_numero';
import { registroDoAtendimento, sessaoDoAtendimento } from '../../_sessao';

type Parametros = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ numero: string }>; searchParams: Promise<Parametros> };

const ABAS = ['detalhes', 'atividade', 'tarefas', 'vinculos', 'sla'] as const;
type Aba = (typeof ABAS)[number];
const ROTULOS_DAS_ABAS: Record<Aba, string> = { detalhes: 'Detalhes', atividade: 'Atividade', tarefas: 'Tarefas', vinculos: 'Vínculos', sla: 'SLA' };
const FILTROS: Record<FiltroDaAtividade, string> = { tudo: 'Tudo', notas: 'Só notas', mudancas: 'Só mudanças' };

function umDe<T extends string>(valor: string | string[] | undefined, lista: readonly T[], padrao: T): T {
  return typeof valor === 'string' && (lista as readonly string[]).includes(valor) ? (valor as T) : padrao;
}

async function problemaDaRota(texto: string) {
  const r = await registroDoAtendimento(numeroDaRota(texto, 'problema'));
  if (r === null || (r.podeLerInterno ? r.registro.tipo : r.tipo) !== 'problema') return null;
  return r;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await sessaoDoAtendimento();
  const r = await problemaDaRota((await params).numero);
  if (r === null) return { title: 'Página não encontrada' };
  return { title: r.podeLerInterno ? `${r.registro.numero} ${r.registro.titulo}` : `Problema ${r.numero}` };
}

function migalhas(numero: string) {
  return <Migalhas itens={[{ rotulo: 'Fila', href: rota('filas') }, { rotulo: numero, mono: true }]} />;
}

async function AbaDaAtividade({ contexto, id, numero, filtro, base }: { contexto: ContextoDoAtendimento; id: number; numero: string; filtro: FiltroDaAtividade; base: string }) {
  let pagina: Awaited<ReturnType<typeof lerLinhaDoTempo>> | null = null;
  try {
    pagina = await lerLinhaDoTempo(contexto, id, filtro, null, true);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('problemas.atividade_falhou', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  }
  if (pagina === null || !pagina.ok) {
    return <EstadoVazio erro icone="circle-alert" titulo="A linha do tempo não carregou" texto={A.falhaDaLeitura} acao={<BotaoLink href={`${base}?aba=atividade&filtro=${filtro}`}>Tentar de novo</BotaoLink>} />;
  }
  return (
    <LinhaDoTempo key={filtro} tarefaId={id} numero={numero} filtro={filtro} itensIniciais={pagina.valor.itens} cursorInicial={pagina.valor.cursor}
      vazio="As notas e as mudanças de estado aparecem aqui, da mais nova para a mais antiga." />
  );
}

/** As ações do estado, cada uma com o motivo de estar parada (RF-PB17). */
function acoesDaTela(p: ProblemaDoAtendimento, c: ContextoDeProblema): AcaoDaTela[] {
  const guarda = (para: string) => conferirAvancoDeProblema({ contexto: c, de: p.estado, para });
  return acoesDoProblema(p.estado, { podeAtender: p.pode_atender, coordena: p.coordena }).map((id) => ({
    id,
    motivo: id === 'iniciar_analise' ? guarda('em_analise')
      : id === 'causa_identificada' ? guarda('causa_identificada')
        : id === 'erro_conhecido' ? guarda('erro_conhecido')
          : id === 'resolver' && c.ptaskAbertas > 0 ? M.tarefasAbertas : null,
  }));
}

/** O artigo mostrado e o que se pode fazer com ele (RF-PB20). */
function erroConhecidoDaTela(p: ProblemaDoAtendimento): DadosDoErroConhecido {
  const artigo = p.artigos.find((a) => a.estado === 'publicado')
    ?? p.artigos.find((a) => a.proprio) ?? p.artigos[0] ?? null;
  const publicado = artigo?.estado === 'publicado';
  return {
    artigo: artigo === null ? null : {
      id: artigo.id, numero: artigo.numero, titulo: artigo.titulo, estado: artigo.estado, versao: artigo.versao, categoriaId: artigo.categoria_id,
      sintomas: artigo.sintomas ?? '', causa: artigo.causa ?? '', contorno: artigo.contorno ?? '', podeEditar: artigo.pode_editar,
    },
    categorias: p.categorias,
    gerar: !publicado && p.pode_atender && !artigo?.pode_editar ? (p.tem_rascunho_oculto ? 'Gerar meu rascunho' : 'Gerar rascunho de erro conhecido') : null,
    temRascunhoOculto: p.tem_rascunho_oculto,
    motivoParaNaoPublicar: artigo === null ? null : motivoParaNaoPublicar({
      estado: p.estado, coordena: p.coordena, sensivel: p.sensivel, contornoPreenchido: (p.analise.contorno ?? '').trim() !== '',
      podePublicar: publicado || artigo.pode_publicar, visibilidade: artigo.visibilidade,
    }),
    jaRegistrado: p.estado === 'erro_conhecido' || p.estado === 'resolvido' || p.estado === 'fechado' || p.estado === 'cancelado',
  };
}

function Vinculadas({ titulo, itens }: { titulo: string; itens: { id: number; numero: string; titulo: string; estado: string }[] }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="t-titulo-4">{titulo}</h3>
      {itens.length === 0 ? <p className="t-corpo-m text-texto-secundario">Sem vínculos</p> : (
        <ul className="flex flex-col gap-2">
          {itens.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-3">
              <Link className="atd-link t-mono-m" href={rota('registro', { numero: v.numero })}>{v.numero}</Link>
              <span>{v.titulo}</span>
              <EtiquetaEstado codigo={v.estado} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function Problema({ params, searchParams }: Props) {
  const { sessao, contexto } = await sessaoDoAtendimento();
  const lido = await problemaDaRota((await params).numero);
  if (lido === null) notFound();
  const parametros = await searchParams;
  const numero = lido.podeLerInterno ? lido.registro.numero : lido.numero;
  const leitura = await sessao.dados.problemas.lerDoAtendimento(numero);
  if (leitura === null) notFound();

  if (!leitura.pode_ler_interno || !lido.podeLerInterno) {
    const titulo = lido.podeLerInterno ? lido.registro.titulo : lido.titulo;
    return (
      <>
        {migalhas(numero)}
        <div className="flex flex-col gap-2">
          <p className="t-mono-m text-texto-secundario">{numero}</p>
          <h1 className="t-titulo-2" tabIndex={-1}>{titulo}</h1>
          <EtiquetaEstado codigo={leitura.estado} />
        </div>
        <EstadoVazio icone="lock" titulo="Você pode ver este problema, mas não o atendimento interno." texto="O atendimento interno é do grupo responsável." acao={<BotaoLink href={rota('inicio')}>Ir para o portal</BotaoLink>} />
      </>
    );
  }

  const p = leitura;
  const t: RegistroDaTela['registro'] = lido.registro;
  const base = rota('problema', { numero });
  const aba = umDe(parametros.aba, ABAS, 'detalhes');
  const filtro = umDe(parametros.filtro, ['tudo', 'notas', 'mudancas'] as const, 'tudo');
  const [ctx, referencias] = await Promise.all([
    sessao.dados.problemas.lerContexto(p.id),
    sessao.dados.problemas.lerReferencias(sessao.usuarioId),
  ]);
  if (ctx === null) notFound();

  const agora = contexto.agora();
  const abertoEm = dataEHora(t.criado_em) ?? '';
  const concluida = p.mudancas_que_resolvem.find((m) => m.estado === 'fechada' && m.resultado === 'sucesso');
  const acoes: DadosDasAcoesDoProblema = {
    acoes: acoesDaTela(p, ctx),
    incidentesAbertos: p.incidentes.filter((i) => incidenteAberto(i.estado)).map((i) => ({ id: i.id, numero: i.numero, titulo: i.titulo })),
    precisaDeJustificativa: !ctx.mudancaResolveu && !ctx.justificativaSemMudanca,
    solucao: p.analise.solucao_definitiva ?? '',
    emObservacao: (ctx.diasUteisDesdeResolucao ?? 0) < DIAS_DE_OBSERVACAO,
    motivos: referencias.motivos,
    mudancaConcluida: concluida && ['causa_identificada', 'erro_conhecido'].includes(p.estado) ? concluida.numero : null,
  };
  const editavel = analiseEditavel(p.estado, p.pode_atender);
  const analise = p.analise;
  const metodo = ROTULOS_DOS_METODOS.find(([v]) => v === (analise.metodo ?? ''))?.[1] ?? 'Sem método';
  const contagens: Partial<Record<Aba, number>> = {
    tarefas: p.tarefas.length, vinculos: p.incidentes.length + p.incidentes_ocultos + p.mudancas_causadoras.length + p.mudancas_que_resolvem.length,
    sla: t.relogios.length,
  };
  const mensagem = parametros.registrado === '1' ? { tom: 'sucesso' as const, texto: `${numero} registrado.` }
    : parametros.registrado === 'sem_mudanca' ? { tom: 'alerta' as const, texto: 'Problema registrado. A mudança não foi vinculada.' } : null;

  return (
    <ProvedorDoProblema dados={{ id: p.id, numero, versao: p.versao, estado: p.estado, terminal: t.terminal, aqui: base }} mensagemInicial={mensagem}>
      {migalhas(numero)}
      <div className="atd-cabecalho">
        <div className="flex flex-col gap-2 min-w-0">
          <p className="t-mono-m text-texto-secundario">{numero}</p>
          <h1 className="t-titulo-2" tabIndex={-1}>{t.titulo}</h1>
          <div className="flex flex-wrap items-center gap-2"><EtiquetaEstado codigo={p.estado} /></div>
        </div>
        <AcoesDoProblema d={acoes} />
      </div>
      <div className="atd-detalhe">
        <div className="flex flex-col gap-4 min-w-0">
          <nav className="abas" aria-label="Seções do problema">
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
                <dl className="definicoes">
                  <div className="largo"><dt>Descrição</dt><dd>{t.descricao ?? 'Sem descrição'}</dd></div>
                  {!editavel ? (
                    <>
                      <div className="largo"><dt>Causa raiz</dt><dd>{analise.causa_raiz ?? 'Não preenchida'}</dd></div>
                      <div><dt>Método</dt><dd>{metodo}</dd></div>
                      <div className="largo"><dt>Solução de contorno</dt><dd>{analise.contorno ?? 'Não preenchida'}</dd></div>
                      <div className="largo"><dt>Correção definitiva</dt><dd>{analise.solucao_definitiva ?? 'Não preenchida'}</dd></div>
                      <div className="largo"><dt>Justificativa sem mudança</dt><dd>{analise.justificativa_sem_mudanca ?? 'Não se aplica'}</dd></div>
                    </>
                  ) : null}
                  {p.causa_identificada ? (
                    <div className="largo"><dt>Causa identificada</dt><dd>{`Em ${dataEHora(p.causa_identificada.em) ?? ''}${p.causa_identificada.por ? ` por ${p.causa_identificada.por}` : ''}`}</dd></div>
                  ) : null}
                </dl>
                {editavel ? (
                  <Analise campos={{
                    causaRaiz: analise.causa_raiz ?? '', metodo: analise.metodo ?? '', contorno: analise.contorno ?? '',
                    solucaoDefinitiva: analise.solucao_definitiva ?? '', justificativaSemMudanca: analise.justificativa_sem_mudanca ?? '',
                  }} />
                ) : null}
                {p.sensivel ? <Faixa tom="informacao" viva={false}>{M.restritoSemErroConhecido}</Faixa> : <ErroConhecido d={erroConhecidoDaTela(p)} />}
              </>
            ) : aba === 'atividade' ? (
              <>
                {t.pode_atender ? <EditorDeNota solicitante={null} emCopia={0} somentePrivada /> : null}
                <nav className="atd-fichas" aria-label="Filtro da linha do tempo">
                  {(Object.keys(FILTROS) as FiltroDaAtividade[]).map((f) => (
                    <Link key={f} className="atd-ficha" href={`${base}?aba=atividade&filtro=${f}`} aria-current={f === filtro ? 'page' : undefined}>{FILTROS[f]}</Link>
                  ))}
                </nav>
                <Suspense fallback={<Esqueleto cartoes={3} rotulo="Carregando a linha do tempo" cabecalho={<></>} />}>
                  <AbaDaAtividade contexto={contexto} id={p.id} numero={numero} filtro={filtro} base={base} />
                </Suspense>
              </>
            ) : aba === 'tarefas' ? (
              <>
                {p.tarefas.length === 0 ? <p className="t-corpo-m text-texto-secundario">Sem tarefas</p> : (
                  <ul className="flex flex-col gap-3">
                    {p.tarefas.map((c) => (
                      <li key={c.id} className="atd-bloco">
                        <p className="flex flex-wrap items-center gap-2">
                          <Link className="atd-link t-mono-m" href={rota('tarefa', { numero: c.numero })}>{c.numero}</Link>
                          <span>{c.titulo}</span>
                          <EtiquetaEstado codigo={c.estado} />
                        </p>
                        <p className="t-rotulo-p text-texto-secundario">{`${c.grupo ?? 'Sem grupo'}, ${c.responsavel ?? 'sem responsável'}`}</p>
                      </li>
                    ))}
                  </ul>
                )}
                {p.pode_atender && aceitaTarefaFilha('problema', p.estado) ? (
                  <NovaTarefa grupos={referencias.todosGrupos} grupoPadrao={t.grupo_id === null ? '' : String(t.grupo_id)} />
                ) : null}
              </>
            ) : aba === 'vinculos' ? (
              <>
                <Vinculadas titulo="Incidentes" itens={p.incidentes} />
                {p.incidentes_ocultos > 0 ? <p className="ajuda">{p.incidentes_ocultos === 1 ? '1 incidente que você não vê.' : `${p.incidentes_ocultos} incidentes que você não vê.`}</p> : null}
                <Vinculadas titulo="Mudança que causou o problema" itens={p.mudancas_causadoras} />
                <Vinculadas titulo="Mudança que resolve o problema" itens={p.mudancas_que_resolvem} />
                {p.pode_atender ? (
                  <>
                    <Vincular />
                    <div><BotaoLink href={`${rota('mudancas.registrar')}?problema=${numero}`}>Criar mudança</BotaoLink></div>
                  </>
                ) : null}
              </>
            ) : (
              <AbaDoSla tela={lido} agora={agora} titulo="Nenhum SLA aplicado" vazio="Os prazos aparecem aqui quando uma definição de SLA vale para o problema." />
            )}
          </section>
        </div>
        <aside className="atd-resumo" aria-labelledby="titulo-resumo">
          <h2 id="titulo-resumo" className="t-titulo-4">Resumo</h2>
          <dl>
            <div><dt>Serviço</dt><dd>{t.servico_nome ?? 'Sem serviço'}</dd></div>
            <div><dt>Grupo</dt><dd>{t.grupo_nome ?? 'Sem grupo'}</dd></div>
            <div><dt>Responsável</dt><dd>{t.responsavel_nome ?? 'Sem responsável'}</dd></div>
            <div><dt>Prioridade</dt><dd>{ROTULOS_DA_PRIORIDADE[t.prioridade ?? ''] ?? 'Sem prioridade'}</dd></div>
            <div><dt>Impacto</dt><dd>{ROTULOS_DO_IMPACTO[t.impacto ?? ''] ?? 'Não informado'}</dd></div>
            <div><dt>Urgência</dt><dd>{ROTULOS_DA_URGENCIA[t.urgencia ?? ''] ?? 'Não informada'}</dd></div>
            <div><dt>Incidentes</dt><dd>{resumoDosIncidentes(p.incidentes, p.incidentes_ocultos)}</dd></div>
            <div><dt>Aberto em</dt><dd>{abertoEm}</dd></div>
          </dl>
        </aside>
      </div>
    </ProvedorDoProblema>
  );
}
