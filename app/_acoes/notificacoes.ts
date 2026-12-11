'use server';
/**
 * Server Actions dos modelos de mensagem e das regras de notificação, sem
 * tela (spec 0014, RF-X21). As telas TELA-243 e TELA-244 esperam o design
 * aprovado (P-050); a assinatura `(estadoAnterior, formulario)` serve a
 * `useActionState` quando vierem.
 *
 * Adaptador fino (ADR 0025): sessão, Zod (R6, CTRL-010), caso de uso e as
 * mensagens do domínio; nenhuma mensagem do banco chega ao retorno
 * (CTRL-045). `exigirAdministracao` responde 404 a quem não é
 * administrador; o banco exige de novo o papel com MFA em cada RPC.
 *
 * Campo repetido no formulário (destinatários e canais) vira lista.
 * CSRF: Server Actions têm a conferência de Origin do Next (CTRL-023).
 */
import { z } from 'zod';
import * as caso from '@/lib/casos-de-uso/administracao/notificacoes';
import type { ContextoAdministracao } from '@/lib/casos-de-uso/administracao/pessoas';
import type { Papel } from '@/lib/dominio/autenticacao';
import { FalhaDeDependencia, type Resultado } from '@/lib/dominio/erros';
import { EsquemaPreviaModelo, EsquemaRestaurarModelo, EsquemaSalvarModelo, EsquemaSalvarRegra } from '@/lib/dominio/notificacoes/entradas';
import { ESTADO_DE_FALHA, estadoDaValidacao, estadoDoResultado, type EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { exigirAdministracao } from '@/lib/sessao';

const ADMINISTRADOR: readonly Papel[] = ['administrador'];
const Nada = z.object({});

function camposDe(formulario: FormData): Record<string, string | string[] | undefined> {
  const campos: Record<string, string | string[] | undefined> = {};
  for (const nome of new Set(formulario.keys())) {
    const valores = formulario.getAll(nome).filter((v): v is string => typeof v === 'string');
    campos[nome] = valores.length > 1 ? valores : valores[0];
  }
  return campos;
}

async function executar<S extends z.ZodType, T>(
  esquema: S, formulario: FormData, executarCaso: (contexto: ContextoAdministracao, entrada: z.infer<S>) => Promise<Resultado<T>>,
): Promise<EstadoDaAcaoDeRegistro<T>> {
  const sessao = await exigirAdministracao(ADMINISTRADOR);
  const r = esquema.safeParse(camposDe(formulario));
  if (!r.success) return estadoDaValidacao(r.error);
  const contexto: ContextoAdministracao = {
    dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId,
    papeis: sessao.autorizacao.papeis,
  };
  try {
    return estadoDoResultado(await executarCaso(contexto, r.data));
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('notificacoes.acao_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
}

// Modelos (RF-X12, RF-X15, RF-X20)
export async function lerModelosMensagem(_anterior: unknown, formulario: FormData) {
  return executar(Nada, formulario, (contexto) => caso.lerModelos(contexto));
}
export async function salvarModeloMensagem(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarModelo, formulario, caso.salvarModelo);
}
export async function restaurarModeloMensagem(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaRestaurarModelo, formulario, caso.restaurarModelo);
}
export async function previsualizarModeloMensagem(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaPreviaModelo, formulario, caso.previsualizarModelo);
}

// Regras (RF-X14, RF-X20)
export async function lerRegrasNotificacao(_anterior: unknown, formulario: FormData) {
  return executar(Nada, formulario, (contexto) => caso.lerRegras(contexto));
}
export async function salvarRegraNotificacao(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarRegra, formulario, caso.salvarRegra);
}
