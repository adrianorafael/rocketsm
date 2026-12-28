/**
 * O contato da política de privacidade (spec 0034, seção 19, PEND-146): o
 * nome da empresa e o encarregado, lidos de `instalacao` sem sessão. O grant
 * de colunas a `anon` e a política `instalacao_select_marca` decidem; esta
 * leitura pede só as três colunas, pelo nome.
 */
import 'server-only';
import { z } from 'zod';
import { FalhaDeDependencia } from '@/lib/dominio/erros';

type Resposta = { data: unknown; error: unknown };
type Consulta = { select(c: string): { eq(c: string, v: boolean): { maybeSingle(): PromiseLike<Resposta> } } };
export type ClientePrivacidade = { from(tabela: string): unknown };

const Linha = z.strictObject({ nome_empresa: z.string(), dpo_nome: z.string().nullable(), dpo_email: z.string().nullable() });

/** O que a página mostra: cada parte só quando configurada. */
export type ContatoDaPrivacidade = { empresa: string | null; encarregado: { nome: string; email: string } | null };

/** O texto padrão da instalação nova: não é nome de empresa. */
const SEM_NOME = 'Empresa não configurada';

/**
 * Lê a empresa e o encarregado para a política de privacidade.
 * @param cliente o cliente do servidor (chave publishable; sem sessão vale `anon`).
 * @returns cada parte só quando configurada; sem a linha, as duas nulas.
 * @throws FalhaDeDependencia quando o banco recusa, falha ou devolve outra forma.
 */
export async function lerContatoDaPrivacidade(cliente: ClientePrivacidade): Promise<ContatoDaPrivacidade> {
  let r: Resposta;
  try {
    r = await (cliente.from('instalacao') as Consulta).select('nome_empresa, dpo_nome, dpo_email').eq('id', true).maybeSingle();
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (r.error) throw new FalhaDeDependencia('banco', r.error);
  if (r.data === null) return { empresa: null, encarregado: null };
  const v = Linha.safeParse(r.data);
  if (!v.success) throw new FalhaDeDependencia('banco', v.error);
  const empresa = v.data.nome_empresa.trim();
  return {
    empresa: empresa && empresa !== SEM_NOME ? empresa : null,
    encarregado: v.data.dpo_nome && v.data.dpo_email ? { nome: v.data.dpo_nome, email: v.data.dpo_email } : null,
  };
}
