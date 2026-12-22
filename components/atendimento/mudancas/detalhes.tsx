/** Aba Detalhes da TELA-108 (spec 0026, RF-MU17 e RF-MU25): só leitura; a edição é `EditarDetalhes`. */
import Link from 'next/link';
import type { MudancaDoAtendimento } from '@/lib/dados/mudancas';
import {
  CHAVES_DO_QUESTIONARIO, PERGUNTAS_DE_RISCO, periodoCurto, somaDoRisco, textoDaJanela, textoDaSobreposicao, textoDoCongelamento, textoDosConflitosOcultos,
} from '@/lib/dominio/mudancas/tela';
import type { ContextoDeMudanca } from '@/lib/dominio/mudancas/guardas';
import { rota } from '@/lib/rotas';

export type ComCabecalho = Extract<MudancaDoAtendimento, { visao: 'aprovador' | 'completa' }>;

function Texto({ rotulo, valor }: { rotulo: string; valor: string | null | undefined }) {
  return valor ? <div className="largo"><dt>{rotulo}</dt><dd>{valor}</dd></div> : null;
}

export function criticidadeDoPrincipal(m: ComCabecalho): string | null {
  return m.servicos.find((s) => s.principal)?.criticidade ?? null;
}

export function DetalhesDaMudanca({ m, motivoSemEdicao }: { m: ComCabecalho; motivoSemEdicao: string | null }) {
  const d = m.mudanca;
  const respostas = d.respostas_risco ?? {};
  const soma = somaDoRisco(respostas, criticidadeDoPrincipal(m));
  const modelo = m.visao === 'completa' ? m.modelo : null;
  return (
    <>
      {motivoSemEdicao ? <p className="ajuda">{motivoSemEdicao}</p> : null}
      <dl className="definicoes">
        <Texto rotulo="Descrição" valor={m.descricao} />
        <Texto rotulo="Justificativa" valor={d.justificativa} />
        <div className="largo"><dt>Janela planejada</dt><dd>{textoDaJanela(d.janela_inicio, d.janela_fim)}</dd></div>
        <div className="largo"><dt>Serviços</dt><dd>{m.servicos.length === 0 ? 'Nenhum serviço' : m.servicos.map((s) => (s.principal ? `${s.nome} (principal)` : s.nome)).join(', ')}</dd></div>
        {modelo ? <div className="largo"><dt>Modelo</dt><dd>{modelo.nome}</dd></div> : null}
        <Texto rotulo="Plano de implementação" valor={d.plano_implementacao} />
        <Texto rotulo="Plano de teste" valor={d.plano_teste} />
        <Texto rotulo="Plano de reversão" valor={d.plano_reversao} />
        {d.tempo_reversao_minutos !== null ? <div><dt>Tempo de reversão</dt><dd>{`${d.tempo_reversao_minutos} min`}</dd></div> : null}
        <Texto rotulo="Justificativa de não testar" valor={d.justificativa_sem_teste} />
        <Texto rotulo="Justificativa da emergência" valor={d.justificativa_emergencia} />
        <Texto rotulo="Ciente do conflito" valor={d.justificativa_conflito} />
        <Texto rotulo="Aceite fora do prazo" valor={d.justificativa_fora_do_prazo} />
        <Texto rotulo="Justificativa do início antecipado" valor={d.justificativa_inicio} />
        <Texto rotulo="Justificativa do risco elevado" valor={d.justificativa_risco} />
        <Texto rotulo="Exceção de congelamento" valor={d.excecao_congelamento} />
        <Texto rotulo="Motivo da reversão" valor={d.motivo_reversao} />
        <Texto rotulo="Observações do resultado" valor={d.licoes} />
        <Texto rotulo="Revisão pós-implementação" valor={d.revisao_pos_implementacao} />
      </dl>
      <section className="atd-bloco" aria-labelledby="titulo-risco">
        <h3 id="titulo-risco" className="t-titulo-4">Risco</h3>
        {soma === null ? <p className="t-corpo-m">O questionário de risco não foi respondido.</p> : (
          <>
            <p className="t-rotulo-m">{soma}</p>
            <dl className="definicoes">
              {CHAVES_DO_QUESTIONARIO.map((c) => (
                <div key={c}><dt>{PERGUNTAS_DE_RISCO[c].rotulo}</dt><dd>{(PERGUNTAS_DE_RISCO[c].opcoes as Record<string, string>)[String(respostas[c])] ?? 'Sem resposta'}</dd></div>
              ))}
            </dl>
          </>
        )}
      </section>
    </>
  );
}

export function ConflitosECongelamento({ m, contexto }: { m: Extract<MudancaDoAtendimento, { visao: 'completa' }>; contexto: ContextoDeMudanca }) {
  const g = contexto.congelamento;
  return (
    <section className="atd-bloco" aria-labelledby="titulo-conflitos">
      <h3 id="titulo-conflitos" className="t-titulo-4">Conflitos e congelamento</h3>
      {m.conflitos.length === 0 && m.conflitos_ocultos === 0 && !g ? <p className="t-corpo-m">Sem conflito e fora de congelamento.</p> : null}
      <ul className="flex flex-col gap-2">
        {m.conflitos.map((c) => (
          <li key={c.id} className="t-corpo-m">
            <Link className="atd-link t-mono-m" href={rota('mudanca', { numero: c.numero })}>{c.numero}</Link>{` ${c.titulo}: `}
            {c.janela_inicio && c.janela_fim
              ? `${periodoCurto(c.janela_inicio, c.janela_fim)}${c.sobreposicao_minutos ? `, ${textoDaSobreposicao(c.sobreposicao_minutos)}` : ''}`
              : 'abra o calendário para ver a janela.'}
          </li>
        ))}
      </ul>
      {m.conflitos_ocultos > 0 ? <p className="t-corpo-m">{textoDosConflitosOcultos(m.conflitos_ocultos)}</p> : null}
      {g ? <p className="t-corpo-m">{textoDoCongelamento(g.nome, g.inicio, g.fim)}{contexto.excecaoCongelamento ? ' Há exceção concedida.' : ''}</p> : null}
    </section>
  );
}
