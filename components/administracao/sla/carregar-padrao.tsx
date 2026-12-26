'use client';
/**
 * TELA-218, estado vazio (spec 0033, RF-PS04): "Carregar padrão FeedSM"
 * com confirmação. O banco recusa quando já há definição (outra aba ou
 * outra pessoa carregou antes); a mensagem diz o que aconteceu.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { carregarSlaPadrao } from '@/app/_acoes/configuracao';
import { MENSAGENS_DO_SLA as T } from '@/lib/dominio/configuracao/sla';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export function CarregarPadrao({ volta }: { volta: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [pendente, iniciar] = useTransition();

  function carregar() {
    if (pendente) return;
    setMensagem(null);
    iniciar(async () => {
      const r = await carregarSlaPadrao(null, new FormData());
      setAberto(false);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: T.padraoCarregado(r.valor.definicoes, r.valor.feriados) });
      router.refresh();
    });
  }

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <div className="botoes"><Botao tipo="primario" onClick={() => setAberto(true)}>Carregar padrão FeedSM</Botao></div>
      <Dialogo aberto={aberto} titulo="Carregar o padrão FeedSM?" aoFechar={() => setAberto(false)} folha>
        <div className="flex flex-col gap-4">
          <p className="t-corpo-m">{T.avisoDoPadrao}</p>
          <div className="botoes">
            <Botao onClick={() => setAberto(false)}>Voltar</Botao>
            <Botao tipo="primario" carregando={pendente} onClick={carregar}>Carregar padrão</Botao>
          </div>
        </div>
      </Dialogo>
    </>
  );
}
