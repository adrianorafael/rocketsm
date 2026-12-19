/**
 * Carregando da base (spec 0025, RF-O12): o título fixo "Base de
 * conhecimento" dentro do esqueleto, para o foco esperar o `h1` do conteúdo.
 * Mora no grupo `(lista)` para não valer no artigo.
 */
import { CarregandoComTitulo, TituloDaBase } from '@/components/portal/busca-e-base';

export default function CarregandoBase() {
  return <CarregandoComTitulo titulo={<TituloDaBase />} rotulo="Carregando os artigos." />;
}
