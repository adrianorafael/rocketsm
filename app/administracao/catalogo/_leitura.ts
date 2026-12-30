/**
 * As leituras das telas do catálogo, dos modelos e dos portais (spec 0032),
 * comuns às páginas: a falha do banco vira `null` com o log, e a página
 * desenha o estado de erro. Só depois da guarda (`sessaoDaAdministracao`).
 */
import 'server-only';
import * as caso from '@/lib/casos-de-uso/administracao/catalogo';
import type { FiltroDoCatalogoNaTela } from '@/lib/casos-de-uso/administracao/catalogo';
import type { Resultado } from '@/lib/dominio/erros';
import type { SessaoDaAdministracao } from '../_sessao';
import { lerComFalha } from '../sla/_leitura';

export { idDaRota } from '../sla/_leitura';

export const lerCatalogoDaTela = (s: SessaoDaAdministracao, filtro: FiltroDoCatalogoNaTela) =>
  lerComFalha(s, 'administracao.catalogo_falhou', () => caso.lerCatalogo(s.contexto, filtro));
/**
 * As leituras que devolvem `null` para o inexistente vêm embrulhadas em
 * `{ lido }`: `null` por fora é a falha do banco (estado de erro), e
 * `{ lido: null }` é o inexistente (404).
 */
async function embrulhado<T>(ler: () => Promise<Resultado<T>>): Promise<Resultado<{ lido: T }>> {
  const r = await ler();
  return r.ok ? { ok: true, valor: { lido: r.valor } } : r;
}

export const lerItemDaTela = (s: SessaoDaAdministracao, id: number | null) =>
  lerComFalha(s, 'administracao.item_falhou', () => embrulhado(() => caso.lerItem(s.contexto, id)));
export const lerModelosDaTela = (s: SessaoDaAdministracao, id: number | null) =>
  lerComFalha(s, 'administracao.modelos_falhou', () => embrulhado(() => caso.lerModelos(s.contexto, id)));
export const lerPortaisDaTela = (s: SessaoDaAdministracao, slug: string | null) =>
  lerComFalha(s, 'administracao.portais_falhou', () => embrulhado(() => caso.lerPortais(s.contexto, slug)));
// Spec 0032, seção 17 (entrega B).
export const lerIdentidadeDaTela = (s: SessaoDaAdministracao, id: number) =>
  lerComFalha(s, 'administracao.identidade_falhou', () => embrulhado(() => caso.lerIdentidadeDoPortal(s.contexto, id)));
export const lerMarcaDaTela = (s: SessaoDaAdministracao) =>
  lerComFalha(s, 'administracao.marca_falhou', () => caso.lerMarcaDaInstalacao(s.contexto));
