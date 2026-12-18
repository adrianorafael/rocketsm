/**
 * Cliente do Supabase do proxy.ts: renova a sessão a cada requisição (spec
 * 0003, SD-017, RN-510). Não decide autorização: só diz se há sessão e
 * entrega os cookies e cabeçalhos que a resposta precisa levar.
 *
 * Padrão da documentação oficial, https://supabase.com/docs/guides/auth/server-side/nextjs
 * (lida em 2026-12-05): o proxy chama getClaims() para renovar, passa os
 * cookies renovados aos Server Components com `request.cookies.set` e ao
 * navegador com `response.cookies.set`; quem devolver outra resposta copia os
 * cookies e os cabeçalhos de cache (`cache-control`, `expires`, `pragma`);
 * nunca confiar em getSession() no proxy; renovar em dois lugares pode
 * deslogar, porque o refresh token é de uso único. O trecho de código da
 * página não veio na leitura: a forma exata do exemplo fica "a verificar", e o
 * que vale aqui é o tipo do pacote e o proxy.ts.template da skill.
 *
 * Conferido em @supabase/ssr@0.12.7 (dist/main/types.d.ts): `setAll(cookies,
 * headers)` recebe também os cabeçalhos anti-cache, entregues só na primeira
 * gravação de cada cliente; e em next@16.5.0: `request.cookies.set` reescreve
 * o cabeçalho `cookie` da requisição (dist/compiled/@edge-runtime/cookies,
 * RequestCookies), 2026-12-05.
 */
import 'server-only';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { NextRequest } from 'next/server';
import { criarAcessoDados } from '@/lib/dados';
import type { MetadadosDeAuditoria } from '@/lib/dados/autenticacao';
import { decidirAcesso, nivelDoClaim, type NivelDeGarantia } from '@/lib/dominio/autenticacao';
import { env } from '@/lib/env';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { PAPEIS_DA_ADMINISTRACAO } from '@/lib/seguranca/administracao';

/** Um cookie que a resposta precisa gravar no navegador. */
export type CookieParaGravar = { name: string; value: string; options: CookieOptions };

/** O que a renovação produziu, para o proxy aplicar na resposta que escolher. */
export type SessaoRenovada = {
  /** Há sessão com assinatura válida (`sub` no claim). Não diz nada sobre papel. */
  logado: boolean;
  /** O `sub` e o `aal` do claim conferido, quando há sessão (o 404 da administração, abaixo). */
  usuarioId?: string;
  aal?: NivelDeGarantia;
  /** O cliente desta requisição, já com o token renovado; só para `esconderAdministracao`. */
  cliente?: ReturnType<typeof createServerClient>;
  cookies: CookieParaGravar[];
  /** Cache-Control, Expires e Pragma quando houve gravação de cookie. */
  cabecalhos: Record<string, string>;
};

/**
 * Renova a sessão da requisição. Grava os cookies novos na própria
 * requisição, para as páginas e ações desta mesma requisição já lerem o token
 * renovado, e devolve o que a resposta precisa levar.
 *
 * @param request - A requisição recebida pelo proxy.
 * @returns Se há sessão, os cookies e os cabeçalhos a aplicar na resposta.
 */
export async function renovarSessaoNoProxy(request: NextRequest): Promise<SessaoRenovada> {
  const cookies: CookieParaGravar[] = [];
  const cabecalhos: Record<string, string> = {};
  // Um cliente por requisição (o pacote entrega os cabeçalhos de cache só na
  // primeira gravação de cada cliente).
  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesParaGravar, cabecalhosDeCache) {
        for (const { name, value } of cookiesParaGravar) request.cookies.set(name, value);
        cookies.push(...cookiesParaGravar);
        Object.assign(cabecalhos, cabecalhosDeCache);
      },
    },
  });
  // Nada entre a criação do cliente e getClaims() (proxy.ts.template).
  let claims: { sub?: unknown; aal?: unknown } | undefined;
  try {
    const { data } = await supabase.auth.getClaims();
    claims = data?.claims;
  } catch {
    // Falha de rede ou token ilegível: segue sem sessão; a página confere de novo.
    claims = undefined;
  }
  if (typeof claims?.sub !== 'string' || claims.sub === '') return { logado: false, cookies, cabecalhos };
  return { logado: true, usuarioId: claims.sub, aal: nivelDoClaim(claims.aal), cliente: supabase, cookies, cabecalhos };
}

/**
 * Se a requisição de `/administracao` deve receber o 404 da rota inexistente
 * (spec 0021, RF-D02, RN-532; revisões R020B-01 e R0201-03; ADR 0046). Lê
 * `minha_autorizacao()` pela sessão e aplica a `decidirAcesso` de
 * `exigirAdministracao` com `aceitaAal1` e `aceitaTrocaPendente`: a conta
 * ativa sem o papel recebe o 404 ANTES do redirecionamento ao segundo fator
 * ou à troca de senha (os papéis vêm de `privado.papeis_atuais()`, que não
 * depende do `aal`), e só então grava a trilha do acesso negado (a página não
 * roda, então a trilha sai daqui, uma vez por requisição). Quem tem o papel
 * passa, e a página o redireciona como antes.
 *
 * Não é a barreira: a página e as Server Actions conferem de novo, e o banco
 * pela RLS. Sem sessão, com a conta inativa (ou a sessão cortada) ou com
 * falha na leitura, devolve `false` e a página decide como antes: redireciona
 * para `/entrar` ou dá o 404 do `notFound()` (falha aberta para a página,
 * nunca para o conteúdo).
 *
 * @param sessao - O resultado de `renovarSessaoNoProxy` desta requisição.
 * @param meta - Correlação e IP da requisição, para a trilha.
 * @returns `true` quando o proxy deve reescrever para o 404.
 */
export async function esconderAdministracao(sessao: SessaoRenovada, meta: MetadadosDeAuditoria): Promise<boolean> {
  if (!sessao.logado || !sessao.cliente || !sessao.usuarioId || !sessao.aal) return false;
  const dados = criarAcessoDados(sessao.cliente);
  let autorizacao;
  try {
    autorizacao = await dados.autenticacao.lerAutorizacao(sessao.usuarioId);
  } catch (erro) {
    log.aviso('autenticacao.proxy_sem_autorizacao', { id_correlacao: meta.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return false;
  }
  // O papel antes do segundo fator e da senha pendente (R0201-03): quem não
  // administra não fica sabendo que a rota existe pelo redirecionamento. A
  // conta inativa continua indo à página (`/entrar`), e o fator só escolhe o
  // destino de um redirecionamento, que fica com a página.
  const decisao = decidirAcesso(autorizacao, sessao.aal, false, {
    papeis: PAPEIS_DA_ADMINISTRACAO, naoRevelar: true, aceitaAal1: true, aceitaTrocaPendente: true,
  });
  if (decisao.tipo !== 'nao_encontrado') return false;
  try {
    await dados.autenticacao.registrarEventoDeAcesso('acesso_negado_administracao', meta);
  } catch (erro) {
    // Como em lib/sessao.ts: a falha da trilha não muda a resposta (continua 404).
    log.erro('autenticacao.auditoria_falhou', {
      id_correlacao: meta.idCorrelacao, usuario_id: sessao.usuarioId, codigo_erro: 'acesso_negado_administracao', pilha: pilhaSemMensagem(erro),
    });
  }
  return true;
}
