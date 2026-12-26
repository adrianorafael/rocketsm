'use client';
/**
 * TELA-220 (spec 0033, RF-PS09 a RF-PS11): o calendário de expediente.
 * Até duas faixas por dia, 24x7, fuso, feriados à mão ou por CSV
 * (`AAAA-MM-DD;nome`, lido no navegador por `lerCsvDeFeriados` e conferido
 * de novo no servidor). Com relógios em curso, mudar faixas, feriados,
 * fuso ou 24x7 pede a confirmação que diz o efeito antes de enviar.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type ChangeEvent, type FormEvent } from 'react';
import { salvarCalendario } from '@/app/_acoes/configuracao';
import {
  DIAS_DA_SEMANA, juntarFeriados, lerCsvDeFeriados, MAXIMO_DE_FERIADOS, MENSAGENS_DO_SLA as T, type FeriadoLido,
} from '@/lib/dominio/configuracao/sla';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export type CalendarioParaEditar = {
  id: number; atualizadoEm: string; nome: string; fuso: string; vinteQuatroSete: boolean; ativo: boolean;
  horarios: { diaSemana: number; inicio: string; fim: string }[]; feriados: FeriadoLido[]; relogiosEmCurso: number;
};
type Faixa = { inicio: string; fim: string };

const SEM_FAIXAS: Faixa[][] = [[], [], [], [], [], [], []];
const PADRAO_SEMANA: Faixa[][] = [[], [{ inicio: '08:00', fim: '18:00' }], [{ inicio: '08:00', fim: '18:00' }],
  [{ inicio: '08:00', fim: '18:00' }], [{ inicio: '08:00', fim: '18:00' }], [{ inicio: '08:00', fim: '18:00' }], []];

function porDia(horarios: CalendarioParaEditar['horarios']): Faixa[][] {
  const dias = SEM_FAIXAS.map(() => [] as Faixa[]);
  for (const h of horarios) dias[h.diaSemana]?.push({ inicio: h.inicio, fim: h.fim });
  return dias;
}

const assinatura = (faixas: Faixa[][], feriados: FeriadoLido[], fuso: string, vinteQuatroSete: boolean) =>
  JSON.stringify([faixas, feriados.map((f) => f.data), fuso, vinteQuatroSete]);

export function FormularioDeCalendario({ calendario, fusos, fusoPadrao, volta, voltaDoSalvar }: {
  calendario: CalendarioParaEditar | null; fusos: string[]; fusoPadrao: string; volta: string; voltaDoSalvar: string;
}) {
  const router = useRouter();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [erros, setErros] = useState<Partial<Record<string, string>>>({});
  const [pendente, iniciar] = useTransition();
  const [faixas, setFaixas] = useState<Faixa[][]>(calendario ? porDia(calendario.horarios) : PADRAO_SEMANA);
  const [vinteQuatroSete, setVinteQuatroSete] = useState(calendario?.vinteQuatroSete ?? false);
  const [fuso, setFuso] = useState(calendario?.fuso ?? fusoPadrao);
  const [feriados, setFeriados] = useState<FeriadoLido[]>(calendario?.feriados ?? []);
  const [novoFeriado, setNovoFeriado] = useState<FeriadoLido>({ data: '', nome: '' });
  const [aConfirmar, setAConfirmar] = useState<FormData | null>(null);
  const original = calendario ? assinatura(porDia(calendario.horarios), calendario.feriados, calendario.fuso, calendario.vinteQuatroSete) : '';
  const opcoesDeFuso = fusos.includes(fuso) ? fusos : [fuso, ...fusos];

  const mudarFaixa = (dia: number, i: number, campo: keyof Faixa, valor: string) =>
    setFaixas((f) => f.map((lista, d) => (d === dia ? lista.map((x, j) => (j === i ? { ...x, [campo]: valor } : x)) : lista)));
  const somarFaixa = (dia: number) =>
    setFaixas((f) => f.map((lista, d) => (d === dia && lista.length < 2 ? [...lista, { inicio: lista.length ? '13:00' : '08:00', fim: '18:00' }] : lista)));
  const tirarFaixa = (dia: number, i: number) => setFaixas((f) => f.map((lista, d) => (d === dia ? lista.filter((_, j) => j !== i) : lista)));

  function importar(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    void arquivo.text().then((texto) => {
      const r = lerCsvDeFeriados(texto);
      if (!r.ok) { setMensagem({ tom: 'critico', texto: T.csvInvalido(r.linha, r.motivo) }); return; }
      setFeriados((atuais) => juntarFeriados(atuais, r.feriados));
      setMensagem({ tom: 'sucesso', texto: T.csvLido(r.feriados.length) });
    });
  }

  function somarFeriado() {
    if (!novoFeriado.data || !novoFeriado.nome.trim()) return;
    setFeriados((atuais) => juntarFeriados(atuais, [{ data: novoFeriado.data, nome: novoFeriado.nome.trim() }]));
    setNovoFeriado({ data: '', nome: '' });
  }

  function gravar(fd: FormData) {
    setAConfirmar(null);
    setMensagem(null);
    setErros({});
    iniciar(async () => {
      const r = await salvarCalendario(null, fd);
      if (!r.ok) { setErros(r.campos ?? {}); setMensagem(mensagemDaRecusa(r)); return; }
      if (calendario === null) { router.push(voltaDoSalvar); return; }
      setMensagem({ tom: 'sucesso', texto: r.valor.relogios_marcados > 0 ? T.relogiosMarcados(r.valor.relogios_marcados) : T.calendarioSalvo });
      router.refresh();
    });
  }

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    fd.set('horarios', JSON.stringify(faixas.flatMap((lista, dia) => lista.map((f) => ({ diaSemana: dia, ...f })))));
    fd.set('feriados', JSON.stringify(feriados));
    const mudouOTempo = calendario !== null && assinatura(faixas, feriados, fuso, vinteQuatroSete) !== original;
    if (mudouOTempo && calendario.relogiosEmCurso > 0) { setAConfirmar(fd); return; }
    gravar(fd);
  }

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <form className="flex flex-col gap-4 cartao cartao-p" noValidate onSubmit={enviar}>
        {calendario ? (
          <>
            <input type="hidden" name="id" value={calendario.id} />
            <input type="hidden" name="atualizadoEm" value={calendario.atualizadoEm} />
          </>
        ) : null}
        <div className="campo">
          <label className="campo-rotulo" htmlFor="cal-nome">Nome</label>
          <input id="cal-nome" name="nome" className="controle" maxLength={80} defaultValue={calendario?.nome ?? ''} aria-invalid={erros.nome ? true : undefined} />
          {erros.nome ? <p className="erro-campo">{erros.nome}</p> : null}
        </div>
        <div className="campo">
          <label className="campo-rotulo" htmlFor="cal-fuso">Fuso</label>
          <select id="cal-fuso" name="fuso" className="controle" value={fuso} onChange={(e) => setFuso(e.target.value)}>
            {opcoesDeFuso.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          {erros.fuso ? <p className="erro-campo">{erros.fuso}</p> : null}
        </div>
        <label className="opcao">
          <input name="vinteQuatroSete" value="true" type="checkbox" checked={vinteQuatroSete} onChange={(e) => setVinteQuatroSete(e.target.checked)} />
          24x7 (o relógio corre o tempo todo)
        </label>
        <label className="opcao"><input name="ativo" value="true" type="checkbox" defaultChecked={calendario?.ativo ?? true} />Ativo</label>
        {vinteQuatroSete ? null : (
          <fieldset className="flex flex-col gap-3">
            <legend className="t-titulo-4">Faixas de expediente</legend>
            {faixas.map((lista, dia) => (
              <div key={DIAS_DA_SEMANA[dia]} className="flex flex-col gap-2">
                <p className="campo-rotulo">{DIAS_DA_SEMANA[dia]}</p>
                {lista.length === 0 ? <p className="t-rotulo-p text-texto-secundario">Sem expediente</p> : null}
                {lista.map((f, i) => (
                  <div key={i} className="flex gap-3 flex-wrap items-end">
                    <div className="campo">
                      <label className="campo-rotulo" htmlFor={`faixa-${dia}-${i}-inicio`}>{`Início da faixa ${i + 1} de ${DIAS_DA_SEMANA[dia]}`}</label>
                      <input id={`faixa-${dia}-${i}-inicio`} type="time" className="controle" value={f.inicio} onChange={(e) => mudarFaixa(dia, i, 'inicio', e.target.value)} />
                    </div>
                    <div className="campo">
                      <label className="campo-rotulo" htmlFor={`faixa-${dia}-${i}-fim`}>{`Fim da faixa ${i + 1} de ${DIAS_DA_SEMANA[dia]}`}</label>
                      <input id={`faixa-${dia}-${i}-fim`} type="time" className="controle" value={f.fim} onChange={(e) => mudarFaixa(dia, i, 'fim', e.target.value)} />
                    </div>
                    <Botao onClick={() => tirarFaixa(dia, i)}>{`Remover faixa ${i + 1}`}</Botao>
                  </div>
                ))}
                {lista.length < 2 ? <div className="botoes"><Botao onClick={() => somarFaixa(dia)}>{`Adicionar faixa em ${DIAS_DA_SEMANA[dia]}`}</Botao></div> : null}
              </div>
            ))}
            {erros.horarios ? <p className="erro-campo">{erros.horarios}</p> : null}
          </fieldset>
        )}
        <fieldset className="flex flex-col gap-3">
          <legend className="t-titulo-4">Feriados</legend>
          {feriados.length === 0 ? <p className="t-corpo-m">Nenhum feriado.</p> : (
            <ul className="flex flex-col gap-2">
              {feriados.map((f) => (
                <li key={f.data} className="flex gap-3 flex-wrap items-center">
                  <span className="t-corpo-m">{`${f.data.split('-').reverse().join('/')}: ${f.nome}`}</span>
                  <Botao onClick={() => setFeriados((atuais) => atuais.filter((x) => x.data !== f.data))}>{`Remover ${f.nome}`}</Botao>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-3 flex-wrap items-end">
            <div className="campo">
              <label className="campo-rotulo" htmlFor="feriado-data">Data</label>
              <input id="feriado-data" type="date" className="controle" value={novoFeriado.data} onChange={(e) => setNovoFeriado((n) => ({ ...n, data: e.target.value }))} />
            </div>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="feriado-nome">Nome do feriado</label>
              <input id="feriado-nome" className="controle" maxLength={80} value={novoFeriado.nome} onChange={(e) => setNovoFeriado((n) => ({ ...n, nome: e.target.value }))} />
            </div>
            <Botao desabilitado={feriados.length >= MAXIMO_DE_FERIADOS} onClick={somarFeriado}>Adicionar feriado</Botao>
          </div>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="feriados-csv">Importar feriados (CSV)</label>
            <input id="feriados-csv" type="file" accept=".csv,text/csv" className="controle" aria-describedby="ajuda-csv" onChange={importar} />
            <p className="ajuda" id="ajuda-csv">Uma linha por feriado, no formato AAAA-MM-DD;nome. Até 200 linhas; a data que já existe troca de nome.</p>
          </div>
          {erros.feriados ? <p className="erro-campo">{erros.feriados}</p> : null}
        </fieldset>
        <div className="botoes"><Botao tipo="primario" type="submit" carregando={pendente}>Salvar calendário</Botao></div>
      </form>
      <Dialogo aberto={aConfirmar !== null} titulo="Recalcular os vencimentos?" aoFechar={() => setAConfirmar(null)} folha>
        <div className="flex flex-col gap-4">
          <p className="t-corpo-m">{T.confirmarRecalculo(calendario?.relogiosEmCurso ?? 0)}</p>
          <div className="botoes">
            <Botao onClick={() => setAConfirmar(null)}>Voltar</Botao>
            <Botao tipo="primario" carregando={pendente} onClick={() => { if (aConfirmar) gravar(aConfirmar); }}>Salvar e recalcular</Botao>
          </div>
        </div>
      </Dialogo>
    </>
  );
}
