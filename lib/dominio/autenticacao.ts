/**
 * Regras puras de autenticação e autorização (spec 0003). Sem next/*, sem
 * @supabase/* e sem lib/dados (SD-005): as portas de entrada e lib/sessao.ts
 * aplicam as decisões que saem daqui.
 *
 * Fontes: RN-500, RN-504, RN-506, RN-508, RN-509, RN-515, RN-532, RN-547,
 * RN-666 (docs/03 e docs/06), P-035, P-039, P-043, P-051, CTRL-009 (seção 5 de
 * docs/09-seguranca/controles-e-lgpd.md), CTRL-026.
 *
 * REGRA DA REVISÃO DE SEGURANÇA: papel e lote vêm SEMPRE do banco
 * (`public.minha_autorizacao()`, que lê privado.papeis_atuais()). Nada aqui
 * recebe nem lê `app_metadata` ou `user_metadata` do JWT; o claim do gancho de
 * token serve só ao menu (RN-506). Teste: tests/unit/autorizacao.test.ts.
 */
import { z } from 'zod';

/** Os seis papéis de fábrica (P-013, RN-515). */
export const PAPEIS = ['solicitante', 'agente', 'coordenador', 'gestor_de_mudancas', 'administrador', 'auditor'] as const;
export type Papel = (typeof PAPEIS)[number];

/** O que o banco devolve sobre a sessão atual, já validado (lib/dados/autenticacao.ts). */
export type Autorizacao = {
  usuarioId: string;
  ativo: boolean;
  /** De privado.papeis_atuais(): vazio para conta inativa; sem admin e auditor para o perfil do lote em instalação mista. */
  papeis: readonly Papel[];
  loteDemoId: string | null;
  demoIsolado: boolean;
  /** Algum papel atual está em instalacao.mfa_obrigatorio_papeis (RN-504). */
  mfaExigido: boolean;
  /** RN-508: senha provisória ou convite ainda sem senha definida. */
  trocaDeSenhaPendente: boolean;
  origem: string;
};

/** Nível de garantia da sessão, do claim `aal` validado por getClaims(). */
export type NivelDeGarantia = 'aal1' | 'aal2';

/** O que a rota exige além da sessão. */
export type Exigencia = {
  /** Papéis aceitos; vazio ou ausente aceita qualquer pessoa ativa. */
  papeis?: readonly Papel[];
  /** Área que esconde a própria existência: responde 404 em vez de 403 (P-051, RN-532). */
  naoRevelar?: boolean;
  /**
   * As telas de definir senha aceitam a sessão com troca pendente; o 404 do
   * proxy da administração usa para decidir pelo papel antes (R0201-03).
   */
  aceitaTrocaPendente?: boolean;
  /**
   * As telas de segundo fator aceitam aal1 mesmo com MFA exigido; o 404 do
   * proxy da administração usa para decidir pelo papel antes (R0201-03).
   */
  aceitaAal1?: boolean;
};

/**
 * Para onde a decisão manda. Os destinos são nomes de rota de lib/rotas.ts,
 * sem importar o módulo (o domínio não conhece URL).
 */
export type Decisao =
  | { tipo: 'permitido' }
  | { tipo: 'redirecionar'; destino: 'entrar' | 'aceitar-convite' | 'trocar-senha' | 'configurar-segundo-fator' | 'confirmar-segundo-fator' }
  | { tipo: 'proibido' }
  | { tipo: 'nao_encontrado' };

/** Origens de conta em que a senha nasce pelo link do convite (RN-508, RN-547). */
const ORIGENS_DE_CONVITE = new Set(['convite', 'seed']);

/**
 * Decide o acesso de uma sessão a uma rota ou ação. Ordem: sessão, conta
 * ativa, senha pendente, segundo fator, papel. A senha vem antes do MFA porque
 * a sessão de convite ainda não tem senha (RN-547); o MFA vem antes do papel
 * porque, em aal1, a RLS restritiva esconde tudo de quem tem MFA exigido.
 *
 * @param autorizacao - A linha do banco, ou null sem sessão ou sem perfil.
 * @param aal - Nível da sessão, do claim validado.
 * @param temFatorVerificado - Se a pessoa já tem TOTP verificado (escolhe configurar ou confirmar).
 * @param exigencia - O que a rota pede.
 * @returns A decisão. `nao_encontrado` só com `naoRevelar`.
 */
