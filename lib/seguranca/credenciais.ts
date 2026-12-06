/**
 * Bytes aleatórios e resumo das credenciais de integração (spec 0006
 * RF-I21, RN-553). Bytes do CSPRNG do Node (`crypto.randomBytes`); o banco
 * guarda só o SHA-256 da credencial inteira, o mesmo que
 * `integracao_autenticar_api` e `integracao_autenticar_webhook` calculam
 * (`sha256(convert_to(credencial, 'UTF8'))`).
 */
import 'server-only';
import { createHash, randomBytes } from 'node:crypto';

/** O gerador que o caso de uso recebe; os testes passam bytes fixos. */
export type GeradorDeCredenciais = {
  bytes: (n: number) => Uint8Array;
  /** SHA-256 em hexadecimal. */
  resumo: (texto: string) => string;
};

export const geradorDeCredenciais: GeradorDeCredenciais = {
  bytes: (n) => new Uint8Array(randomBytes(n)),
  resumo: (texto) => createHash('sha256').update(texto, 'utf8').digest('hex'),
};
