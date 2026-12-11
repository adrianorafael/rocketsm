'use client';
/**
 * Conteúdo das páginas de erro (PADRAO-05, tipo `erro`): mensagem genérica,
 * o código que o Next liga ao log do servidor (`error.digest`) e "Tentar de
 * novo". Usado por app/error.tsx (erro na moldura do portal) e pelo
 * error.tsx do portal (erro dentro da página). Nenhuma mensagem do servidor
 * aparece. Conferido em next@16.5.0: o componente de erro recebe `error`
 * (unknown) e `retry` (dist/client/components/error-boundary.d.ts;
 * dist/docs/app/api-reference/file-conventions/error.md).
 */
import { Botao } from './botao';
import { EstadoVazio } from './estado-vazio';

export function PaginaDeErro({ error, retry }: { error: unknown; retry: () => void }) {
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
