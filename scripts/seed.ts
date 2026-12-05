/**
 * scripts/seed.ts: `npm run db:seed` (R9, ADR 0019, SD-068). ESQUELETO.
 *
 * O que fará, na spec do primeiro administrador (fora da fundação):
 *   - sem flag: convida ADMIN_EMAIL pela Auth Admin API
 *     (auth.admin.inviteUserByEmail), de forma idempotente, com o papel em
 *     app_metadata. Nenhuma senha passa por variável (ADR 0019);
 *   - --referencia: dados de referência idempotentes (P-025), que hoje já vêm
 *     na migração 20261205120700_carrega_dados_de_referencia.sql;
 *   - --com-exemplos: usuários de teste do QA com QA_SENHA_DE_TESTE, recusado
 *     com VERCEL_ENV=production.
 *
 * Hoje ele só valida a entrada e recusa os casos proibidos; não fala com o
 * Supabase e não altera nada. Sai com código 2 ("ainda não implementado")
 * para nenhum roteiro tomar o esqueleto por sucesso.
 *
 * Roda direto no Node (remoção de tipos): sem o apelido @/, sem lib/env.ts
 * (que importa server-only) e só com sintaxe de tipo apagável.
 */
import { z } from 'zod';

const FLAGS_ACEITAS = new Set(['--referencia', '--com-exemplos']);

/** Variáveis que o seed vai ler; nenhuma é segredo além da secret key. */
const EsquemaDoSeed = z.object({
  ADMIN_EMAIL: z.email('precisa ser um e-mail válido'),
  ADMIN_NOME: z.string().trim().min(1).max(120).optional(),
  VERCEL_ENV: z.enum(['production', 'preview', 'development']).optional(),
});

/**
 * Confere argumentos e ambiente.
 *
 * @param argumentos - process.argv sem os dois primeiros.
 * @param fonte - process.env.
 * @returns Lista de problemas, vazia quando a entrada é aceita.
 */
export function conferirEntrada(argumentos: string[], fonte: Record<string, string | undefined>): string[] {
  const problemas: string[] = [];
  for (const a of argumentos) if (!FLAGS_ACEITAS.has(a)) problemas.push(`argumento desconhecido: ${a}`);
  const r = EsquemaDoSeed.safeParse(fonte);
  if (!r.success) {
    for (const p of r.error.issues) {
      const nome = String(p.path[0]);
      problemas.push(fonte[nome] ? `${nome}: ${p.message}` : `${nome}: não definida`);
    }
  }
  if (argumentos.includes('--com-exemplos') && fonte.VERCEL_ENV === 'production') {
    problemas.push('--com-exemplos é recusado com VERCEL_ENV=production: usuário de teste nunca entra no banco real');
  }
  return problemas;
}

function principal(): number {
  const problemas = conferirEntrada(process.argv.slice(2), process.env);
  if (problemas.length > 0) {
    console.error('Seed recusado:\n' + problemas.map((p) => `  - ${p}`).join('\n'));
    return 1;
  }
  console.error('Seed ainda não implementado (esqueleto da fundação). Nada alterado.');
  return 2;
}

// Só executa quando chamado como script, não quando importado por um teste.
if (import.meta.url === `file://${process.argv[1]}`) process.exit(principal());
