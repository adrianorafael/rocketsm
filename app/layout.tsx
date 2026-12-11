/**
 * Layout raiz (SD-050; spec 0015, RF-T01 e RF-T02): idioma, tokens e fontes
 * (app/globals.css), ícone (app/icon.svg e app/apple-icon.png, convenção
 * de dist/docs/app/api-reference/file-conventions/metadata/app-icons.md) e
 * o tema escolhido pela pessoa.
 *
 * Tema (divergência 11): o cookie `feedsm-tema` (claro ou escuro, sem dado
 * pessoal) vira `data-tema` no `<html>`; sem cookie, vale o sistema pelo
 * `prefers-color-scheme` do CSS. Nenhum script inline: a CSP bloqueia.
 *
 * `connection()` torna a renderização dinâmica, condição para o Next aplicar o
 * nonce da CSP às próprias tags de script (next@16.5.0,
 * dist/docs/app/guides/content-security-policy.md, "Forcing dynamic rendering").
 */
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { connection } from 'next/server';
import './globals.css';

export const metadata: Metadata = {
  title: 'FeedSM',
};

/** Nome do cookie da preferência de tema (RN-765); a tela que grava é de outra spec. */
const COOKIE_DO_TEMA = 'feedsm-tema';

export default async function LayoutRaiz({ children }: { children: ReactNode }) {
  await connection();
  const tema = (await cookies()).get(COOKIE_DO_TEMA)?.value;
  return (
    <html lang="pt-BR" data-tema={tema === 'claro' || tema === 'escuro' ? tema : undefined}>
      <body>{children}</body>
    </html>
  );
}
