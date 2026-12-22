/**
 * TELA-105 Detalhe do RITM no console (spec 0028, entrega B; RF-RA15 a RA22).
 * Quem chama já passou por `sessaoDoAtendimento()`. A parte do item vem de
 * `ler_ritm_do_atendimento` (null dá 404, como a RN-115); cabeçalho, grupo,
 * relógios e linha do tempo vêm da leitura da spec 0023. Os outros itens do
 * pedido só aparecem quando a pessoa os vê, e a tela nunca conta os demais.
 */
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { AbaDoSla } from '@/components/atendimento/aba-do-sla';
import { AcoesDoCabecalhoDoRitm, type AcoesDoRitmNaTela } from '@/components/atendimento/acoes-do-ritm';
import { BotaoAtribuir, ProvedorDoIncidente, type DadosDasAcoes } from '@/components/atendimento/acoes-do-incidente';
import { EditorDeNota } from '@/components/atendimento/editor-de-nota';
import { LinhaDoTempo } from '@/components/atendimento/linha-do-tempo';
import { hrefsDosTipos } from '@/components/atendimento/pagina-da-fila';
import { lerLinhaDoTempo, relogioPrincipal, type RegistroDaTela } from '@/lib/casos-de-uso/atendimento/registro';
import type { ContextoDoAtendimento } from '@/lib/casos-de-uso/atendimento/fila';
import type { FiltroDaAtividade, Ritm } from '@/lib/dados/atendimento';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { acoesDoRitm, aguardando } from '@/lib/dominio/atendimento/ritm';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { dataEHora, estadoDe } from '@/lib/dominio/portal/apresentacao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Esqueleto } from '@/components/ui/esqueleto';
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';
import { Icone } from '@/components/ui/icone';
import { Migalhas } from '@/components/ui/migalhas';
import { Selo } from '@/components/ui/selo';
import { registroDoAtendimento, ritmDoAtendimento, sessaoDoAtendimento } from '../../_sessao';

const ABAS = ['detalhes', 'tarefas', 'aprovacoes', 'atividade', 'sla'] as const;
type Aba = (typeof ABAS)[number];
const ROTULOS: Record<Aba, string> = { detalhes: 'Detalhes', tarefas: 'Tarefas', aprovacoes: 'Aprovações', atividade: 'Atividade', sla: 'SLA' };
const FILTROS: Record<FiltroDaAtividade, string> = { tudo: 'Tudo', notas: 'Só notas', mudancas: 'Só mudanças' };
const CANAIS: Record<string, string> = { app: 'Pelo FeedSM', email: 'Por e-mail', slack: 'Pelo Slack', teams: 'Pelo Teams' };

type Parametros = Record<string, string | string[] | undefined>;

function umDe<T extends string>(valor: string | string[] | undefined, lista: readonly T[], padrao: T): T {
  return typeof valor === 'string' && (lista as readonly string[]).includes(valor) ? (valor as T) : padrao;
}

const data = (iso: string | null): string => (iso ? (dataEHora(iso) ?? 'Não informado') : 'Não informado');

async function Atividade({ contexto, t, filtro, base }: { contexto: ContextoDoAtendimento; t: RegistroDaTela['registro']; filtro: FiltroDaAtividade; base: string }) {
  let pagina: Awaited<ReturnType<typeof lerLinhaDoTempo>> | null = null;
  try {
    pagina = await lerLinhaDoTempo(contexto, t.id, filtro, null, true);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('atendimento.atividade_falhou', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  }
  if (pagina === null || !pagina.ok) {
    return <EstadoVazio erro icone="circle-alert" titulo="A linha do tempo não carregou" texto={A.falhaDaLeitura} acao={<BotaoLink href={`${base}?aba=atividade&filtro=${filtro}`}>Tentar de novo</BotaoLink>} />;
  }
  return (
    <LinhaDoTempo
      key={filtro} tarefaId={t.id} numero={t.numero} filtro={filtro} itensIniciais={pagina.valor.itens} cursorInicial={pagina.valor.cursor}
      vazio="As notas e as mudanças do item aparecem aqui, da mais nova para a mais antiga."
    />
  );
}

function Respostas({ ritm }: { ritm: Ritm }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="t-titulo-4">Respostas do formulário</h3>
      {ritm.respostas.length === 0 ? <p className="t-corpo-m text-texto-secundario">Este item não tem perguntas respondidas.</p> : (
        <dl className="definicoes">
          {ritm.respostas.map((r) => <div key={r.rotulo}><dt>{r.rotulo}</dt><dd>{r.valor ?? 'Não informado'}</dd></div>)}
        </dl>
      )}
    </div>
  );
}

