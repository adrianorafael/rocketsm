/**
 * Contas no Auth (spec 0012, RF-V08): o texto do e-mail com o link de
 * confirmação da troca de endereço, mandado pelo provedor da instalação ao
 * novo endereço. O link vem do Auth; o domínio só monta o texto. Domínio
 * puro (SD-005).
 */

/** Assunto e corpo do e-mail de confirmação da troca (texto simples, sem HTML). */
export function mensagemDeTrocaDeEmail(link: string): { assunto: string; texto: string } {
  return {
    assunto: 'Confirme o seu novo e-mail no FeedSM',
    texto: [
      'A administração do FeedSM pediu a troca do e-mail da sua conta para este endereço.',
      '',
      `Para confirmar, abra o link: ${link}`,
      '',
      'Até a confirmação, o e-mail antigo continua valendo. Se você não esperava esta mensagem, ignore-a.',
    ].join('\n'),
  };
}
