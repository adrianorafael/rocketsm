/** EtiquetaEstado (Figma 6:685): ícone de 16 px e texto em todas as variantes. */
import { estadoDe } from '@/lib/dominio/portal/apresentacao';
import { Icone } from './icone';

export function EtiquetaEstado({ codigo }: { codigo: string }) {
  const e = estadoDe(codigo);
  return (
    <span className={`etiqueta tom-${e.tom}`}>
      <Icone nome={e.icone} tamanho={16} />
      {e.rotulo}
    </span>
  );
}
