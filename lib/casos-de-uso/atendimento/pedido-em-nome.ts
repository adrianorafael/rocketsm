/**
 * Pedido em nome de outra pessoa (spec 0028, entrega C, RF-RA27 a RA31). A
 * autorização e a validação que valem são as do banco; aqui o formulário é
 * conferido antes, para o erro sair no campo.
 */
import { ErroDeFormulario } from '@/lib/dominio/catalogo/entradas';
import { validarRespostas } from '@/lib/dominio/catalogo/formulario';
import { ErroDeDominio, falha, sucesso, type Resultado } from '@/lib/dominio/erros';
import { MENSAGENS_DO_PEDIDO_EM_NOME as M, MINIMO_DO_TERMO_DE_PESSOA, type PedidoAberto, type PessoaDoPedido } from '@/lib/dominio/requisicoes/em-nome';
import type { EntradaPedidoEmNome } from '@/lib/dominio/requisicoes/em-nome-entradas';
import type { ContextoDoAtendimento } from './fila';

/** Termo curto não consulta. */
export function buscarPessoasDoPedido(contexto: ContextoDoAtendimento, termo: string): Promise<Resultado<PessoaDoPedido[]>> {
  const t = termo.trim().slice(0, 80);
  if (t.length < MINIMO_DO_TERMO_DE_PESSOA) return Promise.resolve(sucesso([]));
  return contexto.dados.pedidoEmNome.buscarPessoas(t);
}

/** Confere o formulário vigente e grava; a recusa volta no `Resultado`. Lança `FalhaDeDependencia` se o banco falha. */
export async function abrirPedidoEmNome(contexto: ContextoDoAtendimento, e: EntradaPedidoEmNome): Promise<Resultado<PedidoAberto>> {
  const f = await contexto.dados.pedidoEmNome.lerFormulario(e.itemId, e.solicitanteId, e.portalId);
  if (!f.ok) return f;
  // Formulário nulo: o banco decide o motivo na submissão (e responde a chave repetida).
  if (f.valor !== null) {
    const v = validarRespostas(f.valor.definicao, e.respostas, f.valor.hoje);
    if (!v.ok) return falha(new ErroDeFormulario(v.erros));
    return contexto.dados.pedidoEmNome.submeter({ ...paraGravar(e), respostas: v.respostas }, contexto.idCorrelacao);
  }
  const r = await contexto.dados.pedidoEmNome.submeter(paraGravar(e), contexto.idCorrelacao);
  if (!r.ok && r.erro.codigo === 'entrada_invalida') return falha(new ErroDeDominio('entrada_invalida', M.entradaInvalida));
  return r;
}

function paraGravar(e: EntradaPedidoEmNome) {
  return {
    solicitante: e.solicitanteId, beneficiario: e.beneficiarioId, portalId: e.portalId, itemId: e.itemId,
    respostas: e.respostas, chave: e.chave, comentario: e.comentario,
  };
}
