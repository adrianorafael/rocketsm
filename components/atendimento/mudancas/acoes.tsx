'use client';
/**
 * Cabeçalho da TELA-108 (spec 0026, RF-MU15 a RF-MU18, RF-MU28): os botões
 * que o servidor calculou por estado e os diálogos, todos fora de qualquer
 * formulário da tela. Botão desabilitado fica visível com o motivo ligado
 * por `aria-describedby`, e o clique não envia nada.
 */
import Link from 'next/link';
import { createContext, useContext, useState, type FormEvent, type ReactNode } from 'react';
import { MensagemDaAcao, type Mensagem } from '@/components/administracao/mensagem-da-acao';
import {
  avancarMudanca, concederExcecaoCongelamento, converterEmNormal, elevarRisco, registrarResultadoMudanca, registrarRevisaoPosImplementacao,
  reprogramarMudanca, reverterMudanca,
} from '@/app/_acoes/mudancas';
import { cancelar } from '@/app/_acoes/registros';
import { ContextoDoEditor } from '@/components/atendimento/contexto-do-editor';
import type { DestinoDaNota } from '@/lib/dominio/atendimento/editor';
import { MENSAGENS_DE_MUDANCA as M } from '@/lib/dominio/mudancas/mensagens';
import { instanteDeBrasilia, JUSTIFICATIVA_DA_TELA, ROTULOS_DO_RESULTADO, ROTULOS_DO_RISCO, type AcaoDaMudanca, type IdDaAcao, type JustificativasPedidas } from '@/lib/dominio/mudancas/tela';
import { rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { CampoDeEscolha, CampoDeTexto, CampoLongo } from './campos';
import { PainelDaConferencia, temConflito, useConferenciaDaJanela } from './conferencia';
import { FaixaDaRecusa, useEnvioDaMudanca, type EstadoDaTela } from './envio';

/** O que o servidor decidiu sobre a CHG, pronto para os botões e diálogos. */
export type DadosDaMudanca = {
  id: number;
  numero: string;
  versao: number;
  terminal: boolean;
  estado: string;
  variante: string;
  acoes: AcaoDaMudanca[];
  /** Por destino do avanço, quais justificativas pedir (RF-MU18). */
  justificativas: Record<string, JustificativasPedidas>;
  motivosDeCancelamento: { id: number; rotulo: string; exige_texto: boolean }[];
  motivosDeCancelamentoDaTarefa: { id: number; rotulo: string; exige_texto: boolean }[];
  /** Janela atual em valores de `datetime-local` (Brasília). */
  janelaInicio: string;
  janelaFim: string;
  servicos: number[];
  /** Para o diálogo aberto por `?acao=reagendar`. */
  abrirReagendar: boolean;
  aqui: string;
};

type Valor = {
  dados: DadosDaMudanca;
  avisar: (m: Mensagem | null) => void;
};

const Contexto = createContext<Valor | null>(null);

export function useMudanca(): Valor {
  const v = useContext(Contexto);
  if (!v) throw new Error('useMudanca fora de ProvedorDaMudanca');
  return v;
}

export function ProvedorDaMudanca({ dados, mensagemInicial, children }: { dados: DadosDaMudanca; mensagemInicial: string | null; children: ReactNode }) {
  const [mensagem, setMensagem] = useState<Mensagem | null>(mensagemInicial ? { tom: 'sucesso', texto: mensagemInicial } : null);
  const [destino, setDestino] = useState<DestinoDaNota>('privada');
  const [rascunhos, setRascunhos] = useState<Record<DestinoDaNota, string>>({ privada: '', publica: '' });
  return (
    <Contexto.Provider value={{ dados, avisar: setMensagem }}>
      <ContextoDoEditor.Provider value={{
        dados: { id: dados.id, numero: dados.numero, terminal: dados.terminal }, avisar: setMensagem, destino, escolherDestino: setDestino,
        rascunhos, escrever: (d, texto) => setRascunhos((r) => ({ ...r, [d]: texto })),
      }}
      >
        <MensagemDaAcao mensagem={mensagem} volta={dados.aqui} />
        {children}
      </ContextoDoEditor.Provider>
    </Contexto.Provider>
  );
}

function formulario(dados: DadosDaMudanca, campos: Record<string, string> = {}): FormData {
  const fd = new FormData();
  fd.set('tarefaId', String(dados.id));
  fd.set('versao', String(dados.versao));
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  return fd;
}

const PARA: Partial<Record<IdDaAcao, string>> = {
  avaliar: 'avaliacao', enviar_aprovacao: 'aguardando_aprovacao', agendar: 'agendada', iniciar: 'em_implementacao', revisar: 'em_revisao',
  fechar: 'fechada',
};
const SUCESSO: Record<string, string> = {
  avaliacao: 'Mudança enviada para avaliação.', aguardando_aprovacao: 'Mudança enviada para aprovação.', agendada: 'Mudança agendada.',
  em_implementacao: 'Implementação iniciada.', em_revisao: 'Mudança enviada para revisão.', fechada: 'Mudança fechada.',
  rascunho: 'Mudança devolvida ao rascunho.',
};

type Aberto = IdDaAcao | null;

export function AcoesDaMudanca() {
  const { dados, avisar } = useMudanca();
  const [aberto, setAberto] = useState<Aberto>(dados.abrirReagendar && dados.acoes.some((a) => a.id === 'reagendar' && a.habilitada) ? 'reagendar' : null);
  const direto = useEnvioDaMudanca(avisar);

  function escolher(a: AcaoDaMudanca) {
    if (!a.habilitada || direto.pendente) return;
    direto.limpar();
    const para = PARA[a.id];
    if (para && a.id !== 'iniciar') {
      const j = dados.justificativas[para];
      if (j?.conflito || j?.foraDoPrazo) return setAberto(a.id);
      return direto.enviar(() => avancarMudanca(null, formulario(dados, { para })) as Promise<EstadoDaTela>, SUCESSO[para]!);
    }
    if (a.id === 'iniciar' && !a.pedeJustificativaDeInicio) {
      return direto.enviar(() => avancarMudanca(null, formulario(dados, { para: 'em_implementacao' })) as Promise<EstadoDaTela>, SUCESSO.em_implementacao!);
    }
    setAberto(a.id);
  }

  const principal = dados.acoes.find((a) => a.tipo === 'primario' && a.habilitada)?.id;
  return (
    <div className="flex flex-col gap-2">
      <FaixaDaRecusa recusa={direto.recusa} aoAtualizar={direto.limpar} />
      <div className="acoes">
        {dados.acoes.map((a) => (
          <Botao
            key={a.id} tipo={a.tipo === 'primario' && a.id !== principal && a.habilitada ? 'secundario' : a.tipo} desabilitado={!a.habilitada}
            carregando={direto.pendente && a.id === principal} aria-describedby={a.motivo ? `acao-${a.id}-motivo` : undefined}
            onClick={() => escolher(a)}
          >
            {a.rotulo}
          </Botao>
        ))}
      </div>
      {dados.acoes.filter((a) => a.motivo).map((a) => <p key={a.id} id={`acao-${a.id}-motivo`} className="ajuda">{`${a.rotulo}: ${a.motivo}`}</p>)}
      <Dialogos aberto={aberto} fechar={() => setAberto(null)} />
    </div>
  );
}

/** Um diálogo com um `<form>` próprio, a recusa e os botões "Voltar" e confirmar. */
function Formulario({ titulo, aberto, fechar, confirmar, envio, aoEnviar, critico, children }: {
  titulo: string; aberto: boolean; fechar: () => void; confirmar: string; critico?: boolean;
  envio: ReturnType<typeof useEnvioDaMudanca>; aoEnviar: () => void; children?: ReactNode;
}) {
  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    aoEnviar();
  }
  return (
    <Dialogo aberto={aberto} titulo={titulo} aoFechar={() => { envio.limpar(); fechar(); }} folha>
      {aberto ? (
        <form className="flex flex-col gap-4" onSubmit={submeter} noValidate>
          {children}
          <FaixaDaRecusa recusa={envio.recusa} aoAtualizar={() => { envio.limpar(); fechar(); }} />
          <div className="flex flex-wrap gap-3">
            <Botao type="submit" tipo={critico ? 'critico' : 'primario'} carregando={envio.pendente}>{confirmar}</Botao>
            <Botao tipo="terciario" onClick={() => { envio.limpar(); fechar(); }}>Voltar</Botao>
          </div>
        </form>
      ) : null}
    </Dialogo>
  );
}

