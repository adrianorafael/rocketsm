/**
 * Cliente do Supabase simulado para os testes da spec 0003: o mínimo de
 * `ClienteAuth` (lib/dados/autenticacao.ts), sem rede. Cada chamada fica
 * registrada em `chamadas` para as asserções.
 */
export type LinhaDeAutorizacaoFalsa = {
  ativo: boolean;
  papeis: string[];
  lote_demo_id: string | null;
  demo_isolado: boolean;
  mfa_exigido: boolean;
  troca_de_senha_pendente: boolean;
  origem: string;
};

export type ConfiguracaoFalsa = {
  /** Claims devolvidos por getClaims(); null simula sessão ausente ou inválida. */
  claims?: Record<string, unknown> | null;
  /** Linha de public.minha_autorizacao(); null simula pessoa sem perfil. */
  linha?: Partial<LinhaDeAutorizacaoFalsa> | null;
  /** Fatores TOTP verificados. */
  fatores?: { id: string }[];
  /** Código de erro de cada operação do Auth (ausente = sucesso). */
  erros?: Partial<Record<'signInWithPassword' | 'signOut' | 'resetPasswordForEmail' | 'updateUser' | 'refreshSession' | 'challengeAndVerify', string>>;
  /** Resposta das RPCs de auditoria e de senha. */
  rpcs?: Partial<Record<string, { data: unknown; error: unknown }>>;
  /** Resposta calculada pelos argumentos (spec 0004); quando devolve undefined, vale `rpcs`. */
  rpcPor?: (nome: string, argumentos: Record<string, unknown> | undefined) => { data: unknown; error: unknown } | undefined;
};

export const LINHA_PADRAO: LinhaDeAutorizacaoFalsa = {
  ativo: true,
  papeis: ['solicitante'],
  lote_demo_id: null,
  demo_isolado: false,
  mfa_exigido: false,
  troca_de_senha_pendente: false,
  origem: 'manual',
};

export const USUARIO = '0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e0f';

export function criarClienteFalso(config: ConfiguracaoFalsa = {}) {
  const chamadas: { metodo: string; argumentos: unknown[] }[] = [];
  const registrar = (metodo: string, ...argumentos: unknown[]) => chamadas.push({ metodo, argumentos });
  const resposta = (metodo: keyof NonNullable<ConfiguracaoFalsa['erros']>) =>
    Promise.resolve({ error: config.erros?.[metodo] ? { code: config.erros[metodo], message: 'mensagem interna do Auth' } : null });
  const claims = config.claims === undefined ? { sub: USUARIO, aal: 'aal1', role: 'authenticated' } : config.claims;

  const cliente = {
    chamadas,
    auth: {
      getClaims: async () => {
        registrar('getClaims');
        return claims ? { data: { claims: claims as { sub: string } }, error: null } : { data: null, error: null };
      },
      signInWithPassword: (c: { email: string; password: string }) => (registrar('signInWithPassword', c), resposta('signInWithPassword')),
      signOut: (o: { scope: string }) => (registrar('signOut', o), resposta('signOut')),
      resetPasswordForEmail: (e: string, o: { redirectTo: string }) => (registrar('resetPasswordForEmail', e, o), resposta('resetPasswordForEmail')),
      updateUser: (a: { password: string }) => (registrar('updateUser', a), resposta('updateUser')),
      refreshSession: () => (registrar('refreshSession'), resposta('refreshSession')),
      mfa: {
        listFactors: async () => (registrar('listFactors'), { data: { totp: config.fatores ?? [] }, error: null }),
        challengeAndVerify: (p: { factorId: string; code: string }) => (registrar('challengeAndVerify', p), resposta('challengeAndVerify')),
      },
    },
    rpc: (nome: string, argumentos?: Record<string, unknown>) => {
      registrar(`rpc:${nome}`, argumentos);
      if (nome === 'minha_autorizacao') {
        const data = config.linha === null ? [] : [{ ...LINHA_PADRAO, ...config.linha }];
        return Object.assign(Promise.resolve({ data, error: null }), { abortSignal: () => Promise.resolve({ data, error: null }) });
      }
      const r = config.rpcPor?.(nome, argumentos) ?? config.rpcs?.[nome] ?? { data: true, error: null };
      return Object.assign(Promise.resolve(r), { abortSignal: () => Promise.resolve(r) });
    },
  };
  return cliente;
}

/** Quantas vezes um método foi chamado, e com quais argumentos. */
export function chamadasDe(cliente: ReturnType<typeof criarClienteFalso>, metodo: string) {
  return cliente.chamadas.filter((c) => c.metodo === metodo).map((c) => c.argumentos);
}
