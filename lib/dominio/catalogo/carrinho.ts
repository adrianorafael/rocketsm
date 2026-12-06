/**
 * Carrinho do portal (spec 0007: RF-C06 a RF-C10; RN-068 a RN-075, RN-081,
 * RN-096, P-044). Domínio puro (SD-005).
 *
 * O banco repete cada regra (gatilho `trg_itens_carrinho_limite`,
 * `privado.motivo_indisponivel` e a submissão), porque quem tem sessão grava
 * em `itens_carrinho` pela Data API. Aqui a regra recusa antes de gravar, com
 * a mensagem em pt-BR.
 */
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';

/** RN-070, P-044. */
export const LIMITE_DO_CARRINHO = { linhas: 20, itens: 50 } as const;
/** RN-081: beneficiários de uma linha por pessoa. */
export const MAXIMO_DE_BENEFICIARIOS = 25;

/** Mensagens do carrinho (R17), num só lugar. */
export const MENSAGENS_DO_CARRINHO = {
  limite: 'O carrinho aceita até 20 linhas ou 50 itens. Envie este pedido e comece outro.',
  semBeneficiario: 'Escolha para quem é o pedido.',
  beneficiariosDemais: 'Uma linha aceita até 25 pessoas. Divida em outra linha.',
  beneficiarioRepetido: 'A mesma pessoa aparece duas vezes na linha.',
  umBeneficiario: 'Este item é pedido para uma pessoa por linha.',
  soParaVoce: 'Este item só pode ser pedido para você.',
  quantidadePorPessoa: 'No item por pessoa, cada pessoa recebe uma unidade.',
  quantidadeInvalida: 'A quantidade precisa ser um número inteiro entre 1 e o máximo do item.',
  nenhumaDisponivel: 'Nenhum item do carrinho pode ser pedido agora. Remova os indisponíveis e tente de novo.',
  linhaNaoEncontrada: 'Este item não está mais no carrinho.',
  itemNaoEncontrado: 'Este item não está disponível para você.',
  naoPodePedir: 'Você pode ver este item, mas não pode pedi-lo. Fale com o responsável pelo catálogo.',
  carrinhoNaoEncontrado: 'Este carrinho não existe mais. Atualize a página.',
  formularioMudou: 'Este campo não vale mais como foi preenchido. Abra a linha, confira as respostas e envie de novo.',
  naoPodeSerPedido: 'O carrinho está vazio ou tem um item que ainda não pode ser pedido. Confira as linhas e tente de novo.',
} as const;

/** Motivos de linha indisponível, como `privado.motivo_indisponivel` devolve (RN-075). */
export const MOTIVOS_DE_INDISPONIBILIDADE = [
  'inexistente', 'despublicado', 'versao_invalida', 'fora_do_portal', 'sem_permissao', 'quantidade_invalida',
  'beneficiario_repetido', 'beneficiario_inativo', 'outra_pessoa', 'beneficiario_sem_acesso',
] as const;
export type MotivoDeIndisponibilidade = (typeof MOTIVOS_DE_INDISPONIBILIDADE)[number];

/** Texto em pt-BR do motivo, para a linha do carrinho (RN-075). */
export function mensagemDeIndisponibilidade(motivo: MotivoDeIndisponibilidade): string {
  switch (motivo) {
    case 'inexistente':
    case 'despublicado':
    case 'versao_invalida':
    case 'fora_do_portal':
      return 'Este item não está mais disponível. Remova do carrinho.';
    case 'sem_permissao':
      return 'Você não pode mais pedir este item. Remova do carrinho.';
    case 'quantidade_invalida':
      return MENSAGENS_DO_CARRINHO.quantidadeInvalida;
    case 'beneficiario_repetido':
      return MENSAGENS_DO_CARRINHO.beneficiarioRepetido;
    case 'beneficiario_inativo':
      return 'Uma das pessoas desta linha não está mais ativa. Altere a linha.';
    case 'outra_pessoa':
      return MENSAGENS_DO_CARRINHO.soParaVoce;
    case 'beneficiario_sem_acesso':
      return 'Uma das pessoas desta linha não pode receber este item. Altere a linha.';
  }
}

/** As marcas do item que decidem a forma da linha. */
export type MarcasDoItem = { porPessoa: boolean; aceitaOutraPessoa: boolean; quantidadeMaxima: number };

/** A linha como entra no carrinho: beneficiários (um, ou a lista do item por pessoa) e quantidade. */
export type FormaDaLinha = { beneficiarios: readonly string[]; quantidade: number };

