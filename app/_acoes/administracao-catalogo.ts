'use server';
/**
 * Server Actions da administração do catálogo, dos modelos de tarefas e dos
 * portais (spec 0032, entrega A). Adaptador fino (ADR 0025): sessão, Zod
 * (R6, CTRL-010), caso de uso e as mensagens do domínio; nenhuma mensagem
 * do banco chega ao retorno (CTRL-045). `exigirAdministracao` responde 404
 * a quem não é administrador (P-051); o banco exige de novo o papel com MFA
 * satisfeito em cada RPC. A assinatura `(estadoAnterior, formulario)` serve
 * a `useActionState`. CSRF: conferência de Origin do Next (CTRL-023).
 */
import type { z } from 'zod';
import * as caso from '@/lib/casos-de-uso/administracao/catalogo';
import type { ContextoAdministracao } from '@/lib/casos-de-uso/administracao/pessoas';
import {
  EsquemaMoverCategoria, EsquemaPublicarFormulario, EsquemaPublicarItem, EsquemaSalvarAprovacoes, EsquemaSalvarCategoria,
  EsquemaSalvarIdentidade, EsquemaSalvarItem, EsquemaSalvarMarca, EsquemaSalvarModelo, EsquemaSalvarPortal, EsquemaSalvarRascunho,
} from '@/lib/dominio/catalogo/entradas-da-administracao';
import type { Papel } from '@/lib/dominio/autenticacao';
import { FalhaDeDependencia, type Resultado } from '@/lib/dominio/erros';
import { ESTADO_DE_FALHA, estadoDaValidacao, estadoDoResultado, type EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { exigirAdministracao } from '@/lib/sessao';

const ADMINISTRADOR: readonly Papel[] = ['administrador'];

async function executar<S extends z.ZodType, T>(
  esquema: S, formulario: FormData, executarCaso: (contexto: ContextoAdministracao, entrada: z.infer<S>) => Promise<Resultado<T>>,
): Promise<EstadoDaAcaoDeRegistro<T>> {
  const sessao = await exigirAdministracao(ADMINISTRADOR);
  const campos: Record<string, string | undefined> = {};
  for (const [nome, valor] of formulario.entries()) campos[nome] = typeof valor === 'string' ? valor : undefined;
  const r = esquema.safeParse(campos);
  if (!r.success) return estadoDaValidacao(r.error);
  const contexto: ContextoAdministracao = {
    dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId,
    papeis: sessao.autorizacao.papeis, segundoFatorEm: sessao.segundoFatorEm,
  };
  try {
    return estadoDoResultado(await executarCaso(contexto, r.data));
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('catalogo_administracao.acao_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
}

export async function salvarCategoriaDoCatalogo(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarCategoria, formulario, caso.salvarCategoria);
}
export async function moverCategoriaDoCatalogo(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaMoverCategoria, formulario, caso.moverCategoria);
}
export async function salvarItemDoCatalogo(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarItem, formulario, caso.salvarItem);
}
export async function publicarItemDoCatalogo(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaPublicarItem, formulario, caso.publicarItem);
}
export async function salvarRascunhoDoFormulario(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarRascunho, formulario, caso.salvarRascunho);
}
export async function publicarFormularioDoItem(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaPublicarFormulario, formulario, caso.publicarFormulario);
}
export async function salvarAprovacoesDoItem(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarAprovacoes, formulario, caso.salvarAprovacoes);
}
export async function salvarModeloDeTarefas(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarModelo, formulario, caso.salvarModelo);
}
export async function salvarPortalDaAdministracao(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarPortal, formulario, caso.salvarPortal);
}

/** Spec 0032, seção 17 (TELA-216): a cor e o texto de boas-vindas do portal. */
export async function salvarIdentidadeDoPortal(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarIdentidade, formulario, caso.salvarIdentidadeDoPortal);
}

/** Spec 0032, seção 17 (TELA-217): a cor primária da instalação. */
export async function salvarMarcaDaInstalacao(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarMarca, formulario, caso.salvarMarcaDaInstalacao);
}

