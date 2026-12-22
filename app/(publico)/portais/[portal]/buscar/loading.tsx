/**
 * Carregando da busca (RF-O06; quadros 38:1940 e 38:2006): título fixo
 * "Buscando..." dentro do esqueleto. O `loading.js` não recebe parâmetros
 * (node_modules/next/dist/docs/app/api-reference/file-conventions/loading.md),
 * por isso o termo não aparece aqui (G0025-07).
 */
import { CarregandoComTitulo } from '@/components/portal/busca-e-base';

export default function CarregandoBusca() {
  return <CarregandoComTitulo titulo={<h1 className="t-titulo-1">Buscando...</h1>} rotulo="Buscando no portal." />;
}
