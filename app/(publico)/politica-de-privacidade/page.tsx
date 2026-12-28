/**
 * `/politica-de-privacidade` (RNF-046; spec 0015, desvio 17; PEND-162): sem
 * sessão, como pede o requisito. Desde a spec 0034, seção 19 (PEND-146), lê
 * da instalação o nome da empresa e o encarregado (grant de colunas a
 * `anon`); se a leitura falha, volta ao texto genérico, com o log. O texto
 * completo da política (RF-433, tela de textos legais) é a PEND-636: até
 * lá, o texto MÍNIMO E PROVISÓRIO, marcado na tela.
 * Sem quadro próprio no Figma: segue a composição das páginas de estado do
 * portal, com o link do rodapé dos quadros como entrada. O texto não
 * subdeclara o que o sistema guarda: registros técnicos de acesso e o
 * cookie de sessão (PEND-168, spec 0018, RF-E10).
 */
import type { Metadata } from 'next';
import { criarAcessoDados } from '@/lib/dados';
import type { ContatoDaPrivacidade } from '@/lib/dados/privacidade';
import { idCorrelacaoDe, log, pilhaSemMensagem } from '@/lib/observabilidade';
import { criarClienteServidor } from '@/lib/supabase/servidor';
import { rota } from '@/lib/rotas';
import { BotaoLink } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';

export const metadata: Metadata = {
  title: 'Política de privacidade | FeedSM',
};

async function lerContato(): Promise<ContatoDaPrivacidade> {
  try {
    return await criarAcessoDados(await criarClienteServidor()).privacidade.lerContato();
  } catch (erro) {
    log.erro('privacidade.contato_falhou', { id_correlacao: idCorrelacaoDe(null), codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return { empresa: null, encarregado: null };
  }
}

export default async function PoliticaDePrivacidade() {
  const { empresa, encarregado } = await lerContato();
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
        {empresa ? <p className="t-corpo-g">Quem trata os seus dados neste portal é {empresa}.</p> : null}
        {encarregado ? (
          <>
            <p className="t-corpo-g">
              Para saber como os seus dados são tratados, pedir uma cópia, corrigir ou apagar o que for possível, fale com o
              encarregado de dados: {encarregado.nome}, pelo e-mail abaixo.
            </p>
            {/* Em linha própria: o alvo de toque mínimo vale fora do texto do artigo, e o e-mail longo quebra a 320 px. */}
            <p className="t-corpo-g">
              <a className="link inline-flex items-center min-h-(--layout-alvo-toque-minimo) break-all" href={`mailto:${encarregado.email}`}>{encarregado.email}</a>
            </p>
          </>
        ) : (
          <p className="t-corpo-g">
            Para saber como os seus dados são tratados, pedir uma cópia, corrigir ou apagar o que for possível, fale com o
            encarregado de dados da sua empresa.
          </p>
        )}
        <div><BotaoLink tipo="secundario" href={rota('inicio')}>Ir para o início</BotaoLink></div>
      </div>
    </main>
  );
}
