'use client';
/**
 * Erro da base (spec 0025, RF-O12): "Não foi possível carregar os artigos"
 * com "Tentar de novo". Componente de erro conferido em next@16.5.0: recebe
 * `error` e `retry` (dist/client/components/error-boundary.d.ts).
 */
import { TituloDaBase } from '@/components/portal/busca-e-base';
import { Botao } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';

export default function ErroDaBase({ retry }: { error: unknown; retry: () => void }) {
  return (
    <>
      <TituloDaBase />
      <EstadoVazio
        erro
        icone="circle-alert"
        titulo="Não foi possível carregar os artigos"
        texto="O servidor não respondeu a tempo. Tente de novo em instantes."
        acao={<Botao tipo="primario" onClick={() => retry()}>Tentar de novo</Botao>}
      />
    </>
  );
}
