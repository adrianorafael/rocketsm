/**
 * Criação de origem de integração (spec 0006 RF-I21, J-04 passos 1 e 3):
 * `public.criar_origem_integracao`, `security definer`, só para
 * administrador com MFA, pelo cliente da pessoa (publishable key e cookies),
 * nunca pela secret key.
 *
 * O hash vai como texto `\x<hex>`, a forma de entrada de `bytea` do Postgres
 * (https://www.postgresql.org/docs/current/datatype-binary.html, formato
 * hex). A passagem desse texto pelo PostgREST até o parâmetro `bytea` fica a
 * verificar no primeiro projeto Supabase.
 *
 * SQLSTATE: 42501 sem_permissao; 22023, 23505, 23514 entrada_invalida; outro
 * vira FalhaDeDependencia. A mensagem do banco nunca sai (CTRL-045).
 */
import 'server-only';
import { ErroDeDominio, falha, FalhaDeDependencia, type Resultado, sucesso } from '@/lib/dominio/erros';

export type ClienteOrigens = {
  rpc(nome: string, argumentos?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
};

export type NovaOrigem = {
  nome: string;
  tipo: 'api_rest' | 'webhook_generico' | 'alertmanager';
  prefixo: string;
  hashHex: string;
  identificador: string | null;
  escopos: string[];
  todosOsGrupos: boolean;
  grupos: number[];
  grupoPadraoId: number | null;
  solicitantePadraoId: string | null;
  validadeDias: number;
  predefinicao: string | null;
  regras: unknown;
  autoResolver: boolean;
};

const MENSAGENS = {
  sem_permissao: 'Só um administrador com segundo fator confirmado cria origens de integração.',
  entrada_invalida: 'Confira o tipo, os escopos, os grupos e a validade da origem.',
} as const;

/**
 * Cria a origem e devolve o id.
 *
 * @throws FalhaDeDependencia quando o banco falha sem SQLSTATE conhecido.
 */
export async function criarOrigem(cliente: ClienteOrigens, o: NovaOrigem): Promise<Resultado<number>> {
  let r: { data: unknown; error: unknown };
  try {
    r = await cliente.rpc('criar_origem_integracao', {
      p_nome: o.nome, p_tipo: o.tipo, p_prefixo: o.prefixo, p_hash: `\\x${o.hashHex}`, p_identificador: o.identificador,
      p_escopos: o.escopos, p_todos_os_grupos: o.todosOsGrupos, p_grupos: o.grupos, p_grupo_padrao: o.grupoPadraoId,
      p_solicitante: o.solicitantePadraoId, p_validade_dias: o.validadeDias, p_predefinicao: o.predefinicao,
      p_regras: o.regras ?? null, p_auto_resolver: o.autoResolver,
    });
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (!r.error) {
    const id = Number(r.data);
    if (!Number.isSafeInteger(id) || id <= 0) throw new FalhaDeDependencia('banco', new Error('id de origem inválido'));
    return sucesso(id);
  }
  const codigo = (r.error as { code?: unknown }).code;
  if (codigo === '42501') return falha(new ErroDeDominio('sem_permissao', MENSAGENS.sem_permissao));
  if (codigo === '22023' || codigo === '23505' || codigo === '23514') return falha(new ErroDeDominio('entrada_invalida', MENSAGENS.entrada_invalida));
  throw new FalhaDeDependencia('banco', r.error);
}
