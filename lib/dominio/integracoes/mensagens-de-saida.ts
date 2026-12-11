/**
 * Mensagens das integrações de saída (spec 0014), em pt-BR e num lugar só
 * (R17, RN-458). Nenhuma mensagem do banco chega à pessoa (CTRL-045): o
 * caso de uso troca o código do banco por uma destas.
 */
export const MENSAGENS_DE_SAIDA = {
  urlDeSaida: 'Use um endereço público com HTTPS.',
  destinoInterno: 'Este endereço aponta para uma rede interna e não pode receber webhooks.',
  destinoSemResposta: 'Não foi possível encontrar este endereço. Confira o nome e tente de novo.',
  nome: 'Dê um nome de 1 a 120 caracteres.',
  eventos: 'Escolha ao menos um evento da lista.',
  tiposDeRegistro: 'Escolha tipos de registro da lista.',
  webhookNaoEncontrado: 'Este webhook não existe mais.',
  entregaNaoEncontrada: 'Esta entrega não existe mais.',
  entregaNaoReenviavel: 'Esta entrega está em andamento. Aguarde o resultado antes de reenviar.',
  intervalo: 'Informe um intervalo válido de até 30 dias.',
  origemNaoEncontrada: 'Esta origem não existe mais.',
  /** Spec 0017 (RF-Z08, RF-Z10). */
  gruposInvalidos: 'Escolha até 50 grupos que existam.',
  webhookInativo: 'Ative o webhook antes de enviar um evento de teste.',
  limiteDeTeste: 'Você já enviou 5 testes na última hora. Tente de novo mais tarde.',
  conflito: 'Outra pessoa alterou esta configuração. Recarregue para ver a versão atual.',
  semPermissao: 'Você não pode fazer esta mudança.',
  entradaInvalida: 'Confira os campos destacados.',
  recusado: 'Não foi possível concluir. Atualize a página e tente de novo.',
} as const;
