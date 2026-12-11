/**
 * `/confirmar-acesso` (spec 0018, RF-E08; spec 0019, RF-G02; spec 0003,
 * seção 2): o link de recuperação e o de convite do e-mail chegam aqui
 * (ADR 0044 proposta: o link do convite é montado pelo FeedSM com o
 * `token_hash`, como o de senha).
 *
 * O GET NÃO troca o link por sessão (revisão da spec 0018, achado 4): os
 * varredores de link do e-mail corporativo fazem GET antes da pessoa e
 * gastariam o link, e o GET que conecta é a porta do CSRF de login. A página
 * só desenha o botão "Continuar"; a troca é a Server Action
 * `confirmarAcesso` (POST, com a conferência de Origin do Next), que leva os
 * valores do link em campos ocultos e confere tudo de novo. Link malformado
 * vai direto ao aviso, sem o botão e sem chamar o Auth.
 *
 * Com uma sessão já aberta neste navegador, a página avisa que ela será
 * trocada pela do link (achado 12). A identidade vem de `getClaims()`
 * (`lerIdentidade`), sem exigir sessão.
 *
 * Os valores do link só saem daqui como `value` de campo oculto (o React
 * escapa) e passaram pela allowlist `[A-Za-z0-9._-]{1,512}`.
 * Sem quadro no Figma: texto e composição seguem as outras telas de entrada
 * (spec 0018, desvio 10). O `type` do link só muda o título e o aviso de
 * link inválido; o destino depois do POST vem do estado da conta.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { confirmarAcesso } from '@/app/_acoes/autenticacao';
import { linkTemFormato, tipoDeclarado } from '@/lib/casos-de-uso/autenticacao/confirmar-acesso';
import { rota } from '@/lib/rotas';
import { contextoDaRequisicao } from '@/lib/sessao';
import { CabecalhoDeAcesso } from '@/components/acesso/comum';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';

export const metadata: Metadata = { title: 'Continuar pelo link | FeedSM', robots: { index: false, follow: false } };

const TEXTOS = {
  recovery: { titulo: 'Criar nova senha', apoio: 'Para proteger a sua conta, o link só é usado quando você continua.', rotulo: 'Continuar para criar a senha' },
  invite: { titulo: 'Aceitar o convite', apoio: 'Para proteger a sua conta, o convite só é usado quando você continua.', rotulo: 'Continuar para aceitar o convite' },
} as const;

type Busca = Record<string, string | string[] | undefined>;

/** Valor da busca como texto; lista ou ausente vira null (o esquema recusa). */
function texto(busca: Busca, nome: string): string | null {
  const valor = busca[nome];
  return typeof valor === 'string' ? valor : null;
}

export default async function ConfirmarAcesso({ searchParams }: { searchParams: Promise<Busca> }) {
  const busca = await searchParams;
  const link = { codigo: texto(busca, 'code'), tokenHash: texto(busca, 'token_hash'), tipo: texto(busca, 'type') };
  const tipo = tipoDeclarado(link);
  if (!linkTemFormato(link)) redirect(tipo === 'invite' ? `${rota('aceitar-convite')}?convite=invalido` : `${rota('recuperar-acesso')}?link=invalido`);
  const textos = TEXTOS[tipo];
  const sessaoAberta = (await (await contextoDaRequisicao()).dados.autenticacao.lerIdentidade()) !== null;
  return (
    <>
      <CabecalhoDeAcesso titulo={textos.titulo}>{textos.apoio}</CabecalhoDeAcesso>
      {sessaoAberta ? (
        <Faixa tom="alerta">Este navegador já está conectado a uma conta. Ao continuar, essa sessão é trocada pela do link.</Faixa>
      ) : null}
      <form action={confirmarAcesso} className="flex flex-col gap-5" aria-label={textos.rotulo}>
        {link.codigo ? <input type="hidden" name="code" value={link.codigo} /> : null}
        {link.tokenHash ? <input type="hidden" name="token_hash" value={link.tokenHash} /> : null}
        {link.tipo ? <input type="hidden" name="type" value={link.tipo} /> : null}
        <Botao tipo="primario" type="submit" largo>Continuar</Botao>
      </form>
      <Link className="link-acesso" href={rota('entrar')}>Voltar para o login</Link>
    </>
  );
}
