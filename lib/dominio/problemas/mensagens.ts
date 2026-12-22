/**
 * Mensagens do problema em pt-BR (spec 0009; R17, CTRL-045): as guardas, as
 * entradas e as traduções do SQLSTATE das RPCs moram aqui. Nenhuma
 * mensagem do banco chega à pessoa.
 */
export const MENSAGENS_DE_PROBLEMA = {
  semServico: 'Informe o serviço afetado para começar a análise.',
  semCausaRaiz: 'Descreva a causa raiz para avançar.',
  semContorno: 'Descreva a solução de contorno antes de registrar o erro conhecido.',
  semArtigo: 'Vincule o artigo de erro conhecido publicado deste problema.',
  semSolucao: 'Descreva a solução definitiva (30 caracteres ou mais) para resolver.',
  semEvidencia: 'Vincule a mudança que resolveu, fechada com sucesso, ou justifique a correção sem mudança.',
  tarefasAbertas: 'Conclua ou cancele as tarefas do problema antes de resolver.',
  emObservacao: 'O problema está em observação por 10 dias úteis. Justifique o fechamento antecipado.',
  // Traduções dos SQLSTATE das RPCs.
  semPermissao: 'Você não tem permissão para esta ação no problema.',
  naoEncontrado: 'Problema ou incidente não encontrado.',
  conflitoDeVersao: 'O problema foi alterado por outra pessoa. Atualize a página e tente de novo.',
  regraViolada: 'O problema não atende às regras para esta ação no estado atual.',
  entradaInvalida: 'Confira os campos destacados.',
  incidenteJaVinculado: 'Um dos incidentes já está ligado a outro problema.',
  artigoInvalido: 'O artigo escolhido não é o erro conhecido deste problema.',
  // Spec 0027: as telas do atendimento.
  misturaDeDemonstracao: 'Registro de demonstração não se liga a registro real.',
  tituloDoRestrito: 'O incidente é restrito: escreva o título do problema.',
  mudancaNaoEncontrada: 'Mudança não encontrada.',
  registroNaoEncontrado: 'Registro não encontrado. Confira o número.',
  numeroDeOutroTipo: 'Confira o número: o vínculo pede outro tipo de registro.',
  restritoSemErroConhecido: 'Problema restrito não gera artigo de erro conhecido.',
  publicarSoCoordenador: 'Só o coordenador do grupo publica e registra o erro conhecido.',
  publicarEstado: 'O erro conhecido é registrado com a causa identificada.',
  publicarSemContorno: 'Descreva a solução de contorno no problema antes de publicar.',
  publicarSemPermissao: 'Complete a categoria do artigo: você só publica onde pode escrever na categoria.',
  publicarVisibilidade: 'Só o artigo interno é publicado por aqui.',
  publicadoSemRegistro: 'O artigo foi publicado, mas o erro conhecido não foi registrado. Tente "Registrar erro conhecido".',
  artigoNaoEncontrado: 'Artigo não encontrado.',
} as const;
