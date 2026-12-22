/**
 * TELA-109, só a tarefa de incidente (spec 0024, RF-IN16): cartão do pai,
 * campos, assumir, mover de estado, concluir com as notas e a nota privada
 * (a tarefa não tem resposta ao solicitante, RN-368; o atalho leva ao
 * incidente). Os outros tipos de tarefa continuam "em construção", como quem
 * vê a ITASK sem ler o interno. A guarda vem antes de `params` (RF-Q01).
 */
import Link from 'next/link';
import type { Metadata } from 'next';
import { ProvedorDoIncidente, AcoesDoCabecalho, BotaoAtribuir, type DadosDasAcoes } from '@/components/atendimento/acoes-do-incidente';
import { EditorDeNota } from '@/components/atendimento/editor-de-nota';
import { LinhaDoTempo } from '@/components/atendimento/linha-do-tempo';
import { lerLinhaDoTempo } from '@/lib/casos-de-uso/atendimento/registro';
import { destinosDoMover } from '@/lib/dominio/atendimento/mover';
import { rota } from '@/lib/rotas';
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';
import { Migalhas } from '@/components/ui/migalhas';
import { ConteudoEmConstrucao, metadadosEmConstrucao } from '../../_em-construcao';
import { numeroDaRota } from '../../_numero';
import { sessaoDoAtendimento } from '../../_sessao';

type Props = { params: Promise<{ numero: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await sessaoDoAtendimento();
  return metadadosEmConstrucao((await params).numero, 'tarefa');
}

export default async function Tarefa({ params }: Props) {
  const { sessao, contexto } = await sessaoDoAtendimento();
  const texto = (await params).numero;
  const numero = numeroDaRota(texto, 'tarefa');
  const t = numero.startsWith('ITASK') ? await contexto.dados.atendimento.lerTarefaDeIncidente(numero) : null;
  if (t === null) return <ConteudoEmConstrucao texto={numero} esperada="tarefa" />;

  const [acao, referencias, pagina] = await Promise.all([
    sessao.dados.registros.lerContexto(t.id),
    sessao.dados.atendimento.lerReferenciasDoIncidente('tarefa_incidente'),
    lerLinhaDoTempo(contexto, t.id, 'tudo', null, true),
  ]);
  // Cancelar fica em "Mais ações", como no incidente; reabrir fica para o coordenador em outra leva.
  const possiveis = acao && t.pode_atender ? destinosDoMover(acao, contexto.agora()) : [];
  const destinos = possiveis.filter((d) => d.para !== 'cancelada' && !(t.terminal && !d.habilitado));
  // Sem motivo ativo configurado, o cancelamento não se oferece (RN-118).
  const podeCancelar = referencias.motivosDeCancelamento.length > 0 && possiveis.some((d) => d.para === 'cancelada' && d.habilitado);
  const dados: DadosDasAcoes = {
    tarefaDeIncidente: true,
    id: t.id, numero: t.numero, versao: t.versao, estado: t.estado, terminal: t.terminal, grupoId: t.grupo_id, categoriaId: null,
    filhasAbertas: [], destinos, principal: t.pode_assumir ? 'assumir' : null, podeCancelar, termo: 'tarefa',
    aceitaTarefa: false, referencias, fila: rota('filas.do-meu-grupo'), aqui: rota('tarefa', { numero: t.numero }),
  };

  return (
    <ProvedorDoIncidente dados={dados}>
      <Migalhas itens={[
        { rotulo: 'Filas', href: rota('filas.do-meu-grupo') },
        ...(t.pai ? [{ rotulo: t.pai.numero, mono: true, href: rota('incidente', { numero: t.pai.numero }) }] : []),
        { rotulo: t.numero, mono: true },
      ]} />
      <div className="atd-cabecalho">
        <div className="flex flex-col gap-2 min-w-0">
          <p className="t-mono-m text-texto-secundario">{t.numero}</p>
          <h1 className="t-titulo-2" tabIndex={-1}>{t.titulo}</h1>
          <div className="flex flex-wrap items-center gap-2"><EtiquetaEstado codigo={t.estado} /></div>
        </div>
        {t.pode_atender ? <AcoesDoCabecalho /> : null}
      </div>
      <div className="atd-detalhe">
        <div className="flex flex-col gap-4 min-w-0">
          {t.pai ? (
            <section className="atd-bloco" aria-labelledby="titulo-pai">
              <h2 id="titulo-pai" className="t-titulo-4">Incidente</h2>
              <p className="flex flex-wrap items-center gap-3">
                <Link className="atd-link t-mono-m" href={rota('incidente', { numero: t.pai.numero })}>{t.pai.numero}</Link>
                <span>{t.pai.titulo}</span>
                <EtiquetaEstado codigo={t.pai.estado} />
              </p>
              <p>
                <Link className="atd-link" href={`${rota('incidente', { numero: t.pai.numero })}?aba=atividade&responder=1`}>
                  Responder ao solicitante no {t.pai.numero}
                </Link>
              </p>
            </section>
          ) : null}
          <section className="atd-bloco" aria-labelledby="titulo-descricao">
            <h2 id="titulo-descricao" className="t-titulo-4">Descrição</h2>
            <p className="t-corpo-m atd-quebra">{t.descricao ?? 'Sem descrição.'}</p>
          </section>
          <section aria-labelledby="titulo-notas" className="flex flex-col gap-4">
            <h2 id="titulo-notas" className="t-titulo-4">Notas e mudanças</h2>
            {t.pode_atender ? <EditorDeNota solicitante={null} emCopia={0} somentePrivada /> : null}
            <LinhaDoTempo
              tarefaId={t.id} numero={t.numero} filtro="tudo" itensIniciais={pagina.ok ? pagina.valor.itens : []}
              cursorInicial={pagina.ok ? pagina.valor.cursor : null} vazio="As notas e as mudanças da tarefa aparecem aqui."
            />
          </section>
        </div>
        <aside className="atd-resumo" aria-labelledby="titulo-resumo">
          <h2 id="titulo-resumo" className="t-titulo-4">Resumo</h2>
          <dl>
            <div><dt>Grupo</dt><dd>{t.grupo ?? 'Sem grupo'}</dd></div>
            <div>
              <dt>Responsável</dt>
              <dd className="flex flex-wrap items-center gap-2">{t.responsavel ?? 'Sem responsável'}{t.pode_atender ? <BotaoAtribuir /> : null}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </ProvedorDoIncidente>
  );
}
