/**
 * Modelos de mensagem e regras de notificação (spec 0014, RF-X12, RF-X14,
 * RF-X15, RF-X20). Só o administrador; o banco confere de novo papel, MFA,
 * o modelo (gatilho `trg_modelos_mensagem_conferir`) e as restrições da
 * regra. O domínio decide antes para dar a mensagem certa.
 */
import { ErroDeDominio, falha, sucesso } from '@/lib/dominio/erros';
import type { EntradaSalvarModelo, EntradaSalvarRegra } from '@/lib/dominio/notificacoes/entradas';
import { MENSAGENS_DE_NOTIFICACOES as M } from '@/lib/dominio/notificacoes/mensagens';
import { motivoDoModeloInvalido, previsualizarModelo as previa } from '@/lib/dominio/notificacoes/modelos';
import { motivoDaRegraInvalida } from '@/lib/dominio/notificacoes/regras';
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
