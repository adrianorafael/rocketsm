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
    // Specs 0004 a 0023: o domínio (registros, SLA, filas, notificações, integrações, catálogo, LGPD, problemas, mudanças, conhecimento, administração, configuração, a classificação de endereços, o portal, o link de acesso e o console do atendimento) fica a 100% (npm run test:cobertura).
    coverage: {
      provider: 'v8',
      include: ['lib/dominio/registros/**/*.ts', 'lib/dominio/integracoes/**/*.ts', 'lib/dominio/sla/**/*.ts', 'lib/dominio/filas/**/*.ts', 'lib/dominio/notificacoes/**/*.ts', 'lib/dominio/catalogo/**/*.ts', 'lib/dominio/requisicoes/**/*.ts', 'lib/dominio/aprovacoes/**/*.ts', 'lib/dominio/lgpd/**/*.ts', 'lib/dominio/problemas/**/*.ts', 'lib/dominio/mudancas/**/*.ts', 'lib/dominio/conhecimento/**/*.ts', 'lib/dominio/administracao/**/*.ts', 'lib/dominio/configuracao/**/*.ts', 'lib/dominio/enderecos.ts', 'lib/dominio/link-de-acesso.ts', 'lib/dominio/portal/**/*.ts', 'lib/dominio/atendimento/**/*.ts'],
      reporter: ['text'],
      thresholds: { lines: 100, branches: 100, functions: 100, statements: 100 },
    },
  },
});
