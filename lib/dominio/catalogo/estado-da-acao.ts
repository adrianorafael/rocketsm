/**
 * Estado que as Server Actions de catálogo devolvem (spec 0007, RF-C21): o
 * de registros (spec 0004), com `campos` quando o formulário do item foi
 * recusado e `linha` quando a recusa veio da submissão. Domínio puro.
 */
import type { ErroDeDominio, Resultado } from '@/lib/dominio/erros';
import type { EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { ErroDeFormulario } from './entradas';

export type EstadoDaAcaoDoCatalogo<T> = EstadoDaAcaoDeRegistro<T> | { ok: false; codigo: 'entrada_invalida'; mensagem: string; campos: Partial<Record<string, string>>; linha: number | null };

/** Resultado do caso de uso para o estado da ação; a mensagem é a do domínio, nunca a do banco. */
export function estadoDoResultadoDoCatalogo<T>(r: Resultado<T, ErroDeDominio>): EstadoDaAcaoDoCatalogo<T> {
  if (r.ok) return { ok: true, valor: r.valor };
  if (r.erro instanceof ErroDeFormulario) {
    return { ok: false, codigo: 'entrada_invalida', mensagem: r.erro.message, campos: { ...r.erro.campos }, linha: r.erro.linha };
  }
  return { ok: false, codigo: r.erro.codigo, mensagem: r.erro.message };
}
