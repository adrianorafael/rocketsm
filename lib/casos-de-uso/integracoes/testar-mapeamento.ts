/**
 * Teste do mapeamento (spec 0006 RF-I20; J-04 passo 2; RF-373, RN-570): o
 * administrador cola um payload e vê, por alerta, o incidente que seria
 * criado. Função pura: não abre conexão, não grava entrega nem incidente.
 * Pronto para a tela, que espera o design (P-050).
 */
import { mapearEntrega, previaDosIncidentes, type PreviaDeIncidente } from '@/lib/dominio/integracoes/mapeador';
import { regrasDaPredefinicao, type Predefinicao } from '@/lib/dominio/integracoes/predefinicoes';

/** O mesmo teto do webhook (RF-I11), em caracteres do texto colado. */
export const TAMANHO_MAXIMO_DO_PAYLOAD = 1024 * 1024;

export type EntradaDoTeste = { payload: string } & ({ predefinicao: Predefinicao } | { regras: unknown });

export type ResultadoDoTeste = { ok: true; incidentes: PreviaDeIncidente[] } | { ok: false; erros: string[] };

/** Mostra o que a entrega criaria, sem gravar nada. */
export function testarMapeamento(entrada: EntradaDoTeste): ResultadoDoTeste {
  if (entrada.payload.length > TAMANHO_MAXIMO_DO_PAYLOAD) return { ok: false, erros: ['payload acima de 1 MB'] };
  let json: unknown;
  try {
    json = JSON.parse(entrada.payload);
  } catch {
    return { ok: false, erros: ['o payload não é JSON válido'] };
  }
  const regras = 'regras' in entrada ? entrada.regras : regrasDaPredefinicao(entrada.predefinicao);
  const m = mapearEntrega(json, regras);
  return m.ok ? { ok: true, incidentes: previaDosIncidentes(m.alertas) } : m;
}
