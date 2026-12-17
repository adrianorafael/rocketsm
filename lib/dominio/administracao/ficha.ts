/**
 * Regras de apresentação da ficha da pessoa (spec 0021, TELA-203; RF-D11,
 * RF-D14 e RF-D15, divergência 8). Domínio puro e sem Zod: o Client
 * Component da ficha importa valor daqui.
 */
import { PAPEIS_DE_ESCRITA, type EstadoDePessoa, type PapelGravavel } from './tipos';

/** O id da rota precisa ser UUID (RF-D10); fora disso, 404 antes de ler. */
export function ehUuid(valor: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor);
}

export type AcaoDaFicha = 'encerrar_sessoes' | 'redefinir_fator' | 'desativar' | 'reenviar_convite' | 'cancelar_convite' | 'reativar';

export type AcoesDaFicha =
  | { tipo: 'propria' }
  | { tipo: 'acoes'; acoes: AcaoDaFicha[]; desbloquear: boolean };

/**
 * As ações do cartão "Acesso e sessões" pela situação (RF-D14), sempre na
 * mesma ordem. A própria conta não tem nenhuma (o servidor já recusa); o
 * anonimizado, nenhuma; o desbloqueio só com o fator bloqueado de quem está ativo.
 */
export function acoesDaFicha(p: {
  estado: EstadoDePessoa; propria: boolean; temFator: boolean; bloqueado: boolean; temConvite: boolean;
}): AcoesDaFicha {
  if (p.propria) return { tipo: 'propria' };
  switch (p.estado) {
    case 'ativo':
      return {
        tipo: 'acoes',
        acoes: ['encerrar_sessoes', ...(p.temFator ? (['redefinir_fator'] as const) : []), 'desativar'],
        desbloquear: p.bloqueado,
      };
    case 'convidado':
      return { tipo: 'acoes', acoes: p.temConvite ? ['reenviar_convite', 'cancelar_convite'] : [], desbloquear: false };
    case 'desativado':
      return { tipo: 'acoes', acoes: ['reativar'], desbloquear: false };
    case 'anonimizado':
      return { tipo: 'acoes', acoes: [], desbloquear: false };
  }
}

/** "2 sessões abertas serão encerradas." (R0021-12); nada com zero. */
export function sessoesQueSeraoEncerradas(n: number): string | null {
  if (n <= 0) return null;
  return n === 1 ? '1 sessão aberta será encerrada.' : `${n} sessões abertas serão encerradas.`;
}

/** "Sessões abertas" do cartão: o número, ou "Nenhuma". */
export function sessoesAbertasEmTexto(n: number): string {
  return n <= 0 ? 'Nenhuma' : String(n);
}

/** A caixa de papel que não combina com o que está marcado fica desabilitada (RN-516). */
export function papelIncompativel(papel: PapelGravavel, marcados: readonly string[]): boolean {
  const escrita = PAPEIS_DE_ESCRITA as readonly string[];
  if (papel === 'auditor') return marcados.some((p) => escrita.includes(p));
  return escrita.includes(papel) && marcados.includes('auditor');
}

export const ALTERACOES_NAO_SALVAS = 'Há alterações não salvas nos dados ou nos papéis. Se continuar, elas são descartadas.';

export type ConfirmacaoDoPapel = { titulo: string; textos: string[]; botao: 'Dar o papel' | 'Retirar o papel' };

/**
 * O diálogo da mudança de papel privilegiado (divergência 8 e 10): dar ou
 * retirar `administrador` e `auditor`. Mais de uma mudança no mesmo envio
 * vira um diálogo só, com o título da primeira e os textos de todas. Nulo
 * quando nada privilegiado muda.
 */
export function confirmacaoDoPapel(nome: string, carregados: readonly string[], marcados: readonly string[]): ConfirmacaoDoPapel | null {
  const itens: { titulo: string; texto: string; dar: boolean }[] = [];
  const muda = (p: string) => carregados.includes(p) !== marcados.includes(p);
  if (muda('administrador')) {
    itens.push(marcados.includes('administrador')
      ? { dar: true, titulo: `Dar o papel de administrador a ${nome}?`, texto: 'A pessoa poderá configurar toda a instalação, inclusive pessoas e papéis. A ação fica registrada na auditoria e os outros administradores são avisados.' }
      : { dar: false, titulo: `Retirar o papel de administrador de ${nome}?`, texto: 'A pessoa perde o acesso à administração. As sessões da pessoa são encerradas.' });
  }
  if (muda('auditor')) {
    itens.push(marcados.includes('auditor')
      ? { dar: true, titulo: `Dar o papel de auditor a ${nome}?`, texto: 'A pessoa poderá ler a trilha de auditoria e a privacidade, sem alterar nada.' }
      : { dar: false, titulo: `Retirar o papel de auditor de ${nome}?`, texto: 'A pessoa deixa de ler a trilha de auditoria e a privacidade.' });
  }
  if (itens.length === 0) return null;
  return { titulo: itens[0]!.titulo, textos: itens.map((i) => i.texto), botao: itens.some((i) => i.dar) ? 'Dar o papel' : 'Retirar o papel' };
}

