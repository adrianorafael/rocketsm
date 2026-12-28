/**
 * Regras de tela da estrutura, dos grupos, das categorias e dos serviços na
 * administração (spec 0031, RF-M04 a RF-M16): rótulos, a árvore de
 * categorias pelo `nivel`, o texto do uso (com o "ao menos" da emenda C4) e
 * os níveis de acesso alterados (RF-M08). Domínio puro e sem Zod: os Client
 * Components importam (a CSP recusa o `Function("")` do Zod 4).
 */
import type { CanalDeGrupo, FinalidadeDeGrupo, NivelDeAcesso, TipoDeAcesso } from './tipos';
import { NIVEL_PADRAO, TIPOS_DE_ACESSO } from './tipos';

export const ROTULOS_DAS_FINALIDADES: Record<FinalidadeDeGrupo, string> = {
  atendimento: 'Atendimento', aprovacao: 'Aprovação', cab: 'Comitê de mudanças (CAB)',
};

export const ROTULOS_DOS_CANAIS: Record<CanalDeGrupo, string> = { nenhum: 'Nenhum', slack: 'Slack', teams: 'Microsoft Teams' };

export const ROTULOS_DOS_TIPOS_DE_ACESSO: Record<TipoDeAcesso, string> = {
  requisicao: 'Requisições', item_requisicao: 'Itens de requisição', tarefa_catalogo: 'Tarefas do catálogo', incidente: 'Incidentes',
  tarefa_incidente: 'Tarefas de incidente', problema: 'Problemas', tarefa_problema: 'Tarefas de problema', mudanca: 'Mudanças',
  tarefa_mudanca: 'Tarefas de mudança', artigo: 'Artigos da base',
};

export const ROTULOS_DOS_NIVEIS: Record<NivelDeAcesso, string> = {
  nenhum: 'Sem acesso', ler_atribuidos: 'Ler atribuídos', atender_atribuidos: 'Atender atribuídos', ler_todos: 'Ler todos do tipo',
};

/** O efeito de cada nível, em texto (RF-M08). */
export const EFEITOS_DOS_NIVEIS: Record<NivelDeAcesso, string> = {
  nenhum: 'Os membros não veem registros deste tipo pelo grupo.',
  ler_atribuidos: 'Os membros leem os registros atribuídos ao grupo, sem atender.',
  atender_atribuidos: 'Os membros leem e atendem os registros atribuídos ao grupo.',
  ler_todos: 'Os membros leem todos os registros do tipo e atendem os atribuídos ao grupo.',
};

export const ROTULOS_DOS_TIPOS_DE_CATEGORIA = {
  incidente: 'Incidentes', problema: 'Problemas', mudanca: 'Mudanças', item_requisicao: 'Requisições',
} as const;
export type TipoDaAbaDeCategoria = keyof typeof ROTULOS_DOS_TIPOS_DE_CATEGORIA;

export const ROTULOS_DAS_CRITICIDADES = { alta: 'Alta', media: 'Média', baixa: 'Baixa' } as const;

/** Até 50 sistemas afetados por serviço, um por linha (RF-M16). */
export const MAXIMO_DE_SISTEMAS = 50;

/** Os níveis completos, com o padrão nos tipos sem linha. */
export function niveisCompletos(lidos: Readonly<Record<string, string>>): Record<TipoDeAcesso, NivelDeAcesso> {
  const r = {} as Record<TipoDeAcesso, NivelDeAcesso>;
  for (const t of TIPOS_DE_ACESSO) {
    const v = lidos[t];
    r[t] = v === 'nenhum' || v === 'ler_atribuidos' || v === 'atender_atribuidos' || v === 'ler_todos' ? v : NIVEL_PADRAO;
  }
  return r;
}

/**
 * Só os tipos cujo nível mudou (RF-M08, CT-M03): mandar os outros desfaria
 * o que outra pessoa gravou neles desde a leitura.
 */
export function acessosAlterados(
  lidos: Readonly<Record<TipoDeAcesso, NivelDeAcesso>>, atuais: Readonly<Record<TipoDeAcesso, NivelDeAcesso>>,
): Partial<Record<TipoDeAcesso, NivelDeAcesso>> {
  const r: Partial<Record<TipoDeAcesso, NivelDeAcesso>> = {};
  for (const t of TIPOS_DE_ACESSO) if (lidos[t] !== atuais[t]) r[t] = atuais[t];
  return r;
}

/**
 * O uso da categoria (RF-M15, emenda C4): o número da contagem, que não
 * conta registro sensível; sem número, "Em uso" ou "Sem uso".
 */
