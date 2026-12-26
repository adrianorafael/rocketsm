/**
 * Autorização no servidor (spec 0003, SD-050, CTRL-005, CTRL-024, CTRL-028).
 * Toda página e Server Action que precisa de sessão começa por aqui; o
 * proxy.ts só renova o token e não é barreira (linha de base §5).
 *
 *   exigirSessao()           sessão válida, conta ativa, senha definida e o
 *                            segundo fator que a política exige;
 *   exigirPapel(papeis)      o mesmo, mais um dos papéis; sem ele, 403
 *                            renderizado na própria rota (P-035);
 *   exigirAdministracao()    o mesmo, mas sem o papel responde 404 e audita a
 *                            tentativa (P-051, RN-532);
 *   exigirNivelMfa(sessao)   aal2 quando algum papel atual está em
 *                            instalacao.mfa_obrigatorio_papeis (RN-504).
 *
 * De onde vem cada coisa:
 *   - identidade: `getClaims()` (assinatura conferida), só `sub` e `aal`;
 *   - papel e lote: SEMPRE `public.minha_autorizacao()`, que lê
 *     privado.papeis_atuais() (ADR 0007, RN-506). O claim `app_metadata.papeis`
 *     do gancho de token não é lido aqui, nem para negar nem para permitir;
 *     teste tests/unit/autorizacao.test.ts (claim forjado não vale).
 *
 * Conferido em next@16.5.0 (dist/docs/app/api-reference/functions/forbidden.md
 * e config/next-config-js/authInterrupts.md): forbidden() exige
 * `experimental.authInterrupts` e pode ser chamado em Server Components,
 * Server Functions e Route Handlers; redirect() e notFound() lançam e não
 * podem ficar dentro de try/catch. 2026-12-05.
 */
import 'server-only';
import { headers } from 'next/headers';
import { forbidden, notFound, redirect } from 'next/navigation';
import type { ContextoAutenticacao } from '@/lib/casos-de-uso/autenticacao/contexto';
import { criarAcessoDados, type AcessoDados } from '@/lib/dados';
import {
  decidirAcesso,
  type Autorizacao,
  type Decisao,
  type Exigencia,
  type NivelDeGarantia,
  linkRecente,
  type Papel,
  recuperacaoRecente,
} from '@/lib/dominio/autenticacao';
import { CABECALHO_CORRELACAO, idCorrelacaoDe, log, pilhaSemMensagem } from '@/lib/observabilidade';
import { CABECALHO_DO_CAMINHO, comVoltar, destinoDeVolta, rota } from '@/lib/rotas';
import { ipDoCliente } from '@/lib/seguranca/ip';
import { criarClienteServidor } from '@/lib/supabase/servidor';

/** Metadados da requisição atual, lidos dos cabeçalhos que o proxy montou. */
export type Requisicao = { idCorrelacao: string; ip: string | null };

/** Uma sessão aceita: quem é, o que o banco diz que pode, e o acesso a dados já ligado ao cliente dela. */
export type Sessao = Requisicao & {
  usuarioId: string;
  aal: NivelDeGarantia;
  /** Métodos do claim `amr` validado (por exemplo, 'recovery' na sessão do link de redefinição). */
  metodos: readonly string[];
  /** Horário do método `recovery` no `amr`, em segundos desde 1970, ou null (revisão da spec 0018, achado 5). */
  recuperacaoEm: number | null;
  /** Horário do método `invite` no `amr`, ou null (spec 0019, RF-G03). */
  conviteEm: number | null;
  /** Horário do método `totp` no `amr`, ou null (spec 0021, RF-D20: a pré-conferência da reautenticação). */
  segundoFatorEm: number | null;
  autorizacao: Autorizacao;
  dados: AcessoDados;
};

/**
 * Lê o id de correlação e o IP da requisição atual.
 *
 * @returns Os metadados; o id é gerado quando o cabeçalho falta ou é inválido.
 */
export async function lerRequisicao(): Promise<Requisicao> {
  const h = await headers();
  return { idCorrelacao: idCorrelacaoDe(h.get(CABECALHO_CORRELACAO)), ip: ipDoCliente(h) };
}

/**
 * Exige sessão e aplica a exigência. Redireciona, renderiza 403 ou 404
 * conforme a decisão de `decidirAcesso`; só volta quando o acesso é permitido.
 * Os redirecionamentos levam o caminho atual em `?voltar=` (RF-004).
 *
 * @param exigencia - Papéis aceitos e exceções das telas de senha e segundo fator.
 * @returns A sessão aceita.
 * @throws O redirecionamento, o 403 ou o 404 do Next (não capture). Lança
 *   FalhaDeDependencia quando o banco não responde: vira o erro genérico.
 */
export async function exigirSessao(exigencia: Exigencia = {}): Promise<Sessao> {
  const requisicao = await lerRequisicao();
  const dados = criarAcessoDados(await criarClienteServidor());
  const identidade = await dados.autenticacao.lerIdentidade();
  if (!identidade) redirect(comVoltar(rota('entrar'), await caminhoDeVolta()));

  const autorizacao = await dados.autenticacao.lerAutorizacao(identidade.usuarioId);
  const precisaDoFator = Boolean(autorizacao?.mfaExigido) && identidade.aal !== 'aal2' && !exigencia.aceitaAal1;
  const temFator = precisaDoFator ? await dados.autenticacao.temFatorVerificado() : false;
  const decisao = decidirAcesso(autorizacao, identidade.aal, temFator, exigencia);
  await aplicar(decisao, dados, requisicao, identidade.usuarioId);

  // decidirAcesso só permite com autorização presente e ativa.
  return {
    ...requisicao,
    usuarioId: identidade.usuarioId,
    aal: identidade.aal,
    metodos: identidade.metodos,
    recuperacaoEm: identidade.recuperacaoEm,
    conviteEm: identidade.conviteEm,
    segundoFatorEm: identidade.segundoFatorEm,
    autorizacao: autorizacao!,
    dados,
  };
}

