/**
 * Acesso a dados (ADR 0025, SD-006): a implementação concreta única de
 * lib/dados, ligada ao cliente que a porta de entrada escolheu. Cada módulo
 * entra aqui com as funções que os casos de uso usam.
 */
import 'server-only';
import { lerSaude, type ClienteComRpc } from './saude';
import * as autenticacao from './autenticacao';
import { limitador } from './limite';
import type { RegraDeLimite } from '@/lib/dominio/autenticacao';

/** O cliente do usuário visto pelas funções de dados (lib/supabase/servidor.ts satisfaz os dois). */
export type ClienteDeDados = ClienteComRpc & autenticacao.ClienteAuth;

/**
 * Liga as funções de dados a um cliente.
 *
 * @param cliente - Cliente do usuário (ou anon) de lib/supabase/servidor.ts.
 * @returns O objeto `dados` do ContextoExecucao.
 */
export function criarAcessoDados(cliente: ClienteDeDados) {
  return {
    saude: {
      ler: (sinal: AbortSignal) => lerSaude(cliente, sinal),
    },
    autenticacao: {
      lerIdentidade: () => autenticacao.lerIdentidade(cliente),
      lerAutorizacao: (usuarioId: string) => autenticacao.lerAutorizacao(cliente, usuarioId),
      temFatorVerificado: () => autenticacao.temFatorVerificado(cliente),
      entrarComSenha: (email: string, senha: string) => autenticacao.entrarComSenha(cliente, email, senha),
      encerrarSessoes: (escopo: 'local' | 'others') => autenticacao.encerrarSessoes(cliente, escopo),
      pedirLinkDeRedefinicao: (email: string, destino: string) => autenticacao.pedirLinkDeRedefinicao(cliente, email, destino),
      gravarSenha: (senha: string) => autenticacao.gravarSenha(cliente, senha),
      renovarSessao: () => autenticacao.renovarSessao(cliente),
      verificarCodigoTotp: (codigo: string) => autenticacao.verificarCodigoTotp(cliente, codigo),
      registrarEventoDeAcesso: (acao: autenticacao.AcaoDeAcesso, meta: autenticacao.MetadadosDeAuditoria) =>
        autenticacao.registrarEventoDeAcesso(cliente, acao, meta),
      concluirDefinicaoDeSenha: (motivo: autenticacao.MotivoDeSenha, meta: autenticacao.MetadadosDeAuditoria) =>
        autenticacao.concluirDefinicaoDeSenha(cliente, motivo, meta),
    },
    // Conexão própria (POSTGRES_URL), criada só na primeira tentativa contada.
    limite: {
      permitir: (regra: RegraDeLimite, valor: string) => limitador().permitir(regra, valor),
      zerar: (regra: RegraDeLimite, valor: string) => limitador().zerar(regra, valor),
    },
  };
}

export type AcessoDados = ReturnType<typeof criarAcessoDados>;
