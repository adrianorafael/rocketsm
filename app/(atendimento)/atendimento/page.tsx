/**
 * TELA-100 Visão geral do agente (spec 0023, RF-Q07): o aviso do que vence
 * na próxima hora, os cinco indicadores (cada um link para a fila já
 * filtrada; "Aprovações pendentes" sem destino nesta leva, divergência 4) e
 * os três blocos, cada um em `Suspense` próprio: o bloco que falha mostra só
 * o próprio erro com "Tentar de novo" (H9), e o vazio explica o que
 * apareceria ali (H10). A guarda vem antes de tudo (RF-Q01).
 */
import Link from 'next/link';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { comHref } from '@/components/atendimento/pagina-da-fila';
import { lerPaginaDaFila } from '@/lib/casos-de-uso/atendimento/fila';
import { CONSULTA_PADRAO, queryDaFila, type ConsultaDaFila, type Fila } from '@/lib/dominio/atendimento/fila';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { primeiroNome } from '@/lib/dominio/portal/apresentacao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Esqueleto } from '@/components/ui/esqueleto';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { resumoDoAtendimento, sessaoDoAtendimento } from '../_sessao';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDoAtendimento();
  return { title: 'Atendimento' };
}

/** Linhas de cada bloco (RF-Q07). */
const LINHAS_DO_BLOCO = 5;

function contagem(n: number): string {
  return n > 1000 ? 'mais de 1.000' : n.toLocaleString('pt-BR');
}

type Bloco = { titulo: string; fila: Fila; consulta: ConsultaDaFila; base: string; vazio: string; nota?: string };

