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
  /**
   * Todos os fatores, como `listFactors().all` (spec 0019); ausente = os de
   * `fatores`, verificados; `null` = resposta sem a lista.
   */
  todos?: { id: string; factor_type: string; status: string; created_at: string }[] | null;
  /** O que `mfa.enroll` devolve (spec 0019); ausente = um TOTP válido. */
  cadastro?: { id: string; totp: { qr_code: string; secret: string } } | null;
  /** Código de erro de cada operação do Auth (ausente = sucesso). */
  erros?: Partial<Record<'signInWithPassword' | 'signOut' | 'resetPasswordForEmail' | 'updateUser' | 'refreshSession' | 'challengeAndVerify' | 'exchangeCodeForSession' | 'verifyOtp' | 'listFactors' | 'enroll' | 'unenroll', string>>;
  /**
   * `redirectType` que `exchangeCodeForSession` devolve no `data` (auth-js@2.120.0,
   * fora do tipo público); ausente = `'recovery'` (revisão da spec 0018, achado 3).
   */
  tipoDoFluxo?: string | null;
  /** Resposta das RPCs de auditoria e de senha. */
  rpcs?: Partial<Record<string, { data: unknown; error: unknown }>>;
  /** Resposta calculada pelos argumentos (spec 0004); quando devolve undefined, vale `rpcs`. */
  rpcPor?: (nome: string, argumentos: Record<string, unknown> | undefined) => { data: unknown; error: unknown } | undefined;
  /** Resposta da Data API (spec 0007), pela operação montada; ausente = `{ data: null, error: null }`. */
  tabelaPor?: (op: OperacaoDeTabela) => { data: unknown; error: unknown } | undefined;
};

/** Uma consulta da Data API como o falso a viu: tabela, operação, valor, filtros e colunas devolvidas. */
export type OperacaoDeTabela = {
  tabela: string;
  operacao: 'select' | 'insert' | 'update' | 'delete';
  valor?: Record<string, unknown>;
  filtros: Record<string, unknown>;
  colunas?: string;
  uma?: 'single' | 'maybeSingle';
  /** `order(coluna, { ascending })` e `limit(n)` (spec 0015). */
  ordem?: { coluna: string; ascending: boolean };
  limite?: number;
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

/** Cadastro TOTP como o auth-js@2.120.0 devolve: `qr_code` já com o prefixo `data:` e o SVG cru. */
export const CADASTRO_FALSO = {
  id: 'fator-novo',
  totp: { qr_code: 'data:image/svg+xml;utf-8,<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>', secret: 'JBSWY3DPEHPK3PXPJBSWY3DP' }, // scan-secrets:allow (chave TOTP fictícia de exemplo, pública)
};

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
      exchangeCodeForSession: async (codigo: string) => {
        registrar('exchangeCodeForSession', codigo);
        const { error } = await resposta('exchangeCodeForSession');
        const redirectType = config.tipoDoFluxo === undefined ? 'recovery' : config.tipoDoFluxo;
        return { data: error ? { user: null, session: null, redirectType: null } : { redirectType }, error };
      },
      verifyOtp: (p: { token_hash: string; type: 'recovery' | 'invite' }) => (registrar('verifyOtp', p), resposta('verifyOtp')),
      mfa: {
        listFactors: async () => {
          registrar('listFactors');
          const { error } = await resposta('listFactors');
          if (error) return { data: null, error };
          const verificados = config.fatores ?? [];
          const todos = config.todos === undefined
            ? verificados.map((f) => ({ id: f.id, factor_type: 'totp', status: 'verified', created_at: '2026-12-01T00:00:00Z' }))
            : config.todos;
          return { data: todos === null ? { totp: verificados } : { totp: verificados, all: todos }, error: null };
        },
        challengeAndVerify: (p: { factorId: string; code: string }) => (registrar('challengeAndVerify', p), resposta('challengeAndVerify')),
        enroll: async (p: { factorType: 'totp'; friendlyName?: string; issuer?: string }) => {
          registrar('enroll', p);
          const { error } = await resposta('enroll');
          if (error) return { data: null, error };
          const cadastro = config.cadastro === undefined ? CADASTRO_FALSO : config.cadastro;
          return { data: cadastro, error: null };
        },
        unenroll: (p: { factorId: string }) => (registrar('unenroll', p), resposta('unenroll')),
      },
    },
    from: (tabela: string) => {
      const construtor = (op: OperacaoDeTabela) => {
        const responder = () => {
          registrar(`from:${tabela}`, op);
          return Promise.resolve(config.tabelaPor?.(op) ?? { data: null, error: null });
        };
        const c = {
          select: (colunas: string) => construtor({ ...op, colunas }),
          eq: (coluna: string, valor: unknown) => construtor({ ...op, filtros: { ...op.filtros, [coluna]: valor } }),
          // `in` fica nos filtros como `in:<coluna>`, para não colidir com um `eq` da mesma coluna.
          in: (coluna: string, valores: readonly unknown[]) => construtor({ ...op, filtros: { ...op.filtros, [`in:${coluna}`]: [...valores] } }),
          order: (coluna: string, o: { ascending: boolean }) => construtor({ ...op, ordem: { coluna, ascending: o.ascending } }),
          limit: (n: number) => construtor({ ...op, limite: n }),
          single: () => construtor({ ...op, uma: 'single' }),
          maybeSingle: () => construtor({ ...op, uma: 'maybeSingle' }),
          then: <A, B>(ok?: ((v: { data: unknown; error: unknown }) => A) | null, erro?: ((e: unknown) => B) | null) => responder().then(ok, erro),
        };
        return c;
      };
      return {
        select: (colunas: string) => construtor({ tabela, operacao: 'select', filtros: {}, colunas }),
        insert: (valor: Record<string, unknown>) => construtor({ tabela, operacao: 'insert', valor, filtros: {} }),
        update: (valor: Record<string, unknown>) => construtor({ tabela, operacao: 'update', valor, filtros: {} }),
        delete: () => construtor({ tabela, operacao: 'delete', filtros: {} }),
      };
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
