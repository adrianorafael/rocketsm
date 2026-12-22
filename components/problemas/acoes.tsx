'use client';
/**
 * Botões do cabeçalho da TELA-107 (spec 0027, RF-PB17 a RF-PB19) e os
 * diálogos, fora de qualquer formulário da tela. A guarda que falta aparece
 * como texto junto do botão; quem decide é o banco.
 */
import { useState, type FormEvent, type ReactNode } from 'react';
import { avancarProblema, fecharProblema, resolverProblema } from '@/app/_acoes/problemas';
import { cancelar } from '@/app/_acoes/registros';
import { CampoDeEscolha, CampoLongo } from '@/components/atendimento/mudancas/campos';
import type { ResolucaoGravada } from '@/lib/dados/problemas';
import type { AcaoDoProblema } from '@/lib/dominio/problemas/telas';
import { TETO_DA_RESOLUCAO, textoPadraoDaResolucao } from '@/lib/dominio/problemas/telas';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { FaixaDaRecusa, useEnvio } from './envio';
import { formularioDoProblema, useProblema } from './provedor';

export type AcaoDaTela = { id: AcaoDoProblema; motivo: string | null };

export type DadosDasAcoesDoProblema = {
  acoes: AcaoDaTela[];
  incidentesAbertos: { id: number; numero: string; titulo: string }[];
  /** Sem mudança fechada com sucesso, o diálogo de resolver pede a justificativa. */
  precisaDeJustificativa: boolean;
  solucao: string;
  emObservacao: boolean;
  motivos: { id: number; rotulo: string; exige_texto: boolean }[];
  /** A mudança `resolve` concluída com o PRB ainda aberto (RF-PB19). */
  mudancaConcluida: string | null;
};

const ROTULOS: Record<AcaoDoProblema, string> = {
  iniciar_analise: 'Iniciar análise', causa_identificada: 'Marcar causa identificada', voltar_analise: 'Voltar para análise',
  erro_conhecido: 'Registrar erro conhecido', resolver: 'Resolver problema', reabrir: 'Reabrir', fechar: 'Fechar', cancelar: 'Cancelar problema',
};

const PENDENTES: Record<string, string> = {
  nao_vinculado: 'não está ligado a este problema', estado: 'já não está aberto', sem_permissao: 'você não atende',
  sem_categoria: 'está sem categoria', tarefas_abertas: 'tem tarefas abertas', falhou: 'não foi resolvido',
};

export function AcoesDoProblema({ d }: { d: DadosDasAcoesDoProblema }) {
  const { dados, avisar } = useProblema();
  const [aberto, setAberto] = useState<AcaoDoProblema | null>(null);
  const direto = useEnvio(avisar);
  const fechar = () => setAberto(null);

  function avancar(para: 'em_analise' | 'causa_identificada' | 'erro_conhecido', sucesso: string) {
    direto.enviar(() => avancarProblema(null, formularioDoProblema(dados, { para })), () => sucesso);
  }
  function escolher(a: AcaoDaTela) {
    if (a.motivo || direto.pendente) return;
    direto.limpar();
    if (a.id === 'iniciar_analise') return avancar('em_analise', 'Análise iniciada.');
    if (a.id === 'causa_identificada') return avancar('causa_identificada', 'Causa identificada.');
    if (a.id === 'erro_conhecido') return avancar('erro_conhecido', 'Erro conhecido registrado.');
    if (a.id === 'fechar' && !d.emObservacao) {
      return direto.enviar(() => fecharProblema(null, formularioDoProblema(dados)), () => 'Problema fechado.');
    }
    setAberto(a.id);
  }

  return (
    <div className="flex flex-col gap-2">
      {d.mudancaConcluida ? <p className="faixa tom-informacao">{`A mudança ${d.mudancaConcluida} foi concluída. Resolver o problema?`}</p> : null}
      <FaixaDaRecusa recusa={direto.recusa} aoAtualizar={direto.limpar} />
      <div className="acoes">
        {d.acoes.map((a, i) => (
          <Botao
            key={a.id} tipo={i === 0 && !a.motivo ? 'primario' : 'secundario'} desabilitado={a.motivo !== null} carregando={direto.pendente && i === 0}
            aria-describedby={a.motivo ? `acao-${a.id}-motivo` : undefined} onClick={() => escolher(a)}
          >
            {ROTULOS[a.id]}
          </Botao>
        ))}
      </div>
      {d.acoes.filter((a) => a.motivo).map((a) => <p key={a.id} id={`acao-${a.id}-motivo`} className="ajuda">{`${ROTULOS[a.id]}: ${a.motivo}`}</p>)}
      <Resolver aberto={aberto === 'resolver'} fechar={fechar} d={d} />
      <ComNota aberto={aberto === 'voltar_analise'} fechar={fechar} titulo="Voltar para análise" sucesso="Problema de volta à análise." />
      <ComNota aberto={aberto === 'reabrir'} fechar={fechar} titulo="Reabrir o problema" sucesso="Problema reaberto." />
      <FecharAntes aberto={aberto === 'fechar'} fechar={fechar} />
      <Cancelar aberto={aberto === 'cancelar'} fechar={fechar} motivos={d.motivos} />
    </div>
  );
}

