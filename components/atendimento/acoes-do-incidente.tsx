'use client';
/**
 * Ações da TELA-106 (spec 0023, RF-Q15, RF-Q19 a RF-Q23): o provedor que
 * guarda o diálogo aberto, a mensagem da última ação e o rascunho do editor
 * (só em memória da página, divergência 8), os botões do cabeçalho
 * ("Assumir" ou "Resolver", "Mover para", "Mais ações") e os diálogos
 * (espera, resolução, cancelar, reabrir, atribuir, nova tarefa).
 *
 * Os diálogos ficam FORA de qualquer formulário da tela (AGENTS.md: `<form>`
 * aninhado). Cada formulário usa `onSubmit` com `preventDefault` e
 * `startTransition`, para manter o que a pessoa digitou quando o servidor
 * recusa. Depois de toda gravação, `router.refresh()` relê o registro (a
 * versão nova vem do servidor). Nenhum valor de módulo com Zod é importado
 * aqui (AGENTS.md).
 */
import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react';
import {
  ajustarPrioridadeNoConsole, assumir, atribuirNoConsole, buscarSolicitantes, escalarNoConsole, incidenteGraveNoConsole, justificarNoConsole, voltarPrioridadeNoConsole, cancelarNoConsole, colocarEmEspera, desfazerVinculoNoConsole, lerMembrosDoGrupo, marcarDuplicadoNoConsole,
  moverNoConsole, mudarCopiaNoConsole, novaTarefaNoConsole, resolverFilhosNoConsole, responderAosFilhosNoConsole, reabrirNoConsole, resolverNoConsole, vincularErroConhecido, vincularNoConsole,
} from '@/app/_acoes/atendimento';
import type { ErroConhecidoDoRegistro, ReferenciasDoIncidente } from '@/lib/dados/atendimento';
import type { EstadoDoAtendimento } from '@/lib/dominio/atendimento/estado';
import type { DestinoDoMover, DialogoDoDestino } from '@/lib/dominio/atendimento/mover';
import { DialogoDeCriarProblema } from '@/components/problemas/criar-do-incidente';
import { ComboboxDePessoa, exigirEscolha } from '@/components/administracao/combobox-de-pessoa';
import { ContextoDoEditor } from './contexto-do-editor';
import { estaAberto, ROTULOS_DOS_TIPOS_DE_VINCULO, TIPOS_DE_VINCULO_DO_CONSOLE, type TipoDeVinculoDoConsole } from '@/lib/dominio/atendimento/vinculos';
import { MensagemDaAcao, type Mensagem } from '@/components/administracao/mensagem-da-acao';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { acoesDaB2, graveSemCausa, type EstadoDasAcoesB2 } from '@/lib/dominio/atendimento/b2';

/** O que o servidor decidiu sobre o registro, pronto para a tela. */
export type DadosDasAcoes = {
  /** A tela é de uma ITASK: sem pergunta ao solicitante e sem duplicado (spec 0024, RF-IN16). */
  tarefaDeIncidente?: boolean;
  id: number;
  numero: string;
  versao: number;
  estado: string;
  terminal: boolean;
  grupoId: number | null;
  /** Null: o diálogo de resolução pede a categoria (divergência 12). */
  categoriaId: number | null;
  filhasAbertas: { numero: string; href: string }[];
  destinos: DestinoDoMover[];
  principal: 'assumir' | 'resolver' | null;
  /** RN-010: com outro responsável, "Assumir" leva à confirmação da TELA-115 (só incidente). */
  assumirDeOutro?: string | null;
  /** Como o registro se chama nas frases (o RITM da spec 0028 é "item"). */
  termo?: 'incidente' | 'item' | 'tarefa';
  podeCancelar: boolean;
  /** "Criar problema" no menu (spec 0027, RF-PB09). */
  podeCriarProblema?: boolean;
  aceitaTarefa: boolean;
  referencias: ReferenciasDoIncidente;
  /** Para onde a página volta quando o registro sai do alcance (divergência 13). */
  fila: string;
  /** A rota desta página (a volta do cadastro do fator na mensagem). */
  aqui: string;
  /** Spec 0024, entrega B2 (TELA-119, 120 e 122). Ausente: as ações não aparecem. */
  b2?: EstadoDasAcoesB2;
  /** Spec 0024, leva C2 (RF-IN32): quem está em cópia; ausente, a ação não aparece. */
  copia?: { id: string; nome: string }[];
  /** Spec 0024, leva C2b (RF-IN31): os filhos abertos do pai; ausente ou zero, a faixa não aparece. */
  filhos?: { abertos: number; restritos: number };
};


type DialogoAberto = Exclude<DialogoDoDestino, 'nenhum'> | 'atribuir' | 'nova_tarefa' | 'vincular' | 'problema'
  | 'prioridade' | 'escalar' | 'grave' | 'justificar' | 'copia' | 'responder_filhos' | 'resolver_filhos' | null;
type Destino = 'privada' | 'publica';

type ValorDoContexto = {
  dados: DadosDasAcoes;
  abrir: (d: DialogoAberto) => void;
  mensagem: Mensagem | null;
  avisar: (m: Mensagem | null) => void;
  /** O editor (RF-Q20): destino e rascunho de cada destino. */
  destino: Destino;
  escolherDestino: (d: Destino) => void;
  rascunhos: Record<Destino, string>;
  escrever: (d: Destino, texto: string) => void;
};

const Contexto = createContext<ValorDoContexto | null>(null);

export function useAcoesDoIncidente(): ValorDoContexto {
  const v = useContext(Contexto);
  if (!v) throw new Error('useAcoesDoIncidente fora de ProvedorDoIncidente');
  return v;
}

function base(dados: DadosDasAcoes): FormData {
  const fd = new FormData();
  fd.set('tarefaId', String(dados.id));
  fd.set('numero', dados.numero);
  fd.set('versao', String(dados.versao));
  return fd;
}

function mensagemDe(r: EstadoDoAtendimento): Mensagem {
  if (r.ok) return { tom: 'sucesso', texto: r.mensagem };
  if (r.parcial) return { tom: 'alerta', texto: r.mensagem };
  return { tom: 'critico', texto: r.mensagem };
}

