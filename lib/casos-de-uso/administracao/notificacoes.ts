/**
 * Modelos de mensagem e regras de notificação (spec 0014, RF-X12, RF-X14,
 * RF-X15, RF-X20). Só o administrador; o banco confere de novo papel, MFA,
 * o modelo (gatilho `trg_modelos_mensagem_conferir`) e as restrições da
 * regra. O domínio decide antes para dar a mensagem certa.
 * Spec 0017: alcance da regra, teste do modelo, reenvio e canal com problema.
 */
import { ErroDeDominio, falha, sucesso } from '@/lib/dominio/erros';
import type { EntradaSalvarModelo, EntradaSalvarRegra } from '@/lib/dominio/notificacoes/entradas';
import { MENSAGENS_DE_NOTIFICACOES as M } from '@/lib/dominio/notificacoes/mensagens';
import { motivoDoModeloInvalido, previsualizarModelo as previa } from '@/lib/dominio/notificacoes/modelos';
import { motivoDaRegraInvalida } from '@/lib/dominio/notificacoes/regras';
import { LINHAS_DAS_ENTREGAS } from '@/lib/dominio/notificacoes/telas';
import { montarCondicoes, motivoDasCondicoes } from '@/lib/dominio/notificacoes/alcance';
import { type EntradaDefinirAlcance, LIMITE_DE_TESTE } from '@/lib/dominio/notificacoes/entradas-de-alcance';
import type { ContextoAdministracao } from './pessoas';

const recusa = (mensagem: string) => falha(new ErroDeDominio('entrada_invalida', mensagem));

/** Os modelos e a lista de variáveis (RF-X20). */
export async function lerModelos(contexto: ContextoAdministracao) {
  return contexto.dados.notificacoes.lerModelos();
}

/** Grava assunto, corpo e ativação (RF-X12); código e canal vêm do banco, nunca de quem chama. */
export async function salvarModelo(contexto: ContextoAdministracao, e: EntradaSalvarModelo) {
  const lidos = await contexto.dados.notificacoes.lerModelos();
  if (!lidos.ok) return lidos;
  const atual = lidos.valor.modelos.find((m) => m.id === e.id);
  if (!atual) return falha(new ErroDeDominio('nao_encontrado', M.modeloNaoEncontrado));
  const motivo = motivoDoModeloInvalido({ codigo: atual.codigo, canal: atual.canal, assunto: e.assunto, corpo: e.corpo });
  if (motivo !== null) return recusa(M.modelo[motivo]);
  return contexto.dados.notificacoes.salvarModelo(e.id, e.atualizadoEm, { assunto: e.assunto, corpo: e.corpo, ativo: e.ativo },
    contexto.idCorrelacao);
}

/** Volta o modelo ao texto de fábrica (RF-X12). */
export async function restaurarModelo(contexto: ContextoAdministracao, e: { id: number; atualizadoEm: string }) {
  return contexto.dados.notificacoes.restaurarModelo(e.id, e.atualizadoEm, contexto.idCorrelacao);
}

/** Prévia com o registro de exemplo, sem gravar nem enviar (RF-X15). */
export async function previsualizarModelo(
  _contexto: ContextoAdministracao, e: { codigo?: string | null; assunto: string | null; corpo: string },
) {
  return sucesso(previa({ codigo: e.codigo ?? undefined, assunto: e.assunto, corpo: e.corpo }));
}

/** As regras com quem desativou (RF-X20). */
export async function lerRegras(contexto: ContextoAdministracao) {
  return contexto.dados.notificacoes.lerRegras();
}

/** Cria ou edita uma regra (RF-X14); nada é apagado. */
export async function salvarRegra(contexto: ContextoAdministracao, e: EntradaSalvarRegra) {
  const motivo = motivoDaRegraInvalida(e);
  if (motivo !== null) return recusa(M.regra[motivo]);
  return contexto.dados.notificacoes.salvarRegra(e, contexto.idCorrelacao);
}

// ---------------------------------------------------------------------
// Spec 0017 (RF-Z07, RF-Z09, RF-Z11, RF-Z13)
// ---------------------------------------------------------------------

/** Condições e destinatários extras da regra (RF-Z07). */
export async function lerAlcance(contexto: ContextoAdministracao, e: { id: number }) {
  return contexto.dados.notificacoes.lerAlcance(e.id);
}

/**
 * Grava o alcance (RF-Z07). As condições saem da tela já sem listas vazias
 * e passam pela porta TypeScript (`motivoDasCondicoes`) antes do banco, que
 * confere de novo pelo gatilho (Prova 20) e confere que pessoas e grupos existem.
 */
export async function definirAlcance(contexto: ContextoAdministracao, e: EntradaDefinirAlcance) {
  const condicoes = montarCondicoes({ prioridades: e.prioridades, grupos: e.grupos, servicos: e.servicos, itensCatalogo: e.itensCatalogo });
  const motivo = motivoDasCondicoes(condicoes);
  if (motivo !== null) return recusa(M.condicoes[motivo]);
  return contexto.dados.notificacoes.definirAlcance(e.id, e.atualizadoEm,
    { condicoes, pessoas: e.pessoas, grupos: e.gruposDestino, donoServico: e.donoServico }, contexto.idCorrelacao);
}

/** Teste do modelo para o próprio e-mail (RF-Z09), 5 por hora por pessoa; o banco confere de novo (R0017-01). */
export async function enviarTesteDoModelo(contexto: ContextoAdministracao, e: { id: number }) {
  if (!(await contexto.dados.limite.permitir(LIMITE_DE_TESTE, contexto.usuarioId))) {
    return falha(new ErroDeDominio('limite_de_taxa', M.limiteDeTeste));
  }
  return contexto.dados.notificacoes.enviarTeste(e.id, contexto.idCorrelacao);
}

/**
 * Tentar agora um envio em `falhou` ou `dead_letter` (RF-Z11). O banco
 * confere o destinatário de novo e suprime a linha de quem não pode mais
 * receber (`{ reenviado: false }`), e o e-mail passa pelo limite por hora
 * como um envio novo (R0017-02).
 */
export async function reenviarEnvio(contexto: ContextoAdministracao, e: { id: number }) {
  return contexto.dados.notificacoes.reenviarEnvio(e.id, contexto.idCorrelacao);
}

/** TELA-244 (spec 0034, RF-AD13): as 200 entregas mais recentes, sem assunto, corpo nem endereço. */
export async function lerEntregas(contexto: Pick<ContextoAdministracao, 'dados'>, e: { canal: string | null; estado: string | null }) {
  return contexto.dados.saida.lerRegistroDeEntregas(e.canal, e.estado, LINHAS_DAS_ENTREGAS);
}

/** Pessoas com canal "com problema" (RF-Z13), sem endereço. */
export async function lerCanaisComProblema(contexto: ContextoAdministracao) {
  return contexto.dados.notificacoes.lerCanaisComProblema();
}
