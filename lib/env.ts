/**
 * lib/env.ts: toda variável de ambiente do servidor, validada na carga.
 *
 * Fonte da lista: docs/10-system-design/estrutura-do-repositorio.md, SD-066 (as
 * variáveis) e SD-067 (as regras). Modelo: env.ts.template da skill (R1 e R9).
 * Spec: specs/0001-fundacao.md (RF-F01 a RF-F03).
 *
 * REGRAS
 *   1. O resto do código lê `env.NOME`; `process.env` só aparece aqui (CT-031).
 *   2. Toda chave daqui existe no .env.example, e vice-versa (CT-BOOT-004, teste
 *      tests/unit/env.test.ts).
 *   3. A mensagem de erro diz QUAL variável e ONDE configurar. Nunca imprime o valor.
 *   4. `server-only` impede que um Client Component importe este módulo.
 *   5. Só imports de pacote ou relativos: o `prebuild` roda este arquivo direto no
 *      Node (`node --conditions=react-server lib/env.ts`), fora do Next, onde o
 *      apelido `@/` não existe. Só sintaxe de tipo apagável (nada de enum).
 *
 * Conferido em zod@4.6.7 (node_modules/zod) e Node 22.23 com
 * process.features.typescript = 'strip', 2026-12-05.
 */

import 'server-only';
import { z } from 'zod';

const ONDE =
  'Configure no painel da Vercel (Project, Settings, Environment Variables), no ambiente ' +
  'certo (Production, Preview ou Development), e rode `vercel env pull .env.local` para ' +
  'trazer os valores de Development para a sua máquina. A lista completa, com um ' +
  'comentário por chave, está no .env.example.';

const POSTGRES = { protocol: /^postgres(ql)?$/, error: 'precisa ser uma URL postgres:// ou postgresql://' };
const HTTPS = { protocol: /^https?$/, error: 'precisa ser uma URL http(s)' };
const BOOLEANO_TEXTO = z.enum(['true', 'false'], { error: 'precisa ser true ou false' });

/**
 * Chave de cifragem: 32 bytes em base64 (ADR 0023). Confere o tamanho depois de
 * decodificar, para uma chave curta ou com espaço sobrando não passar.
 */
const CHAVE_32_BYTES = z
  .string()
  .regex(/^[A-Za-z0-9+/]+={0,2}$/, 'precisa ser base64')
  .refine((v) => Buffer.from(v, 'base64').length === 32, 'precisa ter 32 bytes depois de decodificar o base64');

/**
 * O contrato do ambiente (SD-066). Obrigatória sem `.optional()`. As marcadas
 * "Sim em P" na SD-066 são opcionais aqui e exigidas em `regrasPorAmbiente`.
 */