/** Os textos dos diálogos das ações do cartão "Acesso e sessões" (RF-D15; divergência 8). */
export function dialogoDaAcao(acao: AcaoDaFicha, nome: string, sessoes: number): { titulo: string; textos: string[]; botao: string; critico: boolean } {
  switch (acao) {
    case 'encerrar_sessoes':
      return {
        titulo: `Encerrar todas as sessões de ${nome}?`,
        textos: [
          'A pessoa sai do FeedSM em todos os dispositivos e precisa entrar de novo. O que já foi salvo não se perde. Use quando houver suspeita de acesso indevido. A ação fica registrada na auditoria.',
          ...(sessoesQueSeraoEncerradas(sessoes) ? [sessoesQueSeraoEncerradas(sessoes)!] : []),
        ],
        botao: 'Encerrar sessões', critico: true,
      };
    case 'redefinir_fator':
      return {
        titulo: `Redefinir o segundo fator de ${nome}?`,
        textos: ['O aplicativo autenticador cadastrado deixa de valer e as sessões são encerradas. No próximo acesso a pessoa cadastra um novo.'],
        botao: 'Redefinir', critico: true,
      };
    case 'desativar':
      return {
        titulo: `Desativar o acesso de ${nome}?`,
        textos: ['A pessoa não entra mais no FeedSM e as sessões abertas são encerradas. Os registros e o histórico continuam. As aprovações pendentes vão para o substituto, quando houver. Você pode reativar depois.'],
        botao: 'Desativar acesso', critico: true,
      };
    case 'cancelar_convite':
      return {
        titulo: `Cancelar o convite de ${nome}?`,
        textos: ['O link enviado deixa de valer. Para convidar de novo, comece outro convite.'],
        botao: 'Cancelar convite', critico: true,
      };
    // Sem diálogo próprio: com edição não salva, só a frase do aviso e o botão da ação (R0021-28; o título é o nome da ação).
    case 'reenviar_convite':
      return { titulo: 'Reenviar convite', textos: [], botao: 'Reenviar convite', critico: false };
    case 'reativar':
      return { titulo: 'Reativar acesso', textos: [], botao: 'Reativar acesso', critico: false };
  }
}

/** Se a ação tem diálogo próprio (RF-D14): reenviar e reativar só ganham um com edição não salva. */
export function acaoTemDialogo(acao: AcaoDaFicha): boolean {
  return acao !== 'reenviar_convite' && acao !== 'reativar';
}

/** O rótulo do botão de cada ação, na ordem do quadro. */
export const ROTULO_DA_ACAO: Record<AcaoDaFicha, string> = {
  encerrar_sessoes: 'Encerrar todas as sessões',
  redefinir_fator: 'Redefinir segundo fator',
  desativar: 'Desativar acesso',
  reenviar_convite: 'Reenviar convite',
  cancelar_convite: 'Cancelar convite',
  reativar: 'Reativar acesso',
};

/** "Aplicativo autenticador, desde dd/mm/aaaa" ou "Não cadastrado". */
export function segundoFatorEmTexto(desde: string | null): string {
  return desde ? `Aplicativo autenticador, desde ${desde}` : 'Não cadastrado';
}

export const PAPEIS_DA_FICHA: readonly PapelGravavel[] = ['agente', 'coordenador', 'gestor_de_mudancas', 'administrador', 'auditor'];

/**
 * A mensagem de sucesso de cada ação do cartão (RF-D14), anunciada no
 * `role="status"` do topo; o aviso do domínio vem junto quando há (o de
 * desativar e o de redefinir). Só o desbloqueio tem texto na spec; os
 * outros estão nos desvios da spec 0021, para a Designer (PEND-271).
 */
export const SUCESSO_DA_ACAO: Record<AcaoDaFicha | 'desbloquear', string> = {
  encerrar_sessoes: 'Sessões encerradas.',
  redefinir_fator: 'Segundo fator redefinido. No próximo acesso a pessoa cadastra um novo.',
  desativar: 'Acesso desativado.',
  reenviar_convite: 'Convite reenviado.',
  cancelar_convite: 'Convite cancelado.',
  reativar: 'Acesso reativado.',
  desbloquear: 'Segundo fator desbloqueado.',
};
