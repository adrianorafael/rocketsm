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
    // Spec 0004: o domínio dos registros fica a 100% (npm run test:cobertura).
    coverage: {
      provider: 'v8',
      include: ['lib/dominio/registros/**/*.ts'],
      reporter: ['text'],
      thresholds: { lines: 100, branches: 100, functions: 100, statements: 100 },
    },
  },
});