const EsquemaServidor = z.object({
  // Supabase, pela integração do Marketplace da Vercel.
  NEXT_PUBLIC_SUPABASE_URL: z.url({ ...HTTPS, error: 'precisa ser a URL do projeto (https://SEU-PROJETO.supabase.co)' }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .regex(/^(sb_publishable_|eyJ)/, 'precisa ser a chave publishable (sb_publishable_...), nunca a secret'),
  // SECRETA: ignora a RLS. Só em lib/supabase/admin.ts (jobs e seed, ADR 0025).
  SUPABASE_SECRET_KEY: z.string().regex(/^(sb_secret_|eyJ)/, 'precisa ser a chave secret (sb_secret_...)'),
  SUPABASE_URL: z.url(HTTPS).optional(),
  SUPABASE_PUBLISHABLE_KEY: z.string().regex(/^(sb_publishable_|eyJ)/).optional(),
  SUPABASE_JWT_SECRET: z.string().min(1).optional(),

  // Postgres direto: só limite de taxa e reserva de lotes (ADR 0025, item 3).
  POSTGRES_URL: z.url(POSTGRES),
  POSTGRES_URL_NON_POOLING: z.url(POSTGRES).optional(),
  POSTGRES_PRISMA_URL: z.url(POSTGRES).optional(),
  POSTGRES_USER: z.string().min(1).optional(),
  POSTGRES_HOST: z.string().min(1).optional(),
  POSTGRES_PASSWORD: z.string().min(1).optional(),
  POSTGRES_DATABASE: z.string().min(1).optional(),
  // Papel feedsm_integracao, sob RLS (ADR 0008).
  FEEDSM_INTEGRACAO_POSTGRES_URL: z.url(POSTGRES),

  // Instalação.
  NEXT_PUBLIC_SITE_URL: z.url(HTTPS),
  FEEDSM_INSTALACAO_SLUG: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'precisa ser um slug em minúsculas, com hífen entre palavras'),
  FEEDSM_PERMITE_DEMO: BOOLEANO_TEXTO,
  FEEDSM_PLANO_VERCEL: z.enum(['pro', 'hobby'], { error: 'precisa ser pro ou hobby' }),
  // Desvio da SD-066, proposto na spec 0001: liga a página de manutenção sem
  // depender do banco, que fica fora do ar numa restauração.
  FEEDSM_MANUTENCAO: BOOLEANO_TEXTO.optional(),

  // Cifragem (ADR 0023).
  FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES: CHAVE_32_BYTES,
  FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES_ANTERIOR: CHAVE_32_BYTES.optional(),
  // Número da chave atual de integrações (spec 0014, RF-X10): sobe a cada
  // rotação; a etapa `segredos` do tique recifra o que tem número menor.
  FEEDSM_VERSAO_CHAVE_INTEGRACOES: z
    .string()
    .regex(/^[1-9][0-9]{0,4}$/, 'precisa ser um inteiro de 1 a 32767')
    .transform(Number)
    .refine((n) => n <= 32_767, 'precisa ser um inteiro de 1 a 32767')
    .optional(),
  FEEDSM_CHAVE_DADOS: CHAVE_32_BYTES,
  // Número da chave atual de dados (spec 0016, RF-Y01, PEND-103): sobe a cada
  // rotação; a etapa `dados_cifrados` do tique recifra o que tem número menor.
  FEEDSM_VERSAO_CHAVE_DADOS: z
    .string()
    .regex(/^[1-9][0-9]{0,4}$/, 'precisa ser um inteiro de 1 a 32767')
    .transform(Number)
    .refine((n) => n <= 32_767, 'precisa ser um inteiro de 1 a 32767')
    .optional(),
  FEEDSM_CHAVE_DADOS_ANTERIOR: CHAVE_32_BYTES.optional(),

  // Serviços externos (nomes provisórios até L-001 e L-002).
  FEEDSM_ANTIVIRUS: z.enum(['desligado'], { error: 'o único valor aceito é desligado' }).optional(),
  EMAIL_PROVEDOR_CHAVE_API: z.string().min(1).optional(),
  EMAIL_REMETENTE_PADRAO: z.string().min(3).optional(),
  EMAIL_ENTRADA_SEGREDO_WEBHOOK: z.string().min(16, 'precisa ter pelo menos 16 caracteres').optional(),
  ANTIVIRUS_CHAVE_API: z.string().min(1).optional(),

  // Operação (SD-080, SD-086).
  FEEDSM_ALERTA_OPERADOR_URL: z.url({ protocol: /^https$/, error: 'precisa ser uma URL https' }).optional(),
  FEEDSM_PULSO_URL: z.url({ protocol: /^https$/, error: 'precisa ser uma URL https' }).optional(),
  // Segredo do agendador no tique (spec 0005 RF-S11): a Vercel manda
  // `Authorization: Bearer <CRON_SECRET>` ao alvo `path`. Obrigatória em Production.
  CRON_SECRET: z.string().min(16, 'precisa ter pelo menos 16 caracteres').optional(),
  FEEDSM_LOG_NIVEL: z.enum(['debug', 'info', 'aviso', 'erro'], { error: 'precisa ser debug, info, aviso ou erro' }).optional(),
  FEEDSM_MODO_TESTE: BOOLEANO_TEXTO.optional(),

  // Primeiro administrador: obrigatórias só para o seed (ADR 0019, spec 0020),
  // que as valida com esquema próprio (scripts/seed.ts não importa este módulo).
  ADMIN_EMAIL: z.email('precisa ser um e-mail válido').optional(),
  ADMIN_NOME: z.string().trim().min(1).max(120).optional(),

  // Definida pelo próprio Next (`next dev` usa development; build e start,
  // production): não cadastre. Só escolhe a chave da CSP (spec 0015, RF-T14).
  NODE_ENV: z.enum(['development', 'production', 'test']).optional(),

  // Definidas pela própria Vercel (não cadastre).
  VERCEL_ENV: z.enum(['production', 'preview', 'development']).optional(),
  VERCEL_GIT_COMMIT_SHA: z.string().regex(/^[0-9a-f]{7,40}$/, 'precisa ser um SHA hexadecimal').optional(),

  // Só na máquina de quem diagnostica o build (R16); nunca no painel.
  VERCEL_TOKEN: z.string().min(1).optional(),
});

type EnvBruto = z.infer<typeof EsquemaServidor>;

/** Uma regra que depende de mais de uma variável ou do ambiente (SD-067). */
type Problema = { nome: keyof EnvBruto; mensagem: string };

/**
 * Regras por ambiente (SD-067), aplicadas depois do esquema campo a campo.
 *
 * @param e - O ambiente que já passou no esquema.
 * @returns A lista de problemas, vazia quando o ambiente é aceito.
 */
