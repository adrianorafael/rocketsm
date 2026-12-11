'use client';
/**
 * Na troca de rota, o foco vai para o `h1` do conteúdo (handoff, seção 4).
 * Na primeira carga não mexe: o leitor de tela já começa pelo topo.
 */
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

export function FocoNoTitulo() {
  const caminho = usePathname();
  const primeiro = useRef(true);
  useEffect(() => {
    if (primeiro.current) {
      primeiro.current = false;
      return;
    }
    const h1 = document.querySelector<HTMLElement>('#conteudo h1');
    if (!h1) return;
    if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
    h1.focus();
  }, [caminho]);
  return null;
}
