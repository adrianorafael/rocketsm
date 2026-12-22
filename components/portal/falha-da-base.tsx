'use client';
/**
 * Estado de erro da base de conhecimento do portal (TELA-020, RF-O12): "Não
 * foi possível carregar os artigos" com "Tentar de novo", que refaz a mesma
 * URL. A página o desenha quando a leitura falha, sem lançar; o `error.tsx`
 * do segmento o usa para o resto (com o `retry` do Next).
 */
import { useRouter } from 'next/navigation';
import { startTransition } from 'react';
import { TituloDaBase } from '@/components/portal/busca-e-base';
import { Botao } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';

export function FalhaDaBase({ tentar }: { tentar?: () => void }) {
  const router = useRouter();
  return (
    <>
      <TituloDaBase />
      <EstadoVazio
        erro
        icone="circle-alert"
        titulo="Não foi possível carregar os artigos"
        texto="O servidor não respondeu a tempo. Tente de novo em instantes."
        acao={<Botao tipo="primario" onClick={() => (tentar ? tentar() : startTransition(() => router.refresh()))}>Tentar de novo</Botao>}
      />
    </>
  );
}
