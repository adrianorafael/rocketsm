'use client';
/**
 * TELA-219 (spec 0033, RF-PS06 a RF-PS08): a definição de SLA. A meta é
 * número e unidade; o exemplo de vencimento sai da porta TypeScript do
 * relógio (`somarMinutosUteis`), no fuso do calendário escolhido. Com
 * relógios na definição, o aviso de versão aparece antes de salvar. Os
 * campos ficam com o que a pessoa digitou quando o servidor recusa
 * (`onSubmit` com `preventDefault`, nunca `<form action>`).
 */
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition, type FormEvent } from 'react';
import { salvarDefinicaoSla } from '@/app/_acoes/configuracao';
import {
  MENSAGENS_DO_SLA as T, METRICAS_DE_SLA, metaNoFormulario, minutosDaMeta, nivelDoTipo, PRIORIDADES_DE_SLA, ROTULOS_DAS_METRICAS,
  ROTULOS_DOS_TIPOS, TIPOS_DE_SLA, UNIDADES_DA_META, vencimentoDeExemplo, type MetricaDeSla, type TipoDeSla, type UnidadeDaMeta,
} from '@/lib/dominio/configuracao/sla';
import type { Calendario } from '@/lib/dominio/sla/calendario';
import { Botao } from '@/components/ui/botao';
import { Selecao } from '@/components/ui/selecao';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export type CalendarioDaTela = Calendario & { id: number; nome: string; ativo: boolean };
export type DefinicaoDaTela = {
  id: number; atualizadoEm: string; nome: string; tipo: string; metrica: string; prioridade: string | null; minutos: number;
  calendarioId: number; pausaEmEspera: boolean; alertas: number[]; reatribuir: boolean; ativo: boolean; temRelogios: boolean; relogiosEmCurso: number;
  padraoItil: boolean;
};

const ROTULOS_DAS_UNIDADES: Record<UnidadeDaMeta, string> = { minutos: 'Minutos', horas: 'Horas', dias: 'Dias' };

function dataEHora(d: Date, fuso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, dateStyle: 'short', timeStyle: 'short' }).format(d);
}

