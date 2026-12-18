/**
 * Selo (3B-3b; spec 0021, RF-D06 e RF-D14): ícone de 16 px e texto em todos
 * os tons, nunca só cor (H1). Usa a `etiqueta` da seção C.
 */
import { Icone, type NomeDoIcone } from './icone';

export type TomDoSelo = 'sucesso' | 'informacao' | 'neutro' | 'alerta' | 'critico';

export function Selo({ tom, icone, children }: { tom: TomDoSelo; icone: NomeDoIcone; children: string }) {
  return (
    <span className={`etiqueta tom-${tom}`}>
      <Icone nome={icone} tamanho={16} />
      {children}
    </span>
  );
}
