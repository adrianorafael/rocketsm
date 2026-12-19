/**
 * Limites e mensagens do relato de problema e da conversa do INC no portal
 * (spec 0025, RF-O07, RF-O09, RF-O18, RF-O21). Módulo sem Zod: as telas
 * (Client Components) importam daqui; o esquema do servidor
 * (`./entradas.ts`) usa as mesmas constantes. Domínio puro (SD-005).
 */

export const LIMITES_DO_RELATO = {
  tituloMinimo: 5,
  tituloMaximo: 200,
  descricaoMinima: 10,
  descricaoMaxima: 5000,
  mensagemMaxima: 5000,
  motivoMaximo: 1000,
  comentarioMaximo: 2000,
} as const;

export const MENSAGENS_DO_RELATO = {
  titulo: `Diga o que está acontecendo, com 5 a 200 caracteres.`,
  descricao: 'Descreva o problema, com 10 a 5.000 caracteres.',
  urgencia: 'Diga se isso impede o seu trabalho agora.',
  servico: 'Escolha um serviço da lista.',
  portal: 'Este portal não está disponível para você.',
  enviado: 'Recebemos o seu relato',
  resumoDoErro: 'Corrija os campos abaixo para enviar.',
  limite: 'Muitas solicitações em pouco tempo. Aguarde um minuto.',
  ocupado: 'Não foi possível enviar agora. Tente de novo em alguns segundos.',
  relacionado: 'Não foi possível relacionar ao registro antigo. Envie sem ele ou volte ao registro.',
  generico: 'Confira os campos e tente de novo.',
  mensagem: 'Escreva a mensagem, com até 5.000 caracteres.',
  mensagemEnviada: 'Mensagem enviada.',
  motivo: 'O motivo pode ter até 1.000 caracteres.',
  comentario: 'Conte o que continua acontecendo, com até 2.000 caracteres.',
  versao: 'Este registro mudou enquanto você respondia. Confira e tente de novo.',
  semMotivo: 'Não foi possível cancelar agora. Tente de novo em alguns minutos.',
} as const;

/** Os campos do relato, na ordem da tela (para o resumo de erros). */
export const CAMPOS_DO_RELATO = [
  { campo: 'titulo', rotulo: 'O que está acontecendo?' },
  { campo: 'descricao', rotulo: 'Descreva o problema' },
  { campo: 'servicoId', rotulo: 'Serviço afetado' },
  { campo: 'urgencia', rotulo: 'Isso impede seu trabalho agora?' },
] as const;

/** Prefixo da chave do rascunho no `sessionStorage` (RF-O08, G0025-12). */
export const PREFIXO_DO_RASCUNHO = 'feedsm-relato:';

/** Mínimo do título para pedir sugestões, e a espera depois da última tecla. */
export const SUGESTAO = { minimo: 3, esperaMs: 400, maximo: 5 } as const;
