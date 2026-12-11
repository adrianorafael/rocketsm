/**
 * 403 de toda rota sem moldura própria que chama `forbidden()` (revisão da
 * spec 0018, achado 2). As telas de entrada têm `app/(acesso)/forbidden.tsx`,
 * dentro da moldura delas (que já tem o `<main>`). Sem este arquivo, o Next
 * mostra a página padrão, em inglês e com estilo inline que a CSP recusa.
 * Depende de `experimental.authInterrupts` (spec 0003); arquivo
 * `forbidden.js` conferido em
 * node_modules/next/dist/docs/app/api-reference/file-conventions/forbidden.md
 * (Server Component, sem props, com `<Link>`). Sem quadro no Figma (spec
 * 0018, desvio 10): segue `app/not-found.tsx`.
 *
 * Texto genérico (spec 0019, RF-G14, PEND-208): a página não sabe por que a
 * conta foi recusada, e o texto do link de senha só cabe em
 * `/redefinir-senha`, que tem o 403 próprio.
 */
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { TEXTO_DO_403, TITULO_DO_403 } from '@/lib/casos-de-uso/portal/telas';
import { rota } from '@/lib/rotas';

export default function AcessoNaoPermitido() {
  return (
    <main id="conteudo" className="conteudo-portal">
      <EstadoVazio
        nivel={1}
        icone="lock"
        titulo={TITULO_DO_403}
        texto={TEXTO_DO_403}
        acao={<BotaoLink tipo="primario" href={rota('inicio')}>Ir para o início</BotaoLink>}
      />
    </main>
  );
}
