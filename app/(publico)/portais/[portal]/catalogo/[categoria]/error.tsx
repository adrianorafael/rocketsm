'use client';
/**
 * Erro da TELA-013 (quadro 56:9322): texto do quadro e "Tentar de novo" no
 * lugar dos serviços. A categoria e os itens vêm da mesma leitura, então o
 * nome da categoria não aparece aqui: o título da página é o do erro, e a
 * migalha volta ao catálogo do portal (spec 0015, desvio 15). Componente de
 * erro conferido em next@16.5.0: recebe `error` e `retry`
 * (dist/client/components/error-boundary.d.ts); `useParams` de next/navigation
 * dá o slug do portal (dist/docs/app/api-reference/functions/use-params.md).
 */
import { useParams } from 'next/navigation';
import { rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';

export default function ErroDaCategoria({ retry }: { error: unknown; retry: () => void }) {
  const { portal } = useParams<{ portal: string }>();
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Catálogo', href: `${rota('portal', { portal })}#categorias` }, { rotulo: 'Serviços da categoria' }]} />
      <EstadoVazio
        erro
        nivel={1}
        icone="circle-alert"
        titulo="Não foi possível carregar os serviços"
        texto="A conexão falhou. Nada foi perdido. Tente de novo em instantes."
        acao={<Botao tipo="primario" onClick={() => retry()}>Tentar de novo</Botao>}
      />
    </>
  );
}