export function ProvedorDoIncidente({ dados, destinoInicial = 'privada', children }: { dados: DadosDasAcoes; destinoInicial?: Destino; children: ReactNode }) {
  const [dialogo, setDialogo] = useState<DialogoAberto>(null);
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [destino, setDestino] = useState<Destino>(destinoInicial);
  const [rascunhos, setRascunhos] = useState<Record<Destino, string>>({ privada: '', publica: '' });
  const valor: ValorDoContexto = {
    dados,
    abrir: setDialogo,
    mensagem,
    avisar: setMensagem,
    destino,
    escolherDestino: setDestino,
    rascunhos,
    escrever: (d, texto) => setRascunhos((r) => ({ ...r, [d]: texto })),
  };
  const fechar = () => setDialogo(null);
  return (
    <Contexto.Provider value={valor}>
      <ContextoDoEditor.Provider value={valor}>
      <MensagemDaAcao mensagem={mensagem} volta={dados.aqui} />
      {children}
      <DialogoDeEspera aberto={dialogo === 'espera'} aoFechar={fechar} />
      <DialogoDeResolucao aberto={dialogo === 'resolucao'} aoFechar={fechar} />
      <DialogoDeCancelar aberto={dialogo === 'cancelar'} aoFechar={fechar} />
      <DialogoDeReabrir aberto={dialogo === 'reabrir'} aoFechar={fechar} />
      <DialogoDeAtribuir aberto={dialogo === 'atribuir'} aoFechar={fechar} />
      <DialogoDeNovaTarefa aberto={dialogo === 'nova_tarefa'} aoFechar={fechar} />
      <DialogoDeCriarProblema
        numero={dados.numero} aberto={dialogo === 'problema'} aoFechar={fechar} servicos={dados.referencias.servicos} grupos={dados.referencias.grupos}
      />
      <DialogoDeDuplicado aberto={dialogo === 'duplicado'} aoFechar={fechar} />
      <DialogoDeVincular aberto={dialogo === 'vincular'} aoFechar={fechar} />
      {dados.copia ? <DialogoDeCopia aberto={dialogo === 'copia'} aoFechar={fechar} pessoas={dados.copia} /> : null}
      {dados.filhos ? <DialogoDeResponderAosFilhos aberto={dialogo === 'responder_filhos'} aoFechar={fechar} filhos={dados.filhos} /> : null}
      {dados.filhos ? <DialogoDeResolverFilhos aberto={dialogo === 'resolver_filhos'} aoFechar={fechar} filhos={dados.filhos} /> : null}
      <DialogoDeConclusao aberto={dialogo === 'concluir'} para="concluida" aoFechar={fechar} />
      <DialogoDeConclusao aberto={dialogo === 'nao_concluir'} para="nao_concluida" aoFechar={fechar} />
      {dados.b2 ? (
        <>
          <DialogoDePrioridade aberto={dialogo === 'prioridade'} aoFechar={fechar} b2={dados.b2} />
          <DialogoDeEscalar aberto={dialogo === 'escalar'} aoFechar={fechar} b2={dados.b2} />
          <DialogoDeGrave aberto={dialogo === 'grave'} aoFechar={fechar} b2={dados.b2} />
          <DialogoDeJustificar aberto={dialogo === 'justificar'} aoFechar={fechar} />
        </>
      ) : null}
      </ContextoDoEditor.Provider>
    </Contexto.Provider>
  );
}

/** Envia, avisa e relê; devolve o estado para o diálogo decidir o resto. */
export function useEnvio() {
  const router = useRouter();
  const { avisar, dados } = useAcoesDoIncidente();
  const [pendente, iniciar] = useTransition();
  function enviar(acao: (a: EstadoDoAtendimento | null, fd: FormData) => Promise<EstadoDoAtendimento>, fd: FormData, depois: (r: EstadoDoAtendimento) => void) {
    if (pendente) return;
    iniciar(async () => {
      const r = await acao(null, fd);
      if (r.ok && r.saiuDoAlcance) {
        const grupo = fd.get('grupoId');
        router.push(`${dados.fila}?movido=${encodeURIComponent(dados.numero)}${typeof grupo === 'string' ? `&para=${encodeURIComponent(grupo)}` : ''}`);
        return;
      }
      avisar(mensagemDe(r));
      depois(r);
      if (r.ok || r.parcial || r.reler) router.refresh();
    });
  }
  return { pendente, enviar };
}

// ---------------------------------------------------------------------
// Cabeçalho: ação principal, Mover para e Mais ações
// ---------------------------------------------------------------------

function MenuSimples({ rotulo, icone, children }: { rotulo: string; icone: 'chevron-down' | 'ellipsis'; children: (fechar: () => void) => ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    function fora(e: MouseEvent) {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false);
    }
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape') setAberto(false);
    }
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [aberto]);
  return (
    <div className="menu-linha" ref={raiz}>
      <button type="button" className="botao botao--secundario" aria-expanded={aberto} aria-controls={id} onClick={() => setAberto((a) => !a)}>
        <span>{rotulo}</span>
        <Icone nome={icone} />
      </button>
      {aberto ? <div id={id} role="menu">{children(() => setAberto(false))}</div> : null}
    </div>
  );
}

export function AcoesDoCabecalho() {
  const { dados, abrir } = useAcoesDoIncidente();
  const { pendente, enviar } = useEnvio();

  function assumirAgora() {
    const fd = new FormData();
    fd.set('tarefaId', String(dados.id));
    fd.set('numero', dados.numero);
    enviar(assumir, fd, () => {});
  }

  function mover(d: DestinoDoMover) {
    if (d.dialogo !== 'nenhum') {
      abrir(d.dialogo);
      return;
    }
    const fd = base(dados);
    fd.set('para', d.para);
    fd.set('notaPublica', 'false');
    enviar(moverNoConsole, fd, () => {});
  }

  return (
    <div className="acoes">
      {dados.principal === 'assumir' ? (
        <Botao tipo="primario" icone="user-check" carregando={pendente} onClick={assumirAgora}>Assumir</Botao>
      ) : dados.principal === 'resolver' ? (
        <Botao tipo="primario" icone="circle-check" onClick={() => abrir('resolucao')}>Resolver</Botao>
      ) : null}
      {dados.assumirDeOutro ? <BotaoLink tipo="secundario" icone="user-check" href={dados.assumirDeOutro}>Assumir</BotaoLink> : null}
      {dados.destinos.length > 0 ? (
        <MenuSimples rotulo="Mover para" icone="chevron-down">
          {(fechar) => dados.destinos.map((d) => (
            <button
              key={d.para} type="button" role="menuitem" aria-disabled={!d.habilitado || undefined}
              aria-describedby={d.motivo ? `motivo-${d.para}` : undefined}
              onClick={() => { if (!d.habilitado) return; fechar(); mover(d); }}
            >
              <span className="flex flex-col items-start">
                <span>{d.rotulo}</span>
                {d.motivo ? <span id={`motivo-${d.para}`} className="ajuda">{d.motivo}</span> : null}
              </span>
            </button>
          ))}
        </MenuSimples>
      ) : null}
      {dados.podeCancelar || dados.podeCriarProblema || (!dados.tarefaDeIncidente && estaAberto(dados.estado)) ? (
        <MenuSimples rotulo="Mais ações" icone="ellipsis">
          {(fechar) => (
            <>
              {itensDaB2(dados).map((item) => (
                <button key={item.dialogo} type="button" role="menuitem" onClick={() => { fechar(); abrir(item.dialogo); }}>{item.rotulo}</button>
              ))}
              {dados.podeCriarProblema ? (
                <button type="button" role="menuitem" onClick={() => { fechar(); abrir('problema'); }}>Criar problema</button>
              ) : null}
              {!dados.tarefaDeIncidente && estaAberto(dados.estado) ? (
                <button type="button" role="menuitem" onClick={() => { fechar(); abrir('duplicado'); }}>Marcar como duplicado</button>
              ) : null}
              {dados.podeCancelar ? (
                <button type="button" role="menuitem" onClick={() => { fechar(); abrir('cancelar'); }}>{`Cancelar ${dados.termo ?? 'incidente'}`}</button>
              ) : null}
            </>
          )}
        </MenuSimples>
      ) : null}
    </div>
  );
}

/** "Atribuir" do resumo lateral (RF-Q16). */
export function BotaoAtribuir() {
  const { abrir, dados } = useAcoesDoIncidente();
  if (dados.terminal) return null;
  return <button type="button" className="link-acesso" onClick={() => abrir('atribuir')}>Atribuir</button>;
}

