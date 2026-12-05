// scripts/scan/scan-doc-sync.sh, adaptação 13 da ADR 0027: a regra de
// "migração destrutiva" olha só o diff das migrações (spec 0003).
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

const SCANNER = resolve('scripts/scan/scan-doc-sync.sh');
let pasta = '';

/** Repositório git descartável com os arquivos dados staged. */
function repositorio(arquivos: Record<string, string>): string {
  pasta = mkdtempSync(join(tmpdir(), 'feedsm-doc-sync-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: pasta, stdio: 'ignore' });
  git('init', '-q');
  git('config', 'user.email', 'teste@exemplo.invalid'); // scan-secrets:allow (repositório descartável)
  git('config', 'user.name', 'Teste');
  for (const [caminho, conteudo] of Object.entries(arquivos)) {
    mkdirSync(join(pasta, caminho, '..'), { recursive: true });
    writeFileSync(join(pasta, caminho), conteudo);
  }
  copyFileSync(SCANNER, join(pasta, 'scan-doc-sync.sh'));
  git('add', '--', ...Object.keys(arquivos));
  return pasta;
}

function rodar(cwd: string): string {
  const r = spawnSync('bash', ['scan-doc-sync.sh'], { cwd, encoding: 'utf8' });
  return `${r.stdout}${r.stderr}`;
}

afterEach(() => {
  if (pasta) rmSync(pasta, { recursive: true, force: true });
  pasta = '';
});

describe('scan-doc-sync: migração destrutiva (ADR 0027, item 13)', () => {
  test('delete from fora de supabase/migrations não acusa', () => {
    const saida = rodar(
      repositorio({
        'CHANGELOG.md': '# Changelog\n',
        'supabase/migrations/20990101000000_cria_x.sql': 'create table if not exists public.x (id int);\n',
        'qa/banco/teste.sql': 'delete from public.x;\n',
        'lib/dados/limite.ts': 'export const q = `delete from public.eventos_limite`;\n',
      }),
    );
    expect(saida).not.toContain('migração destrutiva');
  });

  test('drop table ou delete from dentro de uma migração continua acusando', () => {
    for (const comando of ['drop table public.x;', 'delete from public.x;', 'alter table public.x rename column a to b;']) {
      const saida = rodar(
        repositorio({ 'CHANGELOG.md': '# Changelog\n', 'supabase/migrations/20990101000000_muda_x.sql': `${comando}\n` }),
      );
      expect(saida, comando).toContain('migração destrutiva');
      rmSync(pasta, { recursive: true, force: true });
    }
  });
});