export function regrasPorAmbiente(e: EnvBruto): Problema[] {
  const problemas: Problema[] = [];
  const producao = e.VERCEL_ENV === 'production';
  const hospedado = producao || e.VERCEL_ENV === 'preview';

  if (producao) {
    for (const nome of ['EMAIL_PROVEDOR_CHAVE_API', 'EMAIL_REMETENTE_PADRAO', 'FEEDSM_ALERTA_OPERADOR_URL', 'CRON_SECRET'] as const) {
      if (!e[nome]) problemas.push({ nome, mensagem: 'não definida (obrigatória em Production)' });
    }
    const antivirusDesligadoNaDemo = e.FEEDSM_ANTIVIRUS === 'desligado' && e.FEEDSM_PERMITE_DEMO === 'true';
    if (!e.ANTIVIRUS_CHAVE_API && !antivirusDesligadoNaDemo) {
      problemas.push({ nome: 'ANTIVIRUS_CHAVE_API', mensagem: 'não definida (obrigatória em Production com dado real, ADR 0022)' });
    }
    if (e.FEEDSM_MODO_TESTE === 'true') {
      problemas.push({ nome: 'FEEDSM_MODO_TESTE', mensagem: 'recusada em Production (só build de teste)' });
    }
  }
  if (e.FEEDSM_ANTIVIRUS === 'desligado' && e.FEEDSM_PERMITE_DEMO !== 'true') {
    problemas.push({ nome: 'FEEDSM_ANTIVIRUS', mensagem: 'desligado só é aceito na instalação de demonstração (FEEDSM_PERMITE_DEMO=true)' });
  }
  if (hospedado) {
    for (const nome of ['POSTGRES_URL', 'FEEDSM_INTEGRACAO_POSTGRES_URL'] as const) {
      if (portaDaUrl(e[nome]) !== '6543') {
        problemas.push({ nome, mensagem: `${nome} precisa usar o pooler na porta 6543` });
      }
    }
  }
  return problemas;
}

/** Porta explícita de uma URL postgres, ou '5432' quando omitida (padrão do Postgres). */
function portaDaUrl(url: string): string {
  return new URL(url).port || '5432';
}

/** O ambiente validado, com os booleanos já convertidos. */
export type Env = Omit<EnvBruto, 'FEEDSM_PERMITE_DEMO' | 'FEEDSM_MANUTENCAO' | 'FEEDSM_MODO_TESTE' | 'FEEDSM_LOG_NIVEL'> & {
  FEEDSM_PERMITE_DEMO: boolean;
  FEEDSM_MANUTENCAO: boolean;
  FEEDSM_MODO_TESTE: boolean;
  FEEDSM_LOG_NIVEL: 'debug' | 'info' | 'aviso' | 'erro';
};

/** Os nomes de todas as variáveis do esquema, para o teste contra o .env.example. */
export const CHAVES_DO_AMBIENTE = Object.keys(EsquemaServidor.shape);

/** Resultado de `validarAmbiente`: o ambiente ou as linhas de erro, sem valores. */
export type ResultadoAmbiente = { ok: true; env: Env } | { ok: false; linhas: string[] };

/**
 * Valida uma fonte de variáveis contra o esquema e as regras por ambiente.
 * Função pura, para os testes; o módulo chama com `process.env`.
 *
 * @param fonte - Normalmente `process.env`.
 * @returns O ambiente convertido, ou uma linha por problema com o NOME da
 *   variável e o motivo. Nenhuma linha contém o valor recebido.
 */
export function validarAmbiente(fonte: Record<string, string | undefined>): ResultadoAmbiente {
  // Variável definida como texto vazio conta como ausente: é o que o painel e o
  // `vercel env pull` produzem quando alguém apaga só o valor.
  const limpa = Object.fromEntries(Object.entries(fonte).filter(([, v]) => v !== undefined && v !== ''));
  const r = EsquemaServidor.safeParse(limpa);
  if (!r.success) {
    const linhas = r.error.issues.map((problema) => {
      /* v8 ignore next -- defesa: todo problema do esquema de objeto tem o nome no caminho */
      const nome = String(problema.path[0] ?? '(desconhecida)');
      return limpa[nome] === undefined ? `  - ${nome}: não definida` : `  - ${nome}: ${problema.message}`;
    });
    return { ok: false, linhas: [...new Set(linhas)] };
  }
  const problemas = regrasPorAmbiente(r.data);
  if (problemas.length > 0) {
    return { ok: false, linhas: problemas.map((p) => `  - ${p.nome}: ${p.mensagem}`) };
  }
  const d = r.data;
  return {
    ok: true,
    env: {
      ...d,
      FEEDSM_PERMITE_DEMO: d.FEEDSM_PERMITE_DEMO === 'true',
      FEEDSM_MANUTENCAO: d.FEEDSM_MANUTENCAO === 'true',
      FEEDSM_MODO_TESTE: d.FEEDSM_MODO_TESTE === 'true',
      FEEDSM_LOG_NIVEL: d.FEEDSM_LOG_NIVEL ?? 'info',
    },
  };
}

/**
 * Valida `process.env` uma vez, na carga do módulo.
 *
 * @throws Error com uma linha por variável ausente ou inválida e onde
 *   configurá-la. Nunca contém valor: a mensagem vai para o log de build.
 */
function carregar(): Env {
  const r = validarAmbiente(process.env);
  if (r.ok) return r.env;
  throw new Error('Variáveis de ambiente inválidas:\n' + r.linhas.join('\n') + '\n\n' + ONDE);
}

/**
 * O ambiente do servidor, validado. Importar este módulo com variável ausente ou
 * inválida lança o erro de `carregar()`.
 *
 * @example
 *   import { env } from '@/lib/env';
 *   const base = new URL('/manutencao', env.NEXT_PUBLIC_SITE_URL);
 */
export const env: Env = carregar();
