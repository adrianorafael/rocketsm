/**
 * 403 de `/redefinir-senha` (spec 0019, RF-G14, PEND-208): a sessão não veio
 * de um link de senha aberto há pouco (P-247), na página ou na ação
 * `redefinirSenha`. Só aqui o texto fala do link; as outras recusas usam o
 * 403 genérico de `app/(acesso)/forbidden.tsx`. Arquivo `forbidden.js` por
 * segmento conferido em
 * node_modules/next/dist/docs/app/api-reference/file-conventions/forbidden.md.
 */
import Link from 'next/link';
import { BotaoLink } from '@/components/ui/botao';
import { rota } from '@/lib/rotas';
import { CabecalhoDeAcesso } from '@/components/acesso/comum';
import { TEXTO_DO_403_DA_SENHA, TITULO_DO_403_DA_SENHA } from '@/lib/casos-de-uso/portal/telas';

export default function LinkDeSenhaRecusado() {
  return (
    <>
      <CabecalhoDeAcesso titulo={TITULO_DO_403_DA_SENHA}>{TEXTO_DO_403_DA_SENHA}</CabecalhoDeAcesso>
      <BotaoLink tipo="primario" largo href={rota('recuperar-acesso')}>Pedir um novo link</BotaoLink>
      <Link className="link-acesso" href={rota('inicio')}>Ir para o início</Link>
    </>
  );
}
