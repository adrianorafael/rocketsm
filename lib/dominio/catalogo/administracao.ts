/**
 * Regras puras da administração do catálogo (spec 0032), sem Zod: as telas
 * do editor são Client Components. A lista de ícones e a regra do slug têm a
 * mesma forma no banco (`privado.icones_de_categoria` e `salvar_portal`);
 * `tests/unit/catalogo-administracao.test.ts` compara as duas portas.
 */

/** Ícones aceitos na categoria do catálogo (um subconjunto de `ICONES`). */
export const ICONES_DE_CATEGORIA = [
  'inbox',
  'laptop',
  'monitor',
  'wifi',
  'key-round',
  'lock',
  'users',
  'mail',
  'package',
  'wrench',
  'settings',
  'shield-check',
  'shopping-cart',
  'book-open',
  'ticket',
  'message-square',
  'folder-open',
  'bell',
  'clock',
  'user-check',
] as const

export type IconeDeCategoria = (typeof ICONES_DE_CATEGORIA)[number]

/** Rótulo de cada ícone na seleção da categoria. */
export const ROTULOS_DOS_ICONES: Record<IconeDeCategoria, string> = {
  inbox: 'Caixa de entrada',
  laptop: 'Notebook',
  monitor: 'Monitor',
  wifi: 'Rede',
  'key-round': 'Chave',
  lock: 'Cadeado',
  users: 'Pessoas',
  mail: 'E-mail',
  package: 'Pacote',
  wrench: 'Ferramenta',
  settings: 'Configuração',
  'shield-check': 'Segurança',
  'shopping-cart': 'Compras',
  'book-open': 'Livro',
  ticket: 'Chamado',
  'message-square': 'Mensagem',
  'folder-open': 'Pasta',
  bell: 'Sino',
  clock: 'Relógio',
  'user-check': 'Acesso de pessoa',
}

export function iconeDeCategoria(valor: string | null | undefined): IconeDeCategoria | null {
  return (ICONES_DE_CATEGORIA as readonly string[]).includes(valor ?? '') ? (valor as IconeDeCategoria) : null
}

/** Slug reservado: `/administracao/portais/novo` é a tela de criação (C9). */
export const SLUG_RESERVADO = 'novo'
export const TAMANHO_MAXIMO_DO_SLUG = 60

/** Slug em kebab-case, até 60 caracteres, diferente de `novo`. */
export function slugDoPortalValido(slug: string): boolean {
  return (
    slug.length > 0 &&
    slug.length <= TAMANHO_MAXIMO_DO_SLUG &&
    /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) &&
    slug !== SLUG_RESERVADO
  )
}

/** Sugestão de slug a partir do nome do portal (sem acento, minúsculas, hífens). */
export function slugSugerido(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, TAMANHO_MAXIMO_DO_SLUG)
    .replace(/-+$/g, '')
}

/** Os textos das telas do catálogo (CTRL-045: nenhuma mensagem do banco chega à tela). */
export const MENSAGENS_DO_CATALOGO = {
  semPermissao: 'Você não tem permissão para esta ação.',
  naoEncontrado: 'Não encontramos o que você procurava. Atualize a página.',
  conflitoDeVersao: 'Alguém alterou enquanto você editava. Atualize e refaça.',
  entradaInvalida: 'Confira os campos destacados.',
  tenteDeNovo: 'Outra alteração estava em andamento. Tente de novo.',
  recusado: 'O banco recusou a alteração. Confira os dados e tente de novo.',
  falhaDaLeitura: 'Não foi possível carregar agora. Tente de novo em instantes.',
} as const

