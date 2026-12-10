/**
 * Papéis da pessoa (spec 0011, RF-U05; RF-328, RN-515 a RN-517). Porta
 * TypeScript de `privado.papeis_combinam` e `privado.papeis_validos`,
 * provadas pelas mesmas fixtures (tests/fixtures/administracao-casos.json,
 * bloco `papeis`; qa/banco/administracao.sql ADM01). A guarda do último
 * administrador fica no gatilho do banco; aqui só a mensagem. Domínio puro.
 */
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import { MENSAGENS_DE_ADMINISTRACAO as M } from './mensagens';
import { PAPEIS_COM_CONFIRMACAO, PAPEIS_DE_ESCRITA, PAPEIS_GRAVAVEIS, type PapelGravavel } from './tipos';

/** RN-516: `auditor` não combina com papel de escrita. */
export function papeisCombinam(papeis: readonly string[]): boolean {
  return !(papeis.includes('auditor') && papeis.some((p) => (PAPEIS_DE_ESCRITA as readonly string[]).includes(p)));
}

function ehGravavel(p: string): p is PapelGravavel {
  return (PAPEIS_GRAVAVEIS as readonly string[]).includes(p);
}

/**
 * A lista que se grava: sem repetição, em ordem, só papéis conhecidos e que
 * combinam. `null` quando o banco recusaria (22023), como `privado.papeis_validos`.
 */
export function papeisValidos(papeis: readonly string[]): PapelGravavel[] | null {
  const unicos = [...new Set(papeis)].sort();
  if (!unicos.every(ehGravavel)) return null;
  return papeisCombinam(unicos) ? unicos : null;
}

/** Papéis novos (fora dos atuais) que pedem a confirmação. */
export function papeisQuePedemConfirmacao(novos: readonly PapelGravavel[], atuais: readonly string[]): PapelGravavel[] {
  return novos.filter((p) => (PAPEIS_COM_CONFIRMACAO as readonly string[]).includes(p) && !atuais.includes(p));
}

/**
 * Decide a troca do conjunto de papéis antes de ir ao banco.
 *
 * @param papeis - O conjunto pedido.
 * @param atuais - Os papéis gravados hoje (sem `solicitante`).
 * @param confirmacao - Se a pessoa confirmou a concessão de administrador ou auditor.
 */
export function decidirPapeis(papeis: readonly string[], atuais: readonly string[], confirmacao: boolean): Resultado<PapelGravavel[]> {
  if (!papeis.every(ehGravavel)) return falha(new ErroDeDominio('entrada_invalida', M.papelDesconhecido));
  const v = papeisValidos(papeis);
  if (v === null) return falha(new ErroDeDominio('regra_violada', M.auditorSemEscrita));
  const pedem = papeisQuePedemConfirmacao(v, atuais);
  if (pedem.length > 0 && !confirmacao) return falha(new ErroDeDominio('entrada_invalida', M.confirmeOPapel(pedem)));
  return sucesso(v);
}

/** Se a mudança concede ou revoga `administrador` (o banco corta as sessões da pessoa). */
export function mudaAdministrador(novos: readonly string[], atuais: readonly string[]): boolean {
  return novos.includes('administrador') !== atuais.includes('administrador');
}