function Tarefas({ ritm, hrefs }: { ritm: Ritm; hrefs: Record<string, string> }) {
  if (ritm.tarefas.length === 0) return <p className="t-corpo-m text-texto-secundario">Este item não tem tarefas.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {ritm.tarefas.map((s) => (
        <li key={s.numero} className="atd-bloco">
          <p className="flex flex-wrap items-center gap-3">
            <span className="t-rotulo-p text-texto-secundario">Etapa {s.etapa}</span>
            {s.completa ? <Link className="atd-link t-mono-m" href={`${hrefs.tarefa_catalogo ?? hrefs.registro}/${s.numero}`}>{s.numero}</Link> : <span className="t-mono-m">{s.numero}</span>}
            <span>{s.titulo}</span>
            <EtiquetaEstado codigo={s.estado} />
          </p>
          <p className="t-rotulo-p text-texto-secundario">
            {s.grupo_nome ?? 'Sem grupo'}
            {s.completa ? ` · ${s.responsavel_nome ?? 'Sem responsável'}` : ''}
            {s.completa && s.estado !== 'pendente' ? ` · Prazo: ${data(s.prazo_em)}` : ''}
          </p>
          {s.estado === 'pendente' && aguardando(s.aguarda) ? <p className="ajuda">{aguardando(s.aguarda)}</p> : null}
        </li>
      ))}
    </ul>
  );
}

