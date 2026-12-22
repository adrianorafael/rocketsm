/**
 * 404 do console (spec 0023, G0023-04; R0231-03 da revisão da 0.24.0): o
 * registro invisível, o número inexistente e a fila de grupo que não existe.
 * Sai dentro da moldura, que já tem o `<main>`: por isso este arquivo não
 * tem outro. Inexistente e fora do alcance dão a mesma página (RN-006).
 */
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { NAO_ENCONTRADO } from '@/lib/casos-de-uso/portal/telas';
import { rota } from '@/lib/rotas';

export default function NaoEncontradoNoConsole() {
  return (
    <EstadoVazio
      nivel={1}
      icone="folder-open"
      titulo="Página não encontrada"
      texto={NAO_ENCONTRADO}
      acao={<BotaoLink tipo="secundario" href={rota('filas.do-meu-grupo')}>Voltar para a fila</BotaoLink>}
    />
  );
}
