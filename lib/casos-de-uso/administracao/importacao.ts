/**
 * Importação de pessoas por CSV (spec 0012, RF-V10 a RF-V13; RF-323). A
 * prévia é só do domínio, sem banco; a importação lê o arquivo de novo (a
 * ação não guarda estado entre a prévia e a confirmação), decide se pode
 * seguir e manda as linhas válidas a `public.importar_usuarios`, que
 * resolve os nomes e devolve o código de cada linha recusada. Os convites
 * criados com "enviar depois" esperam `liberarConvites`.
 */
import type { Importacao } from '@/lib/dados/administracao';
import type { EntradaImportacao } from '@/lib/dominio/administracao/entradas';
import {
  decidirImportacao, type ErroDeLinha, fraseDoErro, lerCsvDePessoas, motivoDoBanco, type Previa, resumoDaImportacao, resumoDaPrevia,
} from '@/lib/dominio/administracao/importacao';
import { MENSAGENS_DE_ADMINISTRACAO as M } from '@/lib/dominio/administracao/mensagens';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import type { ContextoAdministracao } from './pessoas';
import { comReautenticacao, temPapelPrivilegiado } from './reautenticacao';

export type PreviaFeita = Previa & { resumo: string; frases: string[] };

function porLinha(erros: readonly ErroDeLinha[]): ErroDeLinha[] {
  return [...erros].sort((a, b) => a.linha - b.linha);
}

/** Prévia (RF-V12): conta as válidas e diz o motivo de cada linha recusada. */
export async function previaDaImportacao(_contexto: ContextoAdministracao, e: Pick<EntradaImportacao, 'texto'>): Promise<Resultado<PreviaFeita>> {
  const p = lerCsvDePessoas(e.texto);
  if (!p.ok) return p;
  return sucesso({ ...p.valor, resumo: resumoDaPrevia(p.valor), frases: porLinha(p.valor.erros).map(fraseDoErro) });
}

export type ImportacaoFeita = Omit<Importacao, 'erros_por_linha'> & { resumo: string; frases: string[] };

/**
 * Importa (RF-V10, RF-V13): com erro de prévia só com `soValidas`; o relatório junta
 * os erros da prévia e os do banco, por linha.
 */
export async function importarUsuarios(contexto: ContextoAdministracao, e: EntradaImportacao): Promise<Resultado<ImportacaoFeita>> {
  const p = lerCsvDePessoas(e.texto);
  if (!p.ok) return p;
  const d = decidirImportacao(p.valor, e.soValidas);
  if (!d.ok) return d;
  const r = await comReautenticacao(contexto, d.valor.some((l) => temPapelPrivilegiado(l.papeis)), () =>
    contexto.dados.administracao.importarUsuarios(d.valor, e.modo, e.enviar, e.confirmacao, contexto.idCorrelacao));
  if (!r.ok) return r;
  const { erros_por_linha: doBanco, ...contagem } = r.valor;
  const erros = porLinha([...p.valor.erros, ...doBanco.map((x) => ({ linha: x.linha, codigo: motivoDoBanco(x.codigo) }))]);
  const total = { ...contagem, erros: contagem.erros + p.valor.erros.length };
  return sucesso({ ...total, resumo: resumoDaImportacao(total), frases: erros.map(fraseDoErro) });
}

/** Libera o envio dos convites guardados da importação (RF-V11). */
export async function liberarConvites(contexto: ContextoAdministracao, e: { convites: number[] }) {
  if (e.convites.length === 0) return falha(new ErroDeDominio('entrada_invalida', M.conviteNaoLiberado));
  // O banco decide pelos papéis dos convites liberados (RF-D20).
  return comReautenticacao(contexto, false, () => contexto.dados.administracao.liberarConvites(e.convites, contexto.idCorrelacao));
}
