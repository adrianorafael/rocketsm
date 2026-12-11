/** Carregando de Minhas solicitações (quadro 44:4190): título fixo, cartões em esqueleto e o texto visível. */
import { TituloDeSolicitacoes } from '@/components/portal/solicitacoes';
import { Esqueleto } from '@/components/ui/esqueleto';

export default function CarregandoSolicitacoes() {
  return <Esqueleto cabecalho={<TituloDeSolicitacoes />} rotulo="Carregando as suas solicitações." rotuloVisivel />;
}
