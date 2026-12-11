/**
 * Mensagens das notificações configuráveis (spec 0014), em pt-BR e num
 * lugar só (R17, RN-458). Nenhuma mensagem do banco chega à pessoa
 * (CTRL-045): o caso de uso troca o código do banco por uma destas.
 */
import type { MotivoDoModelo } from './modelos';
import type { MotivoDaRegra } from './regras';

export const MENSAGENS_DE_NOTIFICACOES = {
  modelo: {
    corpo_vazio: 'Escreva o texto da mensagem.',
    corpo_longo: 'O texto passou do limite de 20.000 caracteres.',
    assunto_longo: 'O assunto passou do limite de 200 caracteres.',
    assunto_obrigatorio: 'O e-mail precisa de assunto.',
    chave_malformada: 'Há uma variável sem abrir ou fechar as chaves {{ }}.',
    variavel_proibida: 'Esta variável não pode ser usada: o conteúdo interno nunca sai do FeedSM.',
    variavel_desconhecida: 'Há uma variável fora da lista. Use só as variáveis mostradas ao lado.',
    link_obrigatorio: 'Este e-mail precisa da variável {{link}}.',
  } satisfies Record<MotivoDoModelo, string>,
  regra: {
    nota_privada_destinatario: 'Aviso de nota privada só vai para quem atende: responsável, grupo ou coordenador.',
    nota_privada_email: 'Aviso de nota privada nunca vai por e-mail.',
    tarefa_filha_solicitante: 'Tarefa interna não avisa o solicitante nem o beneficiário.',
  } satisfies Record<MotivoDaRegra, string>,
  modeloNaoEncontrado: 'Este modelo não existe mais.',
  modeloSemFabrica: 'Este modelo não tem texto de fábrica para restaurar.',
  regraNaoEncontrada: 'Esta regra não existe mais.',
  conflito: 'Outra pessoa alterou esta configuração. Recarregue para ver a versão atual.',
} as const;
