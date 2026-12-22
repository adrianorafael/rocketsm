/**
 * Quando a tela oferece editar e excluir uma nota (spec 0024, RF-IN15). É só
 * o que a tela mostra: quem decide é o banco (`public.editar_nota` e
 * `public.excluir_nota`). Sem Zod: o navegador pode importar.
 */

/** Janela do autor, em milissegundos (RN-364). */
export const PRAZO_DE_EDICAO_DA_NOTA = 15 * 60 * 1000;

/** Como começa a nota pública que o banco grava ao resolver. */
export const PREFIXO_DA_SOLUCAO = 'Solução: ';

export type NotaParaAlterar = {
  minha: boolean;
  privada: boolean;
  texto: string | null;
  criadoEm: string;
  excluidaEm: string | null;
  ocultaEm: string | null;
};

export function podeAlterarNota(n: NotaParaAlterar, agora: Date, registroTerminal: boolean): boolean {
  if (!n.minha || registroTerminal || n.excluidaEm !== null || n.ocultaEm !== null) return false;
  if (!n.privada && n.texto?.startsWith(PREFIXO_DA_SOLUCAO)) return false;
  return agora.getTime() - Date.parse(n.criadoEm) < PRAZO_DE_EDICAO_DA_NOTA;
}
