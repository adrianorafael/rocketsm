/**
 * TELA-037 Acompanhar o incidente (spec 0025, RF-O15 a RF-O22; quadros
 * 122:13674, 122:13940, 122:14106, 122:14230 e 122:14404). Componente de
 * servidor: o que a pessoa lê sai de `ler_incidente_do_solicitante`, de
 * forma fixa; as ações são as ilhas de `./incidente.tsx`. Texto do banco
 * sai como texto (o React escapa), nunca como HTML.
 */
import { NotaFormatada } from '@/components/portal/conteudo-do-artigo';
import type { IncidenteDoSolicitante } from '@/lib/dados/portal';
import { autorDaMensagem, dataEHoraNoFuso, rotuloDaUrgencia, textoDoPrazo } from '@/lib/dominio/portal/apresentacao';
import { rota } from '@/lib/rotas';
import { BotaoLink } from '@/components/ui/botao';
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';
import { Faixa } from '@/components/ui/faixa';
import { Selo } from '@/components/ui/selo';
import { CaixaDeMensagem, CancelarIncidente, RespostaDaSolucao } from './incidente';

const EM_ATENDIMENTO = new Set(['novo', 'em_atendimento', 'em_espera']);

function Linha({ termo, valor }: { termo: string; valor: string | null }) {
  if (!valor) return null;
  return <div className="flex flex-col gap-1"><dt className="text-texto-secundario">{termo}</dt><dd>{valor}</dd></div>;
}

