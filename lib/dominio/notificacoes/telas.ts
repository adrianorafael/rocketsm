/**
 * Textos e decisões das telas de notificação (spec 0034, entrega C:
 * TELA-224, 225 e 244). Sem Zod: os Client Components importam.
 *
 * `resultadoDaEntrega` traduz o estado de `fila_envios` no resultado que a
 * pessoa entende (RF-AD14), e `OPCOES_DE_RESULTADO` dá a cada opção do
 * filtro o estado do banco que ela manda (um por opção). Domínio puro.
 */
import type { CanalDaRegra, DestinatarioDaRegra, EventoDeRegra } from './regras';

export const ROTULOS_DOS_EVENTOS: Record<EventoDeRegra, string> = {
  criado: 'Registro criado', estado_alterado: 'Estado alterado', atribuido: 'Atribuído', nota_publica: 'Nota pública',
  nota_privada: 'Nota privada', aprovacao_solicitada: 'Aprovação solicitada', aprovacao_decidida: 'Aprovação decidida',
  sla_alerta: 'Alerta de SLA', sla_violado: 'SLA violado',
};

export const ROTULOS_DOS_DESTINATARIOS: Record<DestinatarioDaRegra, string> = {
  solicitante: 'Solicitante', beneficiario: 'Beneficiário', responsavel: 'Responsável', grupo_atribuido: 'Grupo atribuído',
  coordenador: 'Coordenador', aprovador: 'Aprovador', observador: 'Observadores',
};

export const ROTULOS_DOS_CANAIS: Record<CanalDaRegra, string> = { email: 'E-mail', slack: 'Slack', teams: 'Teams', app: 'No app' };

export const ROTULOS_DOS_TIPOS_DA_REGRA: Record<string, string> = {
  requisicao: 'requisições', item_requisicao: 'itens de requisição', tarefa_catalogo: 'tarefas do catálogo', incidente: 'incidentes',
  tarefa_incidente: 'tarefas de incidente', problema: 'problemas', tarefa_problema: 'tarefas de problema', mudanca: 'mudanças',
  tarefa_mudanca: 'tarefas de mudança', aprovacao: 'aprovações',
};

/** "Todos os registros" ou o tipo da regra. */
export function rotuloDoAlcanceDoTipo(tipo: string | null): string {
  return tipo === null ? 'Todos os registros' : `Só ${ROTULOS_DOS_TIPOS_DA_REGRA[tipo] ?? tipo}`;
}

/** Os destinatários em texto, na ordem da lista. */
export function textoDosDestinatarios(destinatarios: readonly string[]): string {
  return destinatarios.map((d) => ROTULOS_DOS_DESTINATARIOS[d as DestinatarioDaRegra] ?? d).join(', ') || 'Ninguém';
}

const NOMES_DOS_MODELOS: Record<string, string> = {
  conta_convite: 'Convite', conta_definir_senha: 'Definir a senha', conta_troca_email: 'Troca de e-mail', aviso_conta: 'Aviso da administração', // scan-secrets:allow (código do modelo de mensagem, não é senha)
};

/** O nome do modelo para a lista: `<evento>_<canal>`, `conta_*` ou `aviso_*`. */
export function rotuloDoModelo(codigo: string, canal: string): string {
  const base = codigo.endsWith(`_${canal}`) ? codigo.slice(0, -(canal.length + 1)) : codigo;
  const nome = NOMES_DOS_MODELOS[base] ?? ROTULOS_DOS_EVENTOS[base as EventoDeRegra] ?? base;
  return `${nome} (${ROTULOS_DOS_CANAIS[canal as CanalDaRegra] ?? canal})`;
}

export type TomDoResultado = 'sucesso' | 'neutro' | 'alerta' | 'critico' | 'informacao';
export type ResultadoDaEntrega = { rotulo: string; tom: TomDoResultado };

const MOTIVOS_DE_SUPRESSAO: Record<string, string> = {
  destinatario_inativo: 'a pessoa não está mais ativa',
  seguranca_na_janela: 'já houve um aviso igual nos últimos 10 minutos',
  limite_por_hora: 'passou do limite de e-mails por hora',
  limite_trava_ocupada: 'o limite por hora estava ocupado',
};

/** O motivo da supressão em texto, ou `null`. */
export function textoDoMotivo(motivo: string | null): string | null {
  return motivo === null ? null : MOTIVOS_DE_SUPRESSAO[motivo] ?? 'motivo registrado pelo sistema';
}

/** RF-AD14: o resultado da linha de `fila_envios`. */
export function resultadoDaEntrega(estado: string, tentativas: number): ResultadoDaEntrega {
  switch (estado) {
    case 'enviado': return { rotulo: 'Enviado', tom: 'sucesso' };
    case 'falhou': return { rotulo: 'Nova tentativa', tom: 'alerta' };
    case 'pendente':
    case 'enviando': return tentativas > 0 ? { rotulo: 'Nova tentativa', tom: 'alerta' } : { rotulo: 'Na fila', tom: 'informacao' };
    case 'dead_letter': return { rotulo: 'Falhou', tom: 'critico' };
    case 'descartado': return { rotulo: 'Descartado', tom: 'neutro' };
    case 'suprimida':
    case 'bloqueada_nota_privada': return { rotulo: 'Suprimida', tom: 'neutro' };
    case 'retida': return { rotulo: 'Retida pelo limite', tom: 'alerta' };
    case 'resumida': return { rotulo: 'Enviada em resumo', tom: 'sucesso' };
    default: return { rotulo: estado, tom: 'neutro' };
  }
}

/** O envio pode ser tentado de novo (`reenviar_envio` só aceita estes). */
export function podeTentarAgora(estado: string): boolean {
  return estado === 'falhou' || estado === 'dead_letter';
}

/** O filtro por resultado: cada opção manda um estado do banco. */
export const OPCOES_DE_RESULTADO: readonly { valor: string; rotulo: string }[] = [
  { valor: 'enviado', rotulo: 'Enviado' },
  { valor: 'falhou', rotulo: 'Nova tentativa' },
  { valor: 'dead_letter', rotulo: 'Falhou' },
  { valor: 'pendente', rotulo: 'Na fila' },
  { valor: 'suprimida', rotulo: 'Suprimida' },
  { valor: 'bloqueada_nota_privada', rotulo: 'Suprimida (nota privada)' },
  { valor: 'descartado', rotulo: 'Descartado' },
  { valor: 'retida', rotulo: 'Retida pelo limite' },
  { valor: 'resumida', rotulo: 'Enviada em resumo' },
];

/** Os canais do filtro (a fila não leva o aviso no app). */
export const CANAIS_DAS_ENTREGAS = ['email', 'slack', 'teams'] as const;

/** Quantas linhas a tela pede (o teto da RPC). */
export const LINHAS_DAS_ENTREGAS = 200;

const DATA_HORA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });

/** Data e hora de Brasília, igual no servidor e no navegador (sem divergência na hidratação); vazio sem data. */
export function dataHoraDaTela(iso: string | null): string {
  if (iso === null) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : DATA_HORA.format(d);
}
