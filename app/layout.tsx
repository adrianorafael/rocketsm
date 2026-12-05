/**
 * Layout raiz (SD-050). Sem visual: a identidade, as fontes e os tokens entram
 * com as telas da Fase 3, depois do portão de design.
 *
 * `connection()` torna a renderização dinâmica, condição para o Next aplicar o
 * nonce da CSP às próprias tags de script (next@16.5.0,
 * dist/docs/app/guides/content-security-policy.md, "Forcing dynamic rendering").
 */
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { connection } from 'next/server';
import './globals.css';

export const metadata: Metadata = {
  title: 'FeedSM',
};

export default async function LayoutRaiz({ children }: { children: ReactNode }) {
  await connection();
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
