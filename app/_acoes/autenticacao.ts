'use server';
/**
 * Server Actions de autenticação, sem tela (spec 0003, RF-A05 a RF-A12). As
 * telas que as chamam esperam o design (P-050); a assinatura
 * `(estadoAnterior, formulario)` serve a `useActionState` quando vierem.
 *
 * Cada ação é um adaptador fino (ADR 0025): valida com Zod (R6, CTRL-010),
 * confere a sessão quando a ação exige (lib/sessao.ts), chama o caso de uso e
 * redireciona. Nenhuma mensagem do Auth ou do banco chega ao retorno
 * (CTRL-026, CTRL-045). Um arquivo 'use server' só exporta funções
 * assíncronas: esquemas e mensagens moram em lib/dominio/autenticacao.ts.
 *
 * CSRF: Server Actions têm a conferência de Origin do Next (CTRL-023,
 * linha de base §4), mantida sem `allowedOrigins`.
 */
import { forbidden, redirect } from 'next/navigation';
import { definirSenha } from '@/lib/casos-de-uso/autenticacao/definir-senha';
import { sair as casoSair, sairDosOutrosDispositivos as casoSairDosOutros } from '@/lib/casos-de-uso/autenticacao/encerrar-sessoes';
import { entrar as casoEntrar } from '@/lib/casos-de-uso/autenticacao/entrar';
import { recuperarAcesso as casoRecuperar } from '@/lib/casos-de-uso/autenticacao/recuperar-acesso';
import { verificarSegundoFator as casoVerificar } from '@/lib/casos-de-uso/autenticacao/verificar-segundo-fator';
import {
  EsquemaCodigoTotp,
  EsquemaEntrar,
  EsquemaRecuperar,
  EsquemaSenhaNova,
  estadoDeErroDeValidacao,
  MENSAGENS,
  type EstadoDoFormulario,
} from '@/lib/dominio/autenticacao';
import { env } from '@/lib/env';
import { rota, urlAbsoluta } from '@/lib/rotas';
import { contextoDaRequisicao, contextoDaSessao, exigirSessao } from '@/lib/sessao';

/** Valor de um campo do formulário como texto; arquivo ou ausente vira undefined (o Zod recusa). */
function campo(formulario: FormData, nome: string): string | undefined {
  const valor = formulario.get(nome);
  return typeof valor === 'string' ? valor : undefined;
}

/**
 * Entrar com e-mail e senha (RF-345, RN-500). Sucesso: redireciona para o
 * feed, onde exigirSessao leva à senha pendente ou ao segundo fator.
 */
export async function entrar(_anterior: EstadoDoFormulario | null, formulario: FormData): Promise<EstadoDoFormulario> {
  const r = EsquemaEntrar.safeParse({ email: campo(formulario, 'email'), senha: campo(formulario, 'senha') });
  // Formato inválido recebe a mesma mensagem da credencial errada (CTRL-026).
  if (!r.success) return { ok: false, mensagem: MENSAGENS.credenciaisInvalidas };
  const resultado = await casoEntrar(await contextoDaRequisicao(), r.data);
  if (!resultado.ok) return resultado;
  redirect(rota('feed'));
}

/** Sair desta sessão (SD-054: Server Action, nunca GET). Sempre termina em /entrar. */
export async function sair(): Promise<void> {
  await casoSair(await contextoDaRequisicao());
  redirect(rota('entrar'));
}

/** "Sair dos outros dispositivos" (RN-510, RF-429): mantém a sessão atual. */
export async function sairDosOutrosDispositivos(): Promise<EstadoDoFormulario> {
  const sessao = await exigirSessao();
  return casoSairDosOutros(contextoDaSessao(sessao));
}

