'use client';
/** Os vínculos pelo número e a nova tarefa da TELA-107 (spec 0027, RF-PB14 e RF-PB15); vínculo não se desfaz. */
import { useState, type FormEvent } from 'react';
import { vincularNoProblema } from '@/app/_acoes/problemas';
import { criarTarefaFilha } from '@/app/_acoes/registros';
import { CampoDeEscolha, CampoDeTexto, CampoLongo } from '@/components/atendimento/mudancas/campos';
import { Botao } from '@/components/ui/botao';
import { FaixaDaRecusa, useEnvio } from './envio';
import { useProblema } from './provedor';

export function Vincular() {
  const { dados, avisar } = useProblema();
  const envio = useEnvio(avisar);
  const [numero, setNumero] = useState('');
  const [papel, setPapel] = useState('incidente');
  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData();
    fd.set('tarefaId', String(dados.id));
    fd.set('numeroDoVinculo', numero);
    fd.set('papel', papel);
    envio.enviar(() => vincularNoProblema(null, fd), () => { setNumero(''); return 'Vínculo criado.'; });
  }
  return (
    <form className="atd-bloco" onSubmit={submeter} noValidate aria-label="Novo vínculo">
      <CampoDeEscolha id="pv-papel" rotulo="Tipo de vínculo" valor={papel} aoMudar={setPapel}
        opcoes={[['incidente', 'Vincular incidentes'], ['causadora', 'Vincular mudança causadora'], ['resolve', 'Vincular mudança que resolve']]} />
      <CampoDeTexto id="pv-numero" rotulo="Número do registro" valor={numero} aoMudar={setNumero} erro={envio.recusa?.campos.numeroDoVinculo}
        ajuda={papel === 'incidente' ? 'Como INC0004512.' : 'Como CHG0000077.'} />
      <FaixaDaRecusa recusa={envio.recusa} aoAtualizar={envio.limpar} />
      <div><Botao type="submit" carregando={envio.pendente}>Vincular</Botao></div>
    </form>
  );
}

export function NovaTarefa({ grupos, grupoPadrao }: { grupos: { id: number; nome: string }[]; grupoPadrao: string }) {
  const { dados, avisar } = useProblema();
  const envio = useEnvio(avisar);
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [grupoId, setGrupo] = useState(grupos.some((g) => String(g.id) === grupoPadrao) ? grupoPadrao : '');
  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData();
    fd.set('paiId', String(dados.id));
    fd.set('titulo', titulo);
    fd.set('descricao', descricao);
    fd.set('grupoId', grupoId);
    envio.enviar(() => criarTarefaFilha(null, fd), () => { setTitulo(''); setDescricao(''); return 'Tarefa criada.'; });
  }
  return (
    <form className="atd-bloco" onSubmit={submeter} noValidate aria-label="Nova tarefa">
      <CampoDeTexto id="pt-titulo" rotulo="Título da tarefa" valor={titulo} aoMudar={setTitulo} erro={envio.recusa?.campos.titulo} obrigatorio />
      <CampoLongo id="pt-descricao" rotulo="Descrição" valor={descricao} aoMudar={setDescricao} erro={envio.recusa?.campos.descricao} />
      <CampoDeEscolha id="pt-grupo" rotulo="Grupo" valor={grupoId} aoMudar={setGrupo} erro={envio.recusa?.campos.grupoId}
        opcoes={[['', 'Escolha o grupo'], ...grupos.map((g) => [String(g.id), g.nome] as [string, string])]} obrigatorio />
      <FaixaDaRecusa recusa={envio.recusa} aoAtualizar={envio.limpar} />
      <div><Botao type="submit" carregando={envio.pendente}>Criar tarefa</Botao></div>
    </form>
  );
}