export function textoDoUso(registros: number | undefined, emUso: boolean): string {
  if (registros !== undefined && registros > 0) return registros === 1 ? '1 registro' : `${registros.toLocaleString('pt-BR')} registros`;
  return emUso ? 'Em uso' : 'Sem uso';
}

/** O aviso de desativar a categoria em uso (RF-M14, emenda C4). */
export function avisoDeDesativarCategoria(registros: number | undefined): string {
  if (registros !== undefined && registros > 0) {
    return `Ao menos ${registros.toLocaleString('pt-BR')} ${registros === 1 ? 'registro usa' : 'registros usam'} esta categoria. Eles não mudam.`;
  }
  return 'Há registros que usam esta categoria. Eles não mudam.';
}

export const AVISO_DO_SENSIVEL = 'Vale para os registros novos. Os que já existem não mudam.';

type NoDaArvore = { id: number; pai_id: number | null; nome: string };

/**
 * A árvore em ordem de leitura (pai antes dos filhos, irmãos por nome),
 * com a profundidade a partir de 0. Categoria cujo pai não está na lista
 * (de outro tipo ou removido) entra como raiz, para não sumir.
 */
export function arvoreEmOrdem<T extends NoDaArvore>(itens: readonly T[]): { item: T; profundidade: number }[] {
  const ids = new Set(itens.map((i) => i.id));
  const filhos = new Map<number | null, T[]>();
  for (const i of itens) {
    const pai = i.pai_id !== null && ids.has(i.pai_id) ? i.pai_id : null;
    filhos.set(pai, [...(filhos.get(pai) ?? []), i]);
  }
  const saida: { item: T; profundidade: number }[] = [];
  const visitados = new Set<number>();
  const visitar = (pai: number | null, profundidade: number) => {
    for (const i of [...(filhos.get(pai) ?? [])].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))) {
      // Cada item tem um pai só no mapa: a partir das raízes, ninguém é visitado duas vezes.
      visitados.add(i.id);
      saida.push({ item: i, profundidade });
      visitar(i.id, profundidade + 1);
    }
  };
  visitar(null, 0);
  // Um ciclo (que o banco recusa) não pode esconder linhas.
  for (const i of itens) if (!visitados.has(i.id)) saida.push({ item: i, profundidade: 0 });
  return saida;
}

/** Sistemas afetados: um por linha, aparados, sem vazios. */
export function sistemasDoTexto(texto: string): string[] {
  return texto.split('\n').map((s) => s.trim()).filter((s) => s !== '');
}

export type GrupoNoFormulario = {
  id: number; atualizadoEm: string; nome: string; descricao: string | null; finalidade: FinalidadeDeGrupo; email: string | null;
  paiId: number | null; visivelParaGrupoPai: boolean; restrito: boolean; ativo: boolean; calendarioId: number | null;
  slaPadraoId: number | null; canal: CanalDeGrupo; canalSlackId: string | null; temFilhos: boolean; registrosAbertos: number;
};

/** Os campos ocultos que voltam como foram lidos (CT-M02); grupo novo vai sem canal. */
export function camposOcultosDoGrupo(g: GrupoNoFormulario | null): Record<string, string> {
  if (!g) return { canal: 'nenhum' };
  const r: Record<string, string> = { id: String(g.id), atualizadoEm: g.atualizadoEm, canal: g.canal };
  if (g.calendarioId !== null) r.calendarioId = String(g.calendarioId);
  if (g.slaPadraoId !== null) r.slaPadraoId = String(g.slaPadraoId);
  if (g.canalSlackId !== null) r.canalSlackId = g.canalSlackId;
  return r;
}

/** O texto da confirmação, ou `null` quando o envio não precisa dela (RF-M06). */
export function confirmacaoDoGrupo(g: GrupoNoFormulario | null, restrito: boolean, ativo: boolean): string | null {
  const partes: string[] = [];
  if (restrito && !(g?.restrito ?? false)) partes.push('Este grupo passará a atender registros sensíveis. Só os membros dele e quem tem acesso por outra regra os verão.');
  if (!restrito && (g?.restrito ?? false)) partes.push('Este grupo deixará de ser restrito. As categorias e os itens sensíveis ligados a ele continuam abrindo os registros sensíveis aos membros.');
  if (g && g.ativo && !ativo && g.registrosAbertos > 0) {
    partes.push(`${g.registrosAbertos === 1 ? 'Há 1 registro aberto atribuído' : `Há ${g.registrosAbertos} registros abertos atribuídos`} a este grupo. Eles continuam com o grupo até alguém os reatribuir, e o grupo não recebe registros novos.`);
  }
  return partes.length ? partes.join(' ') : null;
}