/** "Nova tarefa" da aba Tarefas (TELA-123). */
export function BotaoNovaTarefa() {
  const { abrir, dados } = useAcoesDoIncidente();
  if (!dados.aceitaTarefa) return null;
  return <Botao icone="check" onClick={() => abrir('nova_tarefa')}>Nova tarefa</Botao>;
}

// ---------------------------------------------------------------------
// Diálogos
// ---------------------------------------------------------------------

function ErroDoCampo({ id, texto }: { id: string; texto: string | undefined }) {
  if (!texto) return null;
  return <p className="erro-campo" id={id}><Icone nome="circle-alert" tamanho={16} />{texto}</p>;
}

/** O formulário de um diálogo: erro geral numa faixa e os erros dos campos. */
function useFormularioDoDialogo(aoFechar: () => void) {
  const [erro, setErro] = useState<string | null>(null);
  const [campos, setCampos] = useState<Partial<Record<string, string>>>({});
  const { pendente, enviar } = useEnvio();
  function submeter(e: FormEvent<HTMLFormElement>, acao: Parameters<typeof enviar>[0], extra: (fd: FormData) => void, aoParcial?: (r: EstadoDoAtendimento & { ok: false }) => void) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    extra(fd);
    enviar(acao, fd, (r) => {
      if (r.ok) {
        setErro(null);
        setCampos({});
        aoFechar();
        return;
      }
      if (r.parcial && aoParcial) {
        aoParcial(r);
        return;
      }
      setErro(r.mensagem);
      setCampos(r.campos ?? {});
    });
  }
  return { erro, campos, pendente, submeter };
}

function Rodape({ pendente, rotulo, aoFechar, critico }: { pendente: boolean; rotulo: string; aoFechar: () => void; critico?: boolean }) {
  return (
    <div className="botoes">
      <Botao tipo="terciario" onClick={aoFechar}>Voltar</Botao>
      <Botao type="submit" tipo={critico ? 'critico' : 'primario'} carregando={pendente}>{rotulo}</Botao>
    </div>
  );
}

