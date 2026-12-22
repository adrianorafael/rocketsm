'use client';
/**
 * Análise de causa raiz, contorno e correção (spec 0027, RF-PB12). Só vai o
 * campo que a pessoa mudou: o que ela não tocou mantém o gravado, mesmo que
 * outra pessoa o tenha mudado no meio. A recusa do servidor não apaga o texto.
 */
import { useState, type FormEvent } from 'react';
import { registrarAnalise } from '@/app/_acoes/problemas';
import { CampoDeEscolha, CampoLongo } from '@/components/atendimento/mudancas/campos';
import { Botao } from '@/components/ui/botao';
import { FaixaDaRecusa, useEnvio } from './envio';
import { formularioDoProblema, useProblema } from './provedor';

export const ROTULOS_DOS_METODOS: [string, string][] = [
  ['', 'Sem método'], ['cinco_porques', 'Cinco porquês'], ['ishikawa', 'Ishikawa'], ['linha_do_tempo', 'Linha do tempo'], ['outro', 'Outro'],
];

export type CamposDaAnalise = {
  causaRaiz: string; metodo: string; contorno: string; solucaoDefinitiva: string; justificativaSemMudanca: string;
};

export function Analise({ campos }: { campos: CamposDaAnalise }) {
  const { dados, avisar } = useProblema();
  const envio = useEnvio(avisar);
  const [edicoes, setEdicoes] = useState<Partial<CamposDaAnalise>>({});
  const valor = (nome: keyof CamposDaAnalise) => edicoes[nome] ?? campos[nome];
  const mudar = (nome: keyof CamposDaAnalise) => (v: string) => setEdicoes((x) => ({ ...x, [nome]: v }));
  const erro = (nome: string) => envio.recusa?.campos[nome];

  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = formularioDoProblema(dados, edicoes as Record<string, string>);
    envio.enviar(() => registrarAnalise(null, fd), () => { setEdicoes({}); return 'Análise salva.'; });
  }

  return (
    <form className="atd-bloco" onSubmit={submeter} noValidate aria-label="Análise do problema">
      <CampoLongo id="an-causa" rotulo="Causa raiz" valor={valor('causaRaiz')} aoMudar={mudar('causaRaiz')} erro={erro('causaRaiz')} ajuda="30 caracteres ou mais para marcar a causa identificada." />
      <CampoDeEscolha id="an-metodo" rotulo="Método de análise" valor={valor('metodo')} aoMudar={mudar('metodo')} erro={erro('metodo')} opcoes={ROTULOS_DOS_METODOS} />
      <CampoLongo id="an-contorno" rotulo="Solução de contorno" valor={valor('contorno')} aoMudar={mudar('contorno')} erro={erro('contorno')} />
      <CampoLongo id="an-solucao" rotulo="Correção definitiva" valor={valor('solucaoDefinitiva')} aoMudar={mudar('solucaoDefinitiva')} erro={erro('solucaoDefinitiva')} />
      <CampoLongo id="an-justificativa" rotulo="Justificativa de correção sem mudança" valor={valor('justificativaSemMudanca')} aoMudar={mudar('justificativaSemMudanca')} erro={erro('justificativaSemMudanca')} />
      <FaixaDaRecusa recusa={envio.recusa} aoAtualizar={envio.limpar} />
      <div><Botao type="submit" tipo="primario" carregando={envio.pendente} desabilitado={Object.keys(edicoes).length === 0}>Salvar análise</Botao></div>
    </form>
  );
}
