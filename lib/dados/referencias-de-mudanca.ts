/**
 * As listas de referência das telas de mudança (spec 0026, TELA-117, 108 e
 * 110): grupos em que a pessoa atende mudança, serviços com a criticidade,
 * modelos ativos e motivos de cancelamento. Leituras pela Data API com o
 * cliente da pessoa: a RLS de cada tabela vale.
 *
 * Grupo sem linha em `acessos_grupo_tipo` para `mudanca` atende
 * (`atender_atribuidos`, o padrão de `privado.nivel_grupo_tipo`). O gestor
 * de mudanças registra em qualquer grupo ativo (RF-MU06).
 */
import 'server-only';
import { z } from 'zod';
import { FalhaDeDependencia } from '@/lib/dominio/erros';

type Resposta = { data: unknown; error: unknown };
type Consulta = PromiseLike<Resposta> & {
  eq(coluna: string, valor: unknown): Consulta;
  in(coluna: string, valores: readonly unknown[]): Consulta;
  order(coluna: string, opcoes: { ascending: boolean }): Consulta;
  limit(n: number): Consulta;
};
export type ClienteDeReferencias = { from(tabela: string): unknown };

const TETO = 500;

const Grupo = z.object({ id: z.number().int(), nome: z.string() });
const Servico = z.object({ id: z.number().int(), nome: z.string(), criticidade: z.string().nullable() });
const Modelo = z.object({
  id: z.number().int(), nome: z.string(), descricao: z.string().nullable(), servico_id: z.number().int().nullable(),
  grupo_id: z.number().int().nullable(), plano_implementacao: z.string(), plano_teste: z.string(), plano_reversao: z.string(),
  tempo_reversao_minutos: z.number().int(), janela_maxima_minutos: z.number().int(),
});
const Motivo = z.object({ id: z.number().int(), rotulo: z.string(), exige_texto: z.boolean(), tipo: z.string() });

export type ReferenciasDeMudanca = {
  grupos: z.infer<typeof Grupo>[];
  /** Os grupos em que a pessoa registra e atribui mudança. */
  gruposDaPessoa: z.infer<typeof Grupo>[];
  servicos: z.infer<typeof Servico>[];
  modelos: z.infer<typeof Modelo>[];
  motivos: z.infer<typeof Motivo>[];
};

async function ler<S extends z.ZodType>(esquema: S, p: () => PromiseLike<Resposta>): Promise<z.infer<S>> {
  let r: Resposta;
  try {
    r = await p();
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (r.error) throw new FalhaDeDependencia('banco', r.error);
  const v = esquema.safeParse(r.data);
  if (!v.success) throw new FalhaDeDependencia('banco', v.error);
  return v.data;
}

export async function lerReferenciasDeMudanca(cliente: ClienteDeReferencias, usuarioId: string, gestor: boolean): Promise<ReferenciasDeMudanca> {
  const consulta = (tabela: string, colunas: string): Consulta => (cliente.from(tabela) as { select(c: string): Consulta }).select(colunas);
  const [grupos, servicos, modelos, motivos, membros] = await Promise.all([
    ler(z.array(Grupo), () => consulta('grupos', 'id, nome').eq('ativo', true).order('nome', { ascending: true }).limit(TETO)),
    ler(z.array(Servico), () => consulta('servicos', 'id, nome, criticidade').eq('ativo', true).order('nome', { ascending: true }).limit(TETO)),
    ler(z.array(Modelo), () => consulta('modelos_mudanca',
      'id, nome, descricao, servico_id, grupo_id, plano_implementacao, plano_teste, plano_reversao, tempo_reversao_minutos, janela_maxima_minutos')
      .eq('situacao', 'ativo').order('nome', { ascending: true }).limit(TETO)),
    ler(z.array(Motivo), () => consulta('motivos_cancelamento', 'id, rotulo, exige_texto, tipo').eq('ativo', true)
      .in('tipo', ['mudanca', 'tarefa_mudanca']).in('uso', ['agente', 'ambos']).order('ordem', { ascending: true }).limit(TETO)),
    ler(z.array(z.object({ grupo_id: z.number().int() })), () => consulta('membros_grupo', 'grupo_id').eq('usuario_id', usuarioId).limit(TETO)),
  ]);
  let gruposDaPessoa = grupos;
  if (!gestor) {
    const meus = membros.map((m) => m.grupo_id);
    const acessos = meus.length === 0 ? [] : await ler(
      z.array(z.object({ grupo_id: z.number().int(), nivel: z.string() })),
      () => consulta('acessos_grupo_tipo', 'grupo_id, nivel').eq('tipo', 'mudanca').in('grupo_id', meus).limit(TETO),
    );
    const semAtender = new Set(acessos.filter((a) => a.nivel === 'nenhum' || a.nivel === 'ler_atribuidos').map((a) => a.grupo_id));
    gruposDaPessoa = grupos.filter((g) => meus.includes(g.id) && !semAtender.has(g.id));
  }
  return { grupos, gruposDaPessoa, servicos, modelos, motivos };
}
