'use client';
/**
 * Aba Tarefas (spec 0026, RF-MU19): as CTASK por fase, as ações de cada linha
 * que o servidor liberou e "Adicionar tarefa". Os diálogos ficam fora de
 * qualquer formulário da tela.
 */
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { lerMembrosDoGrupo } from '@/app/_acoes/atendimento';
import { cancelar, criarTarefaFilha, mudarEstado } from '@/app/_acoes/registros';
import { FASES, ROTULOS_DA_FASE } from '@/lib/dominio/mudancas/tela';
import { rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';
import { useMudanca } from './acoes';
import { CampoDeEscolha, CampoDeTexto, CampoLongo } from './campos';
import { FaixaDaRecusa, useEnvioDaMudanca, type EstadoDaTela } from './envio';

export type TarefaDaTela = {
  id: number; numero: string; titulo: string; estado: string; versao: number; fase: (typeof FASES)[number]; grupo: string; responsavel: string | null;
  acoes: { para: 'em_atendimento' | 'concluida' | 'nao_concluida' | 'cancelada'; rotulo: string }[];
};

type Pedido = { tarefa: TarefaDaTela; para: 'concluida' | 'nao_concluida' | 'cancelada'; rotulo: string };

export function Tarefas({ itens, novaTarefa }: {
  itens: TarefaDaTela[];
  /** Nulo: a pessoa não pode criar tarefa agora. */
  novaTarefa: { grupos: { id: number; nome: string }[]; grupoPadrao: string } | null;
}) {
  const { avisar, dados } = useMudanca();
  const direto = useEnvioDaMudanca(avisar);
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [criando, setCriando] = useState(false);

  function comecar(t: TarefaDaTela) {
    const fd = new FormData();
    fd.set('tarefaId', String(t.id));
    fd.set('versao', String(t.versao));
    fd.set('para', 'em_atendimento');
    direto.enviar(() => mudarEstado(null, fd) as Promise<EstadoDaTela>, `Tarefa ${t.numero} iniciada.`);
  }

  return (
    <>
      <FaixaDaRecusa recusa={direto.recusa} aoAtualizar={direto.limpar} />
      {itens.length === 0 ? <p className="t-corpo-m text-texto-secundario">Nenhuma tarefa nesta mudança.</p> : FASES.filter((f) => itens.some((t) => t.fase === f)).map((fase) => (
        <div key={fase} className="flex flex-col gap-2">
          <h3 className="t-titulo-4">{ROTULOS_DA_FASE[fase]}</h3>
          <ul className="flex flex-col gap-3">
            {itens.filter((t) => t.fase === fase).map((t) => (
              <li key={t.id} className="atd-bloco">
                <p className="flex flex-wrap items-center gap-2">
                  <Link className="atd-link t-mono-m" href={rota('tarefa', { numero: t.numero })}>{t.numero}</Link>
                  <span>{t.titulo}</span>
                  <EtiquetaEstado codigo={t.estado} />
                </p>
                <p className="t-rotulo-p text-texto-secundario">{`${t.grupo}, ${t.responsavel ?? 'sem responsável'}`}</p>
                {t.acoes.length > 0 ? (
                  <div className="acoes">
                    {t.acoes.map((a) => (
                      <Botao key={a.para} tipo={a.para === 'cancelada' ? 'terciario' : 'secundario'} aria-label={`${a.rotulo} ${t.numero}`}
                        onClick={() => (a.para === 'em_atendimento' ? comecar(t) : setPedido({ tarefa: t, para: a.para, rotulo: a.rotulo }))}
                      >
                        {a.rotulo}
                      </Botao>
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {novaTarefa && !dados.terminal ? <div><Botao onClick={() => setCriando(true)}>Adicionar tarefa</Botao></div> : null}
      {pedido ? <Concluir key={`${pedido.tarefa.id}-${pedido.para}`} {...pedido} fechar={() => setPedido(null)} /> : null}
      {criando && novaTarefa ? <NovaTarefa {...novaTarefa} fechar={() => setCriando(false)} /> : null}
    </>
  );
}

function Concluir({ tarefa, para, rotulo, fechar }: Pedido & { fechar: () => void }) {
  const { avisar, dados } = useMudanca();
  const envio = useEnvioDaMudanca(avisar);
  const [texto, setTexto] = useState('');
  const [motivo, setMotivo] = useState('');
  const cancelando = para === 'cancelada';
  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData();
    fd.set('tarefaId', String(tarefa.id));
    fd.set('versao', String(tarefa.versao));
    if (cancelando) {
      fd.set('motivoId', motivo);
      fd.set('observacao', texto);
      envio.enviar(() => cancelar(null, fd) as Promise<EstadoDaTela>, `Tarefa ${tarefa.numero} cancelada.`, fechar);
    } else {
      fd.set('para', para);
      fd.set('nota', texto);
      envio.enviar(() => mudarEstado(null, fd) as Promise<EstadoDaTela>, `Tarefa ${tarefa.numero} encerrada.`, fechar);
    }
  }
  return (
    <Dialogo aberto titulo={`${rotulo} ${tarefa.numero}`} aoFechar={fechar} folha>
      <form className="flex flex-col gap-4" onSubmit={submeter} noValidate>
        {cancelando ? (
          <>
            {dados.motivosDeCancelamentoDaTarefa.length === 0 ? <p className="t-corpo-m">Nenhum motivo de cancelamento de tarefa de mudança está cadastrado. Peça ao administrador.</p> : null}
            <CampoDeEscolha id="d-motivo-tarefa" rotulo="Motivo" valor={motivo} aoMudar={setMotivo} erro={envio.recusa?.campos.motivoId}
              opcoes={[['', 'Escolha o motivo'], ...dados.motivosDeCancelamentoDaTarefa.map((m) => [String(m.id), m.rotulo] as [string, string])]} />
          </>
        ) : null}
        <CampoLongo id="d-nota-tarefa" rotulo={cancelando ? 'Observação' : 'O que foi feito (obrigatório)'} valor={texto} aoMudar={setTexto} erro={envio.recusa?.campos[cancelando ? 'observacao' : 'nota']} />
        <FaixaDaRecusa recusa={envio.recusa} aoAtualizar={fechar} />
        <div className="flex flex-wrap gap-3">
          <Botao type="submit" tipo={cancelando ? 'critico' : 'primario'} carregando={envio.pendente}>{rotulo}</Botao>
          <Botao tipo="terciario" onClick={fechar}>Voltar</Botao>
        </div>
      </form>
    </Dialogo>
  );
}

function NovaTarefa({ grupos, grupoPadrao, fechar }: { grupos: { id: number; nome: string }[]; grupoPadrao: string; fechar: () => void }) {
  const { avisar, dados } = useMudanca();
  const envio = useEnvioDaMudanca(avisar);
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [fase, setFase] = useState('planejamento');
  const [grupo, setGrupo] = useState(grupoPadrao);
  const [responsavel, setResponsavel] = useState('');
  const [membros, setMembros] = useState<{ id: string; nome: string }[]>([]);
  useEffect(() => {
    let vivo = true;
    const ler = Number(grupo) > 0 ? lerMembrosDoGrupo(Number(grupo)) : Promise.resolve([]);
    void ler.then((m) => { if (vivo) setMembros(m); });
    return () => { vivo = false; };
  }, [grupo]);
  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData();
    for (const [k, v] of Object.entries({ paiId: String(dados.id), titulo, descricao, fase, grupoId: grupo, responsavelId: responsavel })) fd.set(k, v);
    envio.enviar(() => criarTarefaFilha(null, fd) as Promise<EstadoDaTela>, 'Tarefa criada.', fechar);
  }
  return (
    <Dialogo aberto titulo="Adicionar tarefa" aoFechar={fechar} folha>
      <form className="flex flex-col gap-4" onSubmit={submeter} noValidate>
        <CampoDeTexto id="d-titulo" rotulo="Título" valor={titulo} aoMudar={setTitulo} erro={envio.recusa?.campos.titulo} obrigatorio />
        <CampoLongo id="d-descricao" rotulo="Descrição" valor={descricao} aoMudar={setDescricao} erro={envio.recusa?.campos.descricao} />
        <CampoDeEscolha id="d-fase" rotulo="Fase" valor={fase} aoMudar={setFase} opcoes={FASES.map((f) => [f, ROTULOS_DA_FASE[f]] as [string, string])} erro={envio.recusa?.campos.fase} />
        <CampoDeEscolha id="d-grupo" rotulo="Grupo" valor={grupo} aoMudar={(v) => { setGrupo(v); setResponsavel(''); }} erro={envio.recusa?.campos.grupoId}
          opcoes={[['', 'Escolha o grupo'], ...grupos.map((g) => [String(g.id), g.nome] as [string, string])]} />
        <CampoDeEscolha id="d-responsavel" rotulo="Responsável" valor={responsavel} aoMudar={setResponsavel} erro={envio.recusa?.campos.responsavelId}
          opcoes={[['', 'Sem responsável'], ...membros.map((m) => [m.id, m.nome] as [string, string])]} />
        <FaixaDaRecusa recusa={envio.recusa} aoAtualizar={fechar} />
        <div className="flex flex-wrap gap-3">
          <Botao type="submit" tipo="primario" carregando={envio.pendente}>Criar tarefa</Botao>
          <Botao tipo="terciario" onClick={fechar}>Voltar</Botao>
        </div>
      </form>
    </Dialogo>
  );
}
