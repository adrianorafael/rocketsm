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
        'lib/dominio/**/*.ts': { lines: 100, branches: 100, functions: 100, statements: 100 },
        '{lib/seguranca/**/*.ts,lib/sessao.ts,lib/cifragem.ts,lib/env.ts,lib/rotas.ts}': { lines: 100, branches: 100, functions: 100, statements: 100 },
        // Telas (app/ e components/) ficam sem piso aqui: quem as prova é o e2e de cada área.
        'lib/{casos-de-uso,dados,http,integracoes,observabilidade,supabase}/**/*.ts': { lines: 90, branches: 87, functions: 85, statements: 90 },
        '{scripts/**/*.ts,proxy.ts}': { lines: 82, branches: 87, functions: 68, statements: 80 },
      },
    },
  },
});
