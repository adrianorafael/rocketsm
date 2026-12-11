/**
 * Contas no Auth (spec 0012, RF-V08): o texto do e-mail com o link de
 * confirmação da troca de endereço, mandado pelo provedor da instalação ao
 * novo endereço. O link vem do Auth; o domínio só monta o texto. Domínio
 * puro (SD-005).
 *
 * Spec 0014 (PEND-073): o texto é o do modelo `conta_troca_email`, editável
 * pelo administrador; este é o de fábrica, usado sem modelo ativo.
 */
import { mensagemDeConta } from '@/lib/dominio/notificacoes/modelos';

/** Assunto e corpo do e-mail de confirmação da troca pelo texto de fábrica (texto simples, sem HTML). */
export function mensagemDeTrocaDeEmail(link: string): { assunto: string; texto: string } {
  return mensagemDeConta(undefined, link);
}
