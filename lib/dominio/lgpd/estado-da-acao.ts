/**
 * Estado que as Server Actions da administração da LGPD devolvem (spec 0008,
 * RF-L16): o de registros (spec 0004), com os números do bloqueio da
 * anonimização em `campos.registros`. Um arquivo 'use server' só exporta
 * funções assíncronas; por isso o conversor mora aqui. Domínio puro.
 */
import type { ErroDeDominio, Resultado } from '@/lib/dominio/erros';
import { estadoDoResultado, type EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { ErroDeBloqueio } from './titular';

/** Resultado do caso de uso para o estado da ação; a mensagem é a do domínio, nunca a do banco. */
export function estadoDaAdministracao<T>(r: Resultado<T, ErroDeDominio>): EstadoDaAcaoDeRegistro<T> {
  if (!r.ok && r.erro instanceof ErroDeBloqueio) {
    return { ok: false, codigo: r.erro.codigo, mensagem: r.erro.message, campos: { registros: r.erro.registros.join(', ') } };
  }
  return estadoDoResultado(r);
}
