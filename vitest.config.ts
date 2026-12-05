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
  },
});
