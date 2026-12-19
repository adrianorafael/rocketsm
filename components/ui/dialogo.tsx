'use client';
/**
 * Diálogo (spec 0021, RF-D15; quadro 72:19900; desde a spec 0025 em
 * components/ui, também no portal): `<dialog>`
 * nativo aberto por `showModal()` (o navegador prende o foco), título ligado
 * por `aria-labelledby`, o "Fechar" do canto, e Esc, "Fechar" e "Voltar"
 * fecham; o foco volta ao elemento que abriu. Nenhum atributo `style`.
 * `bloqueado` (o reenvio da reconfirmação já saiu, R020B-03): o "Fechar"
 * fica desabilitado e o Esc (`cancel`) não fecha. O navegador pode fechar
 * assim mesmo num segundo Esc (a regra de abuso do `cancel`); então vale o
 * `onClose`, como em qualquer fechamento.
 */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icone } from '@/components/ui/icone';

export function Dialogo({ aberto, titulo, aoFechar, bloqueado = false, folha = false, children }: {
  aberto: boolean; titulo: string; aoFechar: () => void; bloqueado?: boolean;
  /** Abaixo de 768 px ocupa a tela inteira (spec 0025, RF-O21 e RF-O23). */
  folha?: boolean;
  children: ReactNode;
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
    <dialog
      ref={ref} className={folha ? 'dialogo folha' : 'dialogo'} aria-labelledby={`${id}-titulo`} onClose={aoFecharNativo}
      onCancel={(e) => { if (bloqueado) e.preventDefault(); }}
    >
      <div className="corpo">
        <div className="titulo">
          <h2 id={`${id}-titulo`} className="t-titulo-4">{titulo}</h2>
          <button type="button" className="botao-icone" disabled={bloqueado} onClick={() => ref.current?.close()}>
            <Icone nome="x" />
            <span className="visualmente-oculto">Fechar</span>
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
