/**
 * TELA-201, Checklist de go-live (spec 0034, RF-AD06 e RF-AD07): os rótulos
 * dos treze itens, a linha de "como resolver" e o link, só para tela que
 * existe (ou que a spec 0033 cria). A ordem e a situação vêm do banco.
 * Domínio puro, sem Zod.
 */
import { LIMITES_DA_CONFIGURACAO, type ItemDoChecklist } from './tipos';

/** Para onde o "como resolver" leva; `identificacao` abre o diálogo. */
export type DestinoDoItem = 'identificacao' | 'convidar' | 'autenticacao' | 'privacidade';

export type TextoDoItem = { rotulo: string; comoResolver: string; destinos: readonly DestinoDoItem[] };

export const TEXTOS_DO_GO_LIVE: Record<ItemDoChecklist, TextoDoItem> = {
  nome_da_empresa: {
    rotulo: 'Nome da empresa', comoResolver: 'Informe o nome da empresa na identificação.', destinos: ['identificacao'],
  },
  primeiro_administrador: {
    rotulo: 'Primeiro administrador',
    comoResolver: 'O primeiro administrador conclui o convite do seed (docs/provisionamento.md, passos 8 e 9).', destinos: [],
  },
  segundo_administrador: {
    rotulo: 'Segundo administrador', comoResolver: 'Convide uma segunda pessoa com o papel de administrador.', destinos: ['convidar'],
  },
  mfa_administradores: {
    rotulo: 'Segundo fator dos administradores',
    comoResolver: 'Exija o segundo fator dos administradores. O fator TOTP precisa ter 24 horas: cadastre na véspera.',
    destinos: ['autenticacao'],
  },
  demonstracao_bloqueada: {
    rotulo: 'Demonstração bloqueada',
    comoResolver: 'A instalação não permite demonstração nem tem lote ativo (docs/provisionamento.md, passo 5).', destinos: [],
  },
  politica_de_privacidade: {
    rotulo: 'Política de privacidade',
    comoResolver: 'Informe o encarregado de dados e confirme as bases legais.', destinos: ['identificacao', 'privacidade'],
  },
  chaves_com_validade: {
    rotulo: 'Chaves de integração com validade',
    comoResolver: 'Toda chave ativa precisa de data de validade (docs/provisionamento.md, passo 10).', destinos: [],
  },
  backup_agendado: { rotulo: 'Backup agendado', comoResolver: 'Confirme que o backup do banco está agendado.', destinos: [] },
  restauracao_ensaiada: { rotulo: 'Restauração ensaiada', comoResolver: 'Confirme que a restauração foi testada.', destinos: [] },
  dominio_de_email: { rotulo: 'Domínio de e-mail', comoResolver: 'Confirme o domínio de envio dos e-mails.', destinos: [] },
  gancho_de_token: { rotulo: 'Gancho de token', comoResolver: 'Confirme que o gancho de token está ligado no Auth.', destinos: [] },
  retencao_revisada: { rotulo: 'Retenção revisada', comoResolver: 'Confirme que os prazos de retenção foram revisados.', destinos: ['privacidade'] },
  login_revisado: { rotulo: 'Login revisado', comoResolver: 'Confirme que o modo de entrada foi revisado.', destinos: [] },
};

export const MENSAGENS_DO_GO_LIVE = {
  pendencias: (n: number) => (n === 1 ? 'Falta 1 item para declarar a instalação em produção.' : `Faltam ${n} itens para declarar a instalação em produção.`),
  concluidos: (feitos: number, total: number) => `${feitos} de ${total} concluídos`,
  semRegra: 'Nenhuma regra de notificação está ativa: ninguém recebe aviso dos registros. Isto não impede o go-live.',
  regrasSemLeitura: 'Não foi possível conferir as regras de notificação.',
  semSla: 'Nenhuma definição de SLA está ativa: os registros não terão prazo. Isto não impede o go-live.',
  slaSemLeitura: 'Não foi possível conferir as definições de SLA.',
  irAoSla: 'Ir para SLA',
  emProducao: (data: string) => `Instalação declarada em produção em ${data}. A situação dos itens abaixo é a de agora.`,
  confirmado: (nome: string, data: string) => `Confirmado por ${nome} em ${data}.`,
  declarado: 'Instalação declarada em produção.',
  itemConfirmado: 'Item confirmado.',
  itemDesfeito: 'Confirmação desfeita.',
} as const;

export const TAMANHO_DA_OBSERVACAO = LIMITES_DA_CONFIGURACAO.observacao;
