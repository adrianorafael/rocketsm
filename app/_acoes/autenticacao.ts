'use server';
/**
 * Server Actions de autenticação (spec 0003, RF-A05 a RF-A12), chamadas pelas
 * telas de entrada da spec 0018 com `useActionState`.
 *
 * Destino depois do sucesso (spec 0018, RF-E06 e RF-E07): o endereço de
 * volta do campo `voltar`, conferido por `destinoDeVolta` (só caminho
 * interno), ou `/`, que leva ao portal. O feed ainda não tem tela.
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
import { sincronizarAparencia } from '@/app/_aparencia';
import { confirmarAcesso as casoConfirmar } from '@/lib/casos-de-uso/autenticacao/confirmar-acesso';
import { definirSenha } from '@/lib/casos-de-uso/autenticacao/definir-senha';
import { sair as casoSair, sairDosOutrosDispositivos as casoSairDosOutros } from '@/lib/casos-de-uso/autenticacao/encerrar-sessoes';
import { entrar as casoEntrar } from '@/lib/casos-de-uso/autenticacao/entrar';
import { recuperarAcesso as casoRecuperar } from '@/lib/casos-de-uso/autenticacao/recuperar-acesso';
import { registrarAceiteDaPolitica } from '@/lib/casos-de-uso/autenticacao/registrar-aceite';
import { concluirCadastro, iniciarCadastro } from '@/lib/casos-de-uso/autenticacao/cadastrar-segundo-fator';
import { verificarSegundoFator as casoVerificar } from '@/lib/casos-de-uso/autenticacao/verificar-segundo-fator';
import {
  contaDeConvite,
  EsquemaAceiteDoConvite,
  EsquemaCodigoTotp,
  EsquemaEntrar,
  EsquemaRecuperar,
  EsquemaSenhaNova,
  estadoDeErroDeValidacao,
  MENSAGENS,
  senhaSoPeloConvite,
  type EstadoDoFormulario,
  type EstadoDoInicioDoCadastro,
} from '@/lib/dominio/autenticacao';
import { env } from '@/lib/env';
import { comParametro, comVoltar, destinoDeVolta, destinoOuInicio, rota, urlAbsoluta } from '@/lib/rotas';
import { contextoDaRequisicao, contextoDaSessao, exigirSessao, sessaoDeLinkRecente, sessaoDeRecuperacaoRecente } from '@/lib/sessao';

/** Valor de um campo do formulário como texto; arquivo ou ausente vira undefined (o Zod recusa). */
function campo(formulario: FormData, nome: string): string | undefined {
  const valor = formulario.get(nome);
  return typeof valor === 'string' ? valor : undefined;
}

/** Destino depois do sucesso: a volta conferida, ou o início (RF-004). */
function destino(formulario: FormData): string {
  return destinoOuInicio(campo(formulario, 'voltar'));
}

/**
 * Entrar com e-mail e senha (RF-345, RN-500). Sucesso: redireciona para a
 * volta ou para o início, onde exigirSessao leva à senha pendente ou ao
 * segundo fator, ainda com a volta.
 */
export async function entrar(_anterior: EstadoDoFormulario | null, formulario: FormData): Promise<EstadoDoFormulario> {
  const r = EsquemaEntrar.safeParse({ email: campo(formulario, 'email'), senha: campo(formulario, 'senha') });
  // Formato inválido recebe a mesma mensagem da credencial errada (CTRL-026).
  if (!r.success) return { ok: false, mensagem: MENSAGENS.credenciaisInvalidas };
  const contexto = await contextoDaRequisicao();
  const resultado = await casoEntrar(contexto, r.data);
  if (!resultado.ok) return resultado;
  await sincronizarAparencia(contexto.dados);
  // Plano B da reconfirmação (spec 0021, RF-D24): a sessão nova vai direto à
  // TELA-002 em modo reconfirmar, com a volta conferida.
  if (campo(formulario, 'reconfirmar') === '1') redirect(paraReconfirmar(destinoDeVolta(campo(formulario, 'voltar'))));
  redirect(destino(formulario));
}

/** A TELA-002 em modo reconfirmar com a volta (spec 0021, RF-D21). */
function paraReconfirmar(voltar: string | null): string {
  return comParametro(comVoltar(rota('confirmar-segundo-fator'), voltar), 'reconfirmar', '1');
}

/**
 * Plano B da reconfirmação (spec 0021, RF-D24): encerra a sessão local (o
 * mesmo caso de uso de `sair`) e leva ao login com `reconfirmar=1` e a volta
 * da tela. A ação `sair` continua terminando em `/entrar` sem a volta.
 */
export async function entrarDeNovoParaConfirmar(formulario: FormData): Promise<void> {
  const voltar = destinoDeVolta(campo(formulario, 'voltar'));
  await casoSair(await contextoDaRequisicao());
  redirect(comParametro(comVoltar(rota('entrar'), voltar), 'reconfirmar', '1'));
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
  // O link volta por /confirmar-acesso, que troca o código por sessão no servidor (spec 0018, RF-E08).
  return casoRecuperar(await contextoDaRequisicao(), r.data, urlAbsoluta(env.NEXT_PUBLIC_SITE_URL, rota('confirmar-acesso')));
}

