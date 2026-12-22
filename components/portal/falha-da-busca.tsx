'use client';
/**
 * Estado de erro da busca do portal (TELA-012, RF-O06; quadro 38:2212): "Não
 * foi possível buscar agora" com "Tentar de novo", que refaz a mesma URL.
 * A página o desenha quando a consulta falha, sem lançar; o `error.tsx` do
 * segmento o usa para o resto (com o `retry` do Next).
 */
import { useRouter } from 'next/navigation';
import { startTransition } from 'react';
import { Botao } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';

export function FalhaDaBusca({ tentar }: { tentar?: () => void }) {
  const router = useRouter();
  return (
    <>
      <h1 className="t-titulo-1">Buscar no portal</h1>
      <EstadoVazio
        erro
        icone="circle-alert"
        titulo="Não foi possível buscar agora"
        texto="O servidor não respondeu a tempo. Tente de novo em instantes."
        acao={<Botao tipo="primario" onClick={() => (tentar ? tentar() : startTransition(() => router.refresh()))}>Tentar de novo</Botao>}
      />
    </>
  );
}
