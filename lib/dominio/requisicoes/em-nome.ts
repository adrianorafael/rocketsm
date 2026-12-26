/**
 * Pedido em nome de outra pessoa (TELA-118, spec 0028, entrega C): papéis,
 * textos e tipos. Sem Zod, para o componente do cliente importar.
 */
import type { Definicao } from '@/lib/dominio/catalogo/formulario';
import type { Papel } from '@/lib/dominio/autenticacao';

/** RF-RA27: só agente e coordenador; o gestor de mudanças não. */
export const PAPEIS_DO_PEDIDO_EM_NOME: readonly Papel[] = ['agente', 'coordenador'];

/** Menor termo da busca de pessoas, o mesmo do banco. */
export const MINIMO_DO_TERMO_DE_PESSOA = 3;

export const MOTIVOS_EM_NOME = {
  inexistente: 'O item não existe mais.',
  despublicado: 'O item não está publicado.',
  fora_do_portal: 'O item não está neste portal.',
  sem_acesso: 'A pessoa não vê este item.',
  sem_permissao: 'A pessoa não pode solicitar este item.',
  aprovacao_por_maioria: 'O item usa aprovação por maioria, que ainda não funciona.',
  sem_formulario: 'O item está sem formulário.',
  outra_pessoa: 'O item não aceita pedido para outra pessoa.',
  beneficiario_inativo: 'A pessoa beneficiária não está ativa.',
  beneficiario_sem_acesso: 'A pessoa beneficiária não vê este item.',
} as const;

/** O texto do motivo que o banco devolve; desconhecido tem texto genérico. */
export function textoDoMotivo(motivo: string): string {
  return Object.hasOwn(MOTIVOS_EM_NOME, motivo) ? MOTIVOS_EM_NOME[motivo as keyof typeof MOTIVOS_EM_NOME] : 'O item não está disponível.';
}

export const MENSAGENS_DO_PEDIDO_EM_NOME = {
  entradaInvalida: 'Confira os dados do pedido.',
  naoEncontrado: 'Não encontramos a pessoa, o portal ou o item.',
  semPermissao: 'Você não pode abrir pedido em nome de outra pessoa.',
  paraSi: 'Para pedir para você, use o portal.',
  muitos: 'Muitos envios seguidos. Espere um minuto e tente de novo.',
  muitasBuscas: 'Muitas buscas seguidas. Espere um minuto e tente de novo.',
  formularioMudou: 'O formulário mudou. Atualize a página e preencha de novo.',
  falhaDoBanco: 'Não foi possível concluir agora. Tente de novo em instantes.',
} as const;

export type PessoaDoPedido = { id: string; nome: string; departamento: string | null };
export type PortaisDoSolicitante = { solicitante: string; portais: { id: number; nome: string }[] };
export type ItemParaSolicitante = { id: number; nome: string; descricaoCurta: string | null; motivo: string | null };
export type FormularioEmNome = { id: number; nome: string; aceitaOutraPessoa: boolean; definicao: Definicao; hoje: string };
export type PedidoAberto = { requisicao: string; itens: string[]; repetido: boolean };

export type EstadoDoPedidoEmNome =
  | { ok: true; pedido: PedidoAberto }
  | { ok: false; mensagem: string; campos?: Partial<Record<string, string>> }
  | null;
