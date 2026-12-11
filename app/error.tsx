'use client';
/**
 * Erro fora de uma página com moldura: a própria moldura do portal falhou
 * (portal ou sessão sem leitura) ou outra rota sem error.tsx próprio. O
 * error.tsx de um segmento não pega o erro do layout do mesmo segmento
 * (dist/docs/app/api-reference/file-conventions/error.md), por isso este
 * arquivo existe na raiz. Sem ele, o Next mostra a página padrão, com estilo
 * inline que a CSP recusa (spec 0015, desvio 5). Sem moldura, ganha a saída
 * "Ir para o início" (PEND-164).
 */
import { PaginaDeErro } from '@/components/ui/pagina-de-erro';

export default function Erro({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main id="conteudo" className="conteudo-portal">
      <PaginaDeErro error={error} retry={retry} saida />
    </main>
  );
}
