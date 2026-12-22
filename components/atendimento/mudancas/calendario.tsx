/**
 * Conteúdo da TELA-110 (spec 0026, RF-MU30 a RF-MU34; Server Component). Cada
 * mudança traz número, título, janela, estado por texto e ícone e, em
 * conflito, ícone e a palavra "Em conflito"; o congelamento é uma faixa com
 * nome e período. Os filtros são um formulário GET: tudo mora na URL.
 */
import Link from 'next/link';
import type { ContextoDoAtendimento } from '@/lib/casos-de-uso/atendimento/fila';
import { lerCalendarioDoAtendimento } from '@/lib/casos-de-uso/mudancas/atendimento';
import type { CalendarioDoAtendimento } from '@/lib/dados/mudancas';
import type { ReferenciasDeMudanca } from '@/lib/dados/referencias-de-mudanca';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { FUSO_DO_CALENDARIO, meiaNoiteNoFuso, type PedidoDoCalendario } from '@/lib/dominio/mudancas/calendario';
import { janelasSobrepoem } from '@/lib/dominio/mudancas/janela';
import { RISCOS } from '@/lib/dominio/mudancas/risco';
import { campoDeBrasilia, diaCurto, periodoCurto, ROTULOS_DA_VARIANTE, ROTULOS_DO_RISCO, textoDaSobreposicao } from '@/lib/dominio/mudancas/tela';
import { estadoDe } from '@/lib/dominio/portal/apresentacao';
import { ESTADOS, VARIANTES_DE_MUDANCA } from '@/lib/dominio/registros/tipos';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import type { Sessao } from '@/lib/sessao';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { Selo } from '@/components/ui/selo';
import { CompararConflito, type LadoDoPar } from './comparar';

const DIA = 86_400_000;
type Mudanca = CalendarioDoAtendimento['mudancas'][number];

/** `AAAA-MM-DD` em Brasília. */
const chaveDoDia = (d: Date) => campoDeBrasilia(d).slice(0, 10);

function parametrosDe(p: PedidoDoCalendario, mudar: Record<string, string | null>): string {
  const q = new URLSearchParams();
  q.set('de', chaveDoDia(p.de));
  if (p.ate.getTime() - p.de.getTime() > 7 * DIA) q.set('ate', chaveDoDia(p.ate));
  if (p.visao === 'lista') q.set('visao', 'lista');
  for (const [nome, valores] of [['servico', p.filtros.servicos], ['grupo', p.filtros.grupos], ['tipo', p.filtros.tipos], ['risco', p.filtros.riscos], ['estado', p.filtros.estados]] as const) {
    for (const v of valores ?? []) q.append(nome, String(v));
  }
  for (const [nome, valor] of Object.entries(mudar)) {
    if (valor === null) q.delete(nome);
    else q.set(nome, valor);
  }
  const texto = q.toString();
  return `${rota('mudancas.calendario')}${texto ? `?${texto}` : ''}`;
}

function diasDoPedido(p: PedidoDoCalendario): Date[] {
  const dias: Date[] = [];
  let atual = p.de;
  while (atual < p.ate && dias.length < 93) {
    dias.push(atual);
    const [ano, mes, dia] = chaveDoDia(atual).split('-').map(Number) as [number, number, number];
    atual = meiaNoiteNoFuso(ano, mes, dia + 1, FUSO_DO_CALENDARIO);
  }
  return dias;
}

const nomeDoDia = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO_DO_CALENDARIO, weekday: 'long', day: '2-digit', month: '2-digit' });
const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function Cartao({ m, refs, pares }: { m: Mudanca; refs: ReferenciasDeMudanca; pares: readonly string[] }) {
  const grupo = refs.grupos.find((g) => g.id === m.grupo_id)?.nome ?? 'Sem grupo';
  const emConflito = m.conflito === true || pares.length > 0;
  return (
    <li className="atd-bloco">
      <p className="flex flex-wrap items-center gap-2">
        <Link className="atd-link t-mono-m" href={rota('mudanca', { numero: m.numero })}>{m.numero}</Link>
        <EtiquetaEstado codigo={m.estado} />
        {emConflito ? <Selo tom="alerta" icone="triangle-alert">Em conflito</Selo> : null}
      </p>
      <p className="t-corpo-m">{m.titulo}</p>
      <p className="t-rotulo-p text-texto-secundario">
        {`${periodoCurto(m.janela_inicio, m.janela_fim)}. ${grupo}. ${ROTULOS_DA_VARIANTE[m.variante]}${m.risco ? `. ${ROTULOS_DO_RISCO[m.risco]}` : ''}`}
      </p>
      {pares.length > 0 ? <p className="t-rotulo-p">{`Conflito com ${pares.join(', ')}`}</p> : null}
      {m.conflito_oculto ? <p className="t-rotulo-p">Em conflito com uma mudança que você não pode ver.</p> : null}
    </li>
  );
}

