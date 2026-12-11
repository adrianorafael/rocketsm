/**
 * Mensagens das notificações configuráveis (spec 0014), em pt-BR e num
 * lugar só (R17, RN-458). Nenhuma mensagem do banco chega à pessoa
 * (CTRL-045): o caso de uso troca o código do banco por uma destas.
 */
import type { MotivoDoModelo } from './modelos';
import type { MotivoDaRegra } from './regras';
import type { MotivoDasCondicoes } from './alcance';

export const MENSAGENS_DE_NOTIFICACOES = {
  modelo: {
    corpo_vazio: 'Escreva o texto da mensagem.',
    corpo_longo: 'O texto passou do limite de 20.000 caracteres.',
    assunto_longo: 'O assunto passou do limite de 200 caracteres.',
    assunto_obrigatorio: 'O e-mail precisa de assunto.',
    chave_malformada: 'Há uma variável sem abrir ou fechar as chaves {{ }}.',
    variavel_proibida: 'Variável não permitida para este destinatário.',
    variavel_desconhecida: 'Variável inexistente. Use uma das variáveis da lista.',
    link_obrigatorio: 'Este e-mail precisa da variável {{link}}.',
  } satisfies Record<MotivoDoModelo, string>,
  regra: {
    nota_privada_destinatario: 'Aviso de nota privada só vai para quem atende: responsável, grupo ou coordenador.',
    nota_privada_email: 'Aviso de nota privada nunca vai por e-mail.',
    tarefa_filha_solicitante: 'Tarefa interna não avisa o solicitante nem o beneficiário.',
  } satisfies Record<MotivoDaRegra, string>,
  /** Spec 0017 (RF-Z04): as condições da regra. */
  condicoes: {
    formato: 'As condições da regra estão num formato inválido.',
    chave_desconhecida: 'Use só prioridade, grupo, serviço ou item de catálogo como condição.',
    lista_vazia: 'Escolha ao menos um valor em cada condição usada.',
    lista_longa: 'Cada condição aceita até 50 valores.',
    valor_invalido: 'Escolha os valores das condições na lista.',
  } satisfies Record<MotivoDasCondicoes, string>,
  /** Spec 0017 (RF-Z07): pessoa ou grupo que não existe mais, ou listas longas. */
  alcanceInvalido: 'Confira as pessoas e os grupos escolhidos: algum não existe mais ou a lista passou do limite.',
  /** Spec 0017 (RF-Z09). */
  testeSemEmail: 'Este modelo não é de e-mail, ou o seu perfil não tem e-mail para receber o teste.',
  testeEnviado: 'O teste vai para o seu e-mail nos próximos minutos.',
  limiteDeTeste: 'Você já enviou 5 testes na última hora. Tente de novo mais tarde.',
  /** Spec 0017 (RF-Z11). */
  envioNaoEncontrado: 'Este envio não existe mais.',
  envioNaoReenviavel: 'Só um envio que falhou pode ser tentado de novo.',
  modeloNaoEncontrado: 'Este modelo não existe mais.',
  modeloSemFabrica: 'Este modelo não tem texto de fábrica para restaurar.',
  regraNaoEncontrada: 'Esta regra não existe mais.',
  conflito: 'Outra pessoa alterou esta configuração. Recarregue para ver a versão atual.',
  semPermissao: 'Você não pode fazer esta mudança.',
  entradaInvalida: 'Confira os campos destacados.',
  recusado: 'Não foi possível concluir. Atualize a página e tente de novo.',
} as const;
