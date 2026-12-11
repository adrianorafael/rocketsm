'use client';
/**
 * Erro de Minhas solicitações (quadro 44:4465): o título fica, e o erro
 * ocupa o lugar da lista, com o texto do quadro e "Tentar de novo". Sem as
 * abas: a contagem é a leitura que falhou. O código do Next (`digest`) fica
 * no log do servidor; a página genérica (components/ui/pagina-de-erro.tsx)
 * continua para as outras telas. Componente de erro conferido em
 * next@16.5.0: recebe `error` e `retry` (dist/client/components/error-boundary.d.ts).
 */
import { TituloDeSolicitacoes } from '@/components/portal/solicitacoes';
import { Botao } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';

export default function ErroDasSolicitacoes({ retry }: { error: unknown; retry: () => void }) {
  return (
    <>
      <TituloDeSolicitacoes />
      <EstadoVazio
        erro
        icone="circle-alert"
        titulo="Não foi possível carregar as suas solicitações"
        texto="O servidor não respondeu a tempo. Os seus pedidos continuam salvos. Tente de novo em instantes."
        acao={<Botao tipo="primario" onClick={() => retry()}>Tentar de novo</Botao>}
      />
    </>
  );
}
