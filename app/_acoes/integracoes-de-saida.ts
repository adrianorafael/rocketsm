'use server';
/**
 * Server Actions dos webhooks de saída e dos registros de entrega e de
 * chamadas, sem tela (spec 0014, RF-X21). A tela TELA-245 espera o design
 * aprovado (P-050); a assinatura `(estadoAnterior, formulario)` serve a
 * `useActionState` quando ela vier.
 *
 * Adaptador fino (ADR 0025): sessão, Zod (R6, CTRL-010), caso de uso e as
 * mensagens do domínio; nenhuma mensagem do banco chega ao retorno
 * (CTRL-045). `exigirAdministracao` responde 404 a quem não é
 * administrador; o banco exige de novo o papel com MFA em cada RPC.
 *
 * Daqui saem para o contexto do caso de uso: a cifragem (lib/cifragem.ts,
 * ADR 0023), a geração do segredo (lib/seguranca/assinatura-webhook.ts) e
 * a resolução conferida do nome (lib/integracoes/http/saida.ts, RF-X02).
 * O segredo em claro só volta em `criarWebhookSaida` e
 * `trocarSegredoWebhook`, uma vez, e nunca vai para log.
 *
 * Campo repetido no formulário (caixas de seleção dos eventos) vira lista.
 * CSRF: Server Actions têm a conferência de Origin do Next (CTRL-023).
 */
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import * as caso from '@/lib/casos-de-uso/administracao/integracoes-de-saida';
import type { ContextoSaida } from '@/lib/casos-de-uso/administracao/integracoes-de-saida';
import { cifrar } from '@/lib/cifragem';
import type { Papel } from '@/lib/dominio/autenticacao';
import { FalhaDeDependencia, type Resultado } from '@/lib/dominio/erros';
import {
  EsquemaCriarWebhook, EsquemaLerChamadasDeOrigem, EsquemaNada, EsquemaLerEntregasWebhook, EsquemaReenviarDeadLetter, EsquemaReenviarEntrega,
  EsquemaSalvarWebhook, EsquemaSituacaoWebhook, EsquemaTrocarSegredoWebhook,
} from '@/lib/dominio/integracoes/entradas-de-saida';
import { EsquemaLerRegistroDeEntregas } from '@/lib/dominio/notificacoes/entradas';
import { EsquemaDefinirGruposWebhook, EsquemaId } from '@/lib/dominio/notificacoes/entradas-de-alcance';
import { ESTADO_DE_FALHA, estadoDaValidacao, estadoDoResultado, type EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { conferirDestino } from '@/lib/integracoes/http/saida';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { gerarSegredoDeWebhook } from '@/lib/seguranca/assinatura-webhook';
import { exigirAdministracao } from '@/lib/sessao';

const ADMINISTRADOR: readonly Papel[] = ['administrador'];

function camposDe(formulario: FormData): Record<string, string | string[] | undefined> {
  const campos: Record<string, string | string[] | undefined> = {};
  for (const nome of new Set(formulario.keys())) {
    const valores = formulario.getAll(nome).filter((v): v is string => typeof v === 'string');
    campos[nome] = valores.length > 1 ? valores : valores[0];
  }
  return campos;
}

async function executar<S extends z.ZodType, T>(
  esquema: S, formulario: FormData, executarCaso: (contexto: ContextoSaida, entrada: z.infer<S>) => Promise<Resultado<T>>,
): Promise<EstadoDaAcaoDeRegistro<T>> {
  const sessao = await exigirAdministracao(ADMINISTRADOR);
  const r = esquema.safeParse(camposDe(formulario));
  if (!r.success) return estadoDaValidacao(r.error);
  const contexto: ContextoSaida = {
    dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId,
    papeis: sessao.autorizacao.papeis,
    cifrar: (texto, aad) => cifrar(texto, aad, 'integracoes'),
    gerarSegredo: () => gerarSegredoDeWebhook(),
    novoIdentificador: () => randomUUID(),
    conferirDestino: async (host) => {
      const d = await conferirDestino(host);
      return d.ok ? { ok: true } : { ok: false, falha: d.falha };
    },
  };
  try {
    return estadoDoResultado(await executarCaso(contexto, r.data));
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('integracoes_de_saida.acao_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
}

// Assinaturas (RF-X03 a RF-X05, RF-X16)
export async function lerWebhooksSaida(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaNada, formulario, (contexto) => caso.lerWebhooks(contexto));
}
export async function criarWebhookSaida(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaCriarWebhook, formulario, caso.criarWebhook);
}
export async function salvarWebhookSaida(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarWebhook, formulario, caso.salvarWebhook);
}
export async function definirSituacaoWebhook(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSituacaoWebhook, formulario, caso.definirSituacaoWebhook);
}
export async function trocarSegredoWebhook(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaTrocarSegredoWebhook, formulario, caso.trocarSegredoWebhook);
}

// Entregas (RF-X09, RF-X17)
export async function lerEntregasWebhook(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaLerEntregasWebhook, formulario, caso.lerEntregas);
}
export async function reenviarEntregaWebhook(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaReenviarEntrega, formulario, caso.reenviarEntrega);
}
export async function reenviarDeadLetterWebhook(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaReenviarDeadLetter, formulario, caso.reenviarDeadLetter);
}

// Registros de entrega e de chamadas (RF-X18, RF-X19)
export async function lerRegistroDeEntregas(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaLerRegistroDeEntregas, formulario, caso.lerRegistroDeEntregas);
}
export async function lerChamadasDeOrigem(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaLerChamadasDeOrigem, formulario, caso.lerChamadasDeOrigem);
}

// Spec 0017: grupos e evento de teste do webhook (RF-Z08, RF-Z10, RF-Z14)
export async function lerGruposDoWebhook(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaId, formulario, caso.lerGruposDoWebhook);
}
export async function definirGruposDoWebhook(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaDefinirGruposWebhook, formulario, caso.definirGruposDoWebhook);
}
export async function enviarEventoDeTesteDoWebhook(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaId, formulario, caso.enviarEventoDeTesteDoWebhook);
}
