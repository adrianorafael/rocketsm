'use client';
/**
 * Erro da busca (RF-O06; quadro 38:2212): "Não foi possível buscar agora"
 * com "Tentar de novo", que refaz a mesma URL. Componente de erro conferido
 * em next@16.5.0: recebe `error` e `retry` (dist/client/components/error-boundary.d.ts).
 */
import { Botao } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';

export default function ErroDaBusca({ retry }: { error: unknown; retry: () => void }) {
  return (
    <>
      <h1 className="t-titulo-1">Buscar no portal</h1>
      <EstadoVazio
        erro
        icone="circle-alert"
        titulo="Não foi possível buscar agora"
        texto="O servidor não respondeu a tempo. Tente de novo em instantes."
        acao={<Botao tipo="primario" onClick={() => retry()}>Tentar de novo</Botao>}
      />
    </>
  );
}