async function ConteudoDoBloco({ bloco }: { bloco: Bloco }) {
  const { contexto } = await sessaoDoAtendimento();
  let linhas: ReturnType<typeof comHref> | null = null;
  try {
    const r = await lerPaginaDaFila(contexto, bloco.fila, null, bloco.consulta, null);
    if (r.ok) linhas = comHref(r.valor).slice(0, LINHAS_DO_BLOCO);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('atendimento.bloco_falhou', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  }
  if (linhas === null) {
    return <EstadoVazio erro icone="circle-alert" titulo="Este bloco não carregou" texto={A.falhaDaLeitura} acao={<BotaoLink href={rota('atendimento')}>Tentar de novo</BotaoLink>} />;
  }
  if (linhas.length === 0) return <p className="t-corpo-m text-texto-secundario">{bloco.vazio}</p>;
  return (
    <ul>
      {linhas.map((l) => (
        <li key={l.id}>
          <Link className="atd-link t-mono-m" href={l.href}>{l.numero}</Link>
          <span className="t-corpo-m">{l.titulo}</span>
          {l.relogio ? (
            <span className={`etiqueta tom-${l.relogio.tom}`}><Icone nome={l.relogio.icone} tamanho={16} />{l.relogio.texto}</span>
          ) : <span className="t-rotulo-p text-texto-secundario">{A.slaIndisponivel}</span>}
        </li>
      ))}
    </ul>
  );
}

function BlocoDoPainel({ bloco, id }: { bloco: Bloco; id: string }) {
  return (
    <section className="atd-bloco" aria-labelledby={id}>
      <div className="flex items-center justify-between gap-2">
        <h2 id={id} className="t-titulo-4">{bloco.titulo}</h2>
        <Link className="atd-link" href={`${bloco.base}${queryDaFila(bloco.consulta)}`}>
          Ver todos<span className="visualmente-oculto"> de {bloco.titulo}</span>
        </Link>
      </div>
      {bloco.nota ? <p className="ajuda">{bloco.nota}</p> : null}
      <Suspense fallback={<Esqueleto cartoes={2} rotulo={`Carregando ${bloco.titulo}`} cabecalho={<></>} />}>
        <ConteudoDoBloco bloco={bloco} />
      </Suspense>
    </section>
  );
}

function Indicador({ rotulo, valor, href }: { rotulo: string; valor: string; href?: string }) {
  const corpo = (
    <>
      <span className="numero">{valor}</span>
      <span className="t-rotulo-p text-texto-secundario">{rotulo}</span>
    </>
  );
  return href ? <Link className="atd-indicador" href={href}>{corpo}</Link> : <div className="atd-indicador">{corpo}</div>;
}

async function AprovacoesPendentes() {
  const { sessao } = await sessaoDoAtendimento();
  const r = await sessao.dados.catalogo.minhasAprovacoes().catch(() => null);
  return <Indicador rotulo="Aprovações pendentes" valor={r && r.ok ? contagem(r.valor.length) : 'Não disponível'} href={rota('aprovacoes')} />;
}

export default async function VisaoGeral() {
  const { nomePessoa } = await sessaoDoAtendimento();
  const resumo = await resumoDoAtendimento();
  const doGrupo = rota('filas.do-meu-grupo');
  const atribuidos = rota('filas.atribuidos-a-mim');
  const tarefas = rota('filas.minhas-tarefas');
  const blocos: Bloco[] = [
    { titulo: 'O que vence primeiro', fila: 'atribuidos_a_mim', consulta: CONSULTA_PADRAO, base: atribuidos, vazio: 'Os registros atribuídos a você aparecem aqui, o que vence primeiro no topo.' },
    { titulo: 'SLA em risco', fila: 'do_meu_grupo', consulta: { ...CONSULTA_PADRAO, sla: ['em-risco'] }, base: doGrupo, vazio: 'Os registros do seu grupo que passaram de 75% do prazo aparecem aqui.', nota: A.notaDoEmRisco },
    { titulo: 'Minhas tarefas', fila: 'minhas_tarefas', consulta: CONSULTA_PADRAO, base: tarefas, vazio: 'As tarefas atribuídas a você aparecem aqui.' },
  ];
  const titulo = nomePessoa ? `Seu dia, ${primeiroNome(nomePessoa)}` : 'Seu dia';
  return (
    <>
      <div className="atd-cabecalho">
        <h1 className="t-titulo-2" tabIndex={-1}>{titulo}</h1>
      </div>
      {resumo && resumo.vencem_na_proxima_hora > 0 ? (
        <Faixa tom="alerta" acao={<Link className="atd-link" href={doGrupo}>Ver a fila</Link>}>
          {resumo.vencem_na_proxima_hora === 1 ? '1 registro vence na próxima hora' : `${contagem(resumo.vencem_na_proxima_hora)} registros vencem na próxima hora`}
        </Faixa>
      ) : null}
      <section aria-labelledby="titulo-indicadores" className="flex flex-col gap-3">
        <h2 id="titulo-indicadores" className="visualmente-oculto">Indicadores</h2>
        {resumo ? (
          <div className="atd-indicadores">
            <Indicador rotulo="Vencem na próxima hora" valor={contagem(resumo.vencem_na_proxima_hora)} href={doGrupo} />
            <Indicador rotulo="Com SLA violado" valor={contagem(resumo.sla_violado)} href={`${doGrupo}${queryDaFila({ ...CONSULTA_PADRAO, sla: ['violado'] })}`} />
            <Indicador rotulo="Atribuídos a mim" valor={contagem(resumo.atribuidos_a_mim)} href={atribuidos} />
            <Indicador rotulo="Minhas tarefas abertas" valor={contagem(resumo.minhas_tarefas)} href={tarefas} />
            <Suspense fallback={<Indicador rotulo="Aprovações pendentes" valor="..." />}>
              <AprovacoesPendentes />
            </Suspense>
          </div>
        ) : (
          <EstadoVazio erro icone="circle-alert" titulo="Os indicadores não carregaram" texto={A.falhaDaLeitura} acao={<BotaoLink href={rota('atendimento')}>Tentar de novo</BotaoLink>} />
        )}
      </section>
      <div className="atd-blocos">
        {blocos.map((b, i) => <BlocoDoPainel key={b.titulo} bloco={b} id={`bloco-${i}`} />)}
      </div>
    </>
  );
}
