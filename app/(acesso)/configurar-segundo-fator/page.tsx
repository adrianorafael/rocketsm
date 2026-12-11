/**
 * TELA-007 `/configurar-segundo-fator` (spec 0019, RF-G08 a RF-G11; quadro
 * 73:10191): cadastro do aplicativo autenticador. Chega aqui quem tem o
 * segundo fator exigido e nenhum fator (`exigirSessao` manda), o primeiro
 * administrador que marcou a caixa da TELA-006 e quem quiser cadastrar.
 *
 * Exige sessão em aal1 (`aceitaAal1`, como a ação). O GET prepara o cadastro
 * (`prepararCadastro`): com fator verificado, não cadastra outro: em aal1
 * com MFA exigido vai à TELA-002; senão segue para o destino. Lista de
 * fatores em falha: estado de erro, sem cadastrar (falha fechada). O
 * segredo e o QR só existem nesta resposta; nada vai ao log nem ao cache
 * (a página é dinâmica, com a sessão).
 *
 * Divergência do quadro: o texto de apoio não traz o nome da instalação
 * (não há leitura dele para a sessão em aal1); diz "a sua empresa".
 */
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { prepararCadastro } from '@/lib/casos-de-uso/autenticacao/cadastrar-segundo-fator';
import { comVoltar, destinoDeVolta, destinoOuInicio, rota } from '@/lib/rotas';
import { contextoDaSessao, exigirSessao } from '@/lib/sessao';
import { BotaoSair, CabecalhoDeAcesso } from '@/components/acesso/comum';
import { FormularioCadastroFator } from '@/components/acesso/formulario-cadastro-fator';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Faixa } from '@/components/ui/faixa';

export const metadata: Metadata = { title: 'Configure a verificação em duas etapas | FeedSM', robots: { index: false, follow: false } };

export default async function ConfigurarSegundoFator({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const voltar = destinoDeVolta((await searchParams).voltar);
  const sessao = await exigirSessao({ aceitaAal1: true });
  const preparo = await prepararCadastro(contextoDaSessao(sessao), new Date());
  if (preparo.tipo === 'ja_tem_fator') {
    redirect(sessao.autorizacao.mfaExigido && sessao.aal !== 'aal2' ? comVoltar(rota('confirmar-segundo-fator'), voltar) : destinoOuInicio(voltar));
  }
  if (preparo.tipo === 'indisponivel') {
    return (
      <>
        <EstadoVazio
          nivel={1}
          erro
          icone="circle-alert"
          titulo="Não foi possível preparar o cadastro"
          texto="Tente de novo em alguns minutos. Se continuar, fale com quem administra o FeedSM na sua empresa."
          acao={<BotaoLink tipo="primario" href={comVoltar(rota('configurar-segundo-fator'), voltar)}>Tentar de novo</BotaoLink>}
        />
        <BotaoSair rotulo="Sair e voltar para o login" />
      </>
    );
  }
  return (
    <>
      <CabecalhoDeAcesso titulo="Configure a verificação em duas etapas">
        {sessao.autorizacao.mfaExigido
          ? 'A sua empresa exige um segundo fator para o seu acesso. Você faz isto uma vez e leva cerca de 2 minutos.'
          : 'Proteja a sua conta com um segundo fator. Você faz isto uma vez e leva cerca de 2 minutos.'}
      </CabecalhoDeAcesso>
      <FormularioCadastroFator qr={preparo.qr} chave={preparo.chave} voltar={voltar} />
      <Faixa tom="informacao">Se você perder ou trocar de celular, peça à administração para remover este fator. No acesso seguinte você cadastra o novo.</Faixa>
      <BotaoSair rotulo="Sair e voltar para o login" />
    </>
  );
}
