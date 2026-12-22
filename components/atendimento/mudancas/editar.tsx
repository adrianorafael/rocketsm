'use client';
/**
 * Edição da aba Detalhes (spec 0026, RF-MU17): os campos que o estado ainda
 * permite mudar, num diálogo. No rascunho, planos, justificativas, janela e
 * questionário; na avaliação, só o questionário. O servidor confere de novo.
 */
import { useState, type FormEvent } from 'react';
import { salvarMudanca } from '@/app/_acoes/mudancas';
import { instanteDeBrasilia } from '@/lib/dominio/mudancas/tela';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { useMudanca } from './acoes';
import { CampoDeTexto, CampoLongo } from './campos';
import { FaixaDaRecusa, useEnvioDaMudanca, type EstadoDaTela } from './envio';
import { Questionario, type RespostasDaTela } from './questionario';

export type CamposEditaveis = {
  justificativa: string; planoImplementacao: string; planoTeste: string; planoReversao: string; tempoReversaoMinutos: string;
  justificativaSemTeste: string; justificativaEmergencia: string; janelaInicio: string; janelaFim: string;
};

export function EditarDetalhes({ modo, campos, respostas, criticidade }: {
  modo: 'tudo' | 'questionario'; campos: CamposEditaveis; respostas: RespostasDaTela; criticidade: string | null;
}) {
  const [aberto, setAberto] = useState(false);
  const rotulo = modo === 'tudo' ? 'Editar a mudança' : 'Editar o questionário';
  return (
    <>
      <div><Botao onClick={() => setAberto(true)}>{rotulo}</Botao></div>
      {aberto ? <Dialogos modo={modo} campos={campos} respostas={respostas} criticidade={criticidade} rotulo={rotulo} fechar={() => setAberto(false)} /> : null}
    </>
  );
}

function Dialogos({ modo, campos, respostas, criticidade, rotulo, fechar }: {
  modo: 'tudo' | 'questionario'; campos: CamposEditaveis; respostas: RespostasDaTela; criticidade: string | null; rotulo: string; fechar: () => void;
}) {
  const { dados, avisar } = useMudanca();
  const envio = useEnvioDaMudanca(avisar);
  const [c, setC] = useState(campos);
  const [r, setR] = useState(respostas);
  const set = (nome: keyof CamposEditaveis) => (v: string) => setC((x) => ({ ...x, [nome]: v }));
  const erro = (nome: string) => envio.recusa?.campos[nome];
  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData();
    fd.set('tarefaId', String(dados.id));
    fd.set('versao', String(dados.versao));
    if (modo === 'tudo') {
      for (const [k, v] of Object.entries(c)) {
        // Só o que mudou: campo intocado não vai (a janela exigiria o instante de novo).
        if (v === campos[k as keyof CamposEditaveis]) continue;
        fd.set(k, k === 'janelaInicio' || k === 'janelaFim' ? (instanteDeBrasilia(v) ?? '') : v);
      }
    }
    if (dados.variante !== 'padrao') for (const [k, v] of Object.entries(r)) if (v) fd.set(k, v);
    envio.enviar(() => salvarMudanca(null, fd) as Promise<EstadoDaTela>, 'Mudança salva.', fechar);
  }
  return (
    <Dialogo aberto titulo={rotulo} aoFechar={fechar} folha>
      <form className="flex flex-col gap-4" onSubmit={submeter} noValidate>
        {modo === 'tudo' ? (
          <>
            <CampoDeTexto id="e-janelaInicio" tipo="datetime-local" rotulo="Início planejado" ajuda="Horário de Brasília." valor={c.janelaInicio} aoMudar={set('janelaInicio')} erro={erro('janelaInicio')} />
            <CampoDeTexto id="e-janelaFim" tipo="datetime-local" rotulo="Fim planejado" ajuda="Horário de Brasília." valor={c.janelaFim} aoMudar={set('janelaFim')} erro={erro('janelaFim')} />
            {dados.variante !== 'padrao' ? (
              <>
                <CampoLongo id="e-justificativa" rotulo="Justificativa" valor={c.justificativa} aoMudar={set('justificativa')} erro={erro('justificativa')} />
                {dados.variante === 'emergencial' ? <CampoLongo id="e-emergencia" rotulo="Justificativa da emergência" valor={c.justificativaEmergencia} aoMudar={set('justificativaEmergencia')} erro={erro('justificativaEmergencia')} /> : null}
                <CampoLongo id="e-implementacao" rotulo="Plano de implementação" valor={c.planoImplementacao} aoMudar={set('planoImplementacao')} erro={erro('planoImplementacao')} />
                <CampoLongo id="e-teste" rotulo="Plano de teste" valor={c.planoTeste} aoMudar={set('planoTeste')} erro={erro('planoTeste')} />
                {dados.variante === 'emergencial' ? <CampoLongo id="e-sem-teste" rotulo="Justificativa de não testar" valor={c.justificativaSemTeste} aoMudar={set('justificativaSemTeste')} erro={erro('justificativaSemTeste')} /> : null}
                <CampoLongo id="e-reversao" rotulo="Plano de reversão" valor={c.planoReversao} aoMudar={set('planoReversao')} erro={erro('planoReversao')} />
                <CampoDeTexto id="e-tempo" tipo="number" rotulo="Tempo de reversão (minutos)" valor={c.tempoReversaoMinutos} aoMudar={set('tempoReversaoMinutos')} erro={erro('tempoReversaoMinutos')} />
              </>
            ) : null}
          </>
        ) : null}
        {dados.variante !== 'padrao' ? <Questionario valores={r} aoMudar={setR} criticidade={criticidade} erro={erro('usuarios')} /> : null}
        <FaixaDaRecusa recusa={envio.recusa} aoAtualizar={fechar} />
        <div className="flex flex-wrap gap-3">
          <Botao type="submit" tipo="primario" carregando={envio.pendente}>Salvar alterações</Botao>
          <Botao tipo="terciario" onClick={fechar}>Voltar</Botao>
        </div>
      </form>
    </Dialogo>
  );
}