export function decidirAcesso(
  autorizacao: Autorizacao | null,
  aal: NivelDeGarantia,
  temFatorVerificado: boolean,
  exigencia: Exigencia = {},
): Decisao {
  if (!autorizacao || !autorizacao.ativo) return { tipo: 'redirecionar', destino: 'entrar' };
  if (autorizacao.trocaDeSenhaPendente && !exigencia.aceitaTrocaPendente) {
    return { tipo: 'redirecionar', destino: ORIGENS_DE_CONVITE.has(autorizacao.origem) ? 'aceitar-convite' : 'trocar-senha' };
  }
  if (autorizacao.mfaExigido && aal !== 'aal2' && !exigencia.aceitaAal1) {
    return { tipo: 'redirecionar', destino: temFatorVerificado ? 'confirmar-segundo-fator' : 'configurar-segundo-fator' };
  }
  const papeis = exigencia.papeis ?? [];
  if (papeis.length > 0 && !papeis.some((p) => autorizacao.papeis.includes(p))) {
    return exigencia.naoRevelar ? { tipo: 'nao_encontrado' } : { tipo: 'proibido' };
  }
  return { tipo: 'permitido' };
}

/**
 * Normaliza o claim `aal`: qualquer valor que não seja exatamente 'aal2' conta
 * como 'aal1' (falha segura).
 */
export function nivelDoClaim(aal: unknown): NivelDeGarantia {
  return aal === 'aal2' ? 'aal2' : 'aal1';
}

// ---------------------------------------------------------------------
// Sessão do link de recuperação (revisão da spec 0018, achado 5)
// ---------------------------------------------------------------------

/**
 * Prazo para criar a senha nova depois de abrir o link de recuperação, em
 * segundos (proposta P-247). Cobre o segundo fator de quem tem MFA exigido e
 * uma pausa curta; depois dele, a sessão continua valendo como login, mas não
 * troca a senha sem a atual: a pessoa pede outro link.
 */
export const PRAZO_DA_RECUPERACAO_SEGUNDOS = 15 * 60;

/** Folga para o relógio do Auth adiantado em relação ao do servidor, em segundos. */
export const TOLERANCIA_DO_RELOGIO_SEGUNDOS = 60;

/**
 * Diz se a sessão veio de um link de recuperação usado há pouco: o método
 * `recovery` do claim `amr` com horário dentro do prazo. Sem horário (claim
 * sem o método ou no formato só com nomes), ou com horário no futuro além da
 * folga, não vale (falha fechada). O mesmo prazo vale para o método `invite`
 * do link do convite (spec 0019, RF-G03).
 *
 * @param recuperacaoEm - Horário do método `recovery` (ou `invite`), em segundos desde 1970, ou null.
 * @param agoraSegundos - Relógio do servidor, em segundos desde 1970 (injetado).
 */
export function recuperacaoRecente(recuperacaoEm: number | null, agoraSegundos: number): boolean {
  if (recuperacaoEm === null) return false;
  if (recuperacaoEm > agoraSegundos + TOLERANCIA_DO_RELOGIO_SEGUNDOS) return false;
  return agoraSegundos - recuperacaoEm <= PRAZO_DA_RECUPERACAO_SEGUNDOS;
}

/**
 * Horários dos métodos de link no claim `amr` (spec 0019, RF-G03): o
 * `recovery` do link de senha e o `invite` do link do convite. O nome
 * `invite` no `amr` está a verificar num projeto (PEND-212 proposta): o
 * `AMRMethods` do auth-js 2.120.0 não lista nem `recovery` nem `invite`, e
 * sem o método o link falha fechado.
 */
export type MetodosDeLink = { recuperacaoEm: number | null; conviteEm: number | null };

/** Diz se a sessão veio de um link de convite ou de senha usado há pouco. */
export function linkRecente(metodos: MetodosDeLink, agoraSegundos: number): boolean {
  return recuperacaoRecente(metodos.recuperacaoEm, agoraSegundos) || recuperacaoRecente(metodos.conviteEm, agoraSegundos);
}

/** Origens de conta em que a senha nasce pelo link do convite (RN-508, RN-547). */
export function contaDeConvite(autorizacao: Pick<Autorizacao, 'origem'>): boolean {
  return ORIGENS_DE_CONVITE.has(autorizacao.origem);
}

