'use server';
/**
 * Server Actions da administração da LGPD, sem tela (spec 0008, RF-L16).
 * A fila serve ao administrador e ao auditor; as demais, só ao
 * administrador. `exigirAdministracao` responde 404 a quem não tem o papel
 * (P-051); o banco exige de novo o administrador em aal2 em cada RPC.
 *
 * Adaptador fino (ADR 0025): sessão, Zod, caso de uso, mensagens do domínio.
 * O bloqueio da anonimização devolve os números dos registros em `campos`.
 *
 * CSRF: Server Actions têm a conferência de Origin do Next (CTRL-023).
 */
import type { z } from 'zod';
import {
  alterarPrazo as casoPrazo, anonimizarTitular as casoAnonimizar, atenderPedido as casoAtender,
  filaDePedidos as casoFila, registrarBaseLegal as casoBaseLegal,
} from '@/lib/casos-de-uso/lgpd/administracao';
import { ErroDeReautenticacao } from '@/lib/casos-de-uso/administracao/reautenticacao';
import type { ContextoLgpd } from '@/lib/casos-de-uso/lgpd/titular';
import { FalhaDeDependencia, type Resultado } from '@/lib/dominio/erros';
import type { Papel } from '@/lib/dominio/autenticacao';
import {
  EsquemaAlterarPrazo, EsquemaAnonimizarTitular, EsquemaAtenderPedido, EsquemaFila, EsquemaRegistrarBaseLegal,
} from '@/lib/dominio/lgpd/entradas';
import { estadoDaAdministracao } from '@/lib/dominio/lgpd/estado-da-acao';
import { ESTADO_DE_FALHA, estadoDaValidacao, type EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { exigirAdministracao } from '@/lib/sessao';

function camposDe(formulario: FormData): Record<string, string | undefined> {
  const campos: Record<string, string | undefined> = {};
  for (const [nome, valor] of formulario.entries()) campos[nome] = typeof valor === 'string' ? valor : undefined;
  return campos;
}

async function executar<S extends z.ZodType, T>(
  papeis: readonly Papel[], esquema: S, formulario: FormData,
  caso: (contexto: ContextoLgpd, entrada: z.infer<S>) => Promise<Resultado<T>>,
): Promise<EstadoDaAcaoDeRegistro<T>> {
  const sessao = await exigirAdministracao(papeis);
  const r = esquema.safeParse(camposDe(formulario));
  if (!r.success) return estadoDaValidacao(r.error);
  const contexto: ContextoLgpd = { dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId };
  try {
    const resposta = await caso(contexto, r.data);
    // A recusa da reautenticação leva o motivo, para a tela abrir o diálogo do código (spec 0021, RF-D20).
    if (!resposta.ok && resposta.erro instanceof ErroDeReautenticacao) {
      return { ok: false, codigo: resposta.erro.codigo, mensagem: resposta.erro.message, reautenticacao: resposta.erro.motivo };
    }
    return estadoDaAdministracao(resposta);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('lgpd.administracao_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
}

/** A fila de pedidos abertos, por prazo (administrador e auditor). */
export async function lerFilaDePedidos(_anterior: unknown, formulario: FormData) {
  return executar(['administrador', 'auditor'], EsquemaFila, formulario, (contexto) => casoFila(contexto));
}

/** Põe em análise, atende ou nega um pedido do titular. */
export async function atenderPedido(_anterior: unknown, formulario: FormData) {
  return executar(['administrador'], EsquemaAtenderPedido, formulario, casoAtender);
}

/** Anonimiza a pessoa (irreversível), com a confirmação pelo e-mail dela. */
export async function anonimizarTitular(_anterior: unknown, formulario: FormData) {
  return executar(['administrador'], EsquemaAnonimizarTitular, formulario, casoAnonimizar);
}

/** Muda o prazo de retenção de uma categoria, dentro dos limites. */
export async function alterarPrazoDeRetencao(_anterior: unknown, formulario: FormData) {
  return executar(['administrador'], EsquemaAlterarPrazo, formulario, casoPrazo);
}

/** Registra a base legal confirmada pelo controlador. */
export async function registrarBaseLegal(_anterior: unknown, formulario: FormData) {
  return executar(['administrador'], EsquemaRegistrarBaseLegal, formulario, casoBaseLegal);
}