function DialogoDeEspera({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const { dados, escolherDestino, escrever } = useAcoesDoIncidente();
  const [motivo, setMotivo] = useState('');
  const { erro, campos, pendente, submeter } = useFormularioDoDialogo(aoFechar);
  const id = useId();
  const pausa = dados.referencias.motivosDeEspera.find((m) => m.codigo === motivo)?.pausaSla;
  return (
    <Dialogo aberto={aberto} titulo={`Colocar ${dados.numero} em espera`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-4" noValidate
        onSubmit={(e) => {
          const pergunta = String(new FormData(e.currentTarget).get('pergunta') ?? '');
          submeter(e, colocarEmEspera, (fd) => { fd.set('tarefaId', String(dados.id)); fd.set('numero', dados.numero); fd.set('versao', String(dados.versao)); }, () => {
            // Resposta parcial (divergência 11): a espera ficou; a pergunta vai ao editor como resposta.
            escrever('publica', pergunta);
            escolherDestino('publica');
            aoFechar();
          });
        }}
      >
        {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
        <fieldset className="flex flex-col gap-2">
          <legend className="campo-rotulo">Motivo da espera</legend>
          {dados.referencias.motivosDeEspera.map((m) => (
            <label key={m.codigo} className="opcao">
              <input type="radio" name="motivoEspera" value={m.codigo} checked={motivo === m.codigo} onChange={() => setMotivo(m.codigo)} />
              {m.rotulo}
              <span className="ajuda">{m.pausaSla ? '(pausa o SLA)' : '(o SLA continua correndo)'}</span>
            </label>
          ))}
          <ErroDoCampo id={`${id}-motivo`} texto={campos.motivoEspera} />
        </fieldset>
        {motivo === 'outro' ? (
          <div className="campo">
            <label className="campo-rotulo" htmlFor={`${id}-outro`}>Descreva o motivo</label>
            <textarea id={`${id}-outro`} name="outro" className="controle" aria-invalid={campos.outro ? true : undefined} aria-describedby={`${id}-outro-ajuda ${id}-outro-erro`} />
            <p className="ajuda" id={`${id}-outro-ajuda`}>Pelo menos 10 caracteres. Vai como nota privada.</p>
            <ErroDoCampo id={`${id}-outro-erro`} texto={campos.outro} />
          </div>
        ) : null}
        {motivo ? (
          <Faixa tom="informacao" viva={false}>{pausa ? `O relógio do SLA para enquanto ${dados.termo === 'tarefa' ? 'a tarefa' : `o ${dados.termo ?? 'incidente'}`} estiver em espera.` : 'O relógio do SLA continua correndo durante a espera.'}</Faixa>
        ) : null}
        {dados.tarefaDeIncidente ? null : (
          <div className="campo">
            <label className="campo-rotulo" htmlFor={`${id}-pergunta`}>Pergunta ao solicitante (opcional)</label>
            <textarea id={`${id}-pergunta`} name="pergunta" className="controle" aria-describedby={`${id}-pergunta-ajuda`} />
            <p className="ajuda" id={`${id}-pergunta-ajuda`}>Sai como resposta ao solicitante, depois da espera gravada.</p>
            <ErroDoCampo id={`${id}-pergunta-erro`} texto={campos.pergunta} />
          </div>
        )}
        <Rodape pendente={pendente} rotulo="Colocar em espera" aoFechar={aoFechar} />
      </form>
    </Dialogo>
  );
}

/** Concluir a tarefa (ou dá-la por não concluída) com o que foi feito (RN-160). */
function DialogoDeConclusao({ aberto, para, aoFechar }: { aberto: boolean; para: 'concluida' | 'nao_concluida'; aoFechar: () => void }) {
  const { dados } = useAcoesDoIncidente();
  const { erro, campos, pendente, submeter } = useFormularioDoDialogo(aoFechar);
  const id = useId();
  const titulo = para === 'concluida' ? 'Concluir' : 'Marcar como não concluída';
  return (
    <Dialogo aberto={aberto} titulo={`${titulo}: ${dados.numero}`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-4" noValidate
        onSubmit={(e) => submeter(e, moverNoConsole, (fd) => {
          fd.set('tarefaId', String(dados.id));
          fd.set('numero', dados.numero);
          fd.set('versao', String(dados.versao));
          fd.set('para', para);
          fd.set('notaPublica', 'false');
        })}
      >
        {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-nota`}>{para === 'concluida' ? 'O que foi feito' : 'Por que não foi concluída'}</label>
          <textarea id={`${id}-nota`} name="nota" className="controle" aria-invalid={campos.nota ? true : undefined} aria-describedby={`${id}-nota-ajuda ${id}-nota-erro`} />
          <p className="ajuda" id={`${id}-nota-ajuda`}>Vai como nota privada da tarefa.</p>
          <ErroDoCampo id={`${id}-nota-erro`} texto={campos.nota} />
        </div>
        <Rodape pendente={pendente} rotulo={titulo} aoFechar={aoFechar} />
      </form>
    </Dialogo>
  );
}

function DialogoDeResolucao({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const { dados } = useAcoesDoIncidente();
  const [solucao, setSolucao] = useState('');
  const { erro, campos, pendente, submeter } = useFormularioDoDialogo(aoFechar);
  const id = useId();
  const bloqueio = dados.filhasAbertas[0];
  const { abrir } = useAcoesDoIncidente();
  const b2 = dados.b2;
  return (
    <Dialogo aberto={aberto} titulo={`Resolver ${dados.numero}`} aoFechar={aoFechar}>
      {!bloqueio && b2 && graveSemCausa(b2) ? (
        <div className="flex flex-col gap-4">
          <Faixa
            tom="alerta" viva={false}
            acao={b2.coordena ? <button type="button" className="atd-link" onClick={() => { aoFechar(); abrir('justificar'); }}>Justificar sem análise de causa</button> : undefined}
          >
            Este é um incidente grave sem problema vinculado. {A.graveSemProblemaAoResolver}
          </Faixa>
          <div className="botoes"><Botao tipo="terciario" onClick={aoFechar}>Voltar</Botao></div>
        </div>
      ) : bloqueio ? (
        <div className="flex flex-col gap-4">
          <Faixa tom="alerta" viva={false} acao={<a className="atd-link" href={bloqueio.href}>Abrir a {bloqueio.numero}</a>}>
            {dados.filhasAbertas.length === 1
              ? `A tarefa ${bloqueio.numero} está aberta. Conclua ou cancele a tarefa antes de resolver.`
              : `${dados.filhasAbertas.length} tarefas estão abertas, entre elas ${bloqueio.numero}. Conclua ou cancele as tarefas antes de resolver.`}
          </Faixa>
          <div className="botoes"><Botao tipo="terciario" onClick={aoFechar}>Voltar</Botao></div>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4" noValidate
          onSubmit={(e) => submeter(e, resolverNoConsole, (fd) => { fd.set('tarefaId', String(dados.id)); fd.set('numero', dados.numero); fd.set('versao', String(dados.versao)); }, () => {
            // Resposta parcial (divergência 12): a categoria ficou; o diálogo fica aberto com o código e a solução.
          })}
        >
          {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
          <div className="campo">
            <label className="campo-rotulo" htmlFor={`${id}-codigo`}>Código de resolução</label>
            <select id={`${id}-codigo`} name="codigo" className="controle" defaultValue="" aria-invalid={campos.codigo ? true : undefined} aria-describedby={`${id}-codigo-erro`}>
              <option value="" disabled>Escolha o código</option>
              {dados.referencias.codigosDeResolucao.map((c) => <option key={c.codigo} value={c.codigo}>{c.rotulo}</option>)}
            </select>
            <ErroDoCampo id={`${id}-codigo-erro`} texto={campos.codigo} />
          </div>
          {dados.categoriaId === null ? (
            <div className="campo">
              <label className="campo-rotulo" htmlFor={`${id}-categoria`}>Categoria</label>
              <select id={`${id}-categoria`} name="categoriaId" className="controle" defaultValue="" aria-describedby={`${id}-categoria-ajuda ${id}-categoria-erro`}>
                <option value="" disabled>Escolha a categoria</option>
                {dados.referencias.categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
              <p className="ajuda" id={`${id}-categoria-ajuda`}>O incidente ainda não tem categoria; ela é gravada antes da resolução.</p>
              <ErroDoCampo id={`${id}-categoria-erro`} texto={campos.categoriaId} />
            </div>
          ) : null}
          <div className="campo">
            <label className="campo-rotulo" htmlFor={`${id}-solucao`}>Solução</label>
            <textarea
              id={`${id}-solucao`} name="solucao" className="controle" value={solucao} onChange={(e) => setSolucao(e.target.value)}
              aria-invalid={campos.solucao ? true : undefined} aria-describedby={`${id}-solucao-ajuda ${id}-solucao-erro`}
            />
            <p className="ajuda" id={`${id}-solucao-ajuda`}>De 20 a 5.000 caracteres ({solucao.length.toLocaleString('pt-BR')} de 5.000). Vai como resposta ao solicitante.</p>
            <ErroDoCampo id={`${id}-solucao-erro`} texto={campos.solucao} />
          </div>
          <Rodape pendente={pendente} rotulo="Resolver" aoFechar={aoFechar} />
        </form>
      )}
    </Dialogo>
  );
}

function DialogoDeCancelar({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const { dados } = useAcoesDoIncidente();
  const [motivoId, setMotivoId] = useState('');
  const { erro, campos, pendente, submeter } = useFormularioDoDialogo(aoFechar);
  const id = useId();
  const exige = dados.referencias.motivosDeCancelamento.find((m) => String(m.id) === motivoId)?.exigeTexto ?? false;
  return (
    <Dialogo aberto={aberto} titulo={`Cancelar ${dados.numero}`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-4" noValidate
        onSubmit={(e) => submeter(e, cancelarNoConsole, (fd) => { fd.set('tarefaId', String(dados.id)); fd.set('numero', dados.numero); fd.set('versao', String(dados.versao)); })}
      >
        {erro ? <Faixa tom="critico" viva={false}>{`${erro} Nada foi alterado.`}</Faixa> : null}
        <Faixa tom="informacao" viva={false}>
          {dados.termo === 'tarefa' ? 'O motivo fica registrado na tarefa.' : 'O solicitante recebe o motivo, e o relógio do SLA para.'}
        </Faixa>
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-motivo`}>Motivo do cancelamento</label>
          <select
            id={`${id}-motivo`} name="motivoId" className="controle" value={motivoId} onChange={(e) => setMotivoId(e.target.value)}
            aria-invalid={campos.motivoId ? true : undefined} aria-describedby={`${id}-motivo-erro`}
          >
            <option value="" disabled>Escolha o motivo</option>
            {dados.referencias.motivosDeCancelamento.map((m) => <option key={m.id} value={m.id}>{m.rotulo}</option>)}
          </select>
          <ErroDoCampo id={`${id}-motivo-erro`} texto={campos.motivoId} />
        </div>
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-obs`}>{exige ? 'Observação' : 'Observação (opcional)'}</label>
          <textarea id={`${id}-obs`} name="observacao" className="controle" required={exige} aria-describedby={`${id}-obs-ajuda ${id}-obs-erro`} />
          <p className="ajuda" id={`${id}-obs-ajuda`}>Até 1.000 caracteres.</p>
          <ErroDoCampo id={`${id}-obs-erro`} texto={campos.observacao} />
        </div>
        <Rodape pendente={pendente} rotulo={`Cancelar ${dados.termo ?? 'incidente'}`} aoFechar={aoFechar} critico />
      </form>
    </Dialogo>
  );
}

function DialogoDeReabrir({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const { dados } = useAcoesDoIncidente();
  const { erro, campos, pendente, submeter } = useFormularioDoDialogo(aoFechar);
  const id = useId();
  return (
    <Dialogo aberto={aberto} titulo={`Reabrir ${dados.numero}`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-4" noValidate
        onSubmit={(e) => submeter(e, reabrirNoConsole, (fd) => { fd.set('tarefaId', String(dados.id)); fd.set('numero', dados.numero); fd.set('versao', String(dados.versao)); })}
      >
        {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-motivo`}>Motivo da reabertura</label>
          <textarea id={`${id}-motivo`} name="motivo" className="controle" aria-invalid={campos.motivo ? true : undefined} aria-describedby={`${id}-ajuda ${id}-erro`} />
          <p className="ajuda" id={`${id}-ajuda`}>Pelo menos 10 caracteres. Vai como nota privada.</p>
          <ErroDoCampo id={`${id}-erro`} texto={campos.motivo} />
        </div>
        <Rodape pendente={pendente} rotulo="Reabrir" aoFechar={aoFechar} />
      </form>
    </Dialogo>
  );
}

/** Membros ativos do grupo escolhido (o responsável é opcional). */
function useMembros(grupoId: string) {
  const [membros, setMembros] = useState<{ id: string; nome: string }[]>([]);
  useEffect(() => {
    let vivo = true;
    const id = Number(grupoId);
    const pedido = Number.isSafeInteger(id) && id > 0 ? lerMembrosDoGrupo(id) : Promise.resolve([]);
    pedido.then((m) => { if (vivo) setMembros(m); }, () => { if (vivo) setMembros([]); });
    return () => { vivo = false; };
  }, [grupoId]);
  return membros;
}

function CamposDeGrupo({ id, grupoId, setGrupoId, campos }: { id: string; grupoId: string; setGrupoId: (g: string) => void; campos: Partial<Record<string, string>> }) {
  const { dados } = useAcoesDoIncidente();
  const membros = useMembros(grupoId);
  return (
    <>
      <div className="campo">
        <label className="campo-rotulo" htmlFor={`${id}-grupo`}>Grupo</label>
        <select
          id={`${id}-grupo`} name="grupoId" className="controle" value={grupoId} onChange={(e) => setGrupoId(e.target.value)}
          aria-invalid={campos.grupoId ? true : undefined} aria-describedby={`${id}-grupo-erro`}
        >
          <option value="" disabled>Escolha o grupo</option>
          {dados.referencias.grupos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
        </select>
        <ErroDoCampo id={`${id}-grupo-erro`} texto={campos.grupoId} />
      </div>
      <div className="campo">
        <label className="campo-rotulo" htmlFor={`${id}-responsavel`}>Responsável (opcional)</label>
        <select id={`${id}-responsavel`} name="responsavelId" className="controle" defaultValue="" aria-describedby={`${id}-responsavel-erro`}>
          <option value="">Sem responsável</option>
          {membros.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </select>
        <ErroDoCampo id={`${id}-responsavel-erro`} texto={campos.responsavelId} />
      </div>
    </>
  );
}

function DialogoDeAtribuir({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const { dados } = useAcoesDoIncidente();
  const [grupoId, setGrupoId] = useState(dados.grupoId === null ? '' : String(dados.grupoId));
  const { erro, campos, pendente, submeter } = useFormularioDoDialogo(aoFechar);
  const id = useId();
  const mudouGrupo = grupoId !== (dados.grupoId === null ? '' : String(dados.grupoId));
  return (
    <Dialogo aberto={aberto} titulo={`Atribuir ${dados.numero}`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-4" noValidate
        onSubmit={(e) => submeter(e, atribuirNoConsole, (fd) => { fd.set('tarefaId', String(dados.id)); fd.set('numero', dados.numero); fd.set('versao', String(dados.versao)); })}
      >
        {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
        <CamposDeGrupo id={id} grupoId={grupoId} setGrupoId={setGrupoId} campos={campos} />
        {mudouGrupo ? (
          <div className="campo">
            <label className="campo-rotulo" htmlFor={`${id}-motivo`}>Motivo da troca de grupo</label>
            <textarea id={`${id}-motivo`} name="motivo" className="controle" aria-invalid={campos.motivo ? true : undefined} aria-describedby={`${id}-motivo-erro`} />
            <ErroDoCampo id={`${id}-motivo-erro`} texto={campos.motivo} />
          </div>
        ) : null}
        <Rodape pendente={pendente} rotulo="Atribuir" aoFechar={aoFechar} />
      </form>
    </Dialogo>
  );
}

function DialogoDeNovaTarefa({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const { dados } = useAcoesDoIncidente();
  const [grupoId, setGrupoId] = useState('');
  const { erro, campos, pendente, submeter } = useFormularioDoDialogo(aoFechar);
  const id = useId();
  return (
    <Dialogo aberto={aberto} titulo={`Nova tarefa em ${dados.numero}`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-4" noValidate
        onSubmit={(e) => submeter(e, novaTarefaNoConsole, (fd) => { fd.set('paiId', String(dados.id)); fd.set('numero', dados.numero); })}
      >
        {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
        <p className="t-corpo-m text-texto-secundario">A tarefa vale só para este incidente e não altera nenhum modelo.</p>
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-titulo`}>Título</label>
          <input id={`${id}-titulo`} name="titulo" className="controle" aria-invalid={campos.titulo ? true : undefined} aria-describedby={`${id}-titulo-erro`} />
          <ErroDoCampo id={`${id}-titulo-erro`} texto={campos.titulo} />
        </div>
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-descricao`}>Descrição (opcional)</label>
          <textarea id={`${id}-descricao`} name="descricao" className="controle" aria-describedby={`${id}-descricao-erro`} />
          <ErroDoCampo id={`${id}-descricao-erro`} texto={campos.descricao} />
        </div>
        <CamposDeGrupo id={id} grupoId={grupoId} setGrupoId={setGrupoId} campos={campos.grupoId ? { ...campos, grupoId: 'Escolha o grupo que vai fazer a tarefa.' } : campos} />
        <Rodape pendente={pendente} rotulo="Criar tarefa" aoFechar={aoFechar} />
      </form>
    </Dialogo>
  );
}

/** "Vincular" da aba Vínculos (spec 0024, RF-IN02). */
export function BotaoVincular() {
  const { abrir } = useAcoesDoIncidente();
  return <Botao icone="check" onClick={() => abrir('vincular')}>Vincular</Botao>;
}

/**
 * TELA-131 Faixa de erro conhecido do serviço (spec 0024, seção 18.2). Os
 * artigos vêm do servidor (`erros_conhecidos_do_registro`). "Usar o contorno
 * na resposta" só existe quando o solicitante lê o artigo, e só põe o texto
 * no editor da resposta: nada sai sem a pessoa enviar.
 */
export function FaixaDeErroConhecido({ artigos, hrefDoArtigo, hrefDaResposta }: {
  artigos: readonly ErroConhecidoDoRegistro[]; hrefDoArtigo: Record<string, string>; hrefDaResposta: string;
}) {
  const { dados } = useAcoesDoIncidente();
  const editor = useContext(ContextoDoEditor);
  const router = useRouter();
  const { pendente, enviar } = useEnvio();
  const [vinculando, setVinculando] = useState<string | null>(null);
  function vincular(numero: string) {
    const fd = new FormData();
    fd.set('numero', numero);
    fd.set('tarefaId', String(dados.id));
    fd.set('usadoNaResolucao', 'false');
    setVinculando(numero);
    enviar(vincularErroConhecido, fd, () => {});
  }
  function usarContorno(contorno: string) {
    if (!editor) return;
    editor.escolherDestino('publica');
    editor.escrever('publica', contorno);
    router.push(hrefDaResposta, { scroll: false });
  }
  return (
    <div className="flex flex-col gap-2">
      {artigos.map((a) => (
        <Faixa
          key={a.id} tom="informacao" viva={false}
          acao={(
            <div className="flex flex-wrap gap-2">
              <BotaoLink tipo="terciario" href={hrefDoArtigo[a.numero] ?? '#'}>Ver artigo</BotaoLink>
              <Botao tipo="secundario" carregando={pendente && vinculando === a.numero} onClick={() => vincular(a.numero)}
                aria-label={`Vincular ${a.numero} ao incidente`}>Vincular</Botao>
              {a.legivel_pelo_solicitante && a.contorno ? (
                <Botao tipo="secundario" onClick={() => usarContorno(a.contorno ?? '')}>Usar o contorno na resposta</Botao>
              ) : null}
            </div>
          )}
        >
          <strong>Erro conhecido do serviço:</strong> {a.titulo} <span className="t-mono-m">({a.numero})</span>
        </Faixa>
      ))}
    </div>
  );
}

const textoDosFilhos = (n: number) => `${n} ${n === 1 ? 'incidente filho aberto' : 'incidentes filhos abertos'}`;

/**
 * Os filhos abertos do pai (spec 0024, leva C2b, RF-IN31): responder a
 * todos enquanto o pai está aberto e, com o pai resolvido, resolvê-los com a
 * mesma solução. Os restritos ficam de fora das duas.
 */
export function FaixaDosFilhos() {
  const { abrir, dados } = useAcoesDoIncidente();
  if (!dados.filhos || dados.filhos.abertos === 0) return null;
  const aberto = ['novo', 'em_atendimento', 'em_espera'].includes(dados.estado);
  const resolvido = dados.estado === 'resolvido';
  if (!aberto && !resolvido) return null;
  return (
    <Faixa
      tom="informacao" viva={false}
      acao={aberto
        ? <Botao tipo="secundario" onClick={() => abrir('responder_filhos')}>Responder aos filhos</Botao>
        : <Botao tipo="secundario" onClick={() => abrir('resolver_filhos')}>Resolver os filhos</Botao>}
    >
      Este incidente tem {textoDosFilhos(dados.filhos.abertos)}
      {dados.filhos.restritos > 0 ? `, ${dados.filhos.restritos} restrito${dados.filhos.restritos === 1 ? '' : 's'}` : ''}.
    </Faixa>
  );
}

function DialogoDeResponderAosFilhos({ aberto, aoFechar, filhos }: { aberto: boolean; aoFechar: () => void; filhos: { abertos: number; restritos: number } }) {
  const { dados } = useAcoesDoIncidente();
  const { erro, campos, pendente, submeter } = useFormularioDoDialogo(aoFechar);
  const id = useId();
  return (
    <Dialogo aberto={aberto} titulo={`Responder aos filhos de ${dados.numero}`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-4" noValidate
        onSubmit={(e) => submeter(e, responderAosFilhosNoConsole, (fd) => { fd.set('tarefaId', String(dados.id)); fd.set('numero', dados.numero); })}
      >
        {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
        <p className="t-corpo-m text-texto-secundario">
          A resposta vai como nota pública a {textoDosFilhos(filhos.abertos)}, também aos que você não lê.
          {filhos.restritos > 0 ? ' Os restritos ficam de fora.' : ''} Para responder neste incidente, use a aba Atividade.
        </p>
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-corpo`}>Resposta aos filhos</label>
          <textarea id={`${id}-corpo`} name="corpo" className="controle" rows={6} aria-invalid={campos.corpo ? true : undefined} aria-describedby={`${id}-corpo-erro`} />
          <ErroDoCampo id={`${id}-corpo-erro`} texto={campos.corpo} />
        </div>
        <Rodape pendente={pendente} rotulo="Enviar aos filhos" aoFechar={aoFechar} />
      </form>
    </Dialogo>
  );
}

function DialogoDeResolverFilhos({ aberto, aoFechar, filhos }: { aberto: boolean; aoFechar: () => void; filhos: { abertos: number; restritos: number } }) {
  const { dados } = useAcoesDoIncidente();
  const { erro, pendente, submeter } = useFormularioDoDialogo(aoFechar);
  return (
    <Dialogo aberto={aberto} titulo={`Resolver os filhos de ${dados.numero}`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-4" noValidate
        onSubmit={(e) => submeter(e, resolverFilhosNoConsole, (fd) => { fd.set('tarefaId', String(dados.id)); fd.set('numero', dados.numero); fd.set('versao', String(dados.versao)); })}
      >
        {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
        <p className="t-corpo-m">
          {textoDosFilhos(filhos.abertos)} serão resolvidos com o código e a solução de {dados.numero}, também os que você não lê.
          Ficam abertos os restritos e os que não podem ser resolvidos: sem categoria, com tarefa aberta ou grave sem problema.
        </p>
        <Rodape pendente={pendente} rotulo="Resolver os filhos" aoFechar={aoFechar} />
      </form>
    </Dialogo>
  );
}

/** "Pessoas em cópia" no resumo (spec 0024, leva C2): abre o diálogo. */
export function BotaoCopia() {
  const { abrir, dados } = useAcoesDoIncidente();
  if (!dados.copia) return null;
  return <Botao tipo="terciario" onClick={() => abrir('copia')}>Pessoas em cópia</Botao>;
}

/**
 * Incluir e retirar pessoas em cópia (RF-IN32). Até 10; quem decide é o
 * banco (registro restrito, lote, teto). A pessoa só sai pela lista daqui.
 */
function DialogoDeCopia({ aberto, aoFechar, pessoas }: { aberto: boolean; aoFechar: () => void; pessoas: { id: string; nome: string }[] }) {
  const { dados } = useAcoesDoIncidente();
  const { pendente, enviar } = useEnvio();
  const [erro, setErro] = useState<string | null>(null);
  const [chave, setChave] = useState(0);
  function mandar(operacao: 'incluir' | 'retirar', pessoa: string) {
    const fd = new FormData();
    fd.set('tarefaId', String(dados.id));
    fd.set('numero', dados.numero);
    fd.set('pessoa', pessoa);
    fd.set('operacao', operacao);
    enviar(mudarCopiaNoConsole, fd, (r) => {
      setErro(r.ok ? null : r.mensagem);
      if (r.ok) setChave((c) => c + 1);
    });
  }
  function incluir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente || exigirEscolha(e.currentTarget)) return;
    const pessoa = new FormData(e.currentTarget).get('pessoa');
    if (typeof pessoa === 'string' && pessoa) mandar('incluir', pessoa);
  }
  return (
    <Dialogo aberto={aberto} titulo={`Pessoas em cópia em ${dados.numero}`} aoFechar={aoFechar}>
      <div className="flex flex-col gap-4">
        {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
        <p className="t-corpo-m text-texto-secundario">
          Quem está em cópia acompanha as respostas do incidente pelo portal. Até 10 pessoas.
        </p>
        {pessoas.length === 0 ? <p className="t-corpo-m">Ninguém em cópia.</p> : (
          <ul className="flex flex-col gap-2" aria-label="Pessoas em cópia">
            {pessoas.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>{p.nome}</span>
                <Botao tipo="terciario" carregando={pendente} onClick={() => mandar('retirar', p.id)} aria-label={`Retirar ${p.nome} da cópia`}>Retirar</Botao>
              </li>
            ))}
          </ul>
        )}
        <form className="flex flex-col gap-4" noValidate onSubmit={incluir}>
          <ComboboxDePessoa key={chave} rotulo="Incluir pessoa" nome="pessoa" inicial={null} buscar={buscarSolicitantes} />
          <div className="botoes">
            <Botao tipo="terciario" onClick={aoFechar}>Voltar</Botao>
            <Botao type="submit" tipo="primario" carregando={pendente}>Incluir em cópia</Botao>
          </div>
        </form>
      </div>
    </Dialogo>
  );
}

/** "Desfazer" de um vínculo de saída; a recusa do banco vai para a faixa da página. */
export function BotaoDesfazerVinculo({ vinculoId, numero }: { vinculoId: number; numero: string }) {
  const { dados } = useAcoesDoIncidente();
  const { pendente, enviar } = useEnvio();
  function desfazer() {
    const fd = new FormData();
    fd.set('tarefaId', String(dados.id));
    fd.set('numero', dados.numero);
    fd.set('vinculoId', String(vinculoId));
    enviar(desfazerVinculoNoConsole, fd, () => {});
  }
  return (
    <Botao tipo="terciario" carregando={pendente} onClick={desfazer} aria-label={`Desfazer o vínculo com ${numero}`}>Desfazer</Botao>
  );
}

function CampoDeNumero({ id, nome, rotulo, ajuda, erro }: { id: string; nome: string; rotulo: string; ajuda: string; erro: string | undefined }) {
  return (
    <div className="campo">
      <label className="campo-rotulo" htmlFor={id}>{rotulo}</label>
      <input id={id} name={nome} className="controle" autoComplete="off" aria-invalid={erro ? true : undefined} aria-describedby={`${id}-ajuda ${id}-erro`} />
      <p className="ajuda" id={`${id}-ajuda`}>{ajuda}</p>
      <ErroDoCampo id={`${id}-erro`} texto={erro} />
    </div>
  );
}

function DialogoDeDuplicado({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const { dados } = useAcoesDoIncidente();
  const { erro, campos, pendente, submeter } = useFormularioDoDialogo(aoFechar);
  const id = useId();
  return (
    <Dialogo aberto={aberto} titulo={`Marcar ${dados.numero} como duplicado`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-4" noValidate
        onSubmit={(e) => submeter(e, marcarDuplicadoNoConsole, (fd) => { fd.set('tarefaId', String(dados.id)); fd.set('numero', dados.numero); fd.set('versao', String(dados.versao)); })}
      >
        {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
        <CampoDeNumero id={`${id}-original`} nome="original" rotulo="Número do incidente original" ajuda="Por exemplo, INC0000123." erro={campos.original} />
        <Faixa tom="informacao" viva={false}>
          Este incidente é fechado, as tarefas abertas são canceladas e o solicitante é avisado. A solução do original chega aqui quando ele for resolvido.
        </Faixa>
        <Rodape pendente={pendente} rotulo="Fechar como duplicado" aoFechar={aoFechar} />
      </form>
    </Dialogo>
  );
}

function DialogoDeVincular({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const { dados } = useAcoesDoIncidente();
  const [tipo, setTipo] = useState<TipoDeVinculoDoConsole>('relacionado');
  const { erro, campos, pendente, submeter } = useFormularioDoDialogo(aoFechar);
  const id = useId();
  // Duplicado só enquanto este incidente está aberto.
  const tipos = TIPOS_DE_VINCULO_DO_CONSOLE.filter((t) => t !== 'duplicado_de' || estaAberto(dados.estado));
  return (
    <Dialogo aberto={aberto} titulo={`Vincular a ${dados.numero}`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-4" noValidate
        onSubmit={(e) => submeter(e, vincularNoConsole, (fd) => { fd.set('tarefaId', String(dados.id)); fd.set('numero', dados.numero); })}
      >
        {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-tipo`}>Tipo do vínculo</label>
          <select id={`${id}-tipo`} name="tipo" className="controle" value={tipo} onChange={(e) => setTipo(e.target.value as TipoDeVinculoDoConsole)}>
            {tipos.map((t) => <option key={t} value={t}>{ROTULOS_DOS_TIPOS_DE_VINCULO[t]}</option>)}
          </select>
          <ErroDoCampo id={`${id}-tipo-erro`} texto={campos.tipo} />
        </div>
        <CampoDeNumero id={`${id}-destino`} nome="destino" rotulo="Número do registro" ajuda="Incidente, problema ou mudança." erro={campos.destino} />
        <Rodape pendente={pendente} rotulo="Criar vínculo" aoFechar={aoFechar} />
      </form>
    </Dialogo>
  );
}

// ---------------------------------------------------------------------
// Spec 0024, entrega B2: prioridade (TELA-119), escalonamento (TELA-120) e
// incidente grave (TELA-122). O banco decide; a tela só esconde o que a
// pessoa não pode pedir.
// ---------------------------------------------------------------------

const PRIORIDADES = ['P1', 'P2', 'P3', 'P4'] as const;
export type { EstadoDasAcoesB2 };

/** Os itens da B2 no menu, com o diálogo de cada um. */
function itensDaB2(dados: DadosDasAcoes): { dialogo: Exclude<DialogoAberto, null>; rotulo: string }[] {
  if (!dados.b2 || dados.tarefaDeIncidente || !estaAberto(dados.estado)) return [];
  return acoesDaB2(dados.b2).map((a) => ({ dialogo: a.acao, rotulo: a.rotulo }));
}

function CampoDeMotivo({ id, nome, rotulo, ajuda, erro }: { id: string; nome: string; rotulo: string; ajuda: string; erro: string | undefined }) {
  return (
    <div className="campo">
      <label className="campo-rotulo" htmlFor={`${id}-${nome}`}>{rotulo}</label>
      <textarea
        id={`${id}-${nome}`} name={nome} className="controle" aria-invalid={erro ? true : undefined}
        aria-describedby={`${id}-${nome}-ajuda ${id}-${nome}-erro`}
      />
      <p className="ajuda" id={`${id}-${nome}-ajuda`}>{ajuda}</p>
      <ErroDoCampo id={`${id}-${nome}-erro`} texto={erro} />
    </div>
  );
}

function DialogoDePrioridade({ aberto, aoFechar, b2 }: { aberto: boolean; aoFechar: () => void; b2: EstadoDasAcoesB2 }) {
  const { dados } = useAcoesDoIncidente();
  const { erro, campos, pendente, submeter } = useFormularioDoDialogo(aoFechar);
  const volta = useFormularioDoDialogo(aoFechar);
  const id = useId();
  return (
    <Dialogo aberto={aberto} titulo={`Ajustar a prioridade de ${dados.numero}`} aoFechar={aoFechar}>
      <div className="flex flex-col gap-4">
        {erro ?? volta.erro ? <Faixa tom="critico" viva={false}>{erro ?? volta.erro}</Faixa> : null}
        <p className="t-corpo-m">
          {b2.ajustada
            ? `Prioridade atual: ${b2.prioridade ?? 'sem prioridade'}, ajustada${b2.ajustadaPor ? ` por ${b2.ajustadaPor}` : ''}.`
            : `Prioridade atual: ${b2.prioridade ?? 'sem prioridade'}, calculada pelo impacto e pela urgência.`}
        </p>
        {b2.ajustada ? (
          <form
            noValidate
            onSubmit={(e) => volta.submeter(e, voltarPrioridadeNoConsole, (fd) => { fd.set('tarefaId', String(dados.id)); fd.set('numero', dados.numero); fd.set('versao', String(dados.versao)); })}
          >
            <Botao type="submit" tipo="secundario" carregando={volta.pendente}>Voltar à calculada</Botao>
          </form>
        ) : null}
        <form
          className="flex flex-col gap-4" noValidate
          onSubmit={(e) => submeter(e, ajustarPrioridadeNoConsole, (fd) => { fd.set('tarefaId', String(dados.id)); fd.set('numero', dados.numero); fd.set('versao', String(dados.versao)); })}
        >
          <div className="campo">
            <label className="campo-rotulo" htmlFor={`${id}-prioridade`}>Nova prioridade</label>
            <select id={`${id}-prioridade`} name="prioridade" className="controle" defaultValue="" aria-invalid={campos.prioridade ? true : undefined} aria-describedby={`${id}-prioridade-erro`}>
              <option value="" disabled>Escolha a prioridade</option>
              {PRIORIDADES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <ErroDoCampo id={`${id}-prioridade-erro`} texto={campos.prioridade} />
          </div>
          <CampoDeMotivo id={id} nome="motivo" rotulo="Motivo do ajuste" ajuda="Escreva o motivo do ajuste. De 10 a 500 caracteres; fica registrado no incidente." erro={campos.motivo} />
          <Rodape pendente={pendente} rotulo="Ajustar prioridade" aoFechar={aoFechar} />
        </form>
      </div>
    </Dialogo>
  );
}

function DialogoDeEscalar({ aberto, aoFechar, b2 }: { aberto: boolean; aoFechar: () => void; b2: EstadoDasAcoesB2 }) {
  const { dados } = useAcoesDoIncidente();
  const [tipo, setTipo] = useState<'funcional' | 'hierarquico'>(b2.sensivel ? 'hierarquico' : 'funcional');
  const { erro, campos, pendente, submeter } = useFormularioDoDialogo(aoFechar);
  const id = useId();
  const grupos = dados.referencias.grupos.filter((g) => g.id !== dados.grupoId);
  return (
    <Dialogo aberto={aberto} titulo={`Escalar ${dados.numero}`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-4" noValidate
        onSubmit={(e) => submeter(e, escalarNoConsole, (fd) => { fd.set('tarefaId', String(dados.id)); fd.set('numero', dados.numero); fd.set('versao', String(dados.versao)); fd.set('tipo', tipo); })}
      >
        {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
        <fieldset className="flex flex-col gap-2">
          <legend className="campo-rotulo">Tipo de escalonamento</legend>
          <label className="opcao">
            <input type="radio" name="tipoEscolhido" value="funcional" checked={tipo === 'funcional'} disabled={b2.sensivel} onChange={() => setTipo('funcional')} />
            Funcional
            <span className="ajuda">{b2.sensivel ? '(registro sensível segue pela reatribuição)' : '(leva o incidente a outro grupo)'}</span>
          </label>
          <label className="opcao">
            <input type="radio" name="tipoEscolhido" value="hierarquico" checked={tipo === 'hierarquico'} onChange={() => setTipo('hierarquico')} />
            Hierárquico
            <span className="ajuda">(avisa a coordenação do grupo)</span>
          </label>
        </fieldset>
        {tipo === 'funcional' ? (
          <>
            <div className="campo">
              <label className="campo-rotulo" htmlFor={`${id}-grupo`}>Grupo de destino</label>
              <select id={`${id}-grupo`} name="grupoId" className="controle" defaultValue="" aria-invalid={campos.grupoId ? true : undefined} aria-describedby={`${id}-grupo-erro`}>
                <option value="" disabled>Escolha o grupo</option>
                {grupos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
              </select>
              <ErroDoCampo id={`${id}-grupo-erro`} texto={campos.grupoId} />
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="campo-rotulo">Nível</legend>
              <label className="opcao"><input type="radio" name="nivel" value="N2" defaultChecked />N2</label>
              <label className="opcao"><input type="radio" name="nivel" value="N3" />N3</label>
              <ErroDoCampo id={`${id}-nivel-erro`} texto={campos.nivel} />
            </fieldset>
          </>
        ) : (
          <Faixa tom="informacao" viva={false}>
            {`Os coordenadores do grupo ${b2.grupoNome ?? 'do incidente'} serão avisados. O incidente continua no grupo.`}
          </Faixa>
        )}
        <CampoDeMotivo id={id} nome="motivo" rotulo="Motivo" ajuda="De 10 a 500 caracteres. Vai como nota privada." erro={campos.motivo} />
        <Rodape pendente={pendente} rotulo="Escalar" aoFechar={aoFechar} />
      </form>
    </Dialogo>
  );
}

function DialogoDeGrave({ aberto, aoFechar, b2 }: { aberto: boolean; aoFechar: () => void; b2: EstadoDasAcoesB2 }) {
  const { dados } = useAcoesDoIncidente();
  const { erro, campos, pendente, submeter } = useFormularioDoDialogo(aoFechar);
  const id = useId();
  const declarar = !b2.grave;
  return (
    <Dialogo aberto={aberto} titulo={declarar ? `Declarar ${dados.numero} incidente grave` : `Retirar a marca de incidente grave de ${dados.numero}`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-4" noValidate
        onSubmit={(e) => submeter(e, incidenteGraveNoConsole, (fd) => {
          fd.set('tarefaId', String(dados.id)); fd.set('numero', dados.numero); fd.set('versao', String(dados.versao)); fd.set('grave', String(declarar));
        })}
      >
        {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
        <p className="t-corpo-m">
          {declarar
            ? 'A coordenação do grupo, a do grupo de suporte do serviço e a administração serão avisadas. Para resolver, o incidente vai precisar de um problema vinculado ou da justificativa do coordenador.'
            : 'O incidente deixa de exigir problema vinculado para ser resolvido.'}
        </p>
        <CampoDeMotivo id={id} nome="motivo" rotulo="Motivo" ajuda="De 10 a 500 caracteres. Vai como nota privada." erro={campos.motivo} />
        <Rodape pendente={pendente} rotulo={declarar ? 'Declarar incidente grave' : 'Retirar a marca'} aoFechar={aoFechar} critico={declarar} />
      </form>
    </Dialogo>
  );
}

function DialogoDeJustificar({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const { dados } = useAcoesDoIncidente();
  const { erro, campos, pendente, submeter } = useFormularioDoDialogo(aoFechar);
  const id = useId();
  return (
    <Dialogo aberto={aberto} titulo={`Encerrar ${dados.numero} sem análise de causa`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-4" noValidate
        onSubmit={(e) => submeter(e, justificarNoConsole, (fd) => { fd.set('tarefaId', String(dados.id)); fd.set('numero', dados.numero); fd.set('versao', String(dados.versao)); })}
      >
        {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
        <p className="t-corpo-m">Com a justificativa, o incidente grave pode ser resolvido sem problema vinculado. Se for reaberto, a justificativa perde o efeito.</p>
        <CampoDeMotivo id={id} nome="justificativa" rotulo="Justificativa" ajuda="De 20 a 1.000 caracteres. Vai como nota privada." erro={campos.justificativa} />
        <Rodape pendente={pendente} rotulo="Salvar justificativa" aoFechar={aoFechar} />
      </form>
    </Dialogo>
  );
}