/**
 * Diz se a primeira senha desta conta só pode sair do aceite do convite
 * (revisão da spec 0019, achado 1): a troca pendente numa conta de convite
 * ou do provisionamento. `/trocar-senha` e `/redefinir-senha` (páginas e
 * ações) mandam essa conta a `/aceitar-convite`, que exige o link recente e
 * a política; o banco recusa a conclusão sem os dois
 * (`public.concluir_definicao_de_senha`, migração 20261218100100).
 */
export function senhaSoPeloConvite(autorizacao: Pick<Autorizacao, 'origem' | 'trocaDeSenhaPendente'>): boolean {
  return autorizacao.trocaDeSenhaPendente && contaDeConvite(autorizacao);
}

/** Tipos de link aceitos por `/confirmar-acesso` (spec 0018, RF-E08; spec 0019, RF-G02). */
export type TipoDeLink = 'recovery' | 'invite';

/**
 * Para onde a sessão de um link vai (spec 0019, RF-G03): pelo estado da
 * conta, não pelo tipo do link. Conta ativa com a troca pendente e origem de
 * convite vai ao aceite (o convidado que pediu o link de senha também);
 * senão, o link de senha vai à redefinição e o de convite não serve (null:
 * quem chama encerra a sessão).
 *
 * @param tipo - O tipo do link confirmado.
 * @param autorizacao - A linha de `minha_autorizacao()` da sessão nova, ou null.
 */
export function destinoDoLink(tipo: TipoDeLink, autorizacao: Autorizacao | null): 'aceitar-convite' | 'redefinir-senha' | null {
  if (!autorizacao || !autorizacao.ativo) return null;
  if (autorizacao.trocaDeSenhaPendente && contaDeConvite(autorizacao)) return 'aceitar-convite';
  return tipo === 'recovery' ? 'redefinir-senha' : null;
}

// ---------------------------------------------------------------------
// Limites de taxa (CTRL-009, seção 5; RN-500, RN-509; SD-087)
//
// As regras por IP (`loginFalhaIp`, `recuperarIp`, `saude`, `tique`,
// `integracaoFalhaIp`) chaveiam por `chaveDoIp` (IPv6 pelo /64) e, sem IP
// conhecido, não se aplicam: o fato vai ao log, nunca a um balde comum
// (spec 0022, RF-J04 e RF-J09; tests/unit/ip-e-limites.test.ts).
// ---------------------------------------------------------------------

/** Um limite: prefixo da chave, máximo de tentativas e janela em segundos. */
export type RegraDeLimite = { prefixo: string; maximo: number; janelaSegundos: number };

