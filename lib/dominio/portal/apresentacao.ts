/**
 * Textos e decisões de apresentação do portal do solicitante (spec 0015).
 * Domínio puro (SD-005): nada de Next, Supabase nem dados. Os textos são os
 * dos quadros do Figma (prototipo-html/_fonte/telas/portal.mjs e base.mjs).
 */
import type { Definicao, Respostas, Variavel } from '@/lib/dominio/catalogo/formulario';

/** Tom de uma etiqueta de estado (EtiquetaEstado, componente 6:685). */
export type Tom = 'informacao' | 'alerta' | 'sucesso' | 'critico' | 'neutro';

/** Nome do ícone da Lucide, em kebab-case, como no Figma (`icone/<nome>`). */
export type NomeDeIcone =
  | 'circle-dot' | 'circle' | 'user-check' | 'circle-pause' | 'circle-play' | 'check' | 'circle-check'
  | 'circle-x' | 'thumbs-down' | 'lock' | 'ban';

export type Estado = { rotulo: string; tom: Tom; icone: NomeDeIcone };

/** Estados de INC, REQ e RITM com o ícone, o tom e o rótulo do Figma (base.mjs, ESTADOS). */
const ESTADOS: Record<string, Estado> = {
  novo: { rotulo: 'Novo', tom: 'informacao', icone: 'circle-dot' },
  aberto: { rotulo: 'Aberto', tom: 'informacao', icone: 'circle' },
  aberta: { rotulo: 'Aberta', tom: 'informacao', icone: 'circle' },
  aguardando_aprovacao: { rotulo: 'Aguardando aprovação', tom: 'alerta', icone: 'user-check' },
  em_espera: { rotulo: 'Em espera', tom: 'alerta', icone: 'circle-pause' },
  em_atendimento: { rotulo: 'Em atendimento', tom: 'informacao', icone: 'circle-play' },
  resolvido: { rotulo: 'Resolvido', tom: 'sucesso', icone: 'check' },
  concluido: { rotulo: 'Concluído', tom: 'sucesso', icone: 'circle-check' },
  concluida: { rotulo: 'Concluída', tom: 'sucesso', icone: 'circle-check' },
  nao_concluido: { rotulo: 'Não concluído', tom: 'critico', icone: 'circle-x' },
  rejeitado: { rotulo: 'Rejeitado', tom: 'critico', icone: 'thumbs-down' },
  fechado: { rotulo: 'Fechado', tom: 'neutro', icone: 'lock' },
  cancelado: { rotulo: 'Cancelado', tom: 'neutro', icone: 'ban' },
  cancelada: { rotulo: 'Cancelada', tom: 'neutro', icone: 'ban' },
};

/**
 * Estado para a etiqueta. Código desconhecido aparece como texto neutro,
 * nunca como outro estado.
 */
export function estadoDe(codigo: string): Estado {
  return ESTADOS[codigo] ?? { rotulo: codigo, tom: 'neutro', icone: 'circle' };
}

/** Estados em que o registro não anda mais, para as abas da TELA-017 (maquina.ts). */
const TERMINAIS: ReadonlySet<string> = new Set([
  'concluida', 'cancelada', 'concluido', 'nao_concluido', 'rejeitado', 'cancelado', 'resolvido', 'fechado',
]);

/** Aberta para a aba "Abertas"; `resolvido` conta como concluída (o solicitante já recebeu a solução). */
export function estaAberto(estado: string): boolean {
  return !TERMINAIS.has(estado);
}

export const FILTROS_DE_SOLICITACOES = ['abertas', 'concluidas', 'todas'] as const;
export type FiltroDeSolicitacoes = (typeof FILTROS_DE_SOLICITACOES)[number];

/** Filtro da URL; o que não for conhecido vira "abertas", o padrão do quadro. */
export function filtroDe(valor: unknown): FiltroDeSolicitacoes {
  return (FILTROS_DE_SOLICITACOES as readonly unknown[]).includes(valor) ? (valor as FiltroDeSolicitacoes) : 'abertas';
}

/** Página da URL, de 1 em diante; o que não for inteiro positivo vira 1. */
export function paginaDe(valor: unknown): number {
  const n = typeof valor === 'string' && /^\d{1,6}$/.test(valor) ? Number(valor) : 1;
  return n >= 1 ? n : 1;
}

export function passaNoFiltro(estado: string, filtro: FiltroDeSolicitacoes): boolean {
  if (filtro === 'todas') return true;
  return filtro === 'abertas' ? estaAberto(estado) : !estaAberto(estado);
}

/** Primeiro nome para o "Olá, Carla." da TELA-010. */
export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/, 1).join('');
}