/**
 * Exige um dos papéis. Sem ele: 403 renderizado na própria rota (P-035).
 *
 * @example
 *   const sessao = await exigirPapel(['agente', 'coordenador', 'gestor_de_mudancas']);
 */
export function exigirPapel(papeis: readonly Papel[], exigencia: Omit<Exigencia, 'papeis'> = {}): Promise<Sessao> {
  return exigirSessao({ ...exigencia, papeis });
}

/**
 * Exige o papel da área de administração. Sem ele: 404, como se a rota não
 * existisse, e a tentativa vai para a auditoria (P-051, RN-532). O auditor
 * entra só nas telas de auditoria e privacidade: essas páginas passam
 * `['administrador', 'auditor']`.
 */
export function exigirAdministracao(papeis: readonly Papel[] = ['administrador']): Promise<Sessao> {
  return exigirSessao({ papeis, naoRevelar: true });
}

/**
 * Exige aal2 quando a política da instalação pede MFA para algum papel atual
 * (RN-504). `exigirSessao` já aplica isto, salvo nas telas de segundo fator
 * (`aceitaAal1`); use direto quando uma tela dessas fizer algo que exija aal2.
 *
 * @param sessao - Sessão obtida por `exigirSessao`.
 */
export async function exigirNivelMfa(sessao: Sessao): Promise<void> {
  if (!sessao.autorizacao.mfaExigido || sessao.aal === 'aal2') return;
  const temFator = await sessao.dados.autenticacao.temFatorVerificado();
  redirect(rota(temFator ? 'confirmar-segundo-fator' : 'configurar-segundo-fator'));
}

/**
 * Contexto dos casos de uso de autenticação para quem ainda não tem sessão
 * (entrar, recuperar acesso, sair): cliente da requisição, correlação e IP.
 */
export async function contextoDaRequisicao(): Promise<ContextoAutenticacao> {
  const requisicao = await lerRequisicao();
  const agente = (await headers()).get('user-agent');
  return { dados: criarAcessoDados(await criarClienteServidor()), ...requisicao, agente };
}

/**
 * Diz se a sessão veio de um link de recuperação aberto há pouco (revisão da
 * spec 0018, achado 5; `recuperacaoRecente`, prazo P-247). A tela e a ação de
 * redefinir a senha exigem isto; o relógio é o do servidor.
 */
export function sessaoDeRecuperacaoRecente(sessao: Pick<Sessao, 'recuperacaoEm'>): boolean {
  return recuperacaoRecente(sessao.recuperacaoEm, Math.floor(Date.now() / 1000));
}

/**
 * Diz se a sessão veio de um link de convite ou de senha aberto há pouco
 * (spec 0019, RF-G03 e RF-G06): o aceite do convite exige um dos dois, porque
 * o convidado que pediu "Esqueci minha senha" chega pelo link de senha.
 */
export function sessaoDeLinkRecente(sessao: Pick<Sessao, 'recuperacaoEm' | 'conviteEm'>): boolean {
  return linkRecente(sessao, Math.floor(Date.now() / 1000));
}

/** Contexto dos casos de uso a partir de uma sessão já aceita. */
export function contextoDaSessao(sessao: Sessao): ContextoAutenticacao {
  return { dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, ip: sessao.ip };
}

async function aplicar(decisao: Decisao, dados: AcessoDados, requisicao: Requisicao, usuarioId: string): Promise<void> {
  switch (decisao.tipo) {
    case 'permitido':
      return;
    case 'redirecionar':
      redirect(comVoltar(rota(decisao.destino), await caminhoDeVolta()));
    case 'proibido':
      forbidden();
    case 'nao_encontrado':
      await auditarAcessoNegado(dados, requisicao, usuarioId);
      notFound();
  }
}

/**
 * O caminho da requisição atual como endereço de volta (RF-004; spec 0018,
 * RF-E06): o proxy o grava no cabeçalho, e só passa caminho interno.
 */
async function caminhoDeVolta(): Promise<string | null> {
  return destinoDeVolta((await headers()).get(CABECALHO_DO_CAMINHO));
}

/** RN-532: a tentativa vai para a auditoria. Falha aqui não muda a resposta (continua 404). */
async function auditarAcessoNegado(dados: AcessoDados, requisicao: Requisicao, usuarioId: string): Promise<void> {
  try {
    await dados.autenticacao.registrarEventoDeAcesso('acesso_negado_administracao', requisicao);
  } catch (erro) {
    log.erro('autenticacao.auditoria_falhou', {
      id_correlacao: requisicao.idCorrelacao,
      usuario_id: usuarioId,
      codigo_erro: 'acesso_negado_administracao',
      pilha: pilhaSemMensagem(erro),
    });
  }
}