export function FormularioDeDefinicao({ definicao, calendarios, agora, volta, voltaDoSalvar }: {
  definicao: DefinicaoDaTela | null; calendarios: CalendarioDaTela[]; agora: string; volta: string; voltaDoSalvar: string;
}) {
  const router = useRouter();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [erros, setErros] = useState<Partial<Record<string, string>>>({});
  const [pendente, iniciar] = useTransition();
  const inicial = metaNoFormulario(definicao?.minutos ?? 480);
  const [tipo, setTipo] = useState<string>(definicao?.tipo ?? 'incidente');
  const [numero, setNumero] = useState(String(inicial.numero));
  const [unidade, setUnidade] = useState<UnidadeDaMeta>(inicial.unidade);
  const [calendarioId, setCalendarioId] = useState(String(definicao?.calendarioId ?? calendarios.find((c) => c.ativo)?.id ?? ''));

  const opcoesDeCalendario = calendarios.filter((c) => c.ativo || c.id === definicao?.calendarioId);
  const exemplo = useMemo(() => {
    const cal = calendarios.find((c) => String(c.id) === calendarioId);
    const minutos = minutosDaMeta(Number(numero), unidade);
    if (!cal || minutos === null) return null;
    const inicio = new Date(agora);
    const fim = vencimentoDeExemplo(cal, inicio, minutos);
    return fim ? `Aberto em ${dataEHora(inicio, cal.fuso)}, vence em ${dataEHora(fim, cal.fuso)} (${cal.fuso}).` : 'O calendário escolhido não tem expediente.';
  }, [agora, calendarioId, calendarios, numero, unidade]);

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    setMensagem(null);
    setErros({});
    iniciar(async () => {
      const r = await salvarDefinicaoSla(null, fd);
      if (!r.ok) { setErros(r.campos ?? {}); setMensagem(mensagemDaRecusa(r)); return; }
      if (definicao === null || r.valor.id !== definicao.id) { router.push(voltaDoSalvar); return; }
      setMensagem({ tom: 'sucesso', texto: T.definicaoSalva });
      router.refresh();
    });
  }

  const erro = (campo: string) => (erros[campo] ? <p className="erro-campo" id={`erro-${campo}`}>{erros[campo]}</p> : null);

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      {definicao?.temRelogios ? <p className="cartao cartao-p t-corpo-m">{`${T.versionamento} ${T.relogiosNaVersao(definicao.relogiosEmCurso)}`}</p> : null}
      <form className="flex flex-col gap-4 cartao cartao-p" noValidate onSubmit={enviar}>
        {definicao ? (
          <>
            <input type="hidden" name="id" value={definicao.id} />
            <input type="hidden" name="atualizadoEm" value={definicao.atualizadoEm} />
          </>
        ) : null}
        <div className="campo">
          <label className="campo-rotulo" htmlFor="sla-nome">Nome</label>
          <input id="sla-nome" name="nome" className="controle" maxLength={120} defaultValue={definicao?.nome ?? ''} aria-invalid={erros.nome ? true : undefined} />
          {erro('nome')}
        </div>
        {definicao ? (
          <>
            <input type="hidden" name="tipo" value={definicao.tipo} />
            <input type="hidden" name="metrica" value={definicao.metrica} />
            <p className="t-corpo-m">{`Tipo de registro: ${ROTULOS_DOS_TIPOS[definicao.tipo as TipoDeSla] ?? definicao.tipo}. Métrica: ${ROTULOS_DAS_METRICAS[definicao.metrica as MetricaDeSla] ?? definicao.metrica}. Os dois não mudam na edição.`}</p>
          </>
        ) : (
          <Selecao
            id="sla-tipo" rotulo="Tipo de registro" nome="tipo" valor={tipo}
            opcoes={TIPOS_DE_SLA.map((t): [string, string] => [t, ROTULOS_DOS_TIPOS[t]])} aoMudar={(e) => setTipo(e.target.value)}
          />
        )}
        <p className="ajuda">{`Nível do relógio: ${nivelDoTipo(tipo as TipoDeSla) === 'pedido' ? 'registro' : 'tarefa'}.`}</p>
        {definicao ? null : (
          <Selecao id="sla-metrica" rotulo="Métrica" nome="metrica" valor="resolucao"
            opcoes={METRICAS_DE_SLA.map((m): [string, string] => [m, ROTULOS_DAS_METRICAS[m]])} />
        )}
        <Selecao id="sla-prioridade" rotulo="Prioridade" nome="prioridade" valor={definicao?.prioridade ?? ''}
          opcoes={[['', 'Todas'], ...PRIORIDADES_DE_SLA.map((p): [string, string] => [p, p])]} />
        <fieldset className="flex flex-col gap-2">
          <legend className="campo-rotulo">Meta</legend>
          <div className="flex gap-3 flex-wrap">
            <div className="campo">
              <label className="campo-rotulo" htmlFor="sla-numero">Quantidade</label>
              <input id="sla-numero" name="numero" type="number" min={1} className="controle" value={numero}
                onChange={(e) => setNumero(e.target.value)} aria-invalid={erros.numero ? true : undefined} />
            </div>
            <Selecao id="sla-unidade" rotulo="Unidade" nome="unidade" valor={unidade}
              opcoes={UNIDADES_DA_META.map((u): [string, string] => [u, ROTULOS_DAS_UNIDADES[u]])} aoMudar={(e) => setUnidade(e.target.value as UnidadeDaMeta)} />
          </div>
          {erro('numero')}
        </fieldset>
        <Selecao id="sla-calendario" rotulo="Calendário" nome="calendarioId" valor={calendarioId}
          opcoes={opcoesDeCalendario.map((c): [string, string] => [String(c.id), c.ativo ? c.nome : `${c.nome} (inativo)`])}
          aoMudar={(e) => setCalendarioId(e.target.value)} />
        {erro('calendarioId')}
        <p className="t-corpo-m" aria-live="polite">{exemplo ?? 'Informe a meta para ver um exemplo de vencimento.'}</p>
        <label className="opcao"><input id="sla-pausa" name="pausaEmEspera" value="true" type="checkbox" defaultChecked={definicao?.pausaEmEspera ?? true} />Pausar o relógio enquanto o registro está em espera</label>
        <div className="campo">
          <label className="campo-rotulo" htmlFor="sla-alertas">Avisos em percentuais da meta</label>
          <input id="sla-alertas" name="alertas" className="controle" defaultValue={(definicao?.alertas ?? [75]).join(', ')}
            aria-describedby="ajuda-alertas" aria-invalid={erros.alertas ? true : undefined} />
          <p className="ajuda" id="ajuda-alertas">Separados por vírgula, de 1 a 99. A violação sempre avisa.</p>
          {erro('alertas')}
        </div>
        <label className="opcao"><input id="sla-reatribuir" name="reatribuir" value="true" type="checkbox" defaultChecked={definicao?.reatribuir ?? false} />Na violação, devolver o registro ao coordenador do grupo</label>
        <label className="opcao"><input id="sla-ativo" name="ativo" value="true" type="checkbox" defaultChecked={definicao?.ativo ?? true} />Ativa</label>
        <div className="botoes">
          <Botao tipo="primario" type="submit" carregando={pendente}>Salvar definição</Botao>
        </div>
      </form>
    </>
  );
}
