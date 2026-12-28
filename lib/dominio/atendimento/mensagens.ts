/**
 * Textos do console do atendimento (spec 0023 e a emenda do G1), em pt-BR e
 * sem travessão (R17). Nenhuma mensagem do banco chega à pessoa (CTRL-045):
 * o caso de uso troca o SQLSTATE por uma destas. Domínio puro, sem Zod.
 */

/** Hora `HH:MM` no fuso da instalação. */
function hora(instante: Date, fuso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(instante);
}

export const MENSAGENS_DO_ATENDIMENTO = {
  /** G0023-01. */
  categoriaSensivel: 'Esta categoria é sensível. Peça ao coordenador do grupo para reclassificar.',
  /** G0023-03. */
  assumirForaDoGrupo: (grupo: string, termo = 'incidente') => `Só quem é do grupo ${grupo} pode assumir este ${termo}. Nada mudou.`,
  /** G0023-07. */
  assumirSemGrupo: 'Atribua um grupo antes de assumir.',
  /** RF-Q22. */
  jaAssumido: (nome: string) => `Já assumido por ${nome}.`,
  assumido: (numero: string) => `${numero} agora é seu.`,
  jaResponsavel: 'Você já é o responsável por este registro.',
  /** RF-Q23 e G0023-08: com autor quando o último evento explica a versão nova; senão, só a hora. */
  conflito: (numero: string, quando: Date, autor: string | null, fuso: string) =>
    autor
      ? `${numero} foi alterado por ${autor} às ${hora(quando, fuso)}. Confira e tente de novo.`
      : `${numero} foi alterado às ${hora(quando, fuso)}. Confira e tente de novo.`,
  /** G0023-06. */
  semLeituraInterna: 'Você pode ver este incidente, mas não o atendimento interno.',
  slaIndisponivel: 'SLA não disponível para você',
  naoDisponivel: 'Não disponível',
  /** Divergência 15 (P-354). */
  notaDoEmRisco: 'Atualizado a cada passada do agendador; pode levar alguns minutos para aparecer.',
  /** Spec 0024, leva B1. */
  registroSemPermissao: 'Você só registra incidente para um grupo que atende. Nada foi gravado.',
  causaFalhou: 'Incidente registrado, mas a mudança não foi vinculada.',
  erroConhecidoVinculado: 'Artigo vinculado ao incidente.',
  aprovacoesFalharam: 'Não foi possível carregar as aprovações agora. Tente de novo em instantes.',
  semAprovacoes: 'Nenhuma aprovação neste registro.',
  copiaIncluida: 'Pessoa incluída em cópia.',
  filhosSemPermissao: 'Só quem atende o incidente pai age nos filhos.',
  filhosRespondidos: (respondidos: number, recusados: number) =>
    `Resposta enviada a ${respondidos} ${respondidos === 1 ? 'filho' : 'filhos'}.${recusados > 0 ? ` ${recusados} ${recusados === 1 ? 'restrito ficou' : 'restritos ficaram'} de fora.` : ''}`,
  filhosResolvidos: (resolvidos: number, recusados: number) =>
    `${resolvidos} ${resolvidos === 1 ? 'filho resolvido' : 'filhos resolvidos'}.${recusados > 0 ? ` ${recusados} ${recusados === 1 ? 'ficou aberto' : 'ficaram abertos'} (restrito, sem categoria, com tarefa aberta ou grave sem problema): trate pelo próprio registro.` : ''}`,
  filhosVersao: 'O incidente pai mudou desde que você abriu a página. Atualize e tente de novo.',
  filhosRespostaInvalida: 'Escreva a resposta, com até 20.000 caracteres.',
  filhosPaiAberto: 'Resolva o incidente pai antes de resolver os filhos.',
  filhosRecusados: 'Os filhos não puderam ser alterados. Atualize a página.',
  filhosDemais: 'Este incidente tem mais de 100 filhos abertos. Trate os filhos em partes, pelos próprios registros.',
  copiaJaIncluida: 'Essa pessoa já está em cópia.',
  copiaRetirada: 'Pessoa retirada da cópia.',
  copiaSemPermissao: 'Só quem atende este incidente muda as pessoas em cópia.',
  copiaNaoEncontrada: 'O incidente ou a pessoa em cópia não foi encontrado. Atualize a página.',
  copiaOutroLote: 'Essa pessoa não pode acompanhar este incidente.',
  copiaPessoaInvalida: 'Escolha uma pessoa ativa da lista.',
  copiaTeto: 'Este incidente já tem 10 pessoas em cópia. Retire alguém antes de incluir outra.',
  copiaRecusada: 'Este incidente não aceita pessoas em cópia: ele é restrito ou já foi encerrado.',
  assumirNaoMembro: (grupo: string) => `Você não faz parte do grupo ${grupo} e não pode assumir este incidente. Nada mudou.`,
  assumirEncerrado: 'Este incidente está encerrado e não pode ser assumido.',
  semResponsavel: 'O responsável mudou: o registro está sem responsável. Confira e assuma de novo.',
  confirmarTomada: (nome: string) => `Este registro está com ${nome}. Assumir mesmo assim?`,
  /** Spec 0024, leva A1 (RF-IN01 a RF-IN09). */
  originalNaoEncontrado: 'Não encontramos um incidente com esse número.',
  duplicadoRecusado: 'O banco recusou: o original precisa estar aberto ou resolvido, sem cadeia de duplicados, e este incidente precisa estar aberto.',
  duplicadoSemPermissao: 'Você não pode fechar este incidente como duplicado. Nada mudou.',
  duplicadoReaberto: 'Incidente reaberto só o coordenador do grupo fecha como duplicado. Nada mudou.',
  duplicadoFechado: (numero: string, original: string, tarefas: number) =>
    `${numero} foi fechado como duplicado de ${original}.${tarefas === 0 ? '' : ` ${tarefas} tarefa(s) cancelada(s).`}`,
  cancelarReaberto: 'Incidente reaberto só o coordenador do grupo ou o administrador cancela. Nada mudou.',
  escritasDemais: 'Muitas gravações em pouco tempo. Espere um minuto e tente de novo.',
  limiteIndisponivel: 'Não foi possível gravar agora. Tente de novo em alguns segundos.',
  notaNaoSeAltera: 'Esta nota não pode mais ser alterada: o prazo do autor passou, o registro foi encerrado ou é a nota de solução. Escreva uma nota nova.',
  notaNaoEncontrada: 'A nota não existe mais ou não é sua. Atualize a página.',
  notaEditada: 'Nota editada.',
  notaExcluida: 'Nota excluída.',
  vinculoNaoEncontrado: 'O vínculo não existe mais. Atualize a página.',
  vinculoNaoSeDesfaz: 'Este vínculo não se desfaz: o duplicado já foi fechado, ou o incidente grave precisa manter o problema.',
  vinculoCriado: (numero: string) => `Vínculo com ${numero} criado.`,
  vinculoDesfeito: 'Vínculo desfeito.',
  destinoNaoEncontrado: 'Não encontramos um registro com esse número.',
  tenteDeNovo: 'Outra gravação estava em andamento. Tente de novo.',
  /** RF-Q13. */
  foraDoGrupo: 'Você não faz parte deste grupo.',
  /** Spec 0028, RF-RA26: o conjunto cancelável mudou desde que o diálogo abriu. */
  pedidoMudou: 'Os itens deste pedido mudaram. Confira a lista e tente de novo. Nada mudou.',
  /** Spec 0028, E2. */
  pedidoOcupado: 'Outra pessoa estava gravando este pedido. Tente de novo.',
  esperaSemPerguntaDoItem: 'O item está em espera. A pergunta ao solicitante não foi enviada; o texto continua abaixo para enviar de novo.',
  respostaEmItemEncerrado: 'O item está encerrado: a resposta ao solicitante não está disponível.',
  /** RF-Q05. */
  emConstrucao: 'Esta página chega na próxima versão.',
  /** Divergência 11 (CT-Q17). */
  esperaSemPergunta: 'O incidente está em espera. A pergunta ao solicitante não foi enviada; o texto continua abaixo para enviar de novo.',
  /** Divergência 12 (CT-Q17). */
  categoriaSemResolucao: (motivo: string) => `A categoria foi gravada. O incidente não foi resolvido: ${motivo}`,
  nadaMudou: 'Nada mudou.',
  classificado: 'Alterações salvas.',
  /** Divergência 13. */
  foiParaOutroGrupo: (numero: string, grupo: string) => `${numero} foi para ${grupo}.`,
  respostaEmEncerrado: 'O incidente está encerrado: a resposta ao solicitante não está disponível.',
  falhaDaLeitura: 'Não foi possível carregar agora. Tente de novo em instantes.',
  falhaDaFila: 'Não foi possível carregar a fila. Os filtros foram mantidos.',
  /** Spec 0024, B2 (TELA-119): o ajuste fora da matriz é do coordenador. */
  ajusteSemPermissao: 'Só o coordenador do grupo pode ajustar a prioridade fora da matriz. Altere o impacto ou a urgência, ou peça ao coordenador.',
  ajusteIgualACalculada: 'A prioridade escolhida é a calculada. Escolha outra ou feche o diálogo.',
  prioridadeAjustada: (p: string) => `Prioridade ajustada para ${p}.`,
  prioridadeDeVolta: (p: string) => `A prioridade voltou à calculada: ${p}.`,
  impactoEUrgenciaSalvos: (p: string) => `Impacto e urgência salvos. Prioridade ${p}.`,
  acaoEmEncerrado: 'O incidente não está aberto. Nada mudou.',
  /** TELA-120. */
  escaladoFuncional: (nivel: string) => `Escalado para ${nivel}.`,
  escaladoHierarquico: (avisados: number) =>
    avisados === 0 ? 'Escalado para a coordenação. Ninguém além de você coordena o grupo.' : `Escalado para a coordenação. ${avisados === 1 ? '1 pessoa foi avisada' : `${avisados} pessoas foram avisadas`}.`,
  escaladoSaiuDoAlcance: 'Escalado. O incidente foi para outro grupo e saiu da sua fila.',
  escalarSemPermissao: 'Só quem é do grupo do incidente pode escalar. Nada mudou.',
  escalarRecusado: 'O escalonamento não foi aceito: registro sensível segue pela reatribuição, e o grupo do hierárquico precisa de coordenador.',
  destinoInvalido: 'Este grupo não atende incidentes. Escolha outro.',
  muitosEscalonamentos: 'Muitos escalonamentos. Tente daqui a pouco.',
  /** TELA-122. */
  graveDeclarado: 'Incidente grave declarado. A coordenação e a administração foram avisadas.',
  graveRetirado: 'A marca de incidente grave foi retirada.',
  graveSemPermissao: 'Só o coordenador do grupo pode declarar ou retirar o incidente grave.',
  graveForaDaFaixa: 'Só P1 e P2 podem ser incidente grave, e um P1 não deixa de ser grave.',
  graveSemProblemaAoResolver: 'Vincule um problema ou peça ao coordenador para justificar o encerramento sem análise de causa.',
  justificado: 'Justificativa salva. O incidente pode ser resolvido sem problema vinculado.',
} as const;