export const LIMITES = {
  /** RN-500, RNF-031: 5 tentativas em 15 minutos por e-mail. */
  login: { prefixo: 'login', maximo: 5, janelaSegundos: 15 * 60 },
  /**
   * Spec 0019, RF-G12 (PEND-197, P-260 proposta), com a revisão (achados 2
   * e 3; P-264 proposta): 100 credenciais recusadas em 15 minutos por IP
   * (IPv6 por /64, `chaveDoIp`). Cada tentativa reserva uma vaga ANTES do
   * Auth (`reservar`, em série entre conexões); o login certo devolve a
   * reserva, e a tentativa barrada não grava. Só as falhas ficam: um
   * escritório atrás de um IP só não é barrado pelos logins certos. Sem IP
   * conhecido, não se aplica (fica o limite por e-mail).
   */
  loginFalhaIp: { prefixo: 'login_falha_ip', maximo: 100, janelaSegundos: 15 * 60 },
  /**
   * Spec 0019, RF-G13 (PEND-197, P-261 proposta): 10 códigos do segundo
   * fator em 15 minutos por pessoa, na confirmação (TELA-002) e no cadastro
   * (TELA-007). Conta toda tentativa antes do Auth; o código certo zera.
   */
  segundoFator: { prefixo: 'segundo_fator', maximo: 10, janelaSegundos: 15 * 60 },
  /**
   * Revisão da spec 0019, achado 6 (P-266 proposta): teto de 50 códigos por
   * dia por pessoa, além dos 10 em 15 minutos. Conta toda tentativa antes do
   * Auth e o código certo NÃO zera: sem isso, a janela curta deixava cerca
   * de 960 tentativas por dia.
   */
  segundoFatorDia: { prefixo: 'segundo_fator_dia', maximo: 50, janelaSegundos: 24 * 60 * 60 },
  /** Spec 0030, RF-CP20: 5 conferências da senha atual em 15 minutos por pessoa; o acerto zera. */
  senhaAtual: { prefixo: 'senha_atual', maximo: 5, janelaSegundos: 15 * 60 },
  /** RN-509: 3 pedidos por hora por e-mail. */
  recuperar: { prefixo: 'recuperar', maximo: 3, janelaSegundos: 60 * 60 },
  /** CTRL-009: 20 pedidos por hora por IP. */
  recuperarIp: { prefixo: 'recuperar_ip', maximo: 20, janelaSegundos: 60 * 60 },
  /** SD-087: igual ao portal anônimo de CTRL-009 (300 em 5 minutos por IP), com chave própria. */
  saude: { prefixo: 'saude_ip', maximo: 300, janelaSegundos: 5 * 60 },
  /**
   * PEND-029, CTRL-009: rota do tique. O agendador chama uma vez por minuto
   * (mais reentregas); 30 em 5 minutos por IP deixa folga e corta a força bruta.
   */
  tique: { prefixo: 'tique_ip', maximo: 30, janelaSegundos: 5 * 60 },
  /** RF-386, spec 0006 RF-I11: leitura da API, 120 por minuto por origem. */
  apiLeitura: { prefixo: 'api_leitura', maximo: 120, janelaSegundos: 60 },
  /** RF-386, spec 0006 RF-I11: escrita da API, 60 por minuto por origem. */
  apiEscrita: { prefixo: 'api_escrita', maximo: 60, janelaSegundos: 60 },
  /**
   * Spec 0006 RF-I11: 20 credenciais recusadas em 5 minutos bloqueiam o IP
   * (API e webhook). Desde a spec 0022 (RF-J06, RF-J07) a vaga é reservada
   * antes da credencial e devolvida quando o banco autentica.
   */
  integracaoFalhaIp: { prefixo: 'integracao_falha_ip', maximo: 20, janelaSegundos: 5 * 60 },
  /** RF-386, spec 0006 RF-I11: 600 entregas por minuto por identificador de webhook. */
  webhook: { prefixo: 'webhook', maximo: 600, janelaSegundos: 60 },
  /**
   * Spec 0025, RF-O08 (decisão 6): 60 sugestões de artigo por minuto por
   * pessoa (a chave é o id da sessão, nunca o IP). Sem vaga ou com o
   * limitador fora, a sugestão devolve lista vazia sem ir ao banco.
   */
  sugestao: { prefixo: 'sugestao', maximo: 60, janelaSegundos: 60 },
  /** Spec 0029 (RF-CO05): prévia do artigo, 20 por minuto por pessoa; falha fechada. */
  previaArtigo: { prefixo: 'previa_artigo', maximo: 20, janelaSegundos: 60 },
  /**
   * Spec 0024 (P-503, PEND-511): 60 escritas por minuto por pessoa no console,
   * somando nota (nova, editada e excluída), vínculo e duplicado; falha
   * fechada. Vale para as Server Actions: pela Data API quem segura é a RLS.
   */
  escritaDoConsole: { prefixo: 'console_escrita', maximo: 60, janelaSegundos: 60 },
  /** Spec 0028, entrega C (RN-772): busca de pessoas do pedido em nome; o banco também conta. */
  pedidoBuscaDePessoas: { prefixo: 'pedido_pessoas', maximo: 30, janelaSegundos: 60 },
  /** Spec 0028, entrega C: leitura da lista de itens para o solicitante. */
  pedidoItensDoSolicitante: { prefixo: 'pedido_itens', maximo: 60, janelaSegundos: 60 },
} as const satisfies Record<string, RegraDeLimite>;

// ---------------------------------------------------------------------
// Mensagens (R17): uma por situação, sem revelar se o e-mail existe (CTRL-026)
// ---------------------------------------------------------------------

