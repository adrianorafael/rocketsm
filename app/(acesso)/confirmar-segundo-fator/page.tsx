/**
 * TELA-002 `/confirmar-segundo-fator` (spec 0018, RF-E03; quadros 33:362,
 * 33:390, 33:431 e 33:464). Exige a sessão em aal1 (`aceitaAal1`, como a
 * ação); quem não precisa do segundo fator, ou já está em aal2, segue para
 * o destino. Sem códigos de recuperação no MVP (P-041): o texto manda falar
 * com o administrador. "Voltar para o login" encerra a sessão (POST), senão
 * o login mandaria de volta para cá (spec 0018, divergência 6).
 *
 * Sem fator verificado (o administrador removeu o fator, ou o cadastro foi
 * abandonado), vai ao cadastro, para a pessoa não ficar presa aqui (spec
 * 0019, RF-G11).
 *
 * Modo reconfirmar (`?reconfirmar=1`, spec 0021, RF-D21): o caminho de
 * reserva da reautenticação das telas da administração. Desenha o formulário
 * para qualquer sessão com fator verificado, em aal1 ou aal2, com ou sem MFA
 * exigido (senão a administradora entraria num laço); a sessão com `totp` de
 * até 60 s vai direto à volta com `reconfirmado=1`. "Voltar sem confirmar"
 * leva à volta conferida, não ao login. O GET só desenha.
 */
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { reautenticacaoRecente } from '@/lib/dominio/reautenticacao';
import { comParametro, comVoltar, destinoDeVolta, destinoOuInicio, rota } from '@/lib/rotas';
import { exigirSessao } from '@/lib/sessao';
import { BotaoSair, CabecalhoDeAcesso } from '@/components/acesso/comum';
import { FormularioSegundoFator } from '@/components/acesso/formulario-segundo-fator';

export const metadata: Metadata = { title: 'Confirme que é você | FeedSM' };

/** A sessão provou o código há até 60 s (quem acabou de passar pelo login, RF-D24). */
function codigoDeAgoraHaPouco(segundoFatorEm: number | null): boolean {
  const amr = segundoFatorEm === null ? [] : [{ method: 'totp', timestamp: segundoFatorEm }];
  return reautenticacaoRecente(amr, Math.floor(Date.now() / 1000), 60);
}

export default async function ConfirmarSegundoFator({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const busca = await searchParams;
  const voltar = destinoDeVolta(busca.voltar);
  const sessao = await exigirSessao({ aceitaAal1: true });
  if (busca.reconfirmar === '1') {
    if (!(await sessao.dados.autenticacao.temFatorVerificado())) redirect(comVoltar(rota('configurar-segundo-fator'), voltar));
    if (codigoDeAgoraHaPouco(sessao.segundoFatorEm)) redirect(comParametro(destinoOuInicio(voltar), 'reconfirmado', '1'));
    return (
      <>
        <CabecalhoDeAcesso titulo="Confirme que é você">Digite o código de 6 dígitos que aparece agora no seu aplicativo autenticador.</CabecalhoDeAcesso>
        <FormularioSegundoFator voltar={voltar} reconfirmar />
        <p className="t-corpo-m text-texto-secundario">Perdeu o acesso ao aplicativo? Fale com o administrador.</p>
        <a className="link-acesso" href={destinoOuInicio(voltar)}>Voltar sem confirmar</a>
      </>
    );
  }
  if (!sessao.autorizacao.mfaExigido || sessao.aal === 'aal2') redirect(destinoOuInicio(voltar));
  if (!(await sessao.dados.autenticacao.temFatorVerificado())) redirect(comVoltar(rota('configurar-segundo-fator'), voltar));
  return (
    <>
      <CabecalhoDeAcesso titulo="Confirme que é você">Digite o código de 6 dígitos que aparece no seu aplicativo autenticador.</CabecalhoDeAcesso>
      <FormularioSegundoFator voltar={voltar} />
      <p className="t-corpo-m text-texto-secundario">Perdeu o acesso ao aplicativo? Fale com o administrador.</p>
      <BotaoSair rotulo="Voltar para o login" />
    </>
  );
}