const RECUSAS: Record<string, string> = {
  chave: 'A tela enviou um campo desconhecido. Atualize a página.',
  // Spec 0032, seção 17 (entrega B).
  cor: MENSAGENS_DA_COR.formato,
  contraste: MENSAGENS_DA_COR.contraste,
  texto: 'O texto de boas-vindas tem até 1.000 caracteres, sem caracteres de controle.',
  icone: 'Escolha um ícone da lista.',
  portal_fixo: 'O portal de uma categoria não muda depois de criada.',
  publico: 'Com "Grupos escolhidos", inclua ao menos um grupo (até 200).',
  acesso: 'Com "Grupos escolhidos", inclua ao menos um grupo (até 200).',
  grupos_sensiveis: 'A lista de grupos com acesso sensível aceita até 50 grupos.',
  direcao: 'Direção desconhecida.',
  variaveis: 'Alguma pergunta está fora do formato. Confira os nomes técnicos.',
  nome_repetido: 'Dois campos usam o mesmo nome técnico.',
  niveis: 'Um item aceita até 10 níveis de aprovação.',
  nivel: 'Cada nível precisa ter de 1 a 20 regras.',
  modo: 'Escolha "Todos aprovam" ou "Qualquer um aprova".',
  prazo: 'O prazo do nível vai de 1 a 720 horas.',
  regra: 'Complete cada regra: o tipo e, quando pedido, o grupo, a pessoa ou o serviço.',
  etapas: 'Cada etapa precisa de ao menos uma tarefa, numeradas em sequência (até 50 etapas e 100 tarefas).',
  condicao: 'A condição de uma tarefa está incompleta.',
  etapa: 'Uma tarefa não pertence a este modelo. Atualize a página.',
  slug: 'O endereço usa letras minúsculas, números e hífens (até 60), e não pode ser "novo".',
  categoria: 'Escolha uma categoria do mesmo ambiente (real ou de demonstração).',
  lote: 'Dado real e dado de demonstração não se misturam: escolha opções do mesmo ambiente.',
  grupo: 'Um dos grupos está inativo ou não serve para esta função.',
  restrito: 'Item sensível precisa de um grupo restrito.',
  modelo: 'O modelo de tarefas escolhido está inativo.',
  publico_restrito: '"Visível sem login" não combina com "Grupos escolhidos": quem vê restrito nunca é público.',
  publico_sem_publicar: 'Publique o item antes de torná-lo visível sem login.',
  confirmacao_publico: 'Confirme que o conteúdo passará a ser visível sem login.',
  confirmacao_todos: 'Confirme a troca de "Grupos escolhidos" para todos.',
  confirmacao_sem_aprovacao: 'Confirme que o item ficará sem aprovação.',
  sem_rascunho: 'Não há rascunho para publicar.',
  pessoa: 'A pessoa escolhida está inativa.',
  servico: 'O serviço escolhido está inativo.',
  padrao: 'O portal padrão precisa ser real e ativo, e só deixa de ser padrão quando outro portal for marcado.',
  slug_antigo: 'Esse endereço já foi de outro portal e continua redirecionando para ele.',
  portal: 'Portal não encontrado. Atualize a página.',
  item: 'Item não encontrado. Atualize a página.',
}

const REQUISITOS: Record<string, string> = {
  categoria: 'uma categoria ativa',
  grupo_padrao: 'um grupo padrão ativo de atendimento',
  formulario: 'um formulário publicado (pode ser sem perguntas)',
  restrito: 'um grupo restrito, por ser sensível',
}

/** O que falta para publicar, numa frase ("Para publicar, falta: ..."). */
export function mensagemDosRequisitos(faltas: readonly string[]): string {
  const itens = faltas.map((f) => REQUISITOS[f] ?? f)
  return `Para publicar, falta: ${itens.join('; ')}.`
}

/**
 * Traduz a recusa do banco pelo SQLSTATE e pelo código do `detail` (seção 15
 * da spec 0032). Devolve `null` para o que não é recusa conhecida.
 */
export function mensagemDaRecusaDoCatalogo(estado: string, detalhe: string | null | undefined): string | null {
  const d = detalhe ?? ''
  if (estado === '42501') return MENSAGENS_DO_CATALOGO.semPermissao
  if (estado === '40001') return MENSAGENS_DO_CATALOGO.conflitoDeVersao
  if (estado === '40P01' || estado === '55P03') return MENSAGENS_DO_CATALOGO.tenteDeNovo
  if (estado === 'P0002') return MENSAGENS_DO_CATALOGO.naoEncontrado
  if (d.startsWith('requisitos:')) return mensagemDosRequisitos(d.slice('requisitos:'.length).split(','))
  if (d.startsWith('definicao:')) {
    const [, posicao] = d.split(':')
    return `O formulário tem um problema na pergunta ${posicao}. Corrija antes de publicar.`
  }
  if (estado === '23505') return d === 'slug_antigo' ? 'Esse endereço já foi de outro portal e continua redirecionando para ele.' : d === 'slug' ? 'Esse endereço já é de outro portal.' : MENSAGENS_DO_CATALOGO.tenteDeNovo
  if (estado === '22023' || estado === '23514') return RECUSAS[d] ?? (estado === '22023' ? MENSAGENS_DO_CATALOGO.entradaInvalida : MENSAGENS_DO_CATALOGO.recusado)
  return null
}
import { MENSAGENS_DA_COR } from './marca'
