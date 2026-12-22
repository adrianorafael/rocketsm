/**
 * 404 da base: artigo invisível e inexistente dão a mesma página (SD-010).
 * Sem `<main>`: a moldura já tem um.
 */
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { BotaoLink } from '@/components/ui/botao';
import { NAO_ENCONTRADO } from '@/lib/casos-de-uso/portal/telas';
import { rota } from '@/lib/rotas';

export default function NaoEncontrado() {
  return (
    <EstadoVazio
      nivel={1} icone="book-open" titulo="Página não encontrada" texto={NAO_ENCONTRADO}
      acao={<BotaoLink href={rota('conhecimento')}>Ir para a base de conhecimento</BotaoLink>}
    />
  );
}
