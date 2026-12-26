/**
 * Textos da configuração da instalação e do processo (spec 0013), em pt-BR,
 * um por situação (R17). As frases citadas pela documentação de produto
 * seguem o texto dela. Nenhuma mensagem do banco chega à pessoa (CTRL-045).
 */
import { LIMITES_DA_CONFIGURACAO as L } from './tipos';

export const MENSAGENS_DA_CONFIGURACAO = {
  semPermissao: 'Você não pode fazer esta mudança.',
  naoEncontrado: 'Item de configuração não encontrado.',
  grupoNaoEncontrado: 'Grupo não encontrado.',
  /** RN-533 b. */
  conflitoDeVersao: 'Outra pessoa alterou esta configuração. Recarregue para ver a versão atual.',
  entradaInvalida: 'Confira os campos destacados.',
  recusadoPeloBanco: 'Não foi possível concluir. Atualize a página e tente de novo.',
  falhaDoBanco: 'O serviço está indisponível agora. Tente de novo em instantes.',
  parametroDesconhecido: 'Parâmetro desconhecido.',
  faixa: (minimo: number, maximo: number) => `Informe um número inteiro de ${minimo} a ${maximo}.`,
  /** Painel de administração 3.11. */
  anexoMaximo: 'O máximo permitido é 25 MB',
  listaDeTipos: `Informe de 1 a ${L.tiposDeAnexo} tipos MIME diferentes, como application/pdf.`,
  tipoAtivo: 'Tipos de conteúdo ativo (HTML, SVG, JavaScript, executável) não podem ser anexados.',
  fuso: 'Escolha um fuso horário da lista.',
  /** RF-350. */
  matrizIncompleta: 'Preencha as nove combinações de impacto e urgência com uma prioridade de P1 a P4.',
  rotulo: (maximo: number) => `Escreva um rótulo de 1 a ${maximo} caracteres.`,
  textoAte: (maximo: number) => `O texto tem até ${maximo} caracteres.`,
  codigo: 'O código tem de 3 a 60 letras minúsculas, números ou sublinhado, começando por letra.',
  codigoRepetido: 'Já existe um código com este nome.',
  codigoDeSistema: 'Este código é usado pelo sistema e não pode ser desativado.',
  tipoNaoMuda: 'O tipo não muda depois de criado.',
  ordem: `A ordem vai de 0 a ${L.ordemMaxima}.`,
  motivoRepetido: 'Já existe um motivo com este rótulo para o tipo.',
  /** Painel de administração 3.6. */
  profundidade: 'A categoria pode ter no máximo três níveis',
  cicloDeCategoria: 'Esta escolha põe a categoria dentro dela mesma.',
  paiDeOutroTipo: 'A categoria pai precisa ser do mesmo tipo de registro.',
  paiInativo: 'Escolha uma categoria pai ativa.',
  paiInexistente: 'Categoria pai não encontrada.',
  /** Divergência 16. */
  filhaAtiva: 'Desative as subcategorias antes',
  grupoSensivel: 'Categoria sensível precisa de um grupo de atendimento ativo.',
  nomeRepetido: 'Já existe um cadastro com este nome.',
  /** Spec 0031, C3: a recusa do lote de demonstração, sem citar o lote. */
  outroLote: 'A pessoa ou o grupo escolhido pertence a outro conjunto de dados.',
  /** RN-028: o banco recusa um ou outro com o mesmo código. */
  grupoOuDono: 'Escolha um grupo de atendimento ativo como grupo de suporte e uma pessoa ativa como dona do serviço.',
  sistemas: `Informe até ${L.sistemas} sistemas, cada um de 1 a ${L.sistema} caracteres, sem repetir.`,
  itemDesconhecido: 'Item do checklist desconhecido.',
  /** RF-353. */
  checklistIncompleto: 'Conclua todos os itens do checklist antes de marcar o go-live.',
  urlDoTeams: 'Cole a URL https do fluxo do Teams, sem usuário, senha nem endereço interno.',
  /** Spec 0016 (RF-Y05, PEND-095): o nome resolve para a rede interna. */
  teamsInterno: 'Este endereço aponta para uma rede interna e não pode receber mensagens.',
  /** Spec 0016 (RF-Y05): o nome não resolve. */
  teamsSemResposta: 'Não foi possível encontrar este endereço. Confira o nome e tente de novo.',
  /** Spec 0016 (RF-Y04). */
  eventosDoCanal: 'Escolha só eventos da lista.',
  /** Spec 0016 (RF-Y04): o banco recusa os eventos de grupo sem o canal do Teams. */
  grupoSemCanal: 'Ligue o canal do Teams do grupo antes de escolher os eventos.',
  /** RF-341: "terminado em 9F2A". */
  terminadoEm: (final: string) => `terminado em ${final}`,
  cifragemIndisponivel: 'A chave de cifragem das integrações não está configurada.',
  /** Spec 0033: as recusas do SLA e dos calendários (23514, 23505, 40P01 e 55P03). */
  regraDoSla: 'A gravação foi recusada: confira se o calendário tem expediente e comporta a maior meta, se as faixas não se sobrepõem e se o calendário não está inativo ou em uso por uma definição ativa.',
  slaRepetido: 'Já existe uma definição ativa para este tipo, métrica e prioridade.',
  padraoJaCarregado: 'O padrão só é carregado com a lista de definições vazia.',
  tenteDeNovo: 'Outra gravação do SLA estava em andamento. Tente de novo.',
} as const;