/** Pedir o link de redefinição (RN-509). Resposta neutra, sempre. */
export async function recuperarAcesso(_anterior: EstadoDoFormulario | null, formulario: FormData): Promise<EstadoDoFormulario> {
  const r = EsquemaRecuperar.safeParse({ email: campo(formulario, 'email') });
  if (!r.success) return estadoDeErroDeValidacao(r.error);
  const destino = urlAbsoluta(env.NEXT_PUBLIC_SITE_URL, rota('redefinir-senha'));
  return casoRecuperar(await contextoDaRequisicao(), r.data, destino);
}

/**
 * Redefinir a senha pela sessão do link de recuperação (RN-509). Só aceita
 * sessão com o método 'recovery' no claim `amr` validado; outra sessão
 * recebe 403 (troca comum fica em /meu-perfil/seguranca, com a senha atual).
 */
export async function redefinirSenha(_anterior: EstadoDoFormulario | null, formulario: FormData): Promise<EstadoDoFormulario> {
  const sessao = await exigirSessao({ aceitaTrocaPendente: true });
  if (!sessao.metodos.includes('recovery')) forbidden();
  const r = EsquemaSenhaNova.safeParse({ senha: campo(formulario, 'senha'), confirmacao: campo(formulario, 'confirmacao') });
  if (!r.success) return estadoDeErroDeValidacao(r.error);
  const resultado = await definirSenha(contextoDaSessao(sessao), r.data, 'recuperacao');
  if (!resultado.ok) return resultado;
  redirect(rota('feed'));
}

/**
 * Aceitar o convite: definir a primeira senha (RN-505, RN-547). Só para quem
 * tem a troca pendente; o primeiro administrador conclui o bootstrap.
 */
export async function aceitarConvite(_anterior: EstadoDoFormulario | null, formulario: FormData): Promise<EstadoDoFormulario> {
  // A senha vem antes do segundo fator (RN-508): aceita aal1 aqui.
  const sessao = await exigirSessao({ aceitaTrocaPendente: true, aceitaAal1: true });
  if (!sessao.autorizacao.trocaDeSenhaPendente) forbidden();
  const r = EsquemaSenhaNova.safeParse({ senha: campo(formulario, 'senha'), confirmacao: campo(formulario, 'confirmacao') });
  if (!r.success) return estadoDeErroDeValidacao(r.error);
  const resultado = await definirSenha(contextoDaSessao(sessao), r.data, 'convite');
  if (!resultado.ok) return resultado;
  // RN-548: o primeiro administrador segue para a administração (o checklist de go-live vem com a tela).
  redirect(rota(resultado.bootstrapConcluido ? 'administracao' : 'feed'));
}

/**
 * Troca obrigatória no primeiro acesso, sem a senha atual (RN-508, P-043).
 * Só para quem tem a troca pendente; qualquer outra sessão recebe 403.
 */
export async function trocarSenhaNoPrimeiroAcesso(_anterior: EstadoDoFormulario | null, formulario: FormData): Promise<EstadoDoFormulario> {
  const sessao = await exigirSessao({ aceitaTrocaPendente: true, aceitaAal1: true });
  if (!sessao.autorizacao.trocaDeSenhaPendente) forbidden();
  const r = EsquemaSenhaNova.safeParse({ senha: campo(formulario, 'senha'), confirmacao: campo(formulario, 'confirmacao') });
  if (!r.success) return estadoDeErroDeValidacao(r.error);
  const resultado = await definirSenha(contextoDaSessao(sessao), r.data, 'primeiro_acesso');
  if (!resultado.ok) return resultado;
  redirect(rota('feed'));
}

/** Verificar o código TOTP e chegar a aal2 (RN-504, RF-347). */
export async function verificarSegundoFator(_anterior: EstadoDoFormulario | null, formulario: FormData): Promise<EstadoDoFormulario> {
  const sessao = await exigirSessao({ aceitaAal1: true });
  const r = EsquemaCodigoTotp.safeParse({ codigo: campo(formulario, 'codigo') });
  if (!r.success) return estadoDeErroDeValidacao(r.error);
  const resultado = await casoVerificar(contextoDaSessao(sessao), r.data);
  if (!resultado.ok) return resultado;
  redirect(rota('feed'));
}
