/**
 * `/politica-de-privacidade` (RNF-046; spec 0015, desvio 17; PEND-162): sem
 * sessão, como pede o requisito, e sem banco. O texto da política de cada
 * instalação e o contato do encarregado (RF-433, textos legais) ainda não
 * têm leitura sem sessão: esta página traz um texto MÍNIMO E PROVISÓRIO,
 * marcado na tela, até a tela de textos legais da administração existir.
 * Sem quadro próprio no Figma: segue a composição das páginas de estado do
 * portal, com o link do rodapé dos quadros como entrada. O texto não
 * subdeclara o que o sistema guarda: registros técnicos de acesso e o
 * cookie de sessão (PEND-168, spec 0018, RF-E10).
 */
import type { Metadata } from 'next';
import { rota } from '@/lib/rotas';
import { BotaoLink } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';

export const metadata: Metadata = {
  title: 'Política de privacidade | FeedSM',
};

export default function PoliticaDePrivacidade() {
  return (
    <main id="conteudo" className="conteudo-portal">
      <div className="flex flex-col gap-6 w-full max-w-(--layout-coluna-media) mx-auto">
        <h1 className="t-titulo-1">Política de privacidade</h1>
        <Faixa tom="informacao">Texto provisório. A empresa que mantém este portal ainda vai publicar a política completa aqui.</Faixa>
        <p className="t-corpo-g">
          Este portal guarda o seu nome, o seu e-mail e o que você pede ou relata, para que a equipe de atendimento cuide dos
          seus pedidos. Também guarda registros técnicos de acesso, como data, hora e endereço de rede, para a segurança do
          serviço, e um cookie que mantém você conectado.
        </p>
        <p className="t-corpo-g">
          Para saber como os seus dados são tratados, pedir uma cópia, corrigir ou apagar o que for possível, fale com o
          encarregado de dados da sua empresa.
        </p>
        <div><BotaoLink tipo="secundario" href={rota('inicio')}>Ir para o início</BotaoLink></div>
      </div>
    </main>
  );
}