/**
 * Trocar o link do e-mail por sessão (spec 0018, RF-E08; spec 0019, RF-G01 a
 * RF-G03), no POST do botão "Continuar" de `/confirmar-acesso`: o GET do link
 * não gasta nada (revisão da spec 0018, achado 4), e a Server Action tem a
 * conferência de Origin do Next. O destino sai do estado da conta, nunca do
 * `type` do link: convite pendente vai ao aceite, o resto à redefinição.
 * Link recusado volta à tela do seu tipo (o convite inválido tem tela própria).
 */
export async function confirmarAcesso(formulario: FormData): Promise<void> {
  const link = { codigo: campo(formulario, 'code') ?? null, tokenHash: campo(formulario, 'token_hash') ?? null, tipo: campo(formulario, 'type') ?? null };
  const contexto = await contextoDaRequisicao();
  const confirmado = await casoConfirmar(contexto, link, Math.floor(Date.now() / 1000));
  if (confirmado.ok) await sincronizarAparencia(contexto.dados);
  if (confirmado.ok) redirect(rota(confirmado.destino));
  redirect(confirmado.tipo === 'invite' ? `${rota('aceitar-convite')}?convite=invalido` : `${rota('recuperar-acesso')}?link=invalido`);
}

/**
 * Redefinir a senha pela sessão do link de recuperação (RN-509). Só aceita
 * sessão com o método 'recovery' no claim `amr` validado e usado há menos
 * de 15 minutos (revisão da spec 0018, achado 5; P-247); outra sessão
 * recebe 403 (troca comum fica em /meu-perfil/seguranca, com a senha atual).
 */
export async function redefinirSenha(_anterior: EstadoDoFormulario | null, formulario: FormData): Promise<EstadoDoFormulario> {
  const sessao = await exigirSessao({ aceitaTrocaPendente: true });
  // Revisão da spec 0019, achado 1: a conta de convite pendente só define a senha pelo aceite.
  if (senhaSoPeloConvite(sessao.autorizacao)) redirect(rota('aceitar-convite'));
  if (!sessaoDeRecuperacaoRecente(sessao)) forbidden();
  const r = EsquemaSenhaNova.safeParse({ senha: campo(formulario, 'senha'), confirmacao: campo(formulario, 'confirmacao') });
  if (!r.success) return estadoDeErroDeValidacao(r.error);
  const resultado = await definirSenha(contextoDaSessao(sessao), r.data, 'recuperacao');
  if (!resultado.ok) return resultado;
  redirect(rota('inicio'));
}

/**
 * Aceitar o convite: aceitar a política e definir a primeira senha (RN-505,
 * RN-547; spec 0019, RF-G05 a RF-G07). Só para a conta de convite (ou do
 * provisionamento) com a troca pendente e que chegou por um link aberto há
 * pouco (convite ou senha, P-247); qualquer outra sessão recebe 403.
 *
 * O aceite é gravado ANTES da senha (P-262 proposta): a RPC exige a troca
 * pendente, e sem o registro a conta não nasce (a caixa só vale gravada).
 * Depois: o cadastro do segundo fator, se a caixa da TELA-006 foi marcada;
 * senão a volta conferida ou o início (P-263 proposta: `/administracao`
 * ainda não tem tela).
 */
export async function aceitarConvite(_anterior: EstadoDoFormulario | null, formulario: FormData): Promise<EstadoDoFormulario> {
  // A senha vem antes do segundo fator (RN-508): aceita aal1 aqui.
  const sessao = await exigirSessao({ aceitaTrocaPendente: true, aceitaAal1: true });
  if (!sessao.autorizacao.trocaDeSenhaPendente || !contaDeConvite(sessao.autorizacao) || !sessaoDeLinkRecente(sessao)) forbidden();
  const r = EsquemaAceiteDoConvite.safeParse({
    senha: campo(formulario, 'senha'),
    confirmacao: campo(formulario, 'confirmacao'),
    politica: campo(formulario, 'politica'),
    segundoFator: campo(formulario, 'segundoFator'),
  });
  if (!r.success) return estadoDeErroDeValidacao(r.error);
  const contexto = contextoDaSessao(sessao);
  if (!(await registrarAceiteDaPolitica(contexto))) return { ok: false, mensagem: MENSAGENS.aceiteNaoRegistrado, campos: { politica: MENSAGENS.aceiteNaoRegistrado } };
  const resultado = await definirSenha(contexto, { senha: r.data.senha }, 'convite');
  if (!resultado.ok) return resultado;
  if (r.data.segundoFator === 'sim') redirect(comVoltar(rota('configurar-segundo-fator'), destinoDeVolta(campo(formulario, 'voltar'))));
  redirect(destino(formulario));
}