function Filtros({ pedido, refs }: { pedido: PedidoDoCalendario; refs: ReferenciasDeMudanca }) {
  const f = pedido.filtros;
  const ativos = [f.servicos, f.grupos, f.tipos, f.riscos, f.estados].filter((x) => x && x.length > 0).length;
  const campo = (id: string, rotulo: string, nome: string, opcoes: [string, string][], valor: readonly (string | number)[] | undefined) => (
    <div className="campo">
      <label className="campo-rotulo" htmlFor={id}>{rotulo}</label>
      <select id={id} name={nome} multiple className="controle" defaultValue={(valor ?? []).map(String)} size={4}>
        {opcoes.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
      </select>
    </div>
  );
  return (
    <details className="atd-bloco" open={ativos > 0}>
      <summary className="atd-resumo t-rotulo-m">{ativos > 0 ? `Filtros (${ativos} em uso)` : 'Filtros'}</summary>
      <form action={rota('mudancas.calendario')} method="get" className="atd-filtros">
        <input type="hidden" name="de" value={chaveDoDia(pedido.de)} />
        {pedido.visao === 'lista' ? <input type="hidden" name="visao" value="lista" /> : null}
        {campo('f-servico', 'Serviço', 'servico', refs.servicos.map((s) => [String(s.id), s.nome]), f.servicos)}
        {campo('f-grupo', 'Grupo', 'grupo', refs.grupos.map((g) => [String(g.id), g.nome]), f.grupos)}
        {campo('f-tipo', 'Tipo', 'tipo', VARIANTES_DE_MUDANCA.map((v) => [v, ROTULOS_DA_VARIANTE[v]]), f.tipos)}
        {campo('f-risco', 'Risco', 'risco', RISCOS.map((r) => [r, ROTULOS_DO_RISCO[r]]), f.riscos)}
        {campo('f-estado', 'Estado', 'estado', ESTADOS.mudanca.map((e) => [e, estadoDe(e).rotulo]), f.estados)}
        <Botao type="submit" tipo="secundario">Aplicar filtros</Botao>
        {ativos > 0 ? <BotaoLink tipo="terciario" href={parametrosDe({ ...pedido, filtros: {} }, {})}>Limpar filtros</BotaoLink> : null}
      </form>
    </details>
  );
}

export async function CalendarioDeMudancas({ sessao, contexto, pedido }: { sessao: Sessao; contexto: ContextoDoAtendimento; pedido: PedidoDoCalendario }) {
  const gestor = sessao.autorizacao.papeis.includes('gestor_de_mudancas');
  let cal: CalendarioDoAtendimento;
  let refs: ReferenciasDeMudanca;
  let recusa: string | null = null;
  try {
    const [r, lidas] = await Promise.all([
      lerCalendarioDoAtendimento({ dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: contexto.agora }, pedido),
      sessao.dados.mudancas.lerReferencias(sessao.usuarioId, gestor),
    ]);
    if (!r.ok) recusa = r.erro.message;
    cal = r.ok ? r.valor : { mudancas: [], pares: [], congelamentos: [] };
    refs = lidas;
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('mudancas.calendario_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return (
      <EstadoVazio erro icone="circle-alert" titulo="O calendário não carregou" texto="Tente de novo em instantes."
        acao={<BotaoLink href={parametrosDe(pedido, {})}>Tentar de novo</BotaoLink>} />
    );
  }

  if (recusa) return <Faixa tom="critico">{recusa}</Faixa>;

  const porId = new Map(cal.mudancas.map((m) => [m.id, m]));
  const ordenadas = [...cal.mudancas].sort((a, b) => a.janela_inicio.getTime() - b.janela_inicio.getTime() || a.id - b.id);
  const paresDe = (id: number) => cal.pares.flatMap((p) => (p.a === id ? [p.b] : p.b === id ? [p.a] : []))
    .flatMap((x) => (porId.get(x) ? [porId.get(x)!.numero] : []));
  const dias = diasDoPedido(pedido);
  const emDia = (m: Mudanca) => chaveDoDia(m.janela_inicio < pedido.de ? pedido.de : m.janela_inicio);
  const congelamentosDe = (dia: Date, fim: Date) => cal.congelamentos.filter((c) => janelasSobrepoem({ inicio: dia, fim }, { inicio: c.inicio, fim: c.fim }));
  const emConflito = cal.mudancas.filter((m) => m.conflito === true || m.conflito_oculto === true || paresDe(m.id).length > 0).length;
  const lado = (m: Mudanca): LadoDoPar => ({
    numero: m.numero, titulo: m.titulo, janela: periodoCurto(m.janela_inicio, m.janela_fim),
    podeReagendar: m.estado === 'agendada' && (gestor || refs.gruposDaPessoa.some((g) => g.id === m.grupo_id)),
  });
  const semana = 7 * DIA;
  const desloca = (ms: number) => parametrosDe(pedido, { de: chaveDoDia(new Date(pedido.de.getTime() + ms)), ate: null });
  const periodo = `De ${diaCurto(pedido.de)} a ${diaCurto(new Date(pedido.ate.getTime() - 1))}`;
  const total = cal.mudancas.length;

  return (
    <div className="flex flex-col gap-4">
      <p className="t-corpo-m" role="status">
        {`${periodo}. ${total === 1 ? '1 mudança' : `${total} mudanças`}, ${emConflito === 1 ? '1 em conflito' : `${emConflito} em conflito`}. Horário de Brasília.`}
      </p>
      <nav className="atd-fichas" aria-label="Período e visão">
        <Link className="atd-ficha" href={desloca(-semana)}>Semana anterior</Link>
        <Link className="atd-ficha" href={parametrosDe(pedido, { de: null, ate: null })}>Hoje</Link>
        <Link className="atd-ficha" href={desloca(semana)}>Próxima semana</Link>
        <Link className="atd-ficha" href={parametrosDe(pedido, { visao: null })} aria-current={pedido.visao === 'semana' ? 'page' : undefined}>Semana</Link>
        <Link className="atd-ficha" href={parametrosDe(pedido, { visao: 'lista' })} aria-current={pedido.visao === 'lista' ? 'page' : undefined}>Lista</Link>
      </nav>
      <Filtros pedido={pedido} refs={refs} />
      {cal.pares.length > 0 ? (
        <section className="atd-bloco" aria-labelledby="titulo-conflitos">
          <h2 id="titulo-conflitos" className="t-titulo-4">Conflitos</h2>
          <ul>
            {cal.pares.map(({ a, b }) => {
              const x = porId.get(a);
              const y = porId.get(b);
              if (!x || !y) return null;
              const minutos = Math.round((Math.min(x.janela_fim.getTime(), y.janela_fim.getTime()) - Math.max(x.janela_inicio.getTime(), y.janela_inicio.getTime())) / 60_000);
              const comuns = x.servicos.filter((s) => y.servicos.includes(s)).map((s) => refs.servicos.find((r) => r.id === s)?.nome ?? `Serviço ${s}`);
              return (
                <li key={`${a}-${b}`}>
                  <CompararConflito a={lado(x)} b={lado(y)} servicos={comuns.join(', ') || 'não informado'} sobreposicao={`As duas janelas ${textoDaSobreposicao(Math.max(minutos, 0))}.`} />
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
      {total === 0 ? (
        <EstadoVazio icone="clock" titulo={pedido.visao === 'semana' ? 'Nenhuma mudança nesta semana.' : 'Nenhuma mudança neste período.'}
          texto="Mude o período ou os filtros." acao={<BotaoLink href={rota('mudancas.registrar')}>Registrar mudança</BotaoLink>} />
      ) : null}
      {pedido.visao === 'lista' ? (
        total > 0 ? (
          <ol className="flex flex-col gap-3" aria-label="Mudanças do período">
            {ordenadas.map((m) => <Cartao key={m.id} m={m} refs={refs} pares={paresDe(m.id)} />)}
          </ol>
        ) : null
      ) : (
        <div className="flex flex-col gap-4">
          {dias.map((dia, i) => {
            const fim = dias[i + 1] ?? pedido.ate;
            const doDia = ordenadas.filter((m) => emDia(m) === chaveDoDia(dia));
            const gelo = congelamentosDe(dia, fim);
            return (
              <section key={chaveDoDia(dia)} className="flex flex-col gap-2" aria-labelledby={`dia-${chaveDoDia(dia)}`}>
                <h2 id={`dia-${chaveDoDia(dia)}`} className="t-titulo-4">{maiuscula(nomeDoDia.format(dia))}</h2>
                {gelo.map((c) => (
                  <p key={c.id} className="faixa tom-informacao"><Icone nome="lock" /><span>{`Congelamento: ${c.nome}, ${diaCurto(c.inicio)} a ${diaCurto(c.fim)}${c.todos_servicos ? '' : ' (alguns serviços)'}.`}</span></p>
                ))}
                {doDia.length === 0 ? <p className="t-rotulo-p text-texto-secundario">Nenhuma mudança.</p> : (
                  <ol className="flex flex-col gap-2">{doDia.map((m) => <Cartao key={m.id} m={m} refs={refs} pares={paresDe(m.id)} />)}</ol>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