const DICA = `De ${JUSTIFICATIVA_DA_TELA.minima} a ${JUSTIFICATIVA_DA_TELA.maxima} caracteres.`;

function DialogoDeAvanco({ id, para, titulo, fechar }: { id: IdDaAcao; para: string; titulo: string; fechar: () => void }) {
  const { dados, avisar } = useMudanca();
  const envio = useEnvioDaMudanca(avisar);
  const [conflito, setConflito] = useState('');
  const [prazo, setPrazo] = useState('');
  const [inicio, setInicio] = useState('');
  const j = dados.justificativas[para];
  return (
    <Formulario titulo={titulo} aberto fechar={fechar} confirmar={titulo} envio={envio}
      aoEnviar={() => envio.enviar(() => avancarMudanca(null, formulario(dados, {
        para, justificativaConflito: conflito, justificativaForaDoPrazo: prazo, justificativaInicio: inicio,
      })) as Promise<EstadoDaTela>, SUCESSO[para]!, fechar)}
    >
      {j?.conflito ? (
        <CampoLongo id="d-conflito" rotulo="Ciente do conflito: justifique" valor={conflito} aoMudar={setConflito} ajuda={`${M.conflito} ${DICA}`} erro={envio.recusa?.campos.justificativaConflito} />
      ) : null}
      {j?.foraDoPrazo ? (
        <CampoLongo id="d-prazo" rotulo="Aceite fora do prazo: justifique" valor={prazo} aoMudar={setPrazo} ajuda={`${M.foraDoPrazo} ${DICA}`} erro={envio.recusa?.campos.justificativaForaDoPrazo} />
      ) : null}
      {id === 'iniciar' ? (
        <CampoLongo id="d-inicio" rotulo="Justificativa do início antecipado" valor={inicio} aoMudar={setInicio} ajuda={`${M.inicioCedo} ${DICA}`} erro={envio.recusa?.campos.justificativaInicio} />
      ) : null}
    </Formulario>
  );
}

