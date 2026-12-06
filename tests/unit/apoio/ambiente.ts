/**
 * Ambiente fictício e válido para os testes. Valores obviamente falsos (SEU-,
 * SUA-), aceitos pelo Zod de lib/env.ts e ignorados pelo scan-secrets.sh.
 */
const CHAVE_32 = Buffer.alloc(32, 7).toString('base64');

export const AMBIENTE_VALIDO: Record<string, string> = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://SEU-PROJETO.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_SUA-CHAVE-PUBLICA',
  SUPABASE_SECRET_KEY: 'sb_secret_SUA-CHAVE-SECRETA',
  POSTGRES_URL: 'postgresql://SEU-USUARIO:SUA-SENHA@SEU-HOST:6543/postgres',
  FEEDSM_INTEGRACAO_POSTGRES_URL: 'postgresql://feedsm_integracao:SUA-SENHA@SEU-HOST:6543/postgres',
  NEXT_PUBLIC_SITE_URL: 'https://seu-dominio.com.br',
  FEEDSM_INSTALACAO_SLUG: 'seu-slug',
  FEEDSM_PERMITE_DEMO: 'false',
  FEEDSM_PLANO_VERCEL: 'pro',
  FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES: CHAVE_32,
  FEEDSM_CHAVE_DADOS: CHAVE_32,
};

/** Variáveis extras que tornam o ambiente aceito em Production. */
export const EXTRAS_DE_PRODUCAO: Record<string, string> = {
  VERCEL_ENV: 'production',
  EMAIL_PROVEDOR_CHAVE_API: 'SUA-CHAVE-DO-PROVEDOR',
  EMAIL_REMETENTE_PADRAO: 'FeedSM <nao-responda@seu-dominio.com.br>',
  FEEDSM_ALERTA_OPERADOR_URL: 'https://SEU-CANAL-DE-ALERTA.example.com',
  ANTIVIRUS_CHAVE_API: 'SUA-CHAVE-DO-ANTIVIRUS',
  CRON_SECRET: 'SEU-SEGREDO-DO-AGENDADOR',
};

/** Aplica o ambiente válido com vi.stubEnv antes de importar módulos que leem lib/env.ts. */
export function aplicarAmbiente(stub: (nome: string, valor: string) => void, extras: Record<string, string> = {}): void {
  for (const [nome, valor] of Object.entries({ ...AMBIENTE_VALIDO, ...extras })) stub(nome, valor);
}
