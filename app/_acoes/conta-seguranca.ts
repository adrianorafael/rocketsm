'use server';
/**
 * Ações da tela "Segurança da conta" (TELA-026; spec 0030, fase B). Adaptador
 * fino: `exigirSessao` (a troca obrigatória pendente vai à tela dela), Zod e o
 * caso de uso. Nenhum id de fator vem do formulário.
 */
import { z } from 'zod';
import {
  concluirTrocaDeAplicativo as casoConcluir, descartarCadastroIncompleto, iniciarTrocaDeAplicativo as casoIniciar,
  removerAplicativo as casoRemoverAplicativo, removerVerificacao as casoRemoverVerificacao, trocarSenha as casoTrocarSenha,
  type ContextoDaConta,
} from '@/lib/casos-de-uso/conta/seguranca';
import { EsquemaCodigoTotp, EsquemaTrocarSenhaDaConta } from '@/lib/dominio/autenticacao';
import { ESTADO_DE_FALHA, estadoDaValidacao, type EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { contextoDaSessao, exigirSessao, type Sessao } from '@/lib/sessao';

const campo = (f: FormData, nome: string) => {
  const v = f.get(nome);
  return typeof v === 'string' ? v : undefined;
};

async function comContexto<T>(evento: string, caso: (contexto: ContextoDaConta, sessao: Sessao) => Promise<EstadoDaAcaoDeRegistro<T>>): Promise<EstadoDaAcaoDeRegistro<T>> {
  const sessao = await exigirSessao();
  const contexto: ContextoDaConta = { ...contextoDaSessao(sessao), usuarioId: sessao.usuarioId, agora: () => new Date() };
  try {
    return await caso(contexto, sessao);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro(evento, { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
}

export async function trocarSenhaDaConta(_anterior: unknown, formulario: FormData) {
  return comContexto('conta.troca_de_senha_falhou', async (contexto) => {
    const r = EsquemaTrocarSenhaDaConta.safeParse({
      senhaAtual: campo(formulario, 'senhaAtual'), senha: campo(formulario, 'senha'), confirmacao: campo(formulario, 'confirmacao'),
    });
    return r.success ? casoTrocarSenha(contexto, r.data) : estadoDaValidacao(r.error);
  });
}

export async function iniciarTrocaDeAplicativo() {
  return comContexto('conta.troca_de_aplicativo_falhou', (contexto) => casoIniciar(contexto));
}

export async function concluirTrocaDeAplicativo(_anterior: unknown, formulario: FormData) {
  return comContexto('conta.troca_de_aplicativo_falhou', async (contexto) => {
    const r = EsquemaCodigoTotp.safeParse({ codigo: campo(formulario, 'codigo') });
    return r.success ? casoConcluir(contexto, r.data) : estadoDaValidacao(r.error);
  });
}

export async function descartarCadastro() {
  return comContexto('conta.descarte_falhou', (contexto) => descartarCadastroIncompleto(contexto));
}

export async function removerVerificacaoEmDuasEtapas() {
  return comContexto('conta.remocao_falhou', (contexto, sessao) => casoRemoverVerificacao(contexto, sessao.autorizacao.mfaExigido));
}

const EsquemaPosicao = z.coerce.number().int().min(0).max(9);

export async function removerAplicativo(_anterior: unknown, formulario: FormData) {
  return comContexto('conta.remocao_falhou', async (contexto) => {
    const codigo = EsquemaCodigoTotp.safeParse({ codigo: campo(formulario, 'codigo') });
    if (!codigo.success) return estadoDaValidacao(codigo.error);
    const posicao = EsquemaPosicao.safeParse(campo(formulario, 'posicao'));
    if (!posicao.success) return estadoDaValidacao(posicao.error);
    return casoRemoverAplicativo(contexto, { posicao: posicao.data, codigo: codigo.data.codigo });
  });
}
