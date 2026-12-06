/**
 * Acesso a dados (ADR 0025, SD-006): a implementação concreta única de
 * lib/dados, ligada ao cliente que a porta de entrada escolheu. Cada módulo
 * entra aqui com as funções que os casos de uso usam.
 */
import 'server-only';
import { lerSaude, type ClienteComRpc } from './saude';
import * as autenticacao from './autenticacao';
import * as registros from './registros';
import * as origens from './origens';
import { limitador } from './limite';
import type { RegraDeLimite } from '@/lib/dominio/autenticacao';
import type { TipoDeVinculo } from '@/lib/dominio/registros/tipos';

/** O cliente do usuário visto pelas funções de dados (lib/supabase/servidor.ts satisfaz os dois). */
export type ClienteDeDados = ClienteComRpc & autenticacao.ClienteAuth & registros.ClienteRegistros & origens.ClienteOrigens;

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
    // Spec 0004: só RPCs, como a pessoa da sessão (RLS e grants por coluna).
    registros: {
      lerContexto: (tarefaId: number) => registros.lerContexto(cliente, tarefaId),
      registrarIncidente: (i: registros.NovoIncidente, idCorrelacao: string) => registros.registrarIncidente(cliente, i, idCorrelacao),
      mudarEstado: (m: registros.MudancaDeEstado, idCorrelacao: string) => registros.mudarEstado(cliente, m, idCorrelacao),
      atribuir: (a: registros.Atribuicao, idCorrelacao: string) => registros.atribuir(cliente, a, idCorrelacao),
      criarTarefaFilha: (t: registros.NovaTarefaFilha, idCorrelacao: string) => registros.criarTarefaFilha(cliente, t, idCorrelacao),
      adicionarNota: (tarefaId: number, corpo: string, privada: boolean, idCorrelacao: string) =>
        registros.adicionarNota(cliente, tarefaId, corpo, privada, idCorrelacao),
      vincular: (origemId: number, destinoId: number, tipo: TipoDeVinculo, idCorrelacao: string, repetido: string) =>
        registros.vincular(cliente, origemId, destinoId, tipo, idCorrelacao, repetido),
      resolverIncidente: (tarefaId: number, versao: number, codigo: string, solucao: string, idCorrelacao: string) =>
        registros.resolverIncidente(cliente, tarefaId, versao, codigo, solucao, idCorrelacao),
      cancelar: (c: registros.Cancelamento, idCorrelacao: string, motivoInvalido: string) =>
        registros.cancelar(cliente, c, idCorrelacao, motivoInvalido),
      cancelarMeuIncidente: (c: registros.Cancelamento, idCorrelacao: string, motivoInvalido: string) =>
        registros.cancelarMeuIncidente(cliente, c, idCorrelacao, motivoInvalido),
      responderSolucao: (tarefaId: number, versao: number, resolvido: boolean, motivo: string | null, idCorrelacao: string) =>
        registros.responderSolucao(cliente, tarefaId, versao, resolvido, motivo, idCorrelacao),
    },
    // Spec 0006 RF-I21: criação de origem pelo administrador com MFA (RPC definer).
    integracoes: {
      criarOrigem: (o: origens.NovaOrigem) => origens.criarOrigem(cliente, o),
    },
    // Conexão própria (POSTGRES_URL), criada só na primeira tentativa contada.
    limite: {
      permitir: (regra: RegraDeLimite, valor: string) => limitador().permitir(regra, valor),
      zerar: (regra: RegraDeLimite, valor: string) => limitador().zerar(regra, valor),
    },
  };
}

export type AcessoDados = ReturnType<typeof criarAcessoDados>;
