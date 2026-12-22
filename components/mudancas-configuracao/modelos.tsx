'use client';
/** Aba "Modelos padrão" da TELA-129 (spec 0027, RF-PB24 e RF-PB25): lista com busca; o gestor cria e edita. */
import { useState, type FormEvent } from 'react';
import { salvarModeloConferido } from '@/app/_acoes/mudancas';
import { CampoDeEscolha, CampoDeTexto, CampoLongo } from '@/components/atendimento/mudancas/campos';
import type { ModeloDaConfiguracao } from '@/lib/dados/mudancas';
import { FASES, ROTULOS_DA_FASE } from '@/lib/dominio/mudancas/tela';
import { dataEHora } from '@/lib/dominio/portal/apresentacao';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Faixa } from '@/components/ui/faixa';
import { useEnvioDaConfiguracao } from './envio';

type Opcao = { id: number; nome: string };
const SITUACOES: [string, string][] = [['inativo', 'Inativo'], ['ativo', 'Ativo'], ['suspenso', 'Suspenso']];
export const AVISO_DA_PREAPROVACAO = 'A mudança padrão deste modelo nasce em rascunho e é agendada sem aprovação.';

export function Modelos({ modelos, servicos, grupos, podeEditar }: {
  modelos: ModeloDaConfiguracao[]; servicos: Opcao[]; grupos: Opcao[]; podeEditar: boolean;
}) {
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<ModeloDaConfiguracao | 'novo' | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const q = busca.trim().toLocaleLowerCase('pt-BR');
  const achados = modelos.filter((m) => !q || [m.nome, m.servico, m.grupo].some((x) => x?.toLocaleLowerCase('pt-BR').includes(q)));
  // O modelo em edição é relido depois do conflito: a versão nova entra, o digitado fica.
  const atual = editando !== null && editando !== 'novo' ? (modelos.find((m) => m.id === editando.id) ?? editando) : editando;
  return (
    <section className="flex flex-col gap-4" aria-label="Modelos padrão">
      {mensagem ? <Faixa tom="sucesso">{mensagem}</Faixa> : null}
      <CampoDeTexto id="mo-busca" rotulo="Buscar por nome, serviço ou grupo" valor={busca} aoMudar={setBusca} />
      {podeEditar ? <div><Botao tipo="primario" onClick={() => { setMensagem(null); setEditando('novo'); }}>Novo modelo</Botao></div> : null}
      {achados.length === 0 ? <EstadoVazio icone="inbox" titulo="Nenhum modelo" texto={q ? 'Nenhum modelo com este termo.' : 'Os modelos de mudança padrão aparecem aqui.'} /> : (
        <ul className="flex flex-col gap-3">
          {achados.map((m) => (
            <li key={m.id} className="atd-bloco">
              <h2 className="t-titulo-4">{m.nome}</h2>
              <dl className="definicoes">
                <div><dt>Grupo</dt><dd>{m.grupo ?? 'Sem grupo'}</dd></div>
                <div><dt>Serviço</dt><dd>{m.servico ?? 'Sem serviço'}</dd></div>
                <div><dt>Situação</dt><dd>{SITUACOES.find(([v]) => v === m.situacao)?.[1] ?? m.situacao}</dd></div>
                <div><dt>Janela máxima</dt><dd>{`${m.janela_maxima_minutos} min`}</dd></div>
                <div><dt>Usos</dt><dd>{m.usos}</dd></div>
                <div><dt>Pré-aprovado em</dt><dd>{m.ativado_em ? `${dataEHora(m.ativado_em) ?? ''}${m.ativado_por ? ` por ${m.ativado_por}` : ''}` : 'Nunca'}</dd></div>
              </dl>
              <details>
                <summary className="atd-link">Planos e tarefas</summary>
                <dl className="definicoes">
                  <div className="largo"><dt>Descrição</dt><dd>{m.descricao ?? 'Sem descrição'}</dd></div>
                  <div className="largo"><dt>Plano de implementação</dt><dd>{m.plano_implementacao}</dd></div>
                  <div className="largo"><dt>Plano de teste</dt><dd>{m.plano_teste}</dd></div>
                  <div className="largo"><dt>Plano de reversão</dt><dd>{m.plano_reversao}</dd></div>
                  <div><dt>Tempo de reversão</dt><dd>{`${m.tempo_reversao_minutos} min`}</dd></div>
                  <div className="largo"><dt>Tarefas</dt><dd>{m.tarefas.length === 0 ? 'Nenhuma' : m.tarefas.map((t) => `${t.titulo} (${ROTULOS_DA_FASE[t.fase as keyof typeof ROTULOS_DA_FASE] ?? t.fase})`).join('; ')}</dd></div>
                </dl>
              </details>
              {podeEditar ? <div><Botao aria-label={`Editar modelo: ${m.nome}`} onClick={() => { setMensagem(null); setEditando(m); }}>Editar modelo</Botao></div> : null}
            </li>
          ))}
        </ul>
      )}
      <Dialogo aberto={atual !== null} titulo={atual === 'novo' ? 'Novo modelo' : 'Editar modelo'} aoFechar={() => setEditando(null)} folha>
        {atual !== null ? (
          <Formulario key={atual === 'novo' ? 'novo' : atual.id} modelo={atual === 'novo' ? null : atual} servicos={servicos} grupos={grupos}
            voltar={() => setEditando(null)} salvo={() => { setEditando(null); setMensagem('Modelo salvo.'); }} />
        ) : null}
      </Dialogo>
    </section>
  );
}