function DialogoDeDevolver({ fechar }: { fechar: () => void }) {
  const { dados, avisar } = useMudanca();
  const envio = useEnvioDaMudanca(avisar);
  const [nota, setNota] = useState('');
  return (
    <Formulario titulo="Devolver ao rascunho" aberto fechar={fechar} confirmar="Devolver ao rascunho" envio={envio}
      aoEnviar={() => envio.enviar(() => avancarMudanca(null, formulario(dados, { para: 'rascunho', nota })) as Promise<EstadoDaTela>, SUCESSO.rascunho!, fechar)}
    >
      <CampoLongo id="d-nota" rotulo="Motivo da devolução" valor={nota} aoMudar={setNota} obrigatorio erro={envio.recusa?.campos.nota} />
    </Formulario>
  );
}

function DialogoDeReagendar({ fechar }: { fechar: () => void }) {
  const { dados, avisar } = useMudanca();
  const envio = useEnvioDaMudanca(avisar);
  const [inicio, setInicio] = useState(dados.janelaInicio);
  const [fim, setFim] = useState(dados.janelaFim);
  const [conflito, setConflito] = useState('');
  const { estado, conferir } = useConferenciaDaJanela();
  const conferirAgora = () => void conferir({ servicos: dados.servicos, inicio, fim, tarefaId: dados.id });
  return (
    <Formulario titulo="Reagendar" aberto fechar={fechar} confirmar="Reagendar" envio={envio}
      aoEnviar={() => envio.enviar(() => reprogramarMudanca(null, formulario(dados, {
        janelaInicio: instanteDeBrasilia(inicio) ?? '', janelaFim: instanteDeBrasilia(fim) ?? '', justificativaConflito: conflito,
      })) as Promise<EstadoDaTela>, dados.variante === 'padrao' ? 'Janela reprogramada.' : 'Janela reprogramada. A mudança voltou para a aprovação.', fechar)}
    >
      {dados.variante !== 'padrao' ? <p className="ajuda">A mudança volta para a aprovação com a janela nova.</p> : null}
      <CampoDeTexto id="d-inicio-novo" tipo="datetime-local" rotulo="Início planejado" ajuda="Horário de Brasília." valor={inicio} aoMudar={setInicio} aoSair={conferirAgora} erro={envio.recusa?.campos.janelaInicio} />
      <CampoDeTexto id="d-fim-novo" tipo="datetime-local" rotulo="Fim planejado" ajuda="Horário de Brasília." valor={fim} aoMudar={setFim} aoSair={conferirAgora} erro={envio.recusa?.campos.janelaFim} />
      <PainelDaConferencia estado={estado} />
      {temConflito(estado) || envio.recusa?.mensagem === M.conflito ? (
        <CampoLongo id="d-conflito" rotulo="Ciente do conflito: justifique" valor={conflito} aoMudar={setConflito} ajuda={DICA} erro={envio.recusa?.campos.justificativaConflito} />
      ) : null}
    </Formulario>
  );
}

