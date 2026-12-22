/**
 * Mensagens da mudança em pt-BR (spec 0009; R17, CTRL-045): as guardas, as
 * entradas e as traduções do SQLSTATE das RPCs moram aqui. Nenhuma
 * mensagem do banco chega à pessoa.
 */

/** Rótulo de cada campo de `privado.campos_faltando_mudanca`. */
export const ROTULOS_DE_CAMPO: Readonly<Record<string, string>> = {
  descricao: 'descrição',
  justificativa: 'justificativa',
  servico: 'serviço',
  responsavel: 'responsável',
  grupo: 'grupo',
  janela: 'janela',
  plano_implementacao: 'plano de implementação',
  plano_teste: 'plano de teste',
  plano_reversao: 'plano de reversão',
  tempo_reversao: 'tempo de reversão',
  questionario: 'questionário de risco',
  incidente_ou_justificativa: 'incidente vinculado ou justificativa da emergência',
};

export const MENSAGENS_DE_MUDANCA = {
  camposFaltando: (campos: readonly string[]) =>
    `Preencha antes de avançar: ${campos.map((c) => ROTULOS_DE_CAMPO[c] ?? c).join(', ')}.`,
  conflito: 'Há mudanças em conflito com esta janela. Escreva a justificativa "ciente do conflito" para seguir.',
  congelamento: (nome: string) => `A janela cai no congelamento "${nome}". Mude a janela ou peça a exceção ao gestor de mudanças.`,
  foraDoPrazo: 'Faltam menos de 3 dias úteis até a janela. Escreva a justificativa de aceite fora do prazo.',
  planejamentoAberto: 'Conclua as tarefas de planejamento antes de avançar.',
  modeloInvalido: 'O modelo desta mudança padrão não está ativo ou a janela passa da duração máxima do modelo.',
  modeloOuCongelamento: 'O modelo não está ativo, a janela passa do máximo do modelo ou cai num congelamento.',
  semAprovacao: 'A mudança só é agendada depois da aprovação concluída.',
  janelaExpirada: 'A janela expirou. Reprograme ou cancele a mudança.',
  inicioCedo: 'A implementação pode começar a partir de 15 minutos antes do início da janela.',
  janelaNaoAprovada: 'A janela mudou depois da aprovação. Reprograme para aprovar de novo.',
  implementacaoAberta: 'Conclua as tarefas de implementação e de teste antes da revisão.',
  semResultado: 'Registre o resultado da mudança antes de fechar.',
  semLicoes: 'Descreva o que aconteceu e o que aprendemos (30 caracteres ou mais) antes de fechar.',
  tarefasAbertas: 'Conclua ou cancele todas as tarefas da mudança antes de fechar.',
  semRevisao: 'A mudança emergencial só fecha com a revisão pós-implementação do gestor.',
  janelaIncompleta: 'Informe o início e o fim da janela.',
  janelaInvertida: 'O fim da janela precisa ser depois do início.',
  janelaLonga: 'A janela tem no máximo 72 horas.',
  riscoSoSobe: 'O risco só pode ser elevado para uma faixa acima da atual.',
  intervaloDoCalendario: 'Escolha um intervalo de até 92 dias.',
  // Spec 0026 (G0026-14): a conferência da janela pela tela e o registro completo.
  limiteDaConferencia: 'Muitas conferências seguidas. Espere um minuto e tente de novo.',
  conferenciaIndisponivel: 'Não foi possível conferir a janela agora. Tente de novo.',
  vinculoNaoEncontrado: 'Incidente ou problema não encontrado. Confira o número.',
  filtroDoCalendario: 'Confira os filtros do calendário.',
  // Traduções dos SQLSTATE das RPCs.
  semPermissao: 'Você não tem permissão para esta ação na mudança.',
  naoEncontrada: 'Mudança não encontrada.',
  conflitoDeVersao: 'A mudança foi alterada por outra pessoa. Atualize a página e tente de novo.',
  regraViolada: 'A mudança não atende às regras para esta ação no estado atual.',
  entradaInvalida: 'Confira os campos destacados.',
  semAprovadores: 'Um nível da aprovação ficou sem aprovador. Confira o dono do serviço e o grupo do CAB.',
  modeloNaoEncontrado: 'Modelo de mudança não encontrado.',
  // Spec 0027: a tela de configuração de mudanças.
  modeloAlterado: 'O modelo foi alterado por outra pessoa. Atualize a página e tente de novo.',
  congelamentoNaoEncontrado: 'Congelamento não encontrado. Ele pode ter sido removido.',
  congelamentoAlterado: 'O congelamento foi alterado por outra pessoa. Atualize a página e tente de novo.',
  congelamentoEncerrado: 'Congelamento encerrado não muda nem se remove.',
  congelamentoPeriodo: 'Confira o período: o fim precisa ser depois do início e estar no futuro.',
} as const;
