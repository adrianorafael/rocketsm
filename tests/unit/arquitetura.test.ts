// Regras de arquitetura conferidas por máquina (spec 0001: RF-F11; CT-031 a CT-033;
// ADR 0025, SD-005, skill bootstrap-do-ambiente.md §6, CTRL-024).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const c = join(pasta, nome);
    return statSync(c).isDirectory() ? arquivos(c) : /\.(ts|tsx)$/.test(nome) ? [c] : [];
  });
}

const CODIGO = [...arquivos('app'), ...arquivos('lib'), 'proxy.ts'];

describe('arquitetura', () => {
  test('process.env só em lib/env.ts (CT-031)', () => {
    const fora = CODIGO.filter((f) => f !== join('lib', 'env.ts') && /process\.env/.test(readFileSync(f, 'utf8')));
    expect(fora).toEqual([]);
  });

  test('criarClienteAdmin e a secret key fora de jobs, scripts e lib/supabase/admin.ts não existem (CT-032)', () => {
    const permitido = (f: string) => f.startsWith(join('lib', 'casos-de-uso', 'jobs')) || f === join('lib', 'supabase', 'admin.ts') || f === join('lib', 'env.ts');
    const fora = CODIGO.filter((f) => !permitido(f) && /criarClienteAdmin|SUPABASE_SECRET_KEY/.test(readFileSync(f, 'utf8')));
    expect(fora).toEqual([]);
  });

  test('getSession nunca em código de servidor (CTRL-024, CT-033)', () => {
    expect(CODIGO.filter((f) => /\.getSession\(/.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
});