/** Um diálogo com um `<form>` próprio, a recusa e os botões "Voltar" e confirmar. */
function Formulario({ titulo, aberto, fechar, confirmar, envio, aoEnviar, children }: {
  titulo: string; aberto: boolean; fechar: () => void; confirmar: string; envio: ReturnType<typeof useEnvio>;
  aoEnviar: () => void; children: ReactNode;
}) {
  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    aoEnviar();
  }
  return (
    <Dialogo aberto={aberto} titulo={titulo} aoFechar={() => { envio.limpar(); fechar(); }} bloqueado={envio.pendente}>
      <form className="flex flex-col gap-4" onSubmit={submeter} noValidate>
        {children}
        <FaixaDaRecusa recusa={envio.recusa} aoAtualizar={envio.limpar} />
        <div className="acoes">
          <Botao tipo="terciario" onClick={() => { envio.limpar(); fechar(); }}>Voltar</Botao>
          <Botao type="submit" tipo="primario" carregando={envio.pendente}>{confirmar}</Botao>
        </div>
      </form>
    </Dialogo>
  );
}

function Resolver({ aberto, fechar, d }: { aberto: boolean; fechar: () => void; d: DadosDasAcoesDoProblema }) {
  const { dados, avisar } = useProblema();
  const envio = useEnvio(avisar);
  const [solucao, setSolucao] = useState(d.solucao);
  const [justificativa, setJustificativa] = useState('');
  const [texto, setTexto] = useState(textoPadraoDaResolucao(dados.numero));
  const [desmarcados, setDesmarcados] = useState<number[]>([]);
  const lista = d.incidentesAbertos.slice(0, TETO_DA_RESOLUCAO);
  const demais = d.incidentesAbertos.length - lista.length;

  function enviar() {
    const marcados = lista.filter((i) => !desmarcados.includes(i.id)).map((i) => i.id);
    // O campo vai SEMPRE: vazio é nenhum incidente, nunca todos (RF-PB18).
    const fd = formularioDoProblema(dados, { solucao, justificativaSemMudanca: justificativa, texto, incidentes: marcados.join(',') });
    envio.enviar(() => resolverProblema(null, fd), (v: ResolucaoGravada) => {
      fechar();
      const resolvidos = v.resolvidos.length === 1 ? '1 incidente resolvido' : `${v.resolvidos.length} incidentes resolvidos`;
      const pendentes = v.pendentes.map((p) => `${lista.find((i) => i.id === p.id)?.numero ?? 'incidente'}: ${PENDENTES[p.motivo] ?? p.motivo}`);
      return {
        tom: pendentes.length > 0 ? 'alerta' : 'sucesso',
        texto: `Problema resolvido, ${resolvidos}.${pendentes.length > 0 ? ` Ficaram abertos: ${pendentes.join('; ')}.` : ''}`,
      };
    });
  }

  return (
    <Formulario titulo="Resolver problema" aberto={aberto} fechar={fechar} confirmar="Resolver" envio={envio} aoEnviar={enviar}>
      <CampoLongo id="res-solucao" rotulo="Solução definitiva" valor={solucao} aoMudar={setSolucao} erro={envio.recusa?.campos.solucao} ajuda="30 caracteres ou mais." obrigatorio />
      {d.precisaDeJustificativa ? (
        <CampoLongo id="res-justificativa" rotulo="Justificativa da correção sem mudança" valor={justificativa} aoMudar={setJustificativa}
          erro={envio.recusa?.campos.justificativaSemMudanca} ajuda="Obrigatória sem mudança fechada com sucesso." />
      ) : null}
      {lista.length > 0 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="campo-rotulo">Resolver também os incidentes abertos</legend>
          {lista.map((i) => (
            <label key={i.id} className="opcao">
              <input type="checkbox" checked={!desmarcados.includes(i.id)}
                onChange={(e) => setDesmarcados((x) => (e.target.checked ? x.filter((n) => n !== i.id) : [...x, i.id]))} />
              <span><span className="t-mono-m">{i.numero}</span>{` ${i.titulo}`}</span>
            </label>
          ))}
          {demais > 0 ? <p className="ajuda">{`Os demais ${demais} continuam abertos; resolva-os em cada incidente.`}</p> : null}
        </fieldset>
      ) : null}
      {lista.length > 0 ? (
        <CampoLongo id="res-texto" rotulo="Texto para os incidentes" valor={texto} aoMudar={setTexto} erro={envio.recusa?.campos.texto} />
      ) : null}
    </Formulario>
  );
}

