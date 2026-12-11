/** 404 do portal: inexistente e fora do alcance dão a mesma página (RN-006). */
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { NAO_ENCONTRADO } from '@/lib/casos-de-uso/portal/telas';

export default function NaoEncontrado() {
  return <EstadoVazio nivel={1} icone="folder-open" titulo="Página não encontrada" texto={NAO_ENCONTRADO} />;
}
