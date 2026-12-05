// supabase/migrations/ (spec 0002: RF-B01, RF-B02; CT-B01 a CT-B03; R10).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

const PASTA = join('supabase', 'migrations');
const NOMES = readdirSync(PASTA).filter((n) => n.endsWith('.sql'));

describe('migrações', () => {
  test('nome <AAAAMMDDHHMMSS>_<verbo>_<objeto>.sql, prefixos únicos e crescentes (SD-052, CT-B01)', () => {
    expect(NOMES.length).toBeGreaterThan(0);
    for (const n of NOMES) expect(n).toMatch(/^\d{14}_[a-z]+(_[a-z0-9]+)+\.sql$/);
    const prefixos = NOMES.map((n) => n.slice(0, 14));
    expect(new Set(prefixos).size).toBe(prefixos.length);
    expect([...prefixos].sort()).toEqual(prefixos);
  });

  test('nenhuma migração apaga ou renomeia objeto nesta primeira versão (R10, CT-B02)', () => {
    for (const n of NOMES) {
      const sql = readFileSync(join(PASTA, n), 'utf8').replace(/--.*$/gm, '');
      expect(sql, n).not.toMatch(/\bdrop\s+(table|column|schema)\b(?!\s+if\s+exists\s+\S+\s+cascade)/i);
      expect(sql, n).not.toMatch(/\brename\s+(to|column)\b/i);
      expect(sql, n).not.toMatch(/^\s*truncate\b/im);
    }
  });

  test('toda tabela criada em public liga a RLS na mesma migração (CTRL-001, CT-B03)', () => {
    for (const n of NOMES) {
      const sql = readFileSync(join(PASTA, n), 'utf8').replace(/--.*$/gm, '');
      const criadas = [...sql.matchAll(/create table (?:if not exists )?public\.([a-z_0-9]+)\b(?!\s+partition of)/gi)].map((m) => m[1]);
      for (const t of criadas) {
        expect(sql, `${n}: ${t}`).toMatch(new RegExp(`alter table (?:only )?public\\.${t} enable row level security`, 'i'));
      }
    }
  });
});
