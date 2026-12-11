/**
 * Cifragem de segredos na aplicação (ADR 0023; spec 0013, RF-W10):
 * AES-256-GCM com nonce de 12 bytes aleatório por gravação, etiqueta de 16
 * bytes colada ao fim do texto cifrado e AAD `<tabela>:<coluna>:<id>`, que
 * prende o valor à linha e à coluna (o texto cifrado copiado para outra
 * linha não decifra). Duas finalidades, duas chaves: `integracoes`
 * (FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES) e `dados` (FEEDSM_CHAVE_DADOS).
 *
 * Rotação (CTRL-019): a chave `..._ANTERIOR` só lê. Toda gravação leva o
 * número da chave atual da finalidade (`FEEDSM_VERSAO_CHAVE_INTEGRACOES`,
 * spec 0014, RF-X10; `FEEDSM_VERSAO_CHAVE_DADOS`, spec 0016, RF-Y01; padrão
 * 1), a leitura tenta a chave atual e depois a anterior, e o tique recifra o
 * que tem número menor: a etapa `segredos` (lib/casos-de-uso/jobs/segredos.ts)
 * e a etapa `dados_cifrados` (lib/casos-de-uso/jobs/dados-cifrados.ts).
 *
 * Só no servidor: a chave nunca chega ao navegador nem ao banco. API de
 * `node:crypto` conferida em @types/node (crypto.d.ts):
 * `createCipheriv('aes-256-gcm', chave, nonce, { authTagLength })`,
 * `setAAD`, `getAuthTag`, `createDecipheriv` e `setAuthTag`.
 */
import 'server-only';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { env } from '@/lib/env';

const ALGORITMO = 'aes-256-gcm';
export const TAMANHO_DO_NONCE = 12;
export const TAMANHO_DA_ETIQUETA = 16;
/** A versão de quem não numera a chave (o padrão das duas finalidades). */
export const VERSAO_ATUAL = 1;

/** O número da chave atual da finalidade. */
export function versaoAtual(finalidade: Finalidade): number {
  return (finalidade === 'integracoes' ? env.FEEDSM_VERSAO_CHAVE_INTEGRACOES : env.FEEDSM_VERSAO_CHAVE_DADOS) ?? VERSAO_ATUAL;
}

export type Finalidade = 'integracoes' | 'dados';

/** O que se grava: texto cifrado com a etiqueta no fim, o nonce e a versão da chave. */
export type Cifrado = { cifrado: Buffer; nonce: Buffer; versao: number };

/** AAD da coluna cifrada de uma linha. */
export function aadDe(tabela: string, coluna: string, id: string | number): string {
  return `${tabela}:${coluna}:${id}`;
}

/** Cifra com a chave dada (32 bytes). */
export function cifrarCom(chave: Buffer, texto: string, aad: string): { cifrado: Buffer; nonce: Buffer } {
  const nonce = randomBytes(TAMANHO_DO_NONCE);
  const cifra = createCipheriv(ALGORITMO, chave, nonce, { authTagLength: TAMANHO_DA_ETIQUETA });
  cifra.setAAD(Buffer.from(aad, 'utf8'));
  const corpo = Buffer.concat([cifra.update(texto, 'utf8'), cifra.final()]);
  return { cifrado: Buffer.concat([corpo, cifra.getAuthTag()]), nonce };
}

/**
 * Decifra com a primeira chave que autenticar; nulo quando nenhuma
 * autentica (chave errada, AAD trocado ou texto adulterado).
 */
export function decifrarCom(chaves: readonly Buffer[], cifrado: Buffer, nonce: Buffer, aad: string): string | null {
  if (nonce.length !== TAMANHO_DO_NONCE || cifrado.length < TAMANHO_DA_ETIQUETA) return null;
  const corpo = cifrado.subarray(0, cifrado.length - TAMANHO_DA_ETIQUETA);
  const etiqueta = cifrado.subarray(cifrado.length - TAMANHO_DA_ETIQUETA);
  for (const chave of chaves) {
    try {
      const decifra = createDecipheriv(ALGORITMO, chave, nonce, { authTagLength: TAMANHO_DA_ETIQUETA });
      decifra.setAAD(Buffer.from(aad, 'utf8'));
      decifra.setAuthTag(etiqueta);
      return Buffer.concat([decifra.update(corpo), decifra.final()]).toString('utf8');
    } catch {
      // Etiqueta não confere com esta chave: tenta a seguinte.
    }
  }
  return null;
}

function chavesDe(finalidade: Finalidade): { atual: Buffer; anterior: Buffer | null } {
  const atual = finalidade === 'integracoes' ? env.FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES : env.FEEDSM_CHAVE_DADOS;
  const anterior = finalidade === 'integracoes' ? env.FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES_ANTERIOR : env.FEEDSM_CHAVE_DADOS_ANTERIOR;
  return { atual: Buffer.from(atual, 'base64'), anterior: anterior ? Buffer.from(anterior, 'base64') : null };
}

/** Cifra com a chave atual da finalidade. */
export function cifrar(texto: string, aad: string, finalidade: Finalidade): Cifrado {
  return { ...cifrarCom(chavesDe(finalidade).atual, texto, aad), versao: versaoAtual(finalidade) };
}

/**
 * Decifra com a chave atual e, na rotação, com a anterior.
 *
 * @throws Error quando nenhuma chave autentica: dado adulterado ou chave perdida, nunca da pessoa.
 */
export function decifrar(cifrado: Buffer, nonce: Buffer, aad: string, finalidade: Finalidade): string {
  const { atual, anterior } = chavesDe(finalidade);
  const texto = decifrarCom(anterior ? [atual, anterior] : [atual], cifrado, nonce, aad);
  if (texto === null) throw new Error('segredo cifrado não autenticou com nenhuma chave');
  return texto;
}
