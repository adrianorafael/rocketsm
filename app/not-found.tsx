/**
 * 404 de toda rota sem not-found.tsx próprio e do portal inexistente
 * (`notFound()` no layout do portal sobe para cá). Sem este arquivo, o Next
 * mostra a página padrão, com estilo inline que a CSP recusa (spec 0015,
 * desvio 5). Inexistente e fora do alcance dão a mesma página (RN-006).
 * "Ir para o início" leva a `/`, que abre o portal da pessoa (PEND-164).
 */
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { NAO_ENCONTRADO } from '@/lib/casos-de-uso/portal/telas';
import { rota } from '@/lib/rotas';

export default function NaoEncontrado() {
  return (
    <main id="conteudo" className="conteudo-portal">
      <EstadoVazio
        nivel={1}
        icone="folder-open"
        titulo="Página não encontrada"
        texto={NAO_ENCONTRADO}
        acao={<BotaoLink tipo="secundario" href={rota('inicio')}>Ir para o início</BotaoLink>}
      />
    </main>
  );
}