type Tarefa = { titulo: string; fase: string; grupoId: string };

function Formulario({ modelo, servicos, grupos, voltar, salvo }: {
  modelo: ModeloDaConfiguracao | null; servicos: Opcao[]; grupos: Opcao[]; voltar: () => void; salvo: () => void;
}) {
  const envio = useEnvioDaConfiguracao();
  const [c, setC] = useState({
    nome: modelo?.nome ?? '', descricao: modelo?.descricao ?? '', servicoId: modelo?.servico_id?.toString() ?? '',
    grupoId: modelo?.grupo_id?.toString() ?? '', janelaMaximaMinutos: modelo?.janela_maxima_minutos.toString() ?? '',
    tempoReversaoMinutos: modelo?.tempo_reversao_minutos.toString() ?? '', planoImplementacao: modelo?.plano_implementacao ?? '',
    planoTeste: modelo?.plano_teste ?? '', planoReversao: modelo?.plano_reversao ?? '', situacao: modelo?.situacao ?? 'inativo', justificativa: '',
  });
  const [tarefas, setTarefas] = useState<Tarefa[]>((modelo?.tarefas ?? []).map((t) => ({ titulo: t.titulo, fase: t.fase, grupoId: String(t.grupo_id) })));
  const set = (nome: keyof typeof c) => (v: string) => setC((x) => ({ ...x, [nome]: v }));
  const erro = (nome: string) => envio.recusa?.campos[nome];
  const mudar = (i: number, parte: Partial<Tarefa>) => setTarefas((x) => x.map((t, n) => (n === i ? { ...t, ...parte } : t)));
  const grupoOpcoes: [string, string][] = [['', 'Escolha o grupo'], ...grupos.map((g) => [String(g.id), g.nome] as [string, string])];
  const reativa = modelo?.situacao === 'suspenso' && c.situacao === 'ativo';

  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData();
    const { situacao, justificativa, ...campos } = c;
    for (const [k, v] of Object.entries(campos)) fd.set(k, v);
    if (modelo) {
      fd.set('id', String(modelo.id));
      fd.set('atualizadoEm', modelo.atualizado_em);
    }
    // A situação só vai quando muda.
    if (situacao !== (modelo?.situacao ?? 'inativo')) {
      fd.set('situacao', situacao);
      fd.set('justificativa', justificativa);
    }
    fd.set('tarefas', JSON.stringify(tarefas.map((t) => ({ titulo: t.titulo, fase: t.fase, grupoId: Number(t.grupoId) }))));
    envio.enviar(() => salvarModeloConferido(null, fd), salvo);
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submeter} noValidate>
      <CampoDeTexto id="mo-nome" rotulo="Nome" valor={c.nome} aoMudar={set('nome')} erro={erro('nome')} obrigatorio />
      <CampoLongo id="mo-descricao" rotulo="Descrição" valor={c.descricao} aoMudar={set('descricao')} erro={erro('descricao')} />
      <CampoDeEscolha id="mo-servico" rotulo="Serviço" valor={c.servicoId} aoMudar={set('servicoId')} erro={erro('servicoId')}
        opcoes={[['', 'Sem serviço'], ...servicos.map((s) => [String(s.id), s.nome] as [string, string])]} />
      <CampoDeEscolha id="mo-grupo" rotulo="Grupo" valor={c.grupoId} aoMudar={set('grupoId')} erro={erro('grupoId')} opcoes={grupoOpcoes} />
      <CampoDeTexto id="mo-janela" tipo="number" rotulo="Janela máxima (minutos)" valor={c.janelaMaximaMinutos} aoMudar={set('janelaMaximaMinutos')} erro={erro('janelaMaximaMinutos')} obrigatorio />
      <CampoDeTexto id="mo-reversao" tipo="number" rotulo="Tempo de reversão (minutos)" valor={c.tempoReversaoMinutos} aoMudar={set('tempoReversaoMinutos')} erro={erro('tempoReversaoMinutos')} obrigatorio />
      <CampoLongo id="mo-implementacao" rotulo="Plano de implementação" valor={c.planoImplementacao} aoMudar={set('planoImplementacao')} erro={erro('planoImplementacao')} obrigatorio />
      <CampoLongo id="mo-teste" rotulo="Plano de teste" valor={c.planoTeste} aoMudar={set('planoTeste')} erro={erro('planoTeste')} obrigatorio />
      <CampoLongo id="mo-plano-reversao" rotulo="Plano de reversão" valor={c.planoReversao} aoMudar={set('planoReversao')} erro={erro('planoReversao')} obrigatorio />
      <fieldset className="flex flex-col gap-3">
        <legend className="campo-rotulo">Tarefas do modelo</legend>
        {tarefas.map((t, i) => (
          <div key={i} className="atd-bloco">
            <CampoDeTexto id={`mo-t${i}-titulo`} rotulo={`Título da tarefa ${i + 1}`} valor={t.titulo} aoMudar={(v) => mudar(i, { titulo: v })} />
            <CampoDeEscolha id={`mo-t${i}-fase`} rotulo={`Fase da tarefa ${i + 1}`} valor={t.fase} aoMudar={(v) => mudar(i, { fase: v })}
              opcoes={FASES.map((f) => [f, ROTULOS_DA_FASE[f]] as [string, string])} />
            <CampoDeEscolha id={`mo-t${i}-grupo`} rotulo={`Grupo da tarefa ${i + 1}`} valor={t.grupoId} aoMudar={(v) => mudar(i, { grupoId: v })} opcoes={grupoOpcoes} />
            <div><Botao tipo="terciario" aria-label={`Remover a tarefa ${i + 1}`} onClick={() => setTarefas((x) => x.filter((_, n) => n !== i))}>Remover</Botao></div>
          </div>
        ))}
        {erro('tarefas') ? <p className="erro-campo">{erro('tarefas')}</p> : null}
        <div><Botao onClick={() => setTarefas((x) => [...x, { titulo: '', fase: 'implementacao', grupoId: '' }])}>Adicionar tarefa</Botao></div>
      </fieldset>
      <CampoDeEscolha id="mo-situacao" rotulo="Situação" valor={c.situacao} aoMudar={set('situacao')} erro={erro('situacao')} opcoes={SITUACOES} />
      {reativa ? <CampoLongo id="mo-justificativa" rotulo="Justificativa para reativar" valor={c.justificativa} aoMudar={set('justificativa')} erro={erro('justificativa')} obrigatorio /> : null}
      {c.situacao === 'ativo' ? <Faixa tom="informacao" viva={false}>{AVISO_DA_PREAPROVACAO}</Faixa> : null}
      {envio.recusa ? <Faixa tom="critico">{envio.recusa.mensagem}</Faixa> : null}
      <div className="acoes">
        <Botao tipo="terciario" onClick={voltar}>Voltar</Botao>
        <Botao type="submit" tipo="primario" carregando={envio.pendente}>Salvar modelo</Botao>
      </div>
    </form>
  );
}