function DialogoDeElevar({ fechar }: { fechar: () => void }) {
  const { dados, avisar } = useMudanca();
  const envio = useEnvioDaMudanca(avisar);
  const [risco, setRisco] = useState('');
  const [justificativa, setJustificativa] = useState('');
  return (
    <Formulario titulo="Elevar risco" aberto fechar={fechar} confirmar="Elevar risco" envio={envio}
      aoEnviar={() => envio.enviar(() => elevarRisco(null, formulario(dados, { risco, justificativa })) as Promise<EstadoDaTela>, 'Risco elevado.', fechar)}
    >
      <CampoDeEscolha id="d-risco" rotulo="Nova faixa" valor={risco} aoMudar={setRisco} erro={envio.recusa?.campos.risco}
        opcoes={[['', 'Escolha a faixa'], ['medio', ROTULOS_DO_RISCO.medio], ['alto', ROTULOS_DO_RISCO.alto]]} />
      <CampoLongo id="d-just-risco" rotulo="Justificativa" valor={justificativa} aoMudar={setJustificativa} erro={envio.recusa?.campos.justificativa} />
    </Formulario>
  );
}

function DialogoDeTexto({ titulo, rotulo, confirmar, sucesso, ajuda, campo, acao, fechar }: {
  titulo: string; rotulo: string; confirmar: string; sucesso: string; ajuda?: string; campo: string; fechar: () => void;
  acao: (anterior: null, fd: FormData) => Promise<unknown>;
}) {
  const { dados, avisar } = useMudanca();
  const envio = useEnvioDaMudanca(avisar);
  const [texto, setTexto] = useState('');
  return (
    <Formulario titulo={titulo} aberto fechar={fechar} confirmar={confirmar} envio={envio}
      aoEnviar={() => envio.enviar(() => acao(null, formulario(dados, { [campo]: texto })) as Promise<EstadoDaTela>, sucesso, fechar)}
    >
      <CampoLongo id="d-texto" rotulo={rotulo} valor={texto} aoMudar={setTexto} ajuda={ajuda} erro={envio.recusa?.campos[campo]} />
    </Formulario>
  );
}

function DialogoDeConverter({ fechar }: { fechar: () => void }) {
  const { dados, avisar } = useMudanca();
  const envio = useEnvioDaMudanca(avisar);
  return (
    <Formulario titulo="Converter em normal" aberto fechar={fechar} confirmar="Converter em normal" envio={envio}
      aoEnviar={() => envio.enviar(() => converterEmNormal(null, formulario(dados)) as Promise<EstadoDaTela>, 'Mudança convertida em normal.', fechar)}
    >
      <p className="t-corpo-m">A mudança deixa de seguir o modelo e passa pela avaliação e pela aprovação.</p>
    </Formulario>
  );
}

function DialogoDeResultado({ fechar }: { fechar: () => void }) {
  const { dados, avisar } = useMudanca();
  const envio = useEnvioDaMudanca(avisar);
  const [resultado, setResultado] = useState('');
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [licoes, setLicoes] = useState('');
  const revertida = resultado === 'falha' || resultado === 'revertida';
  return (
    <Formulario titulo="Registrar resultado" aberto fechar={fechar} confirmar="Registrar resultado" envio={envio}
      aoEnviar={() => envio.enviar(() => registrarResultadoMudanca(null, formulario(dados, {
        resultado, licoes, inicioReal: instanteDeBrasilia(inicio) ?? '', fimReal: instanteDeBrasilia(fim) ?? '',
      })) as Promise<EstadoDaTela>, 'Resultado registrado.', fechar)}
    >
      <CampoDeEscolha id="d-resultado" rotulo="Resultado" valor={resultado} aoMudar={setResultado} erro={envio.recusa?.campos.resultado}
        opcoes={[['', 'Escolha o resultado'], ...Object.entries(ROTULOS_DO_RESULTADO)]} />
      <CampoDeTexto id="d-inicio-real" tipo="datetime-local" rotulo="Início real" ajuda="Horário de Brasília." valor={inicio} aoMudar={setInicio} erro={envio.recusa?.campos.inicioReal} />
      <CampoDeTexto id="d-fim-real" tipo="datetime-local" rotulo="Fim real" ajuda="Horário de Brasília." valor={fim} aoMudar={setFim} erro={envio.recusa?.campos.fimReal} />
      <CampoLongo id="d-licoes" rotulo="Observações" valor={licoes} aoMudar={setLicoes} erro={envio.recusa?.campos.licoes}
        ajuda={revertida ? 'Descreva o que levou à reversão (30 caracteres ou mais).' : resultado === 'sucesso' ? 'Opcional.' : 'Descreva o que aconteceu e o que aprendemos (30 caracteres ou mais).'} />
      {revertida ? (
        <p className="t-corpo-m">
          <Link className="atd-link" href={`${rota('problemas.registrar')}?mudanca=${dados.numero}`} target="_blank">Registrar problema</Link>
          {' para investigar a causa. Abre em outra aba, e esta revisão continua aqui.'}
        </p>
      ) : null}
    </Formulario>
  );
}

