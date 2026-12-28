/**
 * Botao (Figma 4:103): primário, secundário ou terciário; como link quando
 * tem `href`. Carregando: `aria-busy` e `aria-disabled`, sem sair da ordem
 * de tabulação (handoff, seção 2). Quem usa num formulário confere o
 * `pending` da ação antes de enviar de novo (o envio do carrinho é idempotente).
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icone, type NomeDoIcone } from './icone';

type Comum = {
  /** `critico`: a ação destrutiva do diálogo (spec 0021, RF-D15). */
  tipo?: 'primario' | 'secundario' | 'terciario' | 'critico';
  icone?: NomeDoIcone;
  /** Ocupa a largura do contêiner. */
  largo?: boolean;
  children: ReactNode;
  className?: string;
};

function classes(tipo: Comum['tipo'], largo: boolean | undefined, className: string | undefined): string {
  return ['botao', `botao--${tipo ?? 'secundario'}`, largo ? 'w-full' : '', className ?? ''].filter(Boolean).join(' ');
}

export function Botao({
  tipo, icone, largo, children, className, carregando, desabilitado, type = 'button', ...resto
}: Comum & { carregando?: boolean; desabilitado?: boolean; type?: 'button' | 'submit'; name?: string; value?: string; formAction?: string; form?: string; onClick?: () => void; autoFocus?: boolean; id?: string; 'aria-describedby'?: string }) {
  const inerte = carregando || desabilitado;
  return (
    <button
      type={type}
      className={classes(tipo, largo, className)}
      aria-busy={carregando || undefined}
      aria-disabled={inerte || undefined}
      {...resto}
    >
      {carregando ? <Icone nome="loader-circle" className="gira" /> : icone ? <Icone nome={icone} /> : null}
      <span>{children}</span>
    </button>
  );
}

/** `prefetch` só para desligar a pré-busca de página cuja leitura tem efeito (a trilha grava o acesso). */
export function BotaoLink({ tipo, icone, largo, children, className, href, onClick, prefetch }: Comum & { href: string; onClick?: () => void; prefetch?: false }) {
  return (
    <Link href={href} className={classes(tipo, largo, className)} onClick={onClick} prefetch={prefetch}>
      {icone ? <Icone nome={icone} /> : null}
      <span>{children}</span>
    </Link>
  );
}