/** Iniciais do avatar: primeira e última palavra, em maiúsculas. */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '';
  const primeira = partes[0]!.charAt(0);
  const ultima = partes.length > 1 ? partes[partes.length - 1]!.charAt(0) : '';
  return (primeira + ultima).toUpperCase();
}

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

/** "6 serviços" da categoria (TELA-010, TELA-013). */
export function textoDeServicos(n: number): string {
  return plural(n, 'serviço', 'serviços');
}

/** Junta nomes como no Figma: "a, b e c". */
export function juntar(nomes: readonly string[]): string {
  if (nomes.length <= 1) return nomes.join('');
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

/**
 * Faixa da TELA-014 quando o formulário volta com erro (39:4661):
 * "Faltam 2 informações para enviar o pedido: centro de custo e justificativa. Os campos estão marcados abaixo."
 *
 * @param rotulos - Rótulos dos campos com erro, na ordem do formulário.
 */
export function textoDeFaltas(rotulos: readonly string[]): string {
  const n = rotulos.length;
  const lista = juntar(rotulos.map((r) => r.charAt(0).toLowerCase() + r.slice(1)));
  const informacoes = n === 1 ? 'Falta 1 informação' : `Faltam ${n} informações`;
  return `${informacoes} para enviar o pedido: ${lista}. ${n === 1 ? 'O campo está marcado abaixo.' : 'Os campos estão marcados abaixo.'}`;
}

/** Rótulos dos campos com erro, na ordem da definição; o que não for variável fica de fora. */
export function rotulosComErro(definicao: Definicao, campos: Partial<Record<string, string>>): string[] {
  return definicao.filter((v) => campos[v.nome_tecnico] !== undefined).map((v) => v.rotulo);
}

/**
 * Resumo dos itens de uma REQ na TELA-017: "3 itens aguardando aprovação, 2 em atendimento."
 * Agrupa pelos estados na ordem em que aparecem.
 */
export function resumoDosItens(estados: readonly string[]): string | null {
  if (estados.length === 0) return null;
  const contagem = new Map<string, number>();
  for (const e of estados) contagem.set(e, (contagem.get(e) ?? 0) + 1);
  const partes = [...contagem.entries()].map(([e, n], i) => {
    const rotulo = estadoDe(e).rotulo.toLowerCase();
    return i === 0 ? `${plural(n, 'item', 'itens')} ${rotulo}` : `${n} ${rotulo}`;
  });
  return `${partes.join(', ')}.`;
}

/** Uma linha do carrinho como a tela precisa para o resumo. */
export type LinhaParaResumo = { itens: number; exigeAprovacao: boolean; disponivel: boolean };

/**
 * Subtítulo da TELA-015: "3 serviços, 5 itens no pedido." ou, com linha
 * indisponível, "3 serviços no carrinho, 1 indisponível. 4 itens no pedido."
 */
export function subtituloDoCarrinho(linhas: readonly LinhaParaResumo[]): string {
  const indisponiveis = linhas.filter((l) => !l.disponivel).length;
  const itens = linhas.filter((l) => l.disponivel).reduce((s, l) => s + l.itens, 0);
  if (indisponiveis > 0) {
    return `${textoDeServicos(linhas.length)} no carrinho, ${indisponiveis} ${indisponiveis === 1 ? 'indisponível' : 'indisponíveis'}. ${plural(itens, 'item', 'itens')} no pedido.`;
  }
  return `${textoDeServicos(linhas.length)}, ${plural(itens, 'item', 'itens')} no pedido.`;
}

/** Linhas do "Resumo do pedido" da TELA-015 (aside), na ordem do quadro. */
export function resumoDoPedido(linhas: readonly LinhaParaResumo[]): { servicos: string; itens: string; aprovacao: string | null } {
  const disponiveis = linhas.filter((l) => l.disponivel);
  const indisponiveis = linhas.length - disponiveis.length;
  const itens = disponiveis.reduce((s, l) => s + l.itens, 0);
  const comAprovacao = disponiveis.filter((l) => l.exigeAprovacao).reduce((s, l) => s + l.itens, 0);
  const servicos = indisponiveis > 0
    ? `${disponiveis.length} ${disponiveis.length === 1 ? 'serviço será enviado' : 'serviços serão enviados'}. ${indisponiveis} ${indisponiveis === 1 ? 'ficou indisponível' : 'ficaram indisponíveis'}.`
    : `${textoDeServicos(linhas.length)} no carrinho.`;
  return {
    servicos,
    itens: `${plural(itens, 'item será criado', 'itens serão criados')}.`,
    aprovacao: comAprovacao > 0 ? `${plural(comAprovacao, 'item passa', 'itens passam')} por aprovação.` : null,
  };
}

/** Rótulo do botão de envio: "Enviar pedido", ou "Enviar 2 serviços" quando há linha indisponível. */
export function rotuloDoEnvio(linhas: readonly LinhaParaResumo[]): string {
  const disponiveis = linhas.filter((l) => l.disponivel).length;
  if (disponiveis === linhas.length) return 'Enviar pedido';
  return `Enviar ${textoDeServicos(disponiveis)}`;
}

/** Faixa de indisponibilidade da TELA-015 (75:10941). */
export function textoDeIndisponiveis(indisponiveis: number, disponiveis: number): string {
  const um = indisponiveis === 1;
  return `${indisponiveis} ${um ? 'serviço do carrinho ficou indisponível e não será enviado' : 'serviços do carrinho ficaram indisponíveis e não serão enviados'}. Você pode enviar ${disponiveis === 1 ? 'o outro' : `os outros ${disponiveis}`}.`;
}

/**
 * Fecho do aviso da linha indisponível (quadro 75:10941), na concordância do
 * que sobra para enviar: nada quando não sobra serviço (revisão das telas, achado 9).
 */
export function fechoDaLinhaIndisponivel(disponiveis: number): string | null {
  if (disponiveis <= 0) return null;
  return disponiveis === 1 ? 'O outro serviço segue normalmente.' : 'Os outros serviços seguem normalmente.';
}

/** Confirmação: "1 serviço ficou no carrinho por estar indisponível", "2 serviços ficaram ... por estarem indisponíveis". */
export function textoDeIgnoradas(n: number): string {
  return n === 1
    ? `${textoDeServicos(n)} ficou no carrinho por estar indisponível.`
    : `${textoDeServicos(n)} ficaram no carrinho por estarem indisponíveis.`;
}

/** Contador de caracteres: "35 de 1.000 caracteres". */
export function contadorDeCaracteres(usados: number, maximo: number): string {
  const f = (n: number) => n.toLocaleString('pt-BR');
  return `${f(usados)} de ${f(maximo)} caracteres`;
}

/** Valor de resposta em texto, para o resumo da linha do carrinho ("Perfil: Consulta."). */
function valorEmTexto(v: Variavel, valor: unknown): string | null {
  if (valor === undefined || valor === null || valor === '') return null;
  const rotuloDaOpcao = (x: unknown) => v.opcoes?.find((o) => o.valor === x)?.rotulo ?? String(x);
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';
  if (Array.isArray(valor)) return valor.length === 0 ? null : valor.map(rotuloDaOpcao).join(', ');
  if (v.tipo === 'escolha_unica') return rotuloDaOpcao(valor);
  if (v.tipo === 'data' && typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [a, m, d] = valor.split('-');
    return `${d}/${m}/${a}`;
  }
  return String(valor);
}

/**
 * Resumo das respostas na linha do carrinho: "Perfil de acesso: Consulta. Centro de custo: 3120."
 * Variável sensível e texto longo ficam de fora (o resumo não repete dado pessoal nem justificativa).
 */
export function resumoDasRespostas(definicao: Definicao | null, respostas: Respostas): string | null {
  if (!definicao) return null;
  const partes = definicao
    .filter((v) => !v.sensivel && v.tipo !== 'texto_longo')
    .map((v) => {
      const t = valorEmTexto(v, respostas[v.nome_tecnico]);
      return t === null ? null : `${v.rotulo}: ${t}.`;
    })
    .filter((p): p is string => p !== null);
  return partes.length > 0 ? partes.join(' ') : null;
}

const DATA_E_HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/**
 * "30/11/2026 às 10:12" no horário de Brasília, como no quadro da TELA-018
 * (spec 0018, RF-E12). Data que não se lê dá `null` e a tela omite a linha.
 */
export function dataEHora(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const p = Object.fromEntries(DATA_E_HORA.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} às ${p.hour}:${p.minute}`;
}

/** Item de um pedido para a TELA-018: "Carla Mendes (você)", "Outra pessoa" ou nada quando a leitura não trouxe. */
export function paraQuem(beneficiarioId: string | null, usuarioId: string, nomePessoa: string): string | null {
  if (beneficiarioId === null) return null;
  return beneficiarioId === usuarioId ? `${nomePessoa || 'Você'} (você)` : 'Outra pessoa';
}

/** "5 itens: 3 aguardando aprovação, 2 em atendimento." da caixa de resumo da TELA-018. */
export function itensDoPedido(estados: readonly string[]): string {
  if (estados.length === 0) return 'Nenhum item.';
  const contagem = new Map<string, number>();
  for (const e of estados) contagem.set(e, (contagem.get(e) ?? 0) + 1);
  const partes = [...contagem.entries()].map(([e, n]) => `${n} ${estadoDe(e).rotulo.toLowerCase()}`);
  return `${plural(estados.length, 'item', 'itens')}: ${partes.join(', ')}.`;
}