function DialogoDeCancelar({ fechar }: { fechar: () => void }) {
  const { dados, avisar } = useMudanca();
  const envio = useEnvioDaMudanca(avisar);
  const [motivo, setMotivo] = useState('');
  const [observacao, setObservacao] = useState('');
  const escolhido = dados.motivosDeCancelamento.find((m) => String(m.id) === motivo);
  return (
    <Formulario titulo="Cancelar mudança" aberto fechar={fechar} confirmar="Cancelar mudança" critico envio={envio}
      aoEnviar={() => envio.enviar(() => cancelar(null, formulario(dados, { motivoId: motivo, observacao })) as Promise<EstadoDaTela>, 'Mudança cancelada.', fechar)}
    >
      {dados.motivosDeCancelamento.length === 0 ? <p className="t-corpo-m">Nenhum motivo de cancelamento de mudança está cadastrado. Peça ao administrador.</p> : null}
      <CampoDeEscolha id="d-motivo" rotulo="Motivo" valor={motivo} aoMudar={setMotivo} erro={envio.recusa?.campos.motivoId}
        opcoes={[['', 'Escolha o motivo'], ...dados.motivosDeCancelamento.map((m) => [String(m.id), m.rotulo] as [string, string])]} />
      <CampoLongo id="d-observacao" rotulo={escolhido?.exige_texto ? 'Observação (obrigatória)' : 'Observação'} valor={observacao} aoMudar={setObservacao} erro={envio.recusa?.campos.observacao} />
    </Formulario>
  );
}

function Dialogos({ aberto, fechar }: { aberto: Aberto; fechar: () => void }) {
  switch (aberto) {
    case 'avaliar': return <DialogoDeAvanco id={aberto} para="avaliacao" titulo="Enviar para avaliação" fechar={fechar} />;
    case 'enviar_aprovacao': return <DialogoDeAvanco id={aberto} para="aguardando_aprovacao" titulo="Enviar para aprovação" fechar={fechar} />;
    case 'agendar': return <DialogoDeAvanco id={aberto} para="agendada" titulo="Agendar" fechar={fechar} />;
    case 'iniciar': return <DialogoDeAvanco id={aberto} para="em_implementacao" titulo="Iniciar implementação" fechar={fechar} />;
    case 'revisar': return <DialogoDeAvanco id={aberto} para="em_revisao" titulo="Enviar para revisão" fechar={fechar} />;
    case 'fechar': return <DialogoDeAvanco id={aberto} para="fechada" titulo="Fechar" fechar={fechar} />;
    case 'devolver': return <DialogoDeDevolver fechar={fechar} />;
    case 'reagendar': return <DialogoDeReagendar fechar={fechar} />;
    case 'elevar': return <DialogoDeElevar fechar={fechar} />;
    case 'converter': return <DialogoDeConverter fechar={fechar} />;
    case 'resultado': return <DialogoDeResultado fechar={fechar} />;
    case 'cancelar': return <DialogoDeCancelar fechar={fechar} />;
    case 'excecao': return (
      <DialogoDeTexto titulo="Conceder exceção de congelamento" rotulo="Justificativa" confirmar="Conceder exceção" sucesso="Exceção concedida."
        campo="justificativa" ajuda={DICA} acao={concederExcecaoCongelamento} fechar={fechar} />
    );
    case 'reverter': return (
      <DialogoDeTexto titulo="Reverter" rotulo="Motivo da reversão" confirmar="Reverter" sucesso="Mudança revertida." campo="motivo" ajuda={DICA}
        acao={reverterMudanca} fechar={fechar} />
    );
    case 'revisao_pos': return (
      <DialogoDeTexto titulo="Revisão pós-implementação" rotulo="Revisão" confirmar="Registrar revisão" sucesso="Revisão registrada." campo="texto"
        ajuda="Pelo menos 30 caracteres." acao={registrarRevisaoPosImplementacao} fechar={fechar} />
    );
    default: return null;
  }
}
