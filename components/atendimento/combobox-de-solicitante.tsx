'use client';
/**
 * O solicitante da TELA-112: o combobox de pessoa da administração com a
 * busca de quem atende (Data API, a RLS decide quem aparece).
 */
import { buscarSolicitantes } from '@/app/_acoes/atendimento';
import { ComboboxDePessoa } from '@/components/administracao/combobox-de-pessoa';

export function ComboboxDeSolicitante({ erro }: { erro: string | null }) {
  return <ComboboxDePessoa rotulo="Solicitante" nome="solicitanteId" inicial={null} erroExterno={erro} buscar={buscarSolicitantes} />;
}
