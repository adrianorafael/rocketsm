'use client';
/** Diálogo de perigo com o foco em "Voltar" (spec 0030, RF-CP23 e RF-CP24). */
import { useEffect, useRef, type ReactNode } from 'react';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';

export function Confirmacao({ aberto, titulo, confirmar, carregando, aoVoltar, aoConfirmar, children }: {
  aberto: boolean; titulo: string; confirmar: string; carregando: boolean;
  aoVoltar: () => void; aoConfirmar: () => void; children: ReactNode;
}) {
  const voltar = useRef<HTMLButtonElement>(null);
  // O `showModal()` do Dialogo roda antes (efeito do filho); `autoFocus` não pegaria.
  useEffect(() => { if (aberto) voltar.current?.focus(); }, [aberto]);
  return (
    <Dialogo aberto={aberto} titulo={titulo} aoFechar={aoVoltar} bloqueado={carregando}>
      {children}
      <div className="flex flex-wrap justify-end gap-3 pilha-estreita">
        <button ref={voltar} type="button" className="botao botao--secundario" onClick={aoVoltar} aria-disabled={carregando || undefined}>Voltar</button>
        <Botao tipo="critico" carregando={carregando} onClick={aoConfirmar}>{confirmar}</Botao>
      </div>
    </Dialogo>
  );
}