export function DetalheDoIncidente({ inc, fuso, slug, agora, formatadas }: {
  inc: IncidenteDoSolicitante; fuso: string | null; slug: string; agora: Date;
  /** Ids das notas escritas com formatação (spec 0024, RF-IN14). */
  formatadas: readonly number[];
}) {
  const noFuso = fuso ?? inc.fuso;
  const quando = (iso: string | null) => dataEHoraNoFuso(iso, noFuso);
  const prazo = textoDoPrazo(
    inc.prazo === null ? null : { situacao: inc.prazo.situacao, previstoEm: inc.prazo.previsto_em, aguardandoVoce: inc.prazo.aguardando_voce },
    noFuso, agora,
  );
  const reaberto = inc.reaberturas > 0 && EM_ATENDIMENTO.has(inc.estado);
  const responderAte = quando(inc.resolucao?.responder_ate ?? null);

  return (
    <>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <span className="t-mono-m">{inc.numero}</span>
          <EtiquetaEstado codigo={inc.estado} />
          {inc.demonstracao ? <Selo tom="informacao" icone="info">Demonstração</Selo> : null}
        </div>
        <h1 className="t-titulo-1">{inc.titulo}</h1>
      </div>
      {reaberto ? <Faixa tom="informacao" viva={false}>Você informou que o problema continua. A equipe voltou a atender.</Faixa> : null}
      <div className="flex flex-col lg:flex-row items-start gap-8">
        <div className="flex flex-col gap-6 flex-1 min-w-0 w-full">
          {inc.estado === 'resolvido' && inc.acoes.pode_responder ? (
            <section className="cartao flex flex-col gap-3 p-4" aria-labelledby="foi-resolvido">
              <h2 id="foi-resolvido" className="t-titulo-3">O seu problema foi resolvido?</h2>
              {inc.resolucao?.codigo ? <p className="t-legenda text-texto-secundario">{inc.resolucao.codigo}</p> : null}
              {inc.resolucao?.texto ? <p className="t-corpo-m whitespace-pre-wrap">{inc.resolucao.texto}</p> : null}
              {responderAte ? <p className="t-corpo-m text-texto-secundario">{`Se não responder até ${responderAte}, o registro fecha sozinho.`}</p> : null}
              <RespostaDaSolucao tarefaId={inc.id} versao={inc.versao} />
            </section>
          ) : null}
          {inc.estado === 'fechado' ? (
            <section className="cartao flex flex-col gap-3 p-4" aria-labelledby="encerrado">
              <h2 id="encerrado" className="t-titulo-4">Registro encerrado</h2>
              <p className="t-corpo-m">Este registro foi encerrado e não pode ser reaberto. Se o problema voltou, relate de novo.</p>
              {inc.acoes.pode_relatar_de_novo ? (
                <div><BotaoLink tipo="primario" href={`${rota('portal.relatar-problema', { portal: slug })}?de=${encodeURIComponent(inc.numero)}`}>Relatar de novo</BotaoLink></div>
              ) : null}
            </section>
          ) : null}
          {inc.estado === 'cancelado' ? (
            <section className="cartao flex flex-col gap-2 p-4" aria-labelledby="cancelado">
              <h2 id="cancelado" className="t-titulo-4">Registro cancelado</h2>
              {inc.cancelamento?.motivo ? <p className="t-corpo-m">{`Motivo: ${inc.cancelamento.motivo}`}</p> : null}
              {inc.cancelamento?.observacao ? <p className="t-corpo-m whitespace-pre-wrap">{inc.cancelamento.observacao}</p> : null}
            </section>
          ) : null}
          {inc.descricao ? (
            <section className="flex flex-col gap-2" aria-labelledby="descricao">
              <h2 id="descricao" className="t-titulo-4">Descrição</h2>
              <p className="t-corpo-m whitespace-pre-wrap">{inc.descricao}</p>
            </section>
          ) : null}
          <section className="flex flex-col gap-3" aria-labelledby="conversa">
            <h2 id="conversa" className="t-titulo-3">Conversa com o atendimento</h2>
            {inc.notas.length === 0 ? (
              <p className="t-corpo-m text-texto-secundario">Nenhuma mensagem ainda.</p>
            ) : (
              <ol className="conversa">
                {inc.notas.map((n) => (
                  <li key={n.id} className={n.autor === 'voce' ? 'mensagem-da-conversa de-voce' : 'mensagem-da-conversa'}>
                    <span className="t-legenda text-texto-secundario">
                      {[autorDaMensagem(n.autor, n.nome), quando(n.criado_em), n.editada ? 'editada' : null].filter(Boolean).join(' · ')}
                    </span>
                    {formatadas.includes(n.id) ? <div className="corpo-nota--formatado"><NotaFormatada texto={n.corpo} /></div> : <span className="t-corpo-m">{n.corpo}</span>}
                  </li>
                ))}
              </ol>
            )}
            {inc.acoes.pode_escrever ? <CaixaDeMensagem tarefaId={inc.id} /> : null}
          </section>
          {inc.andamento.length > 0 ? (
            <section className="flex flex-col gap-3" aria-labelledby="andamento">
              <h2 id="andamento" className="t-titulo-3">Andamento</h2>
              <ol className="flex flex-col gap-2">
                {inc.andamento.map((a, i) => (
                  <li key={`${a.criado_em}-${i}`} className="flex flex-col gap-0 py-2 border-b border-borda-sutil last:border-b-0">
                    <span className="t-corpo-m">{a.texto}</span>
                    <span className="t-legenda text-texto-secundario">{quando(a.criado_em)}</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </div>
        <aside className="cartao flex flex-col gap-4 p-4 w-full lg:w-(--layout-coluna-lateral) flex-none" aria-labelledby="resumo-do-incidente">
          <h2 id="resumo-do-incidente" className="t-titulo-4">Resumo</h2>
          {prazo ? <p className="t-corpo-m">{prazo}</p> : null}
          <dl className="flex flex-col gap-3 t-corpo-m">
            <Linha termo="Aberto em" valor={quando(inc.criado_em)} />
            <Linha termo="Serviço" valor={inc.servico} />
            <Linha termo="Urgência" valor={rotuloDaUrgencia(inc.urgencia)} />
          </dl>
          {inc.equipe ? <p className="t-corpo-m">{`Com a equipe ${inc.equipe}`}</p> : null}
          {inc.responsavel ? <p className="t-corpo-m">{`Responsável: ${inc.responsavel}`}</p> : null}
          {inc.acoes.pode_cancelar ? <CancelarIncidente tarefaId={inc.id} versao={inc.versao} numero={inc.numero} /> : null}
        </aside>
      </div>
    </>
  );
}
