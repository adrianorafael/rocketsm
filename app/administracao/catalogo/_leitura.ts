/**
 * As leituras das telas do catálogo, dos modelos e dos portais (spec 0032),
 * comuns às páginas: a falha do banco vira `null` com o log, e a página
 * desenha o estado de erro. Só depois da guarda (`sessaoDaAdministracao`).
 */
import 'server-only';
import * as caso from '@/lib/casos-de-uso/administracao/catalogo';
import type { FiltroDoCatalogoNaTela } from '@/lib/casos-de-uso/administracao/catalogo';
import type { SessaoDaAdministracao } from '../_sessao';
import { lerComFalha } from '../sla/_leitura';

export { idDaRota } from '../sla/_leitura';

export const lerCatalogoDaTela = (s: SessaoDaAdministracao, filtro: FiltroDoCatalogoNaTela) =>
  lerComFalha(s, 'administracao.catalogo_falhou', () => caso.lerCatalogo(s.contexto, filtro));
export const lerItemDaTela = (s: SessaoDaAdministracao, id: number | null) =>
  lerComFalha(s, 'administracao.item_falhou', () => caso.lerItem(s.contexto, id));
export const lerModelosDaTela = (s: SessaoDaAdministracao, id: number | null) =>
  lerComFalha(s, 'administracao.modelos_falhou', () => caso.lerModelos(s.contexto, id));
export const lerPortaisDaTela = (s: SessaoDaAdministracao, slug: string | null) =>
  lerComFalha(s, 'administracao.portais_falhou', () => caso.lerPortais(s.contexto, slug));
