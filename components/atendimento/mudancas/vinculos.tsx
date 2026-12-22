'use client';
/** "Vincular incidente" e "Vincular problema" por número (spec 0026, RF-MU21); vínculo não se desfaz. */
import { useState, type FormEvent } from 'react';
import { vincularNaMudanca } from '@/app/_acoes/mudancas';
import { Botao } from '@/components/ui/botao';
import { useMudanca } from './acoes';
import { CampoDeEscolha, CampoDeTexto } from './campos';
import { FaixaDaRecusa, useEnvioDaMudanca, type EstadoDaTela } from './envio';

export function Vincular() {
  const { dados, avisar } = useMudanca();
  const envio = useEnvioDaMudanca(avisar);
  const [numero, setNumero] = useState('');
  const [tipo, setTipo] = useState('relacionado');
  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData();
    fd.set('tarefaId', String(dados.id));
    fd.set('numeroDoVinculo', numero);
    fd.set('tipo', tipo);
    envio.enviar(() => vincularNaMudanca(null, fd) as Promise<EstadoDaTela>, 'Vínculo criado.', () => setNumero(''));
  }
  return (
    <form className="atd-bloco" onSubmit={submeter} noValidate aria-label="Novo vínculo">
      <CampoDeEscolha id="v-tipo" rotulo="Tipo de vínculo" valor={tipo} aoMudar={setTipo}
        opcoes={[['relacionado', 'Vincular incidente ou problema relacionado'], ['resolve', 'Esta mudança resolve o problema']]} />
      <CampoDeTexto id="v-numero" rotulo="Número do incidente ou problema" valor={numero} aoMudar={setNumero} ajuda="Como INC0004512 ou PRB0000077." />
      <FaixaDaRecusa recusa={envio.recusa} aoAtualizar={envio.limpar} />
      <div><Botao type="submit" carregando={envio.pendente}>Vincular</Botao></div>
    </form>
  );
}
