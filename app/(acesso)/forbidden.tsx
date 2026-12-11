/**
 * 403 das telas de entrada (revisão da spec 0018, achado 2): a sessão sem o
 * link de recuperação recente em `/redefinir-senha` e as ações de senha. Sai
 * dentro da moldura de `app/(acesso)/layout.tsx`, que já tem o `<main>`: por
 * isso este arquivo existe ao lado de `app/forbidden.tsx` (que tem o próprio
 * `<main>`, para as rotas sem moldura). Em português, com saída e sem estilo
 * inline (a CSP recusa a página padrão do Next). Arquivo `forbidden.js`
 * conferido em node_modules/next/dist/docs/app/api-reference/file-conventions/forbidden.md.
 * Sem quadro no Figma (spec 0018, desvio 10): segue as telas de entrada.
 */
import Link from 'next/link';
import { BotaoLink } from '@/components/ui/botao';
import { rota } from '@/lib/rotas';
import { CabecalhoDeAcesso } from '@/components/acesso/comum';
import { TEXTO_DO_403, TITULO_DO_403 } from '@/lib/casos-de-uso/portal/telas';

export default function AcessoNaoPermitidoNaEntrada() {
  return (
    <>
      <CabecalhoDeAcesso titulo={TITULO_DO_403}>{TEXTO_DO_403}</CabecalhoDeAcesso>
      <BotaoLink tipo="primario" largo href={rota('recuperar-acesso')}>Pedir um novo link</BotaoLink>
      <Link className="link-acesso" href={rota('inicio')}>Ir para o início</Link>
    </>
  );
}