/**
 * Troca obrigatória no primeiro acesso, sem a senha atual (RN-508, P-043).
 * Só para quem tem a troca pendente; qualquer outra sessão recebe 403. A
 * conta de convite ou do provisionamento vai ao aceite (revisão da spec 0019,
 * achado 1): lá a senha exige o link recente e a política, e o banco recusa
 * a conclusão sem os dois.
 */
export async function trocarSenhaNoPrimeiroAcesso(_anterior: EstadoDoFormulario | null, formulario: FormData): Promise<EstadoDoFormulario> {
  const sessao = await exigirSessao({ aceitaTrocaPendente: true, aceitaAal1: true });
  if (senhaSoPeloConvite(sessao.autorizacao)) redirect(rota('aceitar-convite'));
  if (!sessao.autorizacao.trocaDeSenhaPendente) forbidden();
  const r = EsquemaSenhaNova.safeParse({ senha: campo(formulario, 'senha'), confirmacao: campo(formulario, 'confirmacao') });
  if (!r.success) return estadoDeErroDeValidacao(r.error);
  const resultado = await definirSenha(contextoDaSessao(sessao), r.data, 'primeiro_acesso');
  if (!resultado.ok) return resultado;
  redirect(destino(formulario));
}

/** Verificar o código TOTP e chegar a aal2 (RN-504, RF-347). */
export async function verificarSegundoFator(_anterior: EstadoDoFormulario | null, formulario: FormData): Promise<EstadoDoFormulario> {
  const sessao = await exigirSessao({ aceitaAal1: true });
  const r = EsquemaCodigoTotp.safeParse({ codigo: campo(formulario, 'codigo') });
  if (!r.success) return estadoDeErroDeValidacao(r.error);
  const resultado = await casoVerificar(contextoDaSessao(sessao), sessao.usuarioId, r.data);
  if (!resultado.ok) return resultado;
  // Modo reconfirmar (spec 0021, RF-D21): aceita a sessão em aal2 e volta com `reconfirmado=1`.
  if (campo(formulario, 'reconfirmar') === '1') redirect(comParametro(destino(formulario), 'reconfirmado', '1'));
  redirect(destino(formulario));
}

/**
 * Reconfirmar o código no diálogo das telas da administração (spec 0021,
 * RF-D22): o mesmo caso de uso de `verificarSegundoFator` (o fator escolhido
 * no servidor, os limites `segundo_fator` e `segundo_fator_dia` e o registro
 * do teto), em aal1 ou aal2, sem redirecionar: devolve o estado, e a sessão
 * nova volta pelos cookies da resposta.
 */
export async function reconfirmarSegundoFator(_anterior: EstadoDoFormulario | null, formulario: FormData): Promise<EstadoDoFormulario> {
  const sessao = await exigirSessao({ aceitaAal1: true });
  const r = EsquemaCodigoTotp.safeParse({ codigo: campo(formulario, 'codigo') });
  if (!r.success) return estadoDeErroDeValidacao(r.error);
  return casoVerificar(contextoDaSessao(sessao), sessao.usuarioId, r.data);
}

/**
 * Começar o cadastro do aplicativo autenticador (TELA-007; revisão da spec
 * 0019, achado 4): só por POST, com a conferência de Origin da Server
 * Action. Remove os fatores não verificados e cadastra um novo; o QR e a
 * chave voltam no estado, para a tela desenhar. Com fator verificado, sai
 * como a página: à TELA-002 em aal1 com MFA exigido, senão à volta.
 */
export async function comecarCadastroDoSegundoFator(_anterior: EstadoDoInicioDoCadastro | null, formulario: FormData): Promise<EstadoDoInicioDoCadastro> {
  const sessao = await exigirSessao({ aceitaAal1: true });
  const inicio = await iniciarCadastro(contextoDaSessao(sessao), new Date());
  if (inicio.tipo === 'ja_tem_fator') {
    const voltar = destinoDeVolta(campo(formulario, 'voltar'));
    redirect(sessao.autorizacao.mfaExigido && sessao.aal !== 'aal2' ? comVoltar(rota('confirmar-segundo-fator'), voltar) : destinoOuInicio(voltar));
  }
  if (inicio.tipo === 'indisponivel') return { tipo: 'erro', mensagem: MENSAGENS.cadastroIndisponivel };
  return inicio;
}

/**
 * Concluir o cadastro do aplicativo autenticador (TELA-007; spec 0019,
 * RF-G08 a RF-G10). O fator vem da conta, escolhido no servidor; nenhum id
 * chega pelo formulário. Sucesso: a sessão já está em aal2.
 */
export async function cadastrarSegundoFator(_anterior: EstadoDoFormulario | null, formulario: FormData): Promise<EstadoDoFormulario> {
  const sessao = await exigirSessao({ aceitaAal1: true });
  const r = EsquemaCodigoTotp.safeParse({ codigo: campo(formulario, 'codigo') });
  if (!r.success) return estadoDeErroDeValidacao(r.error);
  const resultado = await concluirCadastro(contextoDaSessao(sessao), sessao.usuarioId, r.data);
  if (!resultado.ok) return resultado;
  redirect(destino(formulario));
}
