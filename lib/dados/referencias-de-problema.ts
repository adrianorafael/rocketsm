/**
 * As listas de referência da TELA-116 e do diálogo da TELA-122 (spec 0027,
 * RF-PB04): grupos em que a pessoa atende problema, serviços, categorias de
 * problema e a matriz de prioridade. Leituras pela Data API com o cliente da
 * pessoa: a RLS de cada tabela vale.
 *
 * Grupo sem linha em `acessos_grupo_tipo` para `problema` atende (o padrão
 * de `privado.nivel_grupo_tipo`), como nas telas de mudança.
 */
import 'server-only';
import { z } from 'zod';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { IMPACTOS, type MatrizDePrioridade, PRIORIDADES, URGENCIAS } from '@/lib/dominio/registros/prioridade';

type Resposta = { data: unknown; error: unknown };
type Consulta = PromiseLike<Resposta> & {
  eq(coluna: string, valor: unknown): Consulta;
  in(coluna: string, valores: readonly unknown[]): Consulta;
  order(coluna: string, opcoes: { ascending: boolean }): Consulta;
  limit(n: number): Consulta;
};
export type ClienteDeReferencias = { from(tabela: string): unknown };

const TETO = 500;
const Nomeado = z.object({ id: z.number().int(), nome: z.string() });
const Celula = z.object({ impacto: z.enum(IMPACTOS), urgencia: z.enum(URGENCIAS), prioridade: z.enum(PRIORIDADES) });

const Motivo = z.object({ id: z.number().int(), rotulo: z.string(), exige_texto: z.boolean() });

export type ReferenciasDeProblema = {
  /** Todos os grupos ativos, para a tarefa do problema. */
  todosGrupos: z.infer<typeof Nomeado>[];
  /** Os grupos em que a pessoa registra problema. */
  grupos: z.infer<typeof Nomeado>[];
  servicos: z.infer<typeof Nomeado>[];
  categorias: z.infer<typeof Nomeado>[];
  /** Nula quando a matriz lida não está completa: a tela não adianta a prioridade. */
  matriz: MatrizDePrioridade | null;
  /** Os motivos de cancelamento de problema que quem atende escolhe. */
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

function matrizDe(celulas: z.infer<typeof Celula>[]): MatrizDePrioridade | null {
  if (celulas.length !== IMPACTOS.length * URGENCIAS.length) return null;
  const m: Record<string, Record<string, string>> = {};
  for (const c of celulas) (m[c.impacto] ??= {})[c.urgencia] = c.prioridade;
  return m as unknown as MatrizDePrioridade;
}

/**
 * Lê as referências do registro de problema.
 *
 * @param cliente - Cliente da pessoa (RLS).
 * @param usuarioId - Quem pergunta, para os grupos em que ela registra.
 * @throws FalhaDeDependencia quando o banco falha ou responde fora do formato.
 */
export async function lerReferenciasDeProblema(cliente: ClienteDeReferencias, usuarioId: string): Promise<ReferenciasDeProblema> {
  const consulta = (tabela: string, colunas: string): Consulta => (cliente.from(tabela) as { select(c: string): Consulta }).select(colunas);
  const [grupos, servicos, categorias, celulas, membros, motivos] = await Promise.all([
    ler(z.array(Nomeado), () => consulta('grupos', 'id, nome').eq('ativo', true).order('nome', { ascending: true }).limit(TETO)),
    ler(z.array(Nomeado), () => consulta('servicos', 'id, nome').eq('ativo', true).order('nome', { ascending: true }).limit(TETO)),
    ler(z.array(Nomeado), () => consulta('categorias_registro', 'id, nome').eq('ativo', true).eq('tipo', 'problema').eq('sensivel', false)
      .order('nome', { ascending: true }).limit(TETO)),
    ler(z.array(Celula), () => consulta('matriz_prioridade', 'impacto, urgencia, prioridade').limit(TETO)),
    ler(z.array(z.object({ grupo_id: z.number().int() })), () => consulta('membros_grupo', 'grupo_id').eq('usuario_id', usuarioId).limit(TETO)),
    ler(z.array(Motivo), () => consulta('motivos_cancelamento', 'id, rotulo, exige_texto').eq('ativo', true).eq('tipo', 'problema')
      .in('uso', ['agente', 'ambos']).order('ordem', { ascending: true }).limit(TETO)),
  ]);
  const meus = membros.map((m) => m.grupo_id);
  const acessos = meus.length === 0 ? [] : await ler(
    z.array(z.object({ grupo_id: z.number().int(), nivel: z.string() })),
    () => consulta('acessos_grupo_tipo', 'grupo_id, nivel').eq('tipo', 'problema').in('grupo_id', meus).limit(TETO),
  );
  const semAtender = new Set(acessos.filter((a) => a.nivel === 'nenhum' || a.nivel === 'ler_atribuidos').map((a) => a.grupo_id));
  return { todosGrupos: grupos, grupos: grupos.filter((g) => meus.includes(g.id) && !semAtender.has(g.id)), servicos, categorias, matriz: matrizDe(celulas), motivos };
}
