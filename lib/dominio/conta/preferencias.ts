/**
 * As preferências da pessoa (spec 0030, RF-CP09 a RF-CP15): a grade dos
 * avisos, as linhas que não se desligam, a página inicial e a aparência.
 * Domínio puro, sem Zod (também vai para o navegador). A lista de eventos que
 * podem ser desligados repete o `check` de `privado.preferencias_notificacao`.
 */

export const EVENTOS_DESLIGAVEIS = [
  'criado', 'estado_alterado', 'atribuido', 'nota_publica', 'aprovacao_decidida', 'sla_alerta', 'sla_violado',
] as const;
export type EventoDesligavel = (typeof EVENTOS_DESLIGAVEIS)[number];

export const TEMAS = ['claro', 'escuro', 'sistema'] as const;
export type Tema = (typeof TEMAS)[number];
export const DENSIDADES = ['confortavel', 'compacta'] as const;
export type Densidade = (typeof DENSIDADES)[number];

export type LinhaDeAviso = {
  evento: EventoDesligavel | 'aprovacao_solicitada';
  rotulo: string;
  /** O e-mail é obrigatório: a caixa vem marcada e travada (RF-CP13). */
  obrigatorio: boolean;
  /** Vale para o solicitante, mesmo desligado (Emenda do G1, E4). */
  apoio: string | null;
};

const DO_PROPRIO_PEDIDO = 'Desligar aqui não vale para os seus próprios pedidos.';

const LINHAS: (LinhaDeAviso & { soQuemAtende?: boolean })[] = [
  { evento: 'criado', rotulo: 'Registro criado', obrigatorio: false, apoio: DO_PROPRIO_PEDIDO },
  { evento: 'estado_alterado', rotulo: 'Mudança de estado', obrigatorio: false, apoio: DO_PROPRIO_PEDIDO },
  { evento: 'atribuido', rotulo: 'Atribuído a mim ou ao meu grupo', obrigatorio: false, apoio: null },
  { evento: 'nota_publica', rotulo: 'Nota pública', obrigatorio: false, apoio: null },
  { evento: 'aprovacao_solicitada', rotulo: 'Aprovação pedida', obrigatorio: true, apoio: 'Sempre por e-mail.' },
  { evento: 'aprovacao_decidida', rotulo: 'Aprovação decidida', obrigatorio: false, apoio: null },
  { evento: 'sla_alerta', rotulo: 'SLA em risco', obrigatorio: false, apoio: null, soQuemAtende: true },
  { evento: 'sla_violado', rotulo: 'SLA violado', obrigatorio: false, apoio: null, soQuemAtende: true },
];

/** As linhas da grade; as de SLA só para quem atende. */
export function linhasDeAviso(atende: boolean): LinhaDeAviso[] {
  return LINHAS.filter((l) => atende || !l.soQuemAtende).map((l) => ({ evento: l.evento, rotulo: l.rotulo, obrigatorio: l.obrigatorio, apoio: l.apoio }));
}

/**
 * Os eventos desligados a gravar: toda linha desligável mostrada cuja caixa de
 * e-mail veio desmarcada, mais os já desligados das linhas que a pessoa não vê
 * (deixou de atender não apaga a escolha).
 */
export function eventosDesligados(marcados: readonly string[], antes: readonly string[], atende: boolean): EventoDesligavel[] {
  const mostrados = new Set<string>(linhasDeAviso(atende).filter((l) => !l.obrigatorio).map((l) => l.evento));
  return EVENTOS_DESLIGAVEIS.filter((e) => (mostrados.has(e) ? !marcados.includes(e) : antes.includes(e)));
}

export type Portal = { id: number; slug: string; nome: string };

/**
 * A página inicial que vale (RF-CP09): o portal escolhido, se ainda alcançado;
 * senão o padrão do papel. `redefinida` avisa a tela.
 */
export function paginaInicial(
  pagina: string, portalId: number | null, portais: readonly Portal[],
): { portal: Portal | null; redefinida: boolean } {
  if (pagina !== 'portal') return { portal: null, redefinida: false };
  const portal = portais.find((p) => p.id === portalId) ?? null;
  return { portal, redefinida: portal === null };
}

/** "Exportações nas últimas 24 horas: 1 de 3" (RF-CP17). */
export function textoDasExportacoes(usadas: number, limite: number): string {
  return `Exportações nas últimas 24 horas: ${usadas} de ${limite}`;
}