function Aprovacoes({ ritm }: { ritm: Ritm }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="ajuda">A regra de aprovação vem do item de catálogo.</p>
      {ritm.aprovacoes.length === 0 ? <p className="t-corpo-m text-texto-secundario">Este item não precisa de aprovação.</p> : (
        <ul className="flex flex-col gap-2">
          {ritm.aprovacoes.map((a) => (
            <li key={a.numero} className="atd-bloco">
              <p className="flex flex-wrap items-center gap-3">
                <Link className="atd-link t-mono-m" href={rota('aprovacao', { numero: a.numero })}>{a.numero}</Link>
                <span className="t-rotulo-p text-texto-secundario">Nível {a.nivel}</span>
                <span>{a.aprovador ?? 'Pessoa não encontrada'}</span>
                <EtiquetaEstado codigo={a.estado} />
              </p>
              <p className="t-rotulo-p text-texto-secundario">
                {a.decidido_em ? `${data(a.decidido_em)}${a.canal ? ` · ${CANAIS[a.canal] ?? a.canal}` : ''}` : 'Sem decisão'}
                {a.delegado_de ? ` · em delegação de ${a.delegado_de}` : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export async function DetalheDoRitm({ numero, searchParams }: { numero: string; searchParams: Promise<Parametros> }) {
  const { sessao, contexto } = await sessaoDoAtendimento();
  const [ritm, lido] = await Promise.all([ritmDoAtendimento(numero), registroDoAtendimento(numero)]);
  if (ritm === null || lido === null || !lido.podeLerInterno) notFound();
  const parametros = await searchParams;
  const t = lido.registro;
  const base = rota('requisicao', { numero: t.numero });
  const aba = umDe(parametros.aba, ABAS, 'detalhes');
  const filtro = umDe(parametros.filtro, ['tudo', 'notas', 'mudancas'] as const, 'tudo');
  const agora = contexto.agora();

  const [acao, referencias] = await Promise.all([
    sessao.dados.registros.lerContexto(t.id),
    sessao.dados.atendimento.lerReferenciasDoIncidente('item_requisicao'),
  ]);
  const estados = acao ? acoesDoRitm(acao, agora) : { concluir: false, naoConcluir: false, esperar: false, retomar: false };
  const podeAtender = ritm.pode.atender;
  const acoes: AcoesDoRitmNaTela = {
    assumir: ritm.pode.assumir,
    concluir: podeAtender && ritm.pode.concluir && estados.concluir,
    naoConcluir: podeAtender && estados.naoConcluir,
    esperar: podeAtender && estados.esperar,
    retomar: podeAtender && estados.retomar,
    cancelarPedido: ritm.pode.cancelar,
  };
  const dados: DadosDasAcoes = {
    id: t.id, numero: t.numero, versao: t.versao, estado: t.estado, terminal: t.terminal, grupoId: t.grupo_id, categoriaId: t.categoria_id,
    filhasAbertas: [], destinos: [], principal: null, podeCancelar: false, aceitaTarefa: false, termo: 'item',
    referencias, fila: rota('filas.do-meu-grupo'), aqui: base,
  };
  const relogio = relogioPrincipal(lido, agora, t.motivo_espera ? (referencias.motivosDeEspera.find((m) => m.codigo === t.motivo_espera)?.rotulo ?? null) : null);
  const contagens: Partial<Record<Aba, number>> = { tarefas: ritm.tarefas.length, aprovacoes: ritm.aprovacoes.length, sla: t.relogios.length };

  return (
    <ProvedorDoIncidente dados={dados}>
      <Migalhas itens={[{ rotulo: 'Filas', href: rota('filas.do-meu-grupo') }, { rotulo: t.numero, mono: true }]} />
      <div className="atd-cabecalho">
        <div className="flex flex-col gap-2 min-w-0">
          <p className="t-mono-m text-texto-secundario">{t.numero}</p>
          <h1 className="t-titulo-2" tabIndex={-1}>{t.titulo}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <EtiquetaEstado codigo={t.estado} />
            {t.prioridade ? <Selo tom="neutro" icone="circle-dot">{t.prioridade}</Selo> : null}
            <span className={`etiqueta tom-${relogio.tom}`}><Icone nome={relogio.icone} tamanho={16} />{relogio.texto}</span>
          </div>
        </div>
        <AcoesDoCabecalhoDoRitm acoes={acoes} requisicao={ritm.requisicao?.numero ?? null} />
      </div>
      <div className="atd-detalhe">
        <div className="flex flex-col gap-4 min-w-0">
          <nav className="abas" aria-label="Seções do item">
            {ABAS.map((a) => (
              <Link key={a} className="aba" href={`${base}?aba=${a}`} aria-current={a === aba ? 'page' : undefined}>
                {ROTULOS[a]}
                {contagens[a] ? <span className="contador">{contagens[a]}</span> : null}
              </Link>
            ))}
          </nav>
          <section aria-labelledby="titulo-aba" className="flex flex-col gap-4">
            <h2 id="titulo-aba" className={aba === 'atividade' || aba === 'detalhes' ? 'visualmente-oculto' : 't-titulo-4'}>{ROTULOS[aba]}</h2>
            {aba === 'detalhes' ? (
              <>
                <dl className="definicoes">
                  <div><dt>Beneficiário</dt><dd>{ritm.beneficiario ?? 'Não informado'}</dd></div>
                  <div><dt>Solicitante</dt><dd>{ritm.solicitante ?? 'Não informado'}</dd></div>
                </dl>
                <Respostas ritm={ritm} />
                <div className="flex flex-col gap-2">
                  <h3 className="t-titulo-4">Andamento das tarefas</h3>
                  <p className="t-corpo-m">
                    {ritm.tarefas.length === 0
                      ? 'Este item não tem tarefas.'
                      : `${ritm.tarefas.filter((s) => s.estado === 'concluida').length} de ${ritm.tarefas.length} concluídas.`}
                  </p>
                </div>
                {ritm.itens_irmaos.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <h3 className="t-titulo-4">Outros itens deste pedido</h3>
                    <ul className="flex flex-col gap-2">
                      {ritm.itens_irmaos.map((i) => (
                        <li key={i.numero} className="flex flex-wrap items-center gap-3">
                          <Link className="atd-link t-mono-m" href={rota('requisicao', { numero: i.numero })}>{i.numero}</Link>
                          <span>{i.titulo}</span>
                          <span className="t-rotulo-p text-texto-secundario">{estadoDe(i.estado).rotulo}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
            ) : aba === 'tarefas' ? (
              <Tarefas ritm={ritm} hrefs={hrefsDosTipos()} />
            ) : aba === 'aprovacoes' ? (
              <Aprovacoes ritm={ritm} />
            ) : aba === 'atividade' ? (
              <>
                {ritm.pode.nota ? <EditorDeNota solicitante={t.solicitante_nome} emCopia={t.em_copia.length} /> : null}
                <nav className="atd-fichas" aria-label="Filtro da linha do tempo">
                  {(Object.keys(FILTROS) as FiltroDaAtividade[]).map((f) => (
                    <Link key={f} className="atd-ficha" href={`${base}?aba=atividade&filtro=${f}`} aria-current={f === filtro ? 'page' : undefined}>{FILTROS[f]}</Link>
                  ))}
                </nav>
                <Suspense fallback={<Esqueleto cartoes={3} rotulo="Carregando a linha do tempo" cabecalho={<></>} />}>
                  <Atividade contexto={contexto} t={t} filtro={filtro} base={base} />
                </Suspense>
              </>
            ) : (
              <AbaDoSla tela={lido} agora={agora} termo="item" />
            )}
          </section>
        </div>
        <aside className="atd-resumo" aria-labelledby="titulo-resumo">
          <h2 id="titulo-resumo" className="t-titulo-4">Resumo</h2>
          <dl>
            <div><dt>Resolução</dt><dd>{relogio.texto}</dd></div>
            <div><dt>Beneficiário</dt><dd>{ritm.beneficiario ?? 'Não informado'}</dd></div>
            <div><dt>Solicitante</dt><dd>{ritm.solicitante ?? 'Não informado'}</dd></div>
            {ritm.requisicao ? <div><dt>Pedido</dt><dd>{`${ritm.requisicao.numero}, de ${data(ritm.requisicao.criado_em)}`}</dd></div> : null}
            <div><dt>Item</dt><dd>{ritm.item ? `${ritm.item.nome}${ritm.item.quantidade > 1 ? ` (${ritm.item.quantidade})` : ''}` : 'Não informado'}</dd></div>
            <div><dt>Grupo</dt><dd>{t.grupo_nome ?? 'Sem grupo'}</dd></div>
            <div>
              <dt>Responsável</dt>
              <dd className="flex flex-wrap items-center gap-2">{t.responsavel_nome ?? 'Sem responsável'}{podeAtender ? <BotaoAtribuir /> : null}</dd>
            </div>
            <div><dt>Aberto em</dt><dd>{data(t.criado_em)}</dd></div>
          </dl>
        </aside>
      </div>
    </ProvedorDoIncidente>
  );
}
