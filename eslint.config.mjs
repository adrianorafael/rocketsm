// ESLint (flat config) do FeedSM. Base: eslint-config-next 16.5.0
// (core-web-vitals e typescript), como em
// node_modules/next/dist/docs/app/api-reference/config/eslint.md.
// Acrescenta as regras de camadas da ADR 0025 (SD-005) e do log (SD-080).
// Regras nativas do ESLint: no-restricted-imports e no-console.
import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const proibidoNoDominio = [
  { group: ['next', 'next/*'], message: 'lib/dominio é puro: sem next/* (SD-005).' },
  { group: ['@supabase/*'], message: 'lib/dominio é puro: sem @supabase/* (SD-005).' },
  { group: ['@/lib/dados', '@/lib/dados/*', '@/lib/casos-de-uso', '@/lib/casos-de-uso/*', '@/lib/supabase/*'], message: 'lib/dominio não importa camadas de cima nem de dados (SD-005).' },
];

const clienteAdmin = {
  group: ['@/lib/supabase/admin', '**/supabase/admin'],
  message: 'O cliente administrativo só em lib/casos-de-uso/jobs/ e scripts/ (ADR 0025, item 3).',
};

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts', 'node_modules/**', 'types/banco.ts', '.claude/**', '.e2e-capturas/**']),
  {
    rules: {
      // Log só por lib/observabilidade (SD-080).
      'no-console': 'error',
      'no-restricted-imports': ['error', { patterns: [clienteAdmin] }],
    },
  },
  {
    files: ['lib/observabilidade/**', 'scripts/**'],
    rules: { 'no-console': 'off' },
  },
  {
    files: ['lib/casos-de-uso/jobs/**', 'scripts/**', 'lib/supabase/admin.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    files: ['lib/dominio/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [...proibidoNoDominio, clienteAdmin] }] },
  },
  {
    files: ['lib/casos-de-uso/**'],
    ignores: ['lib/casos-de-uso/jobs/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [clienteAdmin, { group: ['@/lib/supabase/*', 'next/headers'], message: 'Caso de uso recebe o acesso a dados pronto no contexto (SD-006).' }],
      }],
    },
  },
]);
