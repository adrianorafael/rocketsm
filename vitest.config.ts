// Vitest 5.1.2: testes do desenvolvedor em tests/unit (sem banco e sem rede).
// O apelido @/ espelha o paths do tsconfig.json.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Cobertura por camada (docs/10-system-design/estrategia-de-testes.md,
    // SD-195): 100% no domínio puro e nos módulos de segurança; no resto, o
    // valor medido na adoção, arredondado para baixo. O piso global pega a
    // pasta nova que nenhum padrão cita. `npm run test:cobertura`.
    coverage: {
      provider: 'v8',
      include: ['lib/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}', 'components/**/*.{ts,tsx}', 'scripts/**/*.ts', 'proxy.ts'],
      reporter: ['text'],
      thresholds: {
        lines: 70, branches: 64, functions: 67, statements: 70,
        'lib/dominio/**/*.ts': { lines: 100, branches: 100, functions: 100, statements: 100 },
        '{lib/seguranca/**/*.ts,lib/sessao.ts,lib/cifragem.ts,lib/env.ts,lib/rotas.ts}': { lines: 100, branches: 100, functions: 100, statements: 100 },
        '{app/**/*.{ts,tsx},components/**/*.{ts,tsx},scripts/**/*.ts,proxy.ts,lib/{casos-de-uso,dados,http,integracoes,observabilidade,supabase}/**/*.ts}': { lines: 58, branches: 47, functions: 56, statements: 58 },
      },
    },
  },
});
