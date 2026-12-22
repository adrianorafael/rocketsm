/**
 * Textos das recusas dos registros (spec 0004), em pt-BR, uma por situação
 * (R17). As frases citadas por regra de negócio seguem o texto da regra.
 * Nenhuma mensagem do banco chega à pessoa (CTRL-045): a porta de entrada
 * troca o erro técnico por uma destas.
 */
export const MENSAGENS_DE_TRANSICAO = {
  /** RF-081: "Transição de novo para fechado não permitida". */
  transicaoInvalida: (de: string | null, para: string) =>
    de === null ? `O registro não pode nascer em ${para}.` : `Transição de ${de} para ${para} não permitida.`,
  semPermissao: 'Você não pode fazer esta mudança neste registro.',
  /** RN-005. */
  grupoObrigatorio: 'Escolha o grupo atribuído antes de iniciar o atendimento.',
  motivoDeEspera: 'Escolha o motivo da espera.',
  notaObrigatoria: 'Escreva uma nota com o motivo.',
  motivoDeCancelamento: 'Escolha o motivo do cancelamento.',
  /** RN-162. */
  codigoESolucao: 'Escolha o código de fechamento e escreva a solução com pelo menos 20 caracteres.',
  /** RN-155. */
  categoriaObrigatoria: 'Escolha a categoria antes de resolver o incidente.',
  /** RN-160. */
  filhasAbertasAoResolver: 'Conclua ou cancele as tarefas abertas antes de resolver.',
  filhasAbertasAoConcluir: 'Conclua ou cancele as tarefas abertas antes de concluir.',
  /** RN-177. */
  graveSemProblema: 'Vincule um problema ou peça ao coordenador para justificar o encerramento sem análise de causa.',
  /** RN-162. */
  contornoSemProblema: 'Vincule o incidente a um problema para usar a solução de contorno.',
  /** RN-012. */
  prazoDeReaberturaEsgotado: 'O prazo para reabrir terminou. Abra uma nova solicitação.',
  /** RN-123. */
  paiEncerrado: 'O registro pai está encerrado: a tarefa não pode ser reaberta.',
  /** RN-024. */
  duplicadoSemOriginal: 'Para fechar como duplicado, vincule ao registro original, aberto e do mesmo tipo.',
} as const;

/** Recusas dos casos de uso que não são transição. */
export const MENSAGENS_DE_REGISTRO = {
  naoEncontrado: 'Você não tem acesso a este registro.',
  conflitoDeVersao: 'Outra pessoa alterou este registro. Revise as mudanças e salve de novo.',
  entradaInvalida: 'Confira os campos destacados.',
  falhaDoBanco: 'Não foi possível salvar agora. Tente de novo em instantes.',
  recusadoPeloBanco: 'O registro não aceitou esta mudança. Atualize a página e tente de novo.',
  /** RN-011. */
  notaPublicaEmEncerrado: 'Este registro está encerrado. Reabra, quando permitido, ou abra um novo registro.',
  /** RN-368. */
  notaPublicaEmTarefa: 'Tarefas só têm notas privadas.',
  /** RN-351. */
  notaPrivadaSemAcesso: 'Só quem atende o registro escreve nota privada.',
  /** RF-163. */
  paiNaoAceitaTarefa: 'Este registro não aceita tarefa nova.',
  tipoDeTarefaErrado: 'Este tipo de tarefa não pertence a este registro.',
  faseObrigatoria: 'Escolha a fase da tarefa de mudança.',
  /** RN-006, RN-007. */
  responsavelForaDoGrupo: 'O responsável precisa ser membro do grupo atribuído.',
  /** RN-008. */
  motivoDeReatribuicao: 'Escreva o motivo da troca de grupo.',
  semMudancaDeAtribuicao: 'Nada mudou na atribuição.',
  /** RN-165, RN-166. */
  soOSolicitante: 'Só quem abriu o incidente pode confirmar a solução.',
  incidenteNaoResolvido: 'O incidente não está resolvido.',
} as const;

/** Recusas de vínculo (RN-020, RN-025, RN-027). */
export const MENSAGENS_DE_VINCULO = {
  consigoMesmo: 'Um registro não se vincula a ele mesmo.',
  demonstracaoComReal: 'Registro de demonstração não se vincula a registro real.',
  causadoPor: 'O vínculo Causado por liga um incidente a uma mudança ou a um problema, e um problema a uma mudança.',
  /** RN-021. */
  umProblemaPorIncidente: 'Este incidente já está vinculado a um problema. Desfaça o vínculo atual antes de vincular outro problema.',
  /** RN-020. */
  resolve: 'O vínculo Resolve só liga uma mudança a um problema.',
  mesmoTipo: 'Este vínculo só liga registros do mesmo tipo.',
  originalEncerrado: 'O registro original está encerrado.',
  /** Spec 0024, RF-IN05 e RF-IN02: as mesmas recusas do banco. */
  duplicadoSoAberto: 'Só um registro aberto vira duplicado.',
  jaDuplicado: 'Este registro já é duplicado de outro.',
  semCadeia: 'O original não pode ser ele mesmo um duplicado.',
  mudancaNaoCausa: 'Só uma mudança em implementação, em revisão ou fechada pode ter causado o incidente.',
  /** RN-027. */
  ciclo: 'Este vínculo criaria um ciclo entre os registros.',
  jaTemPai: 'Este registro já tem um registro pai.',
  semNeto: 'Um registro filho não pode ter filhos, e um registro pai não pode ser filho.',
  repetido: 'Este vínculo já existe.',
} as const;
