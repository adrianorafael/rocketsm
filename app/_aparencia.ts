/**
 * Os cookies de aparência (spec 0030, RF-CP10): `feedsm-tema` e
 * `feedsm-densidade`, lidos por `app/layout.tsx`. Valor padrão apaga o
 * cookie. Só em Server Action (o Next não deixa gravar cookie no render).
 */
import 'server-only';
import { cookies } from 'next/headers';
import type { AcessoDados } from '@/lib/dados';

const OPCOES = { path: '/', httpOnly: true, secure: true, sameSite: 'lax', maxAge: 60 * 60 * 24 * 365 } as const;

export async function gravarAparencia(a: { tema: string; densidade: string }): Promise<void> {
  const loja = await cookies();
  if (a.tema === 'claro' || a.tema === 'escuro') loja.set('feedsm-tema', a.tema, OPCOES);
  else loja.delete('feedsm-tema');
  if (a.densidade === 'compacta') loja.set('feedsm-densidade', a.densidade, OPCOES);
  else loja.delete('feedsm-densidade');
}

/**
 * Depois de entrar (ou de abrir o link do e-mail): os cookies passam a ser os
 * da pessoa que entrou. Falha nunca barra a entrada: os cookies são apagados,
 * para não sobrar a aparência de quem usou o navegador antes.
 */
export async function sincronizarAparencia(dados: AcessoDados): Promise<void> {
  try {
    let aparencia = { tema: 'sistema', densidade: 'confortavel' };
    try {
      aparencia = await dados.conta.lerAparencia();
    } catch {
      // segue com o padrão
    }
    await gravarAparencia(aparencia);
  } catch {
    // Sem cookies (teste ou render): nada a fazer.
  }
}
