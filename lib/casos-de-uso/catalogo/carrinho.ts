/**
 * Carrinho (spec 0007, RF-C06 a RF-C08, RF-C10; RN-068 a RN-075, RN-081,
 * RN-096). Cada linha é conferida contra a versão vigente do formulário
 * antes de gravar; o banco confere de novo no gatilho e na submissão.
 */
import { conferirLimite, MENSAGENS_DO_CARRINHO, mensagemDeIndisponibilidade, prazoEmTexto, validarFormaDaLinha } from '@/lib/dominio/catalogo/carrinho';
import { ErroDeFormulario, type EntradaAcrescentarLinha, type EntradaAlterarLinha, type EntradaRemoverLinha } from '@/lib/dominio/catalogo/entradas';
import { validarRespostas } from '@/lib/dominio/catalogo/formulario';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import type { LinhaAGravar } from '@/lib/dados/catalogo';
import type { ContextoCatalogo } from './contexto';

type Linha = Pick<EntradaAcrescentarLinha, 'beneficiarios' | 'quantidade' | 'respostas'>;

/**
 * Lê o formulário vigente e confere a linha: quem pode pedir, forma
 * (beneficiários e quantidade) e respostas.
 */
async function prepararLinha(contexto: ContextoCatalogo, itemId: number, entrada: Linha): Promise<Resultado<LinhaAGravar>> {
  const f = await contexto.dados.catalogo.lerFormulario(itemId);
  if (!f) return falha(new ErroDeDominio('nao_encontrado', MENSAGENS_DO_CARRINHO.itemNaoEncontrado));
  if (!f.podeSolicitar || f.versaoFormularioId === null) return falha(new ErroDeDominio('sem_permissao', MENSAGENS_DO_CARRINHO.naoPodePedir));
  const forma = validarFormaDaLinha(
    { porPessoa: f.porPessoa, aceitaOutraPessoa: f.aceitaOutraPessoa, quantidadeMaxima: f.quantidadeMaxima },
    { beneficiarios: entrada.beneficiarios, quantidade: entrada.quantidade },
    contexto.usuarioId,
  );
  if (!forma.ok) return forma;
  const respostas = validarRespostas(f.definicao, entrada.respostas, f.hoje);
  if (!respostas.ok) return falha(new ErroDeFormulario(respostas.erros));
  return sucesso({
    versaoFormularioId: f.versaoFormularioId,
    beneficiarios: forma.valor.beneficiarios,
    porPessoa: f.porPessoa,
    quantidade: forma.valor.quantidade,
    respostas: respostas.respostas,
  });
}

/**
 * Acrescenta a linha ao carrinho da pessoa no portal, criando o carrinho na
 * primeira linha (RN-068).
 *
 * @returns O id da linha, ou a recusa (formulário por campo, forma, limite, permissão).
 * @throws FalhaDeDependencia quando o banco está fora do ar.
 */
export async function acrescentarLinha(contexto: ContextoCatalogo, entrada: EntradaAcrescentarLinha): Promise<Resultado<{ id: number }>> {
  const linha = await prepararLinha(contexto, entrada.itemId, entrada);
  if (!linha.ok) return linha;
  const { dados, usuarioId } = contexto;
  const carrinho = await dados.catalogo.lerCarrinho(usuarioId, entrada.portalId);
  const limite = conferirLimite(carrinho?.linhas ?? [], linha.valor);
  if (!limite.ok) return limite;
  const carrinhoId = carrinho?.id ?? (await dados.catalogo.criarCarrinho(usuarioId, entrada.portalId));
  return dados.catalogo.acrescentarLinha(carrinhoId, entrada.itemId, linha.valor);
}

/**
 * Altera a linha (beneficiários, quantidade e respostas), contra a versão
 * vigente; a linha passa a apontar para ela.
 */
export async function alterarLinha(contexto: ContextoCatalogo, entrada: EntradaAlterarLinha): Promise<Resultado<{ id: number }>> {
  const atual = await contexto.dados.catalogo.lerLinha(entrada.linhaId);
  if (!atual) return falha(new ErroDeDominio('nao_encontrado', MENSAGENS_DO_CARRINHO.linhaNaoEncontrada));
  const linha = await prepararLinha(contexto, atual.linha.itemId, entrada);
  if (!linha.ok) return linha;
  const limite = conferirLimite(atual.linhas, linha.valor, entrada.linhaId);
  if (!limite.ok) return limite;
  return contexto.dados.catalogo.alterarLinha(entrada.linhaId, linha.valor);
}

/** Remove a linha do próprio carrinho. */
export async function removerLinha(contexto: ContextoCatalogo, entrada: EntradaRemoverLinha): Promise<Resultado<{ id: number }>> {
  return contexto.dados.catalogo.removerLinha(entrada.linhaId);
}

/** Uma linha do resumo antes de enviar (RF-C08, RF-C10). */
export type LinhaDoResumo = { linha: number; item: number; disponivel: boolean; aviso: string | null; prazo: string | null };

/**
 * Resumo do carrinho antes de confirmar: disponibilidade e prazo típico de
 * cada linha, em dias úteis (J-01 passo 4).
 *
 * @returns As linhas na ordem do carrinho; carrinho inexistente dá lista vazia.
 */
export async function resumirCarrinho(contexto: ContextoCatalogo, portalId: number): Promise<Resultado<{ carrinhoId: number | null; linhas: LinhaDoResumo[] }>> {
  const carrinho = await contexto.dados.catalogo.lerCarrinho(contexto.usuarioId, portalId);
  if (!carrinho) return sucesso({ carrinhoId: null, linhas: [] });
  const d = await contexto.dados.catalogo.lerDisponibilidade(carrinho.id);
  if (!d.ok) return d;
  return sucesso({
    carrinhoId: carrinho.id,
    linhas: d.valor.map((l) => ({
      linha: l.linha,
      item: l.item,
      disponivel: l.motivo === null,
      aviso: l.motivo === null ? null : mensagemDeIndisponibilidade(l.motivo),
      prazo: prazoEmTexto(l.prazo),
    })),
  });
}
