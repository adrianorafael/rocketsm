/**
 * TELA-236, Privacidade e retenção (spec 0034, RF-AD21 a RF-AD24 e condição
 * C4): abas, rótulos e os textos dos diálogos. Domínio puro, sem Zod.
 */
import { TAMANHO_MOTIVO, TAMANHO_RESPOSTA } from './titular';

export const ABAS_DE_PRIVACIDADE = ['pedidos', 'retencao', 'encarregado'] as const;
export type AbaDePrivacidade = (typeof ABAS_DE_PRIVACIDADE)[number];

export const ROTULOS_DAS_ABAS: Record<AbaDePrivacidade, string> = {
  pedidos: 'Pedidos', retencao: 'Retenção', encarregado: 'Encarregado',
};

/** A aba do `?aba=`; valor desconhecido abre a primeira. */
export function abaDe(valor: string | string[] | undefined): AbaDePrivacidade {
  const v = Array.isArray(valor) ? valor[0] : valor;
  return ABAS_DE_PRIVACIDADE.find((a) => a === v) ?? 'pedidos';
}

const TIPOS: Record<string, string> = { correcao: 'Correção', eliminacao: 'Eliminação', anonimizacao: 'Anonimização' };
const ESTADOS: Record<string, string> = { recebida: 'Recebido', em_analise: 'Em análise', atendida: 'Atendido', negada: 'Negado' };

export const rotuloDoTipo = (tipo: string) => TIPOS[tipo] ?? tipo;
export const rotuloDoEstado = (estado: string) => ESTADOS[estado] ?? estado;

/** Anonimização só nos pedidos de eliminação ou anonimização (RF-AD22). */
export const pedeAnonimizacao = (tipo: string) => tipo === 'eliminacao' || tipo === 'anonimizacao';

/** Prazo menor que o atual apaga dado mais cedo, e pede confirmação (C4). */
export const reducaoDePrazo = (atual: number, novo: number) => Number.isInteger(novo) && novo < atual;

export function textoDoPrazo(prazo: number, unidade: string): string {
  const um = unidade === 'anos' ? 'ano' : 'dia';
  return `${prazo} ${prazo === 1 ? um : `${um}s`}`;
}

export const LIMITES_DA_TELA = { motivo: TAMANHO_MOTIVO, resposta: TAMANHO_RESPOSTA, baseLegal: 300 } as const;

const faixa = (t: { minimo: number; maximo: number }) => `Entre ${t.minimo} e ${t.maximo} caracteres.`;

export const AJUDA_DA_RESPOSTA = faixa(TAMANHO_RESPOSTA);
export const AJUDA_DO_MOTIVO = faixa(TAMANHO_MOTIVO);

export const MENSAGENS_DA_PRIVACIDADE = {
  exportacao: 'A própria pessoa exporta os dados dela em "Meus dados" (/meu-perfil/meus-dados).',
  semPedidos: 'Nenhum pedido aberto.',
  motivo: 'Não cite nome nem e-mail no motivo: ele fica na trilha.',
  oQueSome: 'O nome, o e-mail, o telefone, o cargo e os dados do cadastro são apagados ou trocados por um pseudônimo, e a pessoa deixa de entrar.',
  oQueFica: 'Os registros em que ela participou continuam, sem identificá-la. Cópias de segurança e a trilha antiga só somem quando vencem.',
  irreversivel: 'Não há como desfazer.',
  emailDoTitular: 'Digite o e-mail atual da pessoa para confirmar. Ele está na ficha dela.',
  reducao: (de: string, para: string) =>
    `O prazo passa de ${de} para ${para}. O dado que já venceu pelo prazo novo é apagado ou anonimizado no próximo ciclo, sem volta.`,
  registrosAbertos: (numeros: string) => `Registros abertos que ainda dependem da pessoa: ${numeros}.`,
  anonimizada: 'Pessoa anonimizada.',
  respondido: 'Resposta gravada.',
  emAnalise: 'Pedido em análise.',
  prazoGravado: 'Prazo gravado.',
  baseGravada: 'Base legal registrada.',
  semConfirmacao: 'Ainda não confirmada',
  confirmadaEm: (data: string) => `Confirmada em ${data}`,
} as const;
