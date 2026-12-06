/**
 * Formatos das credenciais de integração (07-integracoes, seções 2.2 e 3.1;
 * spec 0006 RF-I01, RF-I12, RF-I21). Só formato e leitura: os bytes
 * aleatórios vêm de lib/seguranca/credenciais.ts. Domínio puro (SD-005).
 *
 * Chave de API: `fsm_<ambiente>_<PREFIXO>_<segredo>`, ambiente `[a-z]{2,10}`,
 * prefixo de 8 `[A-Z0-9]`, segredo de 40 base62 (cerca de 238 bits).
 * Token de webhook: 32 bytes em base64url (43 caracteres), sem prefixo
 * embutido. Identificador público: `whk_` mais 10 a 32 alfanuméricos.
 */

const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const PREFIXO_ALFABETO = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const TAMANHO_DO_SEGREDO = 40;

const CHAVE = /^fsm_([a-z]{2,10})_([A-Z0-9]{8})_([0-9A-Za-z]{40})$/;
const IDENTIFICADOR = /^whk_[A-Za-z0-9]{10,32}$/;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const AMBIENTE = /^[a-z]{2,10}$/;

/**
 * Converte bytes aleatórios em texto do alfabeto, descartando o byte que
 * daria viés (rejeição acima do maior múltiplo do tamanho do alfabeto).
 *
 * @returns O texto, ou `null` se os bytes não bastaram.
 */
export function textoDoAlfabeto(bytes: Uint8Array, alfabeto: string, tamanho: number): string | null {
  const limite = 256 - (256 % alfabeto.length);
  let saida = '';
  for (const b of bytes) {
    if (saida.length === tamanho) break;
    if (b < limite) saida += alfabeto[b % alfabeto.length];
  }
  return saida.length === tamanho ? saida : null;
}

/** Monta a chave de API; `null` com ambiente fora do formato ou bytes insuficientes. */
export function montarChaveApi(ambiente: string, bytesPrefixo: Uint8Array, bytesSegredo: Uint8Array):
  { chave: string; prefixo: string } | null {
  if (!AMBIENTE.test(ambiente)) return null;
  const prefixo = textoDoAlfabeto(bytesPrefixo, PREFIXO_ALFABETO, 8);
  const segredo = textoDoAlfabeto(bytesSegredo, BASE62, TAMANHO_DO_SEGREDO);
  if (!prefixo || !segredo) return null;
  return { chave: `fsm_${ambiente}_${prefixo}_${segredo}`, prefixo };
}

/** Prefixo de 8 caracteres (o webhook também guarda um, pelo check do banco). */
export function montarPrefixo(bytes: Uint8Array): string | null {
  return textoDoAlfabeto(bytes, PREFIXO_ALFABETO, 8);
}

/** Identificador público `whk_` com 16 alfanuméricos. */
export function montarIdentificador(bytes: Uint8Array): string | null {
  const corpo = textoDoAlfabeto(bytes, BASE62, 16);
  return corpo ? `whk_${corpo}` : null;
}

/**
 * Lê a chave de API do cabeçalho. Fora do formato, `null`: a rota responde
 * 401 sem ir ao banco.
 */
export function lerChaveApi(valor: string | null | undefined): { prefixo: string; chave: string } | null {
  if (!valor) return null;
  const m = CHAVE.exec(valor);
  return m ? { prefixo: m[2]!, chave: valor } : null;
}

export function identificadorValido(valor: string): boolean {
  return IDENTIFICADOR.test(valor);
}

export function tokenValido(valor: string | null | undefined): valor is string {
  return typeof valor === 'string' && TOKEN.test(valor);
}

/** RN-554: nomes de parâmetro que denunciam credencial na query string. */
export const PARAMETROS_DE_CREDENCIAL = ['chave', 'api_key', 'apikey', 'token', 'access_token', 'key'] as const;
