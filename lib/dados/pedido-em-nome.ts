/**
 * Pedido em nome de outra pessoa (spec 0028, entrega C): as RPCs de
 * 20270107100200, pelo cliente da pessoa. Todas conferem papel, segundo
 * fator e lote no banco; a resposta é lida por esquema estrito.
 */
import 'server-only';
import { z } from 'zod';
import type { Definicao } from '@/lib/dominio/catalogo/formulario';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import {
  MENSAGENS_DO_PEDIDO_EM_NOME as M, textoDoMotivo,
  type FormularioEmNome, type ItemParaSolicitante, type PedidoAberto, type PessoaDoPedido, type PortaisDoSolicitante,
} from '@/lib/dominio/requisicoes/em-nome';
import { chamarRpc, formato, traducoesPadrao, type ClienteRpc, type Traducoes } from './rpc';

const PADRAO: Traducoes = {
  ...traducoesPadrao({ semPermissao: M.semPermissao, naoEncontrado: M.naoEncontrado, conflitoDeVersao: M.falhaDoBanco, regraViolada: M.entradaInvalida, entradaInvalida: M.entradaInvalida }),
  '54000': { codigo: 'limite_de_taxa', mensagem: M.muitasBuscas },
};

const Pessoas = z.array(z.strictObject({ id: z.string(), nome: z.string(), departamento: z.string().nullable() }));
const Portais = z.strictObject({ solicitante: z.string(), portais: z.array(z.strictObject({ id: z.number().int(), nome: z.string() })) });
const Itens = z.array(z.strictObject({ id: z.number().int(), nome: z.string(), descricao_curta: z.string().nullable(), motivo: z.string().nullable() }));
const Formulario = z.object({
  id: z.number().int(), nome: z.string(), aceita_outra_pessoa: z.boolean(),
  definicao: z.array(z.record(z.string(), z.unknown())), hoje: z.string(),
});
const Aberto = z.strictObject({ requisicao: z.string(), itens: z.array(z.string()), repetido: z.boolean() });
const Motivo = z.object({ motivo: z.string() });

function detalheDe<S extends z.ZodType>(esquema: S, erro: unknown): z.infer<S> | null {
  const d = (erro as { details?: unknown } | null)?.details;
  if (typeof d !== 'string') return null;
  try {
    const v = esquema.safeParse(JSON.parse(d));
    return v.success ? v.data : null;
  } catch {
    return null;
  }
}

/** `buscar_pessoas_para_pedido`: até 10 pessoas pelo trecho do nome. Lança `FalhaDeDependencia`. */
export async function buscarPessoas(cliente: ClienteRpc, termo: string): Promise<Resultado<PessoaDoPedido[]>> {
  const r = await chamarRpc(cliente, 'buscar_pessoas_para_pedido', { p_termo: termo }, PADRAO);
  return r.ok ? sucesso(formato(Pessoas, r.valor)) : r;
}

/** `listar_portais_para_solicitante`: o nome e os portais que o solicitante alcança. Lança `FalhaDeDependencia`. */
export async function listarPortais(cliente: ClienteRpc, solicitante: string): Promise<Resultado<PortaisDoSolicitante>> {
  const r = await chamarRpc(cliente, 'listar_portais_para_solicitante', { p_solicitante: solicitante }, PADRAO);
  return r.ok ? sucesso(formato(Portais, r.valor)) : r;
}

/** `listar_itens_para_solicitante`: os itens do portal para o solicitante, com o motivo dos indisponíveis. */
export async function listarItens(cliente: ClienteRpc, solicitante: string, portalId: number, busca: string | null): Promise<Resultado<ItemParaSolicitante[]>> {
  const r = await chamarRpc(cliente, 'listar_itens_para_solicitante', { p_solicitante: solicitante, p_portal_id: portalId, p_busca: busca }, PADRAO);
  if (!r.ok) return r;
  return sucesso(formato(Itens, r.valor).map((i) => ({ id: i.id, nome: i.nome, descricaoCurta: i.descricao_curta, motivo: i.motivo })));
}

/** `formulario_do_item_para`: null quando o solicitante não pode pedir o item. Lança `FalhaDeDependencia`. */
export async function lerFormularioEmNome(cliente: ClienteRpc, itemId: number, solicitante: string, portalId: number): Promise<Resultado<FormularioEmNome | null>> {
  const r = await chamarRpc(cliente, 'formulario_do_item_para', { p_item_id: itemId, p_solicitante: solicitante, p_portal_id: portalId }, PADRAO);
  if (!r.ok) return r;
  if (r.valor === null) return sucesso(null);
  const f = formato(Formulario, r.valor);
  // O banco guarda a definição validada pelo painel; a porta trata o que não conhece como recusa.
  return sucesso({ id: f.id, nome: f.nome, aceitaOutraPessoa: f.aceita_outra_pessoa, definicao: f.definicao as unknown as Definicao, hoje: f.hoje });
}

export type DadosDoPedidoEmNome = {
  solicitante: string; beneficiario: string | null; portalId: number; itemId: number;
  respostas: Record<string, unknown>; chave: string; comentario: string | null;
};

/** `submeter_pedido_em_nome`: grava o pedido; o motivo do 23514 vira texto. Lança `FalhaDeDependencia`. */
export async function submeterEmNome(cliente: ClienteRpc, d: DadosDoPedidoEmNome, idCorrelacao: string): Promise<Resultado<PedidoAberto>> {
  // O detalhe do 23514 traz o motivo; o `chamarRpc` não o devolve, por isso o erro é guardado aqui.
  let erro: unknown = null;
  const observado: ClienteRpc = {
    rpc: async (nome, argumentos) => {
      const r = await cliente.rpc(nome, argumentos);
      erro = r.error;
      return r;
    },
  };
  const r = await chamarRpc(observado, 'submeter_pedido_em_nome', {
    p_solicitante: d.solicitante, p_beneficiario: d.beneficiario, p_portal_id: d.portalId, p_item_id: d.itemId,
    p_respostas: d.respostas, p_chave: d.chave, p_comentario: d.comentario, p_id_correlacao: idCorrelacao,
  }, PADRAO, {
    '54000': { codigo: 'limite_de_taxa', mensagem: M.muitos },
    '22023': { codigo: 'entrada_invalida', mensagem: M.formularioMudou },
  });
  if (r.ok) return sucesso(formato(Aberto, r.valor));
  const motivo = r.erro.codigo === 'regra_violada' ? detalheDe(Motivo, erro) : null;
  return motivo === null ? r : falha(new ErroDeDominio('regra_violada', textoDoMotivo(motivo.motivo)));
}
