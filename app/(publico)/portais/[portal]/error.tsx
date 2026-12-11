'use client';
/**
 * Erro do portal (PADRAO-05, tipo `erro`): mensagem genérica, o código que
 * o Next liga ao log do servidor (`error.digest`) e "Tentar de novo".
 * Conferido em next@16.5.0: o componente recebe `error` (unknown) e `retry`
 * (dist/client/components/error-boundary.d.ts; dist/docs/app/api-reference/
 * file-conventions/error.md). Nenhuma mensagem do servidor aparece.
 */
import { Botao } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';

export default function ErroDoPortal({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && 'digest' in error && typeof error.digest === 'string' ? error.digest : null;
  return (
    <EstadoVazio
      erro
      nivel={1}
      icone="circle-alert"
      titulo="Não foi possível carregar esta página"
      texto={digest ? `Tente de novo em instantes. Se continuar, informe o código ${digest} ao suporte.` : 'Tente de novo em instantes.'}
      acao={<Botao tipo="secundario" icone="refresh-cw" onClick={() => retry()}>Tentar de novo</Botao>}
    />
  );
}
