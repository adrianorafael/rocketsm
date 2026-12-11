/**
 * Etapa `contas` do tique (spec 0011, RF-U12; spec 0012, RF-V04; ADR 0025,
 * item 3): entrega ao Auth os pedidos de conta e os pedidos `banir`,
 * `desbanir`, `trocar_email` e `remover_fatores` que as RPCs da
 * administração gravaram. Nenhuma Server Action fala com o Auth Admin; só
 * esta etapa, pela porta.
 *
 * Sem a porta, nada é reservado e os pedidos esperam na fila, como as
 * pendências da LGPD (spec 0008). A falha numa linha conta tentativa e não
 * impede as outras.
 */
import type { ConviteReservado, PedidoDeConta, RepositorioContas } from '@/lib/dados/contas';

/**
 * Porta para o Auth. A implementação real é `criarPortaContas` em
 * `lib/supabase/admin.ts` (spec 0012), montada em `dependencias.ts`; o
 * comportamento num projeto fica a verificar (PEND-060).
 */
export type PortaContasExterna = {
  /**
   * Cria a conta (ou acha a que já existe com o e-mail, para a repetição
   * depois de uma falha) e manda o convite ou o link de definição de senha.
   *
   * @returns O id da conta no Auth.
   */
  criarConta(pedido: Pick<ConviteReservado, 'email' | 'nome' | 'modo' | 'usuarioId'>): Promise<string>;
  banir(usuarioId: string): Promise<void>;
  desbanir(usuarioId: string): Promise<void>;
  /** Manda ao novo endereço o link de confirmação do Auth; o e-mail só muda na confirmação. */
  trocarEmail(usuarioId: string, emailAtual: string, novoEmail: string): Promise<void>;
  /** Remove todos os fatores de MFA da conta (RN-504). */
  removerFatores(usuarioId: string): Promise<void>;
};

/** Pedido sem o dado de que o tipo precisa (perfil apagado, troca sem endereço). */
export class PedidoIncompleto extends Error {
  override readonly name = 'PedidoIncompleto';
}

/** Despacho exaustivo pelo tipo: tipo novo sem caso não compila. */
async function entregarPedido(porta: PortaContasExterna, p: PedidoDeConta): Promise<void> {
  switch (p.tipo) {
    case 'banir': return porta.banir(p.usuarioId);
    case 'desbanir': return porta.desbanir(p.usuarioId);
    case 'remover_fatores': return porta.removerFatores(p.usuarioId);
    case 'trocar_email':
      if (!p.emailAtual || !p.novoEmail) throw new PedidoIncompleto();
      return porta.trocarEmail(p.usuarioId, p.emailAtual, p.novoEmail);
    default: {
      const nunca: never = p.tipo;
      throw new PedidoIncompleto(String(nunca));
    }
  }
}

export type DependenciasContas = {
  contas: RepositorioContas;
  /** Ausente: os pedidos esperam na fila. */
  porta?: PortaContasExterna | null;
};

export const LIMITES_DAS_CONTAS = { lote: 20, reservaSeg: 120 } as const;

function codigoDe(erro: unknown): string {
  if (erro && typeof erro === 'object' && 'code' in erro && typeof erro.code === 'string') return erro.code.slice(0, 40);
  return erro instanceof Error ? erro.name.slice(0, 40) : 'desconhecido';
}

/**
 * Entrega um lote de cada fila à porta.
 *
 * @returns `itens` (linhas concluídas) e a contagem para `detalhes.etapas.contas`.
 */
export async function processarContas(dep: DependenciasContas): Promise<{ itens: number; contagem: Record<string, number | string> }> {
  const porta = dep.porta;
  if (!porta) return { itens: 0, contagem: { situacao: 'sem_adaptador' } };
  const c = { convites_ok: 0, convites_falha: 0, pedidos_ok: 0, pedidos_falha: 0 };

  for (const convite of await dep.contas.reservarConvites(LIMITES_DAS_CONTAS.lote, LIMITES_DAS_CONTAS.reservaSeg)) {
    try {
      const usuarioId = await porta.criarConta(convite);
      await dep.contas.concluirConvite(convite.id, usuarioId);
      c.convites_ok++;
    } catch (erro) {
      await dep.contas.falharConvite(convite.id, codigoDe(erro));
      c.convites_falha++;
    }
  }
  for (const pedido of await dep.contas.reservarPedidos(LIMITES_DAS_CONTAS.lote, LIMITES_DAS_CONTAS.reservaSeg)) {
    try {
      await entregarPedido(porta, pedido);
      await dep.contas.concluirPedido(pedido.id, true);
      c.pedidos_ok++;
    } catch (erro) {
      await dep.contas.concluirPedido(pedido.id, false, codigoDe(erro));
      c.pedidos_falha++;
    }
  }
  return { itens: c.convites_ok + c.pedidos_ok, contagem: c };
}
