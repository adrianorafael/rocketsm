/**
 * Textos da administração de pessoas e grupos (specs 0011 e 0012), em pt-BR, um por
 * situação (R17). As frases citadas pela documentação de produto seguem o
 * texto dela. Nenhuma mensagem do banco chega à pessoa (CTRL-045).
 */
import { LIMITES_DA_ADMINISTRACAO as L } from './tipos';

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

export const MENSAGENS_DE_ADMINISTRACAO = {
  semPermissao: 'Você não pode fazer esta mudança.',
  pessoaNaoEncontrada: 'Usuário não encontrado.',
  grupoNaoEncontrado: 'Grupo não encontrado.',
  conviteNaoEncontrado: 'Convite não encontrado.',
  itemNaoEncontrado: 'Item não encontrado.',
  registroNaoEncontrado: 'Pessoa ou registro não encontrado.',
  estruturaNaoEncontrada: 'Departamento ou localização não encontrado.',
  conflitoDeVersao: 'O cadastro mudou desde que você abriu. Atualize a página e tente de novo.',
  entradaInvalida: 'Confira os campos destacados.',
  recusadoPeloBanco: 'Não foi possível concluir. Atualize a página e tente de novo.',
  falhaDoBanco: 'O serviço está indisponível agora. Tente de novo em instantes.',
  nome: `Escreva um nome de 1 a ${L.nomeMaximo} caracteres.`,
  email: 'Informe um e-mail válido.',
  telefone: `O telefone tem até ${L.telefoneMaximo} caracteres.`,
  cargo: `O cargo tem até ${L.cargoMaximo} caracteres.`,
  descricao: `A descrição tem até ${L.descricaoMaximo} caracteres.`,
  fuso: 'Escolha um fuso horário da lista.',
  camposDaPessoa: 'Confira o fuso horário e escolha departamento, localização, gestor e grupos ativos.',
  nomeRepetido: 'Já existe um cadastro com este nome.',
  /** RF-321. */
  emailRepetido: 'Já existe um usuário com este e-mail',
  /** RF-324. */
  cicloDeGestores: 'Esta escolha cria um ciclo de gestores',
  gestorInativo: 'Escolha um gestor ativo.',
  /** RN-516. */
  auditorSemEscrita: 'O papel auditor não combina com agente, coordenador, gestor de mudanças nem administrador.',
  papelDesconhecido: 'Papel desconhecido.',
  /** RN-517. */
  ultimoAdministrador: 'A instalação precisa de pelo menos um administrador ativo',
  /** Painel 3.1. */
  confirmeOPapel: (papeis: readonly string[]) =>
    `Conceder ${papeis.join(' e ')} dá acesso amplo a dados de terceiros. Confirme para continuar.`,
  /** RN-510, divergência 6. */
  propriaSessao: 'Para encerrar as suas outras sessões, use Sair dos outros dispositivos',
  propriaConta: 'Você não pode desativar a própria conta.',
  /**
   * RN-042, RF-321. A frase da spec ("continuam com ela") fica sem gênero:
   * "2 registros continuam atribuídos a Letícia. Reatribuir agora?".
   */
  avisoDeDesativacao: (nome: string, registros: number, aprovacoes: number) => {
    const partes: string[] = [];
    if (registros > 0) partes.push(`${plural(registros, 'registro continua atribuído', 'registros continuam atribuídos')} a ${nome}`);
    if (aprovacoes > 0) partes.push(`${plural(aprovacoes, 'aprovação pendente continua', 'aprovações pendentes continuam')} com ${nome}`);
    return partes.length === 0 ? null : `${partes.join('; ')}. Reatribuir agora?`;
  },
  conviteEncerrado: 'Este convite já foi aceito ou cancelado.',
  conviteAceito: 'A pessoa já definiu a senha: desative a conta em vez de cancelar o convite.',
  /** RN-523, P-017. */
  hierarquia: 'O grupo pai precisa estar ativo e não pode ter pai; um grupo que já é pai não vira filho.',
  /** Painel 3.2. */
  finalidadeEmUso: 'A finalidade não muda depois que o grupo recebeu registros ou aprovações.',
  grupoInativo: 'O grupo está desativado e não recebe registros nem membros novos.',
  /** Spec 0031, C3: a recusa do lote de demonstração, sem citar o lote. */
  outroLote: 'A pessoa ou o grupo escolhido pertence a outro conjunto de dados.',
  /** Spec 0031, C1 (`28S01`). */
  explicacaoSensivel: 'Este registro é sensível e a explicação não está disponível para você.',
  confirmeORestrito: 'Grupo restrito limita quem vê os registros sensíveis. Confirme para continuar.',
  /** RN-520. */
  confirmeADesativacaoDoGrupo: (abertos: number) =>
    `${plural(abertos, 'registro aberto continua', 'registros abertos continuam')} no grupo e ${abertos === 1 ? 'fica visível' : 'ficam visíveis'} a quem já os atende. Confirme para desativar.`,
  canalSlack: 'Informe o id do canal do Slack (letras maiúsculas e números).',
  canalTeams: 'O canal do Teams se configura na tela de integrações.',
  /** RN-522. */
  coordenadorSemMarca: 'Só o administrador concede ou retira a marca de coordenador.',
  membroNaoEncontrado: 'A pessoa não é membro deste grupo.',
  pessoaInativa: 'A pessoa está desativada.',
  /** RF-330. */
  itemNaoSensivel: 'Este item não é sensível: o acesso segue os níveis dos grupos.',
  gruposSensiveis: `Escolha até ${L.gruposSensiveis} grupos de atendimento ativos.`,
  niveis: 'Escolha um nível para cada tipo de registro.',
  filtros: 'Filtros inválidos.',
  /** Spec 0012, RF-V08. */
  emailIgual: 'O novo e-mail é igual ao atual.',
  trocaDeEmailPedida: 'O link de confirmação vai para o novo e-mail. A troca vale quando a pessoa confirmar.',
  /** Spec 0012, RF-V09 (RN-504, divergências 5 e 6). */
  propriaMfa: 'Para trocar ou remover o seu segundo fator, use Segurança da conta.',
  mfaPedeSegundoFator: 'Confirme o seu segundo fator antes de redefinir o de outra pessoa.',
  mfaRedefinido: 'Os fatores da pessoa serão removidos e as sessões dela foram encerradas. No próximo acesso ela cadastra de novo.',
  // Reconferência da spec 0019 (PEND-226): desbloqueio do teto de códigos do segundo fator.
  propriaDesbloqueio: 'Outra pessoa da administração precisa desbloquear o seu segundo fator.',
  desbloqueioPedeSegundoFator: 'Confirme o seu segundo fator antes de desbloquear o de outra pessoa.',
  segundoFatorDesbloqueado: 'As tentativas de código da pessoa foram apagadas. Ela já pode digitar o código de novo.',
  /** Spec 0012, RF-V07 (RN-417, RN-511). */
  avisoDeRepasse: (repassadas: number, semSubstituto: number) => {
    const partes: string[] = [];
    if (repassadas > 0) partes.push(`${plural(repassadas, 'aprovação pendente foi repassada', 'aprovações pendentes foram repassadas')} ao substituto`);
    if (semSubstituto > 0) partes.push(`${plural(semSubstituto, 'aprovação ficou', 'aprovações ficaram')} sem substituto: escolha quem decide`);
    return partes.length === 0 ? null : `${partes.join('; ')}.`;
  },
  conviteNaoLiberado: 'Escolha convites da importação para liberar.',
  // Spec 0021 (RF-D20): a reautenticação das ações que dão ou tiram conta privilegiada.
  reautenticacaoSemFator:
    'Para esta ação, cadastre a verificação em duas etapas na sua conta. Depois do cadastro, estas ações ficam liberadas em 24 horas.',
  reautenticacaoFatorRecente: (liberadoEm: string) =>
    `Os fatores da verificação em duas etapas da sua conta mudaram há pouco. As ações que dão ou tiram acesso de administração ficam liberadas em ${liberadoEm}.`,
  reautenticacaoFatorRecenteSemData:
    'Os fatores da verificação em duas etapas da sua conta mudaram há pouco. As ações que dão ou tiram acesso de administração ficam liberadas 24 horas depois da última mudança.',
  reautenticacaoMaisDeUmFator:
    'A sua conta tem mais de um fator de verificação, ou um cadastro que não foi concluído. Por segurança, as ações que dão ou tiram acesso de administração ficam bloqueadas. Peça a outra pessoa da administração que redefina o seu segundo fator.',
  reautenticacaoExigida: 'Para esta ação, confirme o código do segundo fator.',
  // Spec 0021 (RF-D12): a ficha.
  nadaASalvar: 'Nada a salvar.',
  fichaSalva: 'Alterações salvas.',
  dadosSalvosPapeisNao: (motivo: string) => `Os dados foram salvos. Os papéis não: ${motivo}`,
  dadosSalvosEmailNao: (motivo: string) => `Os dados foram salvos. O e-mail não: ${motivo}`,
  papeisSalvosEmailNao: (motivo: string) => `Os papéis foram salvos. O e-mail não: ${motivo}`,
  dadosEPapeisSalvosEmailNao: (motivo: string) => `Os dados e os papéis foram salvos. O e-mail não: ${motivo}`,
  /** RF-D18. */
  emailRepetidoNoCampo: 'Já existe um usuário com este e-mail.',
  convitePendenteNoCampo: 'Já há um convite pendente para este e-mail. Reenvie ou cancele pela lista de usuários.',
  conviteEnviado: (nome: string) => `Convite enviado para ${nome}.`,
  cadastroCriado: (nome: string) => `Cadastro criado para ${nome}.`,
} as const;