export const MENSAGENS = {
  // Texto do quadro 33:274 (spec 0018, divergência 3); continua sem dizer qual campo está errado.
  credenciaisInvalidas: 'E-mail ou senha não conferem. Confira os dois campos ou redefina a senha.',
  // RF-345. A seção 5 de controles-e-lgpd.md diz "Aguarde 15 minutos."; o
  // requisito prevalece (divergência anotada na spec 0003).
  muitasTentativas: 'Muitas tentativas. Tente de novo em 15 minutos.',
  recuperacaoNeutra: 'Se o e-mail estiver cadastrado, enviamos um link.',
  entradaIndisponivel: 'Não foi possível entrar agora. Tente de novo em alguns minutos.',
  emailInvalido: 'Informe um e-mail válido.',
  senhaObrigatoria: 'Informe a senha.',
  senhaCurta: 'A senha precisa ter pelo menos 12 caracteres.',
  // Revisão da spec 0018, achado 11: o limite do bcrypt conta bytes, não letras.
  senhaLonga: 'A senha pode ter no máximo 72 caracteres. Letras com acento e símbolos contam como dois ou mais.',
  senhasDiferentes: 'As duas senhas precisam ser iguais.',
  senhaIgualAnterior: 'Escolha uma senha diferente da anterior.',
  // weak_password do Auth: com a proteção contra senhas vazadas ligada (plano Pro), RN-500.
  senhaRecusada: 'Escolha outra senha: esta não é aceita pela política de segurança.',
  senhaNaoSalva: 'Não foi possível salvar a senha. Tente de novo.',
  // Texto do quadro 33:431 (spec 0018, divergência 3).
  codigoInvalido: 'Código incorreto ou vencido. Digite o código que aparece agora no aplicativo.',
  codigoFormato: 'Informe os 6 números do aplicativo autenticador.',
  semFatorCadastrado: 'Nenhum aplicativo autenticador cadastrado nesta conta.',
  // Spec 0019, RF-G13.
  muitosCodigos: 'Muitas tentativas. Espere 15 minutos e digite o código que aparece agora no aplicativo.',
  // Revisão da spec 0019, achado 6: o teto do dia.
  muitosCodigosNoDia: 'Muitas tentativas hoje. Tente de novo amanhã ou fale com quem administra o FeedSM na sua empresa.',
  // Spec 0019, RF-G10: o fator não verificado sumiu (outra aba, prazo do Auth).
  cadastroDoFatorExpirou: 'O cadastro expirou. Recarregue a página para gerar um novo código.',
  // Revisão da spec 0019, achado 4: o "Começar" que não conseguiu cadastrar.
  cadastroIndisponivel: 'Não foi possível preparar o cadastro. Tente de novo em alguns minutos. Se continuar, fale com quem administra o FeedSM na sua empresa.',
  segundoFatorIndisponivel: 'Não foi possível confirmar o código agora. Tente de novo em alguns minutos.',
  // Spec 0019, RF-G07.
  politicaObrigatoria: 'Para criar a conta, aceite a política de privacidade.',
  aceiteNaoRegistrado: 'Não foi possível registrar o aceite da política. Tente de novo.',
  sessoesNaoEncerradas: 'Não foi possível encerrar as outras sessões. Tente de novo.',
} as const;

// ---------------------------------------------------------------------
// Entradas dos formulários (R6, CTRL-010): allowlist com Zod
// ---------------------------------------------------------------------

/** E-mail: aparado, minúsculo, até 254 (o check de perfis.email). */
const Email = z
  .string({ error: MENSAGENS.emailInvalido })
  .trim()
  .toLowerCase()
  .max(254, MENSAGENS.emailInvalido)
  .pipe(z.email({ error: MENSAGENS.emailInvalido }));

/** Teto da senha nova em bytes UTF-8: o limite do bcrypt (P-251 proposta). */
export const TETO_DA_SENHA_EM_BYTES = 72;

/** Tamanho de um texto em bytes UTF-8. */
export function bytesUtf8(texto: string): number {
  return new TextEncoder().encode(texto).length;
}

/**
 * Senha nova: pelo menos 12 caracteres e até 72 bytes UTF-8, sem regra de
 * composição (RN-500). O teto é o limite do bcrypt citado pela skill, que
 * conta bytes: 72 letras acentuadas passam dele (revisão da spec 0018,
 * achado 11). O campo da tela não corta o que foi colado: quem passa recebe
 * `senhaLonga` no campo. O limite exato do Auth fica a verificar (spec 0003).
 */
const SenhaNova = z
  .string({ error: MENSAGENS.senhaCurta })
  .min(12, MENSAGENS.senhaCurta)
  .refine((senha) => bytesUtf8(senha) <= TETO_DA_SENHA_EM_BYTES, MENSAGENS.senhaLonga);

export const EsquemaEntrar = z.object({
  email: Email,
  // No login não se aplica a regra de tamanho: a mensagem tem de ser a mesma de credencial errada.
  senha: z.string({ error: MENSAGENS.senhaObrigatoria }).min(1, MENSAGENS.senhaObrigatoria).max(256, MENSAGENS.credenciaisInvalidas),
});