function ComNota({ aberto, fechar, titulo, sucesso }: { aberto: boolean; fechar: () => void; titulo: string; sucesso: string }) {
  const { dados, avisar } = useProblema();
  const envio = useEnvio(avisar);
  const [nota, setNota] = useState('');
  return (
    <Formulario titulo={titulo} aberto={aberto} fechar={fechar} confirmar="Confirmar" envio={envio}
      aoEnviar={() => envio.enviar(() => avancarProblema(null, formularioDoProblema(dados, { para: 'em_analise', nota })), () => { fechar(); setNota(''); return sucesso; })}>
      <CampoLongo id={`nota-${titulo.length}`} rotulo="Nota" valor={nota} aoMudar={setNota} erro={envio.recusa?.campos.nota} />
    </Formulario>
  );
}

function FecharAntes({ aberto, fechar }: { aberto: boolean; fechar: () => void }) {
  const { dados, avisar } = useProblema();
  const envio = useEnvio(avisar);
  const [justificativa, setJustificativa] = useState('');
  return (
    <Formulario titulo="Fechar antes do fim da observação" aberto={aberto} fechar={fechar} confirmar="Fechar problema" envio={envio}
      aoEnviar={() => envio.enviar(() => fecharProblema(null, formularioDoProblema(dados, { justificativa })), () => { fechar(); return 'Problema fechado.'; })}>
      <CampoLongo id="fec-justificativa" rotulo="Justificativa do fechamento antecipado" valor={justificativa} aoMudar={setJustificativa}
        erro={envio.recusa?.campos.justificativa} ajuda="O problema está em observação por 10 dias úteis." obrigatorio />
    </Formulario>
  );
}

function Cancelar({ aberto, fechar, motivos }: { aberto: boolean; fechar: () => void; motivos: DadosDasAcoesDoProblema['motivos'] }) {
  const { dados, avisar } = useProblema();
  const envio = useEnvio(avisar);
  const [motivoId, setMotivo] = useState('');
  const [observacao, setObservacao] = useState('');
  return (
    <Formulario titulo="Cancelar problema" aberto={aberto} fechar={fechar} confirmar="Cancelar problema" envio={envio}
      aoEnviar={() => envio.enviar(() => cancelar(null, formularioDoProblema(dados, { motivoId, observacao })), () => { fechar(); return 'Problema cancelado.'; })}>
      <CampoDeEscolha id="can-motivo" rotulo="Motivo" valor={motivoId} aoMudar={setMotivo} erro={envio.recusa?.campos.motivoId}
        opcoes={[['', 'Escolha o motivo'], ...motivos.map((m) => [String(m.id), m.rotulo] as [string, string])]} obrigatorio />
      <CampoLongo id="can-observacao" rotulo="Observação" valor={observacao} aoMudar={setObservacao} erro={envio.recusa?.campos.observacao}
        obrigatorio={motivos.find((m) => String(m.id) === motivoId)?.exige_texto} />
    </Formulario>
  );
}
