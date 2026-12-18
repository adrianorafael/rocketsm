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
      'lib/casos-de-uso/integracoes/api.ts',
      'lib/casos-de-uso/integracoes/comum.ts',
      'lib/casos-de-uso/integracoes/webhook.ts',
    ]);
    // api.ts e webhook.ts só levam a regra ao 429; a chave sai de comum.ts.
    const semChave = usam.filter((a) => !/integracoes\/(api|webhook)\.ts$/.test(a.caminho) && !a.texto.includes('chaveDoIp('));
    expect(semChave.map((a) => a.caminho)).toEqual([]);
  });
});