export const EsquemaRecuperar = z.object({ email: Email });

export const EsquemaSenhaNova = z
  .object({ senha: SenhaNova, confirmacao: z.string({ error: MENSAGENS.senhasDiferentes }) })
  .refine((v) => v.senha === v.confirmacao, { message: MENSAGENS.senhasDiferentes, path: ['confirmacao'] });

/** Troca de senha na conta (spec 0030, RF-CP20): a atual e a nova, com a política de hoje. */
export const EsquemaTrocarSenhaDaConta = z
  .object({ senhaAtual: z.string({ error: MENSAGENS.senhaObrigatoria }).min(1, MENSAGENS.senhaObrigatoria), senha: SenhaNova, confirmacao: z.string({ error: MENSAGENS.senhasDiferentes }) })
  .refine((v) => v.senha === v.confirmacao, { message: MENSAGENS.senhasDiferentes, path: ['confirmacao'] });

/**
 * Aceite do convite (spec 0019, RF-G07): a senha nova, a caixa da política
 * (obrigatória) e a do segundo fator (só a TELA-006 desenha; ausente é não).
 */
export const EsquemaAceiteDoConvite = z
  .object({
    senha: SenhaNova,
    confirmacao: z.string({ error: MENSAGENS.senhasDiferentes }),
    politica: z.literal('sim', { error: MENSAGENS.politicaObrigatoria }),
    segundoFator: z.literal('sim').optional(),
  })
  .refine((v) => v.senha === v.confirmacao, { message: MENSAGENS.senhasDiferentes, path: ['confirmacao'] });

/**
 * Código de 6 dígitos. Os espaços saem antes da conferência: o campo da
 * TELA-007 mostra o exemplo "000 000" (revisão da spec 0019, achado 7), e
 * quem copia o código do aplicativo às vezes traz o espaço do meio.
 */
export const EsquemaCodigoTotp = z.object({
  codigo: z.string({ error: MENSAGENS.codigoFormato }).transform((v) => v.replace(/\s+/g, '')).pipe(z.string().regex(/^\d{6}$/, MENSAGENS.codigoFormato)),
});


/** O que o "Começar" da TELA-007 devolve à tela (revisão da spec 0019, achado 4). */
export type EstadoDoInicioDoCadastro = { tipo: 'cadastro'; qr: string; chave: string } | { tipo: 'erro'; mensagem: string };

/** Valor opaco de um link do Auth: letras, números, `-`, `_` e `.`, até 512 caracteres. */
const ValorDoLink = z.string().regex(/^[A-Za-z0-9._-]{1,512}$/);

/**
 * Parâmetros do link do e-mail (spec 0018, RF-E08; spec 0019, RF-G02): o
 * `token_hash` com `type=recovery` ou `type=invite`, ou só o `code` do fluxo
 * PKCE (que só existe na recuperação pedida neste navegador; o convite nasce
 * no servidor e não tem verificador). Qualquer outra combinação é recusada;
 * o `tipo` sem `token_hash` não muda nada.
 */
export const EsquemaLinkDeAcesso = z.union([
  z.object({ tokenHash: ValorDoLink, tipo: z.enum(['recovery', 'invite']) }).transform((v) => ({ tokenHash: v.tokenHash, tipo: v.tipo as TipoDeLink })),
  z.object({ tokenHash: z.null(), codigo: ValorDoLink }).transform((v) => ({ codigo: v.codigo })),
]);

/** Estado devolvido pelas Server Actions de autenticação a quem desenhar o formulário. */
export type EstadoDoFormulario =
  | { ok: true; mensagem?: string }
  | { ok: false; mensagem: string; campos?: Partial<Record<string, string>> };

/**
 * Converte o erro do Zod no estado do formulário: a primeira mensagem de cada
 * campo, e a mensagem geral igual à do primeiro problema.
 */
export function estadoDeErroDeValidacao(erro: z.ZodError): EstadoDoFormulario {
  const campos: Record<string, string> = {};
  for (const problema of erro.issues) {
    const nome = String(problema.path[0] ?? 'formulario');
    campos[nome] ??= problema.message;
  }
  return { ok: false, mensagem: erro.issues[0]?.message ?? MENSAGENS.senhaNaoSalva, campos };
}