/** Uma linha já gravada, para contar o limite. */
export type LinhaGravada = { id: number; porPessoa: boolean; beneficiarios: readonly string[]; quantidade: number };

/** Itens que a linha soma no limite: os beneficiários do item por pessoa, a quantidade nos demais. */
export function itensDaLinha(l: { porPessoa: boolean; beneficiarios: readonly string[]; quantidade: number }): number {
  return l.porPessoa ? l.beneficiarios.length : l.quantidade;
}

function recusa(mensagem: string): Resultado<never> {
  return falha(new ErroDeDominio('entrada_invalida', mensagem));
}

/**
 * Confere a forma da linha contra as marcas do item (RF-C06; RN-059, RN-071,
 * RN-072, RN-081).
 *
 * @param solicitanteId - Quem pede; o único beneficiário possível quando o item não aceita outra pessoa.
 */
export function validarFormaDaLinha(item: MarcasDoItem, linha: FormaDaLinha, solicitanteId: string): Resultado<FormaDaLinha> {
  const b = linha.beneficiarios;
  if (b.length === 0) return recusa(MENSAGENS_DO_CARRINHO.semBeneficiario);
  if (new Set(b).size !== b.length) return recusa(MENSAGENS_DO_CARRINHO.beneficiarioRepetido);
  if (item.porPessoa) {
    if (b.length > MAXIMO_DE_BENEFICIARIOS) return recusa(MENSAGENS_DO_CARRINHO.beneficiariosDemais);
    if (linha.quantidade !== 1) return recusa(MENSAGENS_DO_CARRINHO.quantidadePorPessoa);
  } else {
    if (b.length !== 1) return recusa(MENSAGENS_DO_CARRINHO.umBeneficiario);
    if (!Number.isInteger(linha.quantidade) || linha.quantidade < 1 || linha.quantidade > item.quantidadeMaxima) {
      return recusa(MENSAGENS_DO_CARRINHO.quantidadeInvalida);
    }
  }
  if (!item.aceitaOutraPessoa && b.some((x) => x !== solicitanteId)) return recusa(MENSAGENS_DO_CARRINHO.soParaVoce);
  return sucesso({ beneficiarios: [...b], quantidade: linha.quantidade });
}

/**
 * Limite do carrinho com a linha nova ou alterada (RF-C07): no máximo 20
 * linhas e 50 itens.
 *
 * @param atuais - Linhas gravadas.
 * @param nova - A linha a gravar.
 * @param substituiId - Id da linha que a nova substitui (alterar), fora da conta.
 */
export function conferirLimite(
  atuais: readonly LinhaGravada[],
  nova: { porPessoa: boolean; beneficiarios: readonly string[]; quantidade: number },
  substituiId: number | null = null,
): Resultado<{ linhas: number; itens: number }> {
  const outras = atuais.filter((l) => l.id !== substituiId);
  const linhas = outras.length + 1;
  const itens = outras.reduce((t, l) => t + itensDaLinha(l), 0) + itensDaLinha(nova);
  if (linhas > LIMITE_DO_CARRINHO.linhas || itens > LIMITE_DO_CARRINHO.itens) {
    return falha(new ErroDeDominio('regra_violada', MENSAGENS_DO_CARRINHO.limite));
  }
  return sucesso({ linhas, itens });
}

/** Prazo típico como `privado.prazo_do_item` devolve. */
export type PrazoDoItem = { minutos: number; minutosPorDia: number; vinteQuatroSete: boolean };

/**
 * Prazo típico do pedido em texto (RF-C10, RN-096): minutos úteis da
 * definição de SLA em dias úteis do calendário dela (o dia útil mais longo),
 * arredondados para cima; até um dia, em horas.
 *
 * @example prazoEmTexto({ minutos: 1200, minutosPorDia: 600, vinteQuatroSete: false }) === 'até 2 dias úteis'
 */
export function prazoEmTexto(p: PrazoDoItem | null): string | null {
  if (!p || p.minutos <= 0) return null;
  const porDia = p.vinteQuatroSete ? 1440 : Math.max(p.minutosPorDia, 1);
  if (p.minutos < porDia) {
    const horas = Math.ceil(p.minutos / 60);
    if (p.vinteQuatroSete) return `até ${horas} ${horas === 1 ? 'hora' : 'horas'}`;
    return `até ${horas} ${horas === 1 ? 'hora útil' : 'horas úteis'}`;
  }
  const dias = Math.ceil(p.minutos / porDia);
  if (p.vinteQuatroSete) return `até ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
  return `até ${dias} ${dias === 1 ? 'dia útil' : 'dias úteis'}`;
}
