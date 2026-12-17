'use client';
/**
 * Diálogo da administração (spec 0021, RF-D15; quadro 72:19900): `<dialog>`
 * nativo aberto por `showModal()` (o navegador prende o foco), título ligado
 * por `aria-labelledby`, o "Fechar" do canto, e Esc, "Fechar" e "Voltar"
 * fecham; o foco volta ao elemento que abriu. Nenhum atributo `style`.
 */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icone } from '@/components/ui/icone';

export function Dialogo({ aberto, titulo, aoFechar, children }: {
  aberto: boolean; titulo: string; aoFechar: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const origem = useRef<HTMLElement | null>(null);
  const id = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) {
      origem.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      d.showModal();
    } else if (!aberto && d.open) {
      d.close();
    }
  }, [aberto]);

  function aoFecharNativo() {
    aoFechar();
    origem.current?.focus();
  }

  return (
    <dialog ref={ref} className="dialogo" aria-labelledby={`${id}-titulo`} onClose={aoFecharNativo}>
      <div className="corpo">
        <div className="titulo">
          <h2 id={`${id}-titulo`} className="t-titulo-4">{titulo}</h2>
          <button type="button" className="botao-icone" onClick={() => ref.current?.close()}>
            <Icone nome="x" />
            <span className="visualmente-oculto">Fechar</span>
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
