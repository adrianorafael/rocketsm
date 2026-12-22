/**
 * TELA-101 Fila por equipe (spec 0023, RF-Q08 a RF-Q13), comum às quatro
 * rotas da fila e à do grupo: abas com a contagem, filtros por formulário
 * GET (a query string é a fonte, compartilhável, RF-201), fichas
 * removíveis, a tabela e os estados (vazio por fila, sem resultados, erro,
 * fora do grupo). A guarda e o parse da query string acontecem na página,
 * antes daqui.
 */
import Link from 'next/link';
import { lerPaginaDaFila, type PaginaApresentada } from '@/lib/casos-de-uso/atendimento/fila';
import type { ResumoDoAtendimento } from '@/lib/dados/atendimento';
import {
  ariaSort, ESTADOS_DA_FILA, fichasDaConsulta, ordenarPor, PRIORIDADES_DA_FILA, queryDaFila, ROTULOS_DAS_ORDENS, ROTULOS_DO_SLA,
  ROTULOS_DOS_ESTADOS, ROTULOS_DOS_TIPOS, semFiltros, SLA_DA_FILA, TIPOS_DA_FILA, type ConsultaDaFila, type Fila, type Ordem,
} from '@/lib/dominio/atendimento/fila';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import type { ContextoDoAtendimento } from '@/lib/casos-de-uso/atendimento/fila';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Icone } from '@/components/ui/icone';
import { TabelaDaFila, type Coluna, type LinhaDaTabela } from './tabela-da-fila';

/** O prefixo da rota de cada tipo de registro (o número completa). */
export function hrefsDosTipos(): Record<string, string> {
  const base = (r: string) => r.slice(0, r.lastIndexOf('/'));
  const incidente = base(rota('incidente', { numero: 'X' }));
  const requisicao = base(rota('requisicao', { numero: 'X' }));
  const tarefa = base(rota('tarefa', { numero: 'X' }));
  return {
    incidente, item: requisicao, requisicao, tarefa_incidente: tarefa, tarefa_item: tarefa, tarefa_problema: tarefa, tarefa_mudanca: tarefa,
    problema: base(rota('problema', { numero: 'X' })), mudanca: base(rota('mudanca', { numero: 'X' })), registro: base(rota('registro', { numero: 'X' })),
  };
}

export function comHref(pagina: PaginaApresentada): LinhaDaTabela[] {
  const h = hrefsDosTipos();
  return pagina.linhas.map((l) => ({ ...l, href: `${h[l.tipo] ?? h.registro}/${l.numero}` }));
}

export type AbaDaFila = 'do_meu_grupo' | 'sem_responsavel' | 'atribuidos_a_mim' | 'minhas_tarefas';

