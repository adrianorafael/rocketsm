/**
 * Administração da LGPD (spec 0008, RF-L02, RF-L03, RF-L09, RF-L15): fila e
 * resposta dos pedidos, anonimização do titular, prazo de retenção e base
 * legal. A porta de entrada exige o papel (`exigirAdministracao`); o banco
 * exige de novo o administrador em aal2 em cada RPC.
 */
import type { PedidoNaFila } from '@/lib/dados/lgpd';
import { ErroDeDominio, falha, type Resultado } from '@/lib/dominio/erros';
import { MENSAGENS_DE_RETENCAO } from '@/lib/dominio/lgpd/retencao';
import { type EstadoDeAtendimento, MENSAGENS_DO_TITULAR, validarAnonimizacao, validarAtendimento } from '@/lib/dominio/lgpd/titular';
import type { ContextoLgpd } from './titular';
import { refinarRecusa } from '@/lib/casos-de-uso/administracao/reautenticacao';

/** A fila aberta, por prazo (administrador e auditor). */
export async function filaDePedidos(contexto: ContextoLgpd): Promise<Resultado<PedidoNaFila[]>> {
  return contexto.dados.lgpd.filaDePedidos();
}

/** Põe em análise, atende ou nega um pedido. */
export async function atenderPedido(
  contexto: ContextoLgpd, entrada: { id: number; estado: EstadoDeAtendimento; resposta?: string },
): Promise<Resultado<{ id: number; estado: EstadoDeAtendimento }>> {
  const v = validarAtendimento(entrada.estado, entrada.resposta);
  return v.ok ? contexto.dados.lgpd.atenderPedido(entrada.id, v.valor.estado, v.valor.resposta, contexto.idCorrelacao) : v;
}

/** Anonimiza outra pessoa, com a confirmação pelo e-mail dela (irreversível). */
export async function anonimizarTitular(
  contexto: ContextoLgpd, entrada: { titularId: string; confirmacao: string; motivo: string; pedidoId?: number },
): Promise<Resultado<{ pseudonimo: string }>> {
  if (entrada.titularId === contexto.usuarioId) return falha(new ErroDeDominio('regra_violada', MENSAGENS_DO_TITULAR.semPermissao));
  const v = validarAnonimizacao(entrada.motivo, entrada.confirmacao);
  if (!v.ok) return v;
  // Titular privilegiado pede a reautenticação, e o banco decide (spec 0021, RF-D20).
  return refinarRecusa(contexto, await contexto.dados.lgpd.anonimizarTitular(
    { titularId: entrada.titularId, confirmacao: v.valor.confirmacao, pedidoId: entrada.pedidoId ?? null, motivo: v.valor.motivo },
    contexto.idCorrelacao,
  ));
}

function motivoValido(motivo: string): string | null {
  const m = motivo.trim();
  return m.length >= 10 && m.length <= 300 ? m : null;
}

/** Muda o prazo de uma categoria; os limites são conferidos pelo banco. */
export async function alterarPrazo(
  contexto: ContextoLgpd, entrada: { categoria: string; prazo: number; motivo: string },
): Promise<Resultado<{ categoria: string; prazo: number }>> {
  const m = motivoValido(entrada.motivo);
  if (m === null) return falha(new ErroDeDominio('entrada_invalida', MENSAGENS_DE_RETENCAO.motivoObrigatorio));
  return contexto.dados.lgpd.alterarPolitica(entrada.categoria, entrada.prazo, m, contexto.idCorrelacao);
}

/** Registra a base legal confirmada pelo controlador para uma finalidade. */
export async function registrarBaseLegal(
  contexto: ContextoLgpd, entrada: { codigo: string; baseLegal: string; motivo: string },
): Promise<Resultado<{ codigo: string }>> {
  const m = motivoValido(entrada.motivo);
  const base = entrada.baseLegal.trim();
  if (m === null || base === '' || base.length > 300) return falha(new ErroDeDominio('entrada_invalida', MENSAGENS_DO_TITULAR.entradaInvalida));
  return contexto.dados.lgpd.registrarBaseLegal(entrada.codigo, base, m, contexto.idCorrelacao);
}
