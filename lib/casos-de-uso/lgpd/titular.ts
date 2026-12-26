/**
 * Direitos do titular pela própria pessoa (spec 0008, RF-L12 a RF-L14), para
 * `/meu-perfil/meus-dados`. O caso de uso valida no domínio e grava pela RPC;
 * titular, prazo e limite vêm do banco, nunca da entrada.
 */
import type { ContextoExecucao } from '@/lib/casos-de-uso/contexto';
import type { Resultado } from '@/lib/dominio/erros';
import {
  type CampoCorrigivel, type Exportacao, nomeDoArquivo, validarCorrecao, validarEliminacao,
} from '@/lib/dominio/lgpd/titular';
import type { PedidoGravado } from '@/lib/dados/lgpd';

export type ContextoLgpd = Pick<ContextoExecucao, 'dados' | 'idCorrelacao' | 'agora'> & {
  /** A pessoa da sessão (`exigirSessao` ou `exigirAdministracao`). */
  usuarioId: string;
};

export type ArquivoDeExportacao = { nome: string; conteudo: string; exportacao: Exportacao };

/**
 * Exporta os próprios dados (RF-L12, RF-L13).
 *
 * @returns O arquivo `meus-dados-AAAA-MM-DD.json` (dia no fuso da pessoa), ou `limite_de_taxa`.
 */
export async function exportarMeusDados(contexto: ContextoLgpd): Promise<Resultado<ArquivoDeExportacao>> {
  // Lidas antes: a exportação conta no limite de 3 em 24 horas, e uma falha
  // depois dela gastaria a tentativa sem arquivo (spec 0030, RF-CP18 e E7).
  const acessos = await contexto.dados.contaSeguranca.exportarMeusAcessos();
  const preferencias_de_notificacao = { email_desligado: await contexto.dados.conta.emailDesligado() };
  const r = await contexto.dados.lgpd.exportarMeusDados(contexto.idCorrelacao);
  if (!r.ok) return r;
  return {
    ok: true,
    valor: {
      nome: nomeDoArquivo(contexto.agora(), r.valor.preferencias.fuso),
      conteudo: JSON.stringify({ ...r.valor, preferencias_de_notificacao, acessos }, null, 2),
      exportacao: r.valor,
    },
  };
}

/** Pede a correção de dados do perfil (RF-L14). */
export async function pedirCorrecao(
  contexto: ContextoLgpd, entrada: Partial<Record<CampoCorrigivel, string>> & { justificativa?: string },
): Promise<Resultado<PedidoGravado>> {
  const { justificativa, ...campos } = entrada;
  const v = validarCorrecao(campos, justificativa);
  return v.ok ? contexto.dados.lgpd.pedirDireito(v.valor, contexto.idCorrelacao) : v;
}

/** Pede a eliminação (RF-L14); atendida pelo administrador com a anonimização. */
export async function pedirEliminacao(contexto: ContextoLgpd, entrada: { justificativa?: string }): Promise<Resultado<PedidoGravado>> {
  const v = validarEliminacao(entrada.justificativa);
  return v.ok ? contexto.dados.lgpd.pedirDireito(v.valor, contexto.idCorrelacao) : v;
}
