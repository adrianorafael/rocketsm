/**
 * 403 de toda rota sem moldura própria que chama `forbidden()` (revisão da
 * spec 0018, achado 2). As telas de entrada têm `app/(acesso)/forbidden.tsx`,
 * dentro da moldura delas (que já tem o `<main>`). Sem este arquivo, o Next mostra a página padrão, em inglês
 * e com estilo inline que a CSP recusa. Depende de
 * `experimental.authInterrupts` (spec 0003); arquivo `forbidden.js`
 * conferido em node_modules/next/dist/docs/app/api-reference/file-conventions/forbidden.md
 * (Server Component, sem props, com `<Link>`). Sem quadro no Figma (spec
 * 0018, desvio 10): segue `app/not-found.tsx`.
 *
 * Duas saídas: pedir outro link (o caso comum é o link de criar a senha que
 * já não vale) e ir para o início.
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
        acao={
          <div className="flex flex-wrap gap-3">
            <BotaoLink tipo="primario" href={rota('recuperar-acesso')}>Pedir um novo link</BotaoLink>
            <BotaoLink tipo="secundario" href={rota('inicio')}>Ir para o início</BotaoLink>
          </div>
        }
      />
    </main>
  );
}