function Abas({ atual, resumo }: { atual: AbaDaFila | null; resumo: ResumoDoAtendimento | null }) {
  const abas: { aba: AbaDaFila; rotulo: string; href: string; n: number | undefined }[] = [
    { aba: 'do_meu_grupo', rotulo: 'Do meu grupo', href: rota('filas.do-meu-grupo'), n: resumo?.do_meu_grupo },
    { aba: 'sem_responsavel', rotulo: 'Sem responsável', href: `${rota('filas.do-meu-grupo')}?responsavel=nenhum`, n: resumo?.sem_responsavel },
    { aba: 'atribuidos_a_mim', rotulo: 'Atribuídos a mim', href: rota('filas.atribuidos-a-mim'), n: resumo?.atribuidos_a_mim },
    { aba: 'minhas_tarefas', rotulo: 'Minhas tarefas', href: rota('filas.minhas-tarefas'), n: resumo?.minhas_tarefas },
  ];
  return (
    <nav className="abas" aria-label="Filas">
      {abas.map((a) => (
        <Link key={a.aba} className="aba" href={a.href} aria-current={a.aba === atual ? 'page' : undefined}>
          {a.rotulo}
          {a.n ? <span className="contador">{a.n > 1000 ? '1000+' : a.n}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

function Filtros({ base, consulta, semResponsavel }: { base: string; consulta: ConsultaDaFila; semResponsavel: boolean }) {
  const fichas = fichasDaConsulta(consulta);
  const extra: Record<string, string> = semResponsavel ? { responsavel: 'nenhum' } : {};
  return (
    <section aria-labelledby="titulo-filtros" className="flex flex-col gap-3">
      <h2 id="titulo-filtros" className="visualmente-oculto">Filtros</h2>
      <details>
        <summary className="atd-link">Filtrar</summary>
        <form method="get" action={base} className="atd-filtros">
          {semResponsavel ? <input type="hidden" name="responsavel" value="nenhum" /> : null}
          {consulta.ordem !== 'prazo' ? <input type="hidden" name="ordenar" value={consulta.ordem} /> : null}
          {consulta.sentido !== 'asc' ? <input type="hidden" name="sentido" value={consulta.sentido} /> : null}
          <fieldset>
            <legend>Tipo</legend>
            {TIPOS_DA_FILA.map((t) => (
              <label key={t} className="opcao"><input type="checkbox" name="tipo" value={t} defaultChecked={consulta.tipos.includes(t)} />{ROTULOS_DOS_TIPOS[t]}</label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Estado</legend>
            {ESTADOS_DA_FILA.map((e) => (
              <label key={e} className="opcao"><input type="radio" name="estado" value={e} defaultChecked={consulta.estado === e} />{ROTULOS_DOS_ESTADOS[e]}</label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Prioridade</legend>
            {PRIORIDADES_DA_FILA.map((p) => (
              <label key={p} className="opcao"><input type="checkbox" name="prioridade" value={p} defaultChecked={consulta.prioridades.includes(p)} />{p}</label>
            ))}
          </fieldset>
          <fieldset>
            <legend>SLA</legend>
            {SLA_DA_FILA.map((s) => (
              <label key={s} className="opcao"><input type="checkbox" name="sla" value={s} defaultChecked={consulta.sla.includes(s)} />{ROTULOS_DO_SLA[s]}</label>
            ))}
          </fieldset>
          <button type="submit" className="botao botao--secundario"><span>Aplicar filtros</span></button>
        </form>
      </details>
      {fichas.length > 0 ? (
        <div className="atd-fichas">
          <span className="t-rotulo-p text-texto-secundario">Filtros ativos:</span>
          {fichas.map((f) => (
            <Link key={f.rotulo} className="atd-ficha" href={`${base}${queryDaFila(f.semEla, extra)}`}>
              {f.rotulo}
              <Icone nome="x" tamanho={16} />
              <span className="visualmente-oculto">(remover filtro)</span>
            </Link>
          ))}
          <Link className="atd-link" href={`${base}${queryDaFila(semFiltros(consulta), extra)}`}>Limpar filtros</Link>
        </div>
      ) : null}
      {consulta.sla.includes('em-risco') ? <p className="ajuda">{A.notaDoEmRisco}</p> : null}
    </section>
  );
}

const COLUNAS: { rotulo: string; ordem?: Ordem }[] = [
  { rotulo: 'Número', ordem: 'numero' }, { rotulo: 'Assunto' }, { rotulo: 'Estado', ordem: 'estado' },
  { rotulo: 'Prioridade', ordem: 'prioridade' }, { rotulo: ROTULOS_DAS_ORDENS.prazo, ordem: 'prazo' }, { rotulo: 'Responsável' },
];

/** O vazio de cada fila (RF-Q13): Atribuídos a mim aponta a fila do grupo. */
function Vazio({ fila, comFiltros, limpar }: { fila: Fila; comFiltros: boolean; limpar: string }) {
  if (comFiltros) {
    return <EstadoVazio icone="search" titulo="Nenhum registro com estes filtros" texto="Tire um filtro ou limpe todos para ver a fila inteira." acao={<BotaoLink href={limpar}>Limpar filtros</BotaoLink>} />;
  }
  if (fila === 'atribuidos_a_mim') {
    return <EstadoVazio icone="inbox" titulo="Nada atribuído a você" texto="Os registros que você assumir ou receber aparecem aqui." acao={<BotaoLink href={rota('filas.do-meu-grupo')}>Ver a fila do grupo</BotaoLink>} />;
  }
  if (fila === 'minhas_tarefas') {
    return <EstadoVazio icone="inbox" titulo="Nenhuma tarefa sua aberta" texto="As tarefas de incidente, de item e de mudança atribuídas a você aparecem aqui." />;
  }
  return <EstadoVazio icone="inbox" titulo="Nenhum registro aberto na fila" texto="Os registros atribuídos aos seus grupos aparecem aqui, o que vence primeiro no topo." />;
}

export async function ConteudoDaFila({ contexto, fila, grupoId, consulta, semResponsavel, base, legenda }: {
  contexto: ContextoDoAtendimento; fila: Fila; grupoId: number | null; consulta: ConsultaDaFila; semResponsavel: boolean; base: string; legenda: string;
}) {
  const extra: Record<string, string> = semResponsavel ? { responsavel: 'nenhum' } : {};
  let pagina: PaginaApresentada | null = null;
  try {
    const r = await lerPaginaDaFila(contexto, fila, grupoId, consulta, null, semResponsavel);
    if (r.ok) pagina = r.valor;
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('atendimento.fila_falhou', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  }
  const aqui = `${base}${queryDaFila(consulta, extra)}`;
  if (pagina === null) {
    return <EstadoVazio erro icone="circle-alert" titulo="A fila não carregou" texto={A.falhaDaFila} acao={<BotaoLink href={aqui}>Tentar de novo</BotaoLink>} />;
  }
  if (pagina.foraDoGrupo) {
    return <EstadoVazio icone="lock" titulo={A.foraDoGrupo} texto="Só os membros do grupo, e de grupos acima dele, veem esta fila." acao={<BotaoLink href={rota('filas.do-meu-grupo')}>Ver a fila do meu grupo</BotaoLink>} />;
  }
  if (pagina.linhas.length === 0) {
    const comFiltros = fichasDaConsulta(consulta).length > 0;
    return <Vazio fila={fila} comFiltros={comFiltros} limpar={`${base}${queryDaFila(semFiltros(consulta), extra)}`} />;
  }
  const colunas: Coluna[] = COLUNAS.map((c) => (c.ordem
    ? { rotulo: c.rotulo, href: `${base}${queryDaFila(ordenarPor(consulta, c.ordem), extra)}`, aria: ariaSort(consulta, c.ordem) }
    : { rotulo: c.rotulo }));
  return (
    <TabelaDaFila
      key={aqui}
      legenda={legenda}
      colunas={colunas}
      linhasIniciais={comHref(pagina)}
      cursorInicial={pagina.cursor}
      total={pagina.total}
      totalLimitado={pagina.totalLimitado}
      fila={fila}
      grupoId={grupoId}
      consulta={queryDaFila(consulta, extra).slice(1)}
      hrefs={hrefsDosTipos()}
    />
  );
}

export function CabecalhoDaFila({ titulo, aba, resumo, base, consulta, semResponsavel }: {
  titulo: string; aba: AbaDaFila | null; resumo: ResumoDoAtendimento | null; base: string; consulta: ConsultaDaFila; semResponsavel: boolean;
}) {
  return (
    <>
      <div className="atd-cabecalho">
        <h1 className="t-titulo-2" tabIndex={-1}>{titulo}</h1>
        {consulta.tipos.includes('mudanca') ? (
          <div className="acoes"><BotaoLink tipo="primario" href={rota('mudancas.registrar')}>Registrar mudança</BotaoLink></div>
        ) : null}
      </div>
      <Abas atual={aba} resumo={resumo} />
      <Filtros base={base} consulta={consulta} semResponsavel={semResponsavel} />
    </>
  );
}
