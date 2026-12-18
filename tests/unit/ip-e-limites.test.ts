// Spec 0022, RF-J04 e RF-J05 (PEND-220, CT-J04): nenhum limite por IP usa o
// balde comum `desconhecido`, e toda chave de limite por IP sai de
// `chaveDoIp` (IPv6 pelo /64). Conferência pela fonte de app/ e lib/.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import * as ip from '@/lib/seguranca/ip';

function fontes(pasta: string): string[] {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const caminho = join(pasta, e.name);
    if (e.isDirectory()) return fontes(caminho);
    return /\.tsx?$/.test(e.name) ? [caminho] : [];
  });
}

const ARQUIVOS = [...fontes('app'), ...fontes('lib')].map((caminho) => ({ caminho, texto: readFileSync(caminho, 'utf8') }));
/** As regras de limite chaveadas pelo IP (`LIMITES` de lib/dominio/autenticacao.ts). */
const REGRA_POR_IP = /\bLIMITES\.(loginFalhaIp|recuperarIp|saude|tique|integracaoFalhaIp)\b/;

describe('chave do IP sem balde comum (spec 0022, CT-J04)', () => {
  test('IP_DESCONHECIDO saiu de lib/seguranca/ip.ts e de toda a fonte', () => {
    expect('IP_DESCONHECIDO' in ip).toBe(false);
    expect(ARQUIVOS.filter((a) => a.texto.includes('IP_DESCONHECIDO')).map((a) => a.caminho)).toEqual([]);
  });

  test('nenhum IP cai no texto `desconhecido` como chave', () => {
    const recuo = /\bip\w*(\([^)]*\))?\s*(\?\?|\|\|)\s*'desconhecido'|=== null \? 'desconhecido'/i;
    expect(ARQUIVOS.filter((a) => recuo.test(a.texto)).map((a) => a.caminho)).toEqual([]);
  });

  test('todo arquivo que usa uma regra de limite por IP monta a chave por chaveDoIp', () => {
    const usam = ARQUIVOS.filter((a) => REGRA_POR_IP.test(a.texto));
    expect(usam.map((a) => a.caminho).sort()).toEqual([
      'app/api/interno/tique/route.ts',
      'app/api/saude/route.ts',
      'lib/casos-de-uso/autenticacao/entrar.ts',
      'lib/casos-de-uso/autenticacao/recuperar-acesso.ts',
      'lib/casos-de-uso/integracoes/comum.ts',
    ]);
    // Desde a emenda da revisão da 0.21.0 (RF-J13), api.ts e webhook.ts não
    // levam mais a regra ao 429: o Retry-After sai de comum.ts, com a chave.
    const semChave = usam.filter((a) => !a.texto.includes('chaveDoIp('));
    expect(semChave.map((a) => a.caminho)).toEqual([]);
  });
});

describe('IP com zona (spec 0022, RF-J15, CT-J15)', () => {
  const cabecalhos = (h: Record<string, string>) => ({ get: (n: string) => h[n] ?? null });
  test('o endereço com zona é recusado em cada cabeçalho: null, ou o próximo cabeçalho válido', async () => {
    const { ipDoCliente } = await import('@/lib/seguranca/ip');
    for (const nome of ['x-vercel-forwarded-for', 'x-real-ip', 'x-forwarded-for']) {
      expect(ipDoCliente(cabecalhos({ [nome]: 'fe80::1%eth0' }))).toBeNull();
      expect(ipDoCliente(cabecalhos({ [nome]: 'fe80::1%25eth0' }))).toBeNull();
    }
    expect(ipDoCliente(cabecalhos({ 'x-vercel-forwarded-for': 'fe80::1%eth0', 'x-real-ip': '2001:db8::7' }))).toBe('2001:db8::7');
    expect(ipDoCliente(cabecalhos({ 'x-real-ip': 'fe80::1' }))).toBe('fe80::1');
  });
});
