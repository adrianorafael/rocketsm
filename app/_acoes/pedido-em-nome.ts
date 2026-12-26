'use server';
/**
 * Pedido em nome de outra pessoa (TELA-118, spec 0028, entrega C): adaptador
 * fino (ADR 0025). O banco confere de novo o papel, o segundo fator, o lote,
 * o limite e tudo o que vale para o solicitante.
 */
import { buscarPessoasDoPedido, abrirPedidoEmNome } from '@/lib/casos-de-uso/atendimento/pedido-em-nome';
import type { ContextoDoAtendimento } from '@/lib/casos-de-uso/atendimento/fila';
import { LIMITES } from '@/lib/dominio/autenticacao';
import { ErroDeFormulario } from '@/lib/dominio/catalogo/entradas';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { MENSAGENS_DO_PEDIDO_EM_NOME as M, PAPEIS_DO_PEDIDO_EM_NOME, type EstadoDoPedidoEmNome, type PessoaDoPedido } from '@/lib/dominio/requisicoes/em-nome';
import { EsquemaPedidoEmNome } from '@/lib/dominio/requisicoes/em-nome-entradas';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { exigirPapel, type Sessao } from '@/lib/sessao';

function contextoDe(sessao: Sessao): ContextoDoAtendimento {
  return { dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date() };
}

function registrarFalha(sessao: Sessao, evento: string, erro: unknown): void {
  log.erro(evento, { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
}

/** Pessoas pelo trecho do nome. Null quando a busca falha ou passa do limite. */
export async function buscarPessoasParaPedido(termo: string): Promise<{ id: string; nome: string; email: null }[] | null> {
  const sessao = await exigirPapel(PAPEIS_DO_PEDIDO_EM_NOME);
  try {
    if (!(await sessao.dados.limite.reservar(LIMITES.pedidoBuscaDePessoas, sessao.usuarioId)).cabe) return null;
    const r = await buscarPessoasDoPedido(contextoDe(sessao), String(termo));
    if (!r.ok) return null;
    // Sem e-mail (a RPC não o devolve); o departamento vai no rótulo.
    return r.valor.map((p: PessoaDoPedido) => ({ id: p.id, nome: p.departamento ? `${p.nome} (${p.departamento})` : p.nome, email: null }));
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    registrarFalha(sessao, 'pedido_em_nome.busca_falhou', erro);
    return null;
  }
}

/** Abre o pedido em nome. */
export async function enviarPedidoEmNome(_anterior: EstadoDoPedidoEmNome, formulario: FormData): Promise<EstadoDoPedidoEmNome> {
  const sessao = await exigirPapel(PAPEIS_DO_PEDIDO_EM_NOME);
  const campos: Record<string, string | undefined> = {};
  for (const [nome, valor] of formulario.entries()) campos[nome] = typeof valor === 'string' ? valor : undefined;
  const e = EsquemaPedidoEmNome.safeParse(campos);
  if (!e.success) return { ok: false, mensagem: M.entradaInvalida };
  try {
    if (!(await sessao.dados.limite.reservar(LIMITES.escritaDoConsole, sessao.usuarioId)).cabe) return { ok: false, mensagem: M.muitos };
    const r = await abrirPedidoEmNome(contextoDe(sessao), e.data);
    if (r.ok) return { ok: true, pedido: r.valor };
    return r.erro instanceof ErroDeFormulario
      ? { ok: false, mensagem: r.erro.message, campos: { ...r.erro.campos } }
      : { ok: false, mensagem: r.erro.message };
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    registrarFalha(sessao, 'pedido_em_nome.envio_falhou', erro);
    return { ok: false, mensagem: M.falhaDoBanco };
  }
}
