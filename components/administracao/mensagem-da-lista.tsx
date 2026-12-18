'use client';
/**
 * O resultado das ações do menu da linha da TELA-202 fica na página, fora
 * da linha (revisão R020B-07): "Convite cancelado." tira a linha da lista no
 * `refresh`, e uma faixa guardada na linha sumiria junto, sem anúncio. A
 * região viva da `MensagemDaAcao` daqui fica montada entre os `refresh`.
 *
 * Depois do `refresh`, se o foco se perdeu (a linha que o tinha saiu da
 * lista e ele caiu no `body`), ele vai para o `h1` da página, como na troca
 * de rota; se continua num elemento da tela, fica onde está.
 */
import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { MensagemDaAcao, type Mensagem } from './mensagem-da-acao';

type MensagemDaLista = { mostrar(m: Mensagem, atualizar: boolean): void };

const Contexto = createContext<MensagemDaLista | null>(null);

/** O canal da página, ou null fora da lista (o menu então mostra a mensagem na linha). */
export function useMensagemDaLista(): MensagemDaLista | null {
  return useContext(Contexto);
}

export function ProvedorDaMensagemDaLista({ volta, children }: { volta: string; children: ReactNode }) {
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [atualizando, iniciar] = useTransition();
  const focarDepois = useRef(false);
  const router = useRouter();

  useEffect(() => {
    if (atualizando || !focarDepois.current) return;
    focarDepois.current = false;
    const ativo = document.activeElement;
    if (ativo && ativo !== document.body && ativo.isConnected) return;
    const h1 = document.querySelector<HTMLElement>('#conteudo h1') ?? document.querySelector<HTMLElement>('h1');
    if (!h1) return;
    if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
    h1.focus();
  }, [atualizando]);

  const canal: MensagemDaLista = {
    mostrar(m, atualizar) {
      setMensagem({ ...m });
      if (!atualizar) return;
      focarDepois.current = true;
      iniciar(() => router.refresh());
    },
  };

  return (
    <Contexto.Provider value={canal}>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      {children}
    </Contexto.Provider>
  );
}
