/**
 * TELA-005 e TELA-006 `/aceitar-convite` (spec 0019, RF-G04 a RF-G07;
 * quadros 33:788, 33:827, 33:949 e 33:1000). A sessão vem do link do convite (ou do
 * link de senha pedido pelo convidado), trocada em `/confirmar-acesso`.
 *
 * Exige o que a ação `aceitarConvite` exige: sessão com a troca pendente,
 * conta de convite (ou do provisionamento) e link aberto há pouco (P-247).
 * Sem a troca pendente, segue para o destino; conta pendente de outra origem
 * vai à TELA-008. Link vencido, `?convite=invalido` (o POST do link falhou)
 * ou convite que não se lê: o estado "Este convite não vale mais", com
 * "Voltar para o login" pela ação `sair` (encerra a sessão do link).
 *
 * Nome, e-mail, instalação e quem convidou vêm de `public.ler_meu_convite()`
 * (security definer: em aal1 a RLS restritiva de MFA esconderia as linhas).
 * A TELA-006 é a mesma página para o primeiro administrador.
 */
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { contaDeConvite } from '@/lib/dominio/autenticacao';
import { destinoDeVolta, destinoOuInicio, rota } from '@/lib/rotas';
import { exigirSessao, sessaoDeLinkRecente } from '@/lib/sessao';
import { sair } from '@/app/_acoes/autenticacao';
import { CabecalhoDeAcesso } from '@/components/acesso/comum';
import { FormularioAceitarConvite } from '@/components/acesso/formulario-aceitar-convite';
import { Botao } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';

export const metadata: Metadata = { title: 'Aceitar o convite | FeedSM', robots: { index: false, follow: false } };

type Busca = Record<string, string | string[] | undefined>;

/** Estado dos quadros 33:862 (1280) e 33:886 (360). */
function ConviteInvalido() {
  return (
    <EstadoVazio
      nivel={1}
      erro
      icone="circle-alert"
      titulo="Este convite não vale mais"
      texto="O link do convite só pode ser usado uma vez e tem prazo. Peça um novo convite a quem administra o FeedSM na sua empresa."
      acao={<form action={sair}><Botao tipo="primario" type="submit">Voltar para o login</Botao></form>}
    />
  );
}

/** Primeiro nome, para o título "Boas-vindas, Letícia". */
function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? nome;
}

export default async function AceitarConvite({ searchParams }: { searchParams: Promise<Busca> }) {
  const busca = await searchParams;
  if (busca.convite === 'invalido') return <ConviteInvalido />;
  const voltar = destinoDeVolta(busca.voltar);
  const sessao = await exigirSessao({ aceitaTrocaPendente: true, aceitaAal1: true });
  if (!sessao.autorizacao.trocaDeSenhaPendente) redirect(destinoOuInicio(voltar));
  if (!contaDeConvite(sessao.autorizacao)) redirect(rota('trocar-senha'));
  if (!sessaoDeLinkRecente(sessao)) return <ConviteInvalido />;
  const convite = await sessao.dados.autenticacao.lerMeuConvite();
  if (!convite) return <ConviteInvalido />;
  const destinoDoConvite = convite.instalacao ? `a ${convite.instalacao}` : 'o FeedSM';
  return (
    <>
      {convite.primeiroAdministrador ? (
        <CabecalhoDeAcesso titulo="Configure o acesso de administrador">
          Você é a primeira pessoa administradora desta instalação. Crie a sua senha. Este link funciona uma única vez.
        </CabecalhoDeAcesso>
      ) : (
        <CabecalhoDeAcesso titulo={`Boas-vindas, ${primeiroNome(convite.nome)}`}>
          {convite.convidadoPor ? `${convite.convidadoPor} convidou você para ${destinoDoConvite}.` : `Você recebeu um convite para ${destinoDoConvite}.`}{' '}
          Crie a sua senha para entrar.
        </CabecalhoDeAcesso>
      )}
      <FormularioAceitarConvite email={convite.email} primeiroAdministrador={convite.primeiroAdministrador} voltar={voltar} politica={rota('politica-de-privacidade')} />
    </>
  );
}
