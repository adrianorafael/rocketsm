/**
 * Regras puras do sino (spec 0030, RF-CP27 a CP32; TELA-114): o destino de um
 * aviso, o rótulo do contador, o tempo relativo e o ritmo da atualização. Sem
 * Zod: o Client Component importa valores daqui.
 */
import { rota } from '@/lib/rotas';

export type Notificacao = { id: number; titulo: string; texto: string; criadoEm: string; lida: boolean };
export type Contagem = { naoLidas: number };
export type ListaDeNotificacoes = { naoLidas: number; ate: number | null; itens: Notificacao[] };

/** O destino que o banco decide (tabela da emenda E5); o endereço é montado aqui. */
export type Destino =
  | { tela: 'registro'; numero: string }
  | { tela: 'aprovacoes' }
  | { tela: 'solicitacao'; numero: string; portal: string };
export type MotivoSemLink = 'sem_tela' | 'portal_inalcancavel';

export const TEXTO_SEM_LINK: Record<MotivoSemLink, string> = {
  sem_tela: 'Não há uma tela para este aviso no seu perfil',
  portal_inalcancavel: 'Este pedido não está em nenhum portal que você alcança',
};

export function enderecoDoDestino(destino: Destino): string {
  if (destino.tela === 'aprovacoes') return rota('aprovacoes');
  if (destino.tela === 'registro') return rota('registro', { numero: destino.numero });
  return rota('portal.solicitacao', { portal: destino.portal, numero: destino.numero });
}

/** "99+" acima de 99 (RF-CP27). O banco para de contar em 100. */
export function rotuloDoContador(naoLidas: number): string {
  return naoLidas > 99 ? '99+' : String(naoLidas);
}

/** Nome acessível do sino: "Notificações, 3 não lidas"; sem número, só "Notificações". */
export function nomeDoSino(naoLidas: number | null): string {
  if (naoLidas === null || naoLidas <= 0) return 'Notificações';
  return `Notificações, ${rotuloDoContador(naoLidas)} ${naoLidas === 1 ? 'não lida' : 'não lidas'}`;
}

/** Título do painel (H1). */
export function tituloDoPainel(naoLidas: number | null): string {
  if (naoLidas === null) return 'Notificações';
  if (naoLidas <= 0) return 'Nenhuma não lida';
  return `${rotuloDoContador(naoLidas)} ${naoLidas === 1 ? 'não lida' : 'não lidas'}`;
}

/** Relativo até 7 dias; depois, a data (RF-CP28). Texto inválido sai vazio. */
export function quandoFoi(criadoEm: string, agora: Date, fuso?: string): string {
  const quando = new Date(criadoEm);
  const ms = agora.getTime() - quando.getTime();
  if (Number.isNaN(ms)) return '';
  const minutos = Math.floor(ms / 60_000);
  if (minutos < 1) return 'agora';
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `há ${horas} h`;
  const dias = Math.floor(horas / 24);
  if (dias <= 7) return `há ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', ...(fuso ? { timeZone: fuso } : {}) }).format(quando);
}

// Ritmo da atualização (RF-CP32).
export const INTERVALO_DA_ATUALIZACAO_MS = 60_000;
export const LIMITE_SEM_INTERACAO_MS = 15 * 60_000;
export const MINIMO_ENTRE_NAVEGACOES_MS = 10_000;

/** A pergunta periódica só vale com a aba visível e alguém presente há menos de 15 minutos. */
export function perguntarNoRitmo(estado: { agora: number; visivel: boolean; ultimaInteracao: number }): boolean {
  return estado.visivel && estado.agora - estado.ultimaInteracao < LIMITE_SEM_INTERACAO_MS;
}

/** Na navegação, no máximo uma vez a cada 10 segundos. */
export function perguntarNaNavegacao(agora: number, ultimaPergunta: number): boolean {
  return agora - ultimaPergunta >= MINIMO_ENTRE_NAVEGACOES_MS;
}
