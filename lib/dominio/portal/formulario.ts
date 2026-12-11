/**
 * Ponte entre os campos HTML do formulário do item (TELA-014) e as
 * respostas que a ação `acrescentarLinha` recebe em JSON (spec 0015, RF-T07).
 * A validação continua sendo a de `lib/dominio/catalogo/formulario.ts` no
 * servidor e `privado.validar_respostas` no banco: aqui só a conversão de
 * texto para o tipo da variável e a visibilidade para desenhar. Domínio puro.
 */
import { condicaoVerdadeira, type Definicao, type Respostas, type Variavel } from '@/lib/dominio/catalogo/formulario';

/** Tipos que a tela desenha; os outros aparecem com aviso e não são enviados. */
export const TIPOS_DESENHADOS = [
  'texto', 'texto_longo', 'numero', 'data', 'data_hora', 'escolha_unica', 'escolha_multipla', 'sim_nao', 'email',
] as const;

export function tipoDaVariavel(v: Variavel): string {
  return v.tipo ?? 'texto';
}

export function desenhavel(v: Variavel): boolean {
  return (TIPOS_DESENHADOS as readonly string[]).includes(tipoDaVariavel(v));
}

/** Valores lidos do formulário HTML: um texto por campo, ou vários na escolha múltipla. */
export type ValoresDoFormulario = Readonly<Record<string, string | readonly string[] | undefined>>;

/** Deslocamento "-03:00" a partir de minutos de `Date.getTimezoneOffset()` (positivo a oeste de UTC). */
export function deslocamento(minutosAOeste: number): string {
  const total = -minutosAOeste;
  const sinal = total < 0 ? '-' : '+';
  const abs = Math.abs(total);
  const h = String(Math.floor(abs / 60)).padStart(2, '0');
  const m = String(abs % 60).padStart(2, '0');
  return `${sinal}${h}:${m}`;
}

function converter(v: Variavel, bruto: string | readonly string[] | undefined, offset: string): unknown {
  const tipo = tipoDaVariavel(v);
  if (tipo === 'escolha_multipla') {
    const lista = Array.isArray(bruto) ? bruto : typeof bruto === 'string' && bruto !== '' ? [bruto] : [];
    return lista.length > 0 ? [...lista] : undefined;
  }
  const texto = typeof bruto === 'string' ? bruto : Array.isArray(bruto) ? bruto[0] : undefined;
  if (texto === undefined || texto.trim() === '') return undefined;
  switch (tipo) {
    case 'numero': {
      // Vírgula decimal do pt-BR; texto que não é número segue como texto e o servidor diz "tipo".
      const n = Number(texto.trim().replace(/\./g, '').replace(',', '.'));
      return Number.isFinite(n) ? n : texto;
    }
    case 'sim_nao':
      return texto === 'sim' ? true : texto === 'nao' ? false : texto;
    case 'data_hora':
      // datetime-local não traz fuso; o banco exige deslocamento (PADRAO_DATA_HORA).
      return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(texto) ? `${texto}:00${offset}` : texto;
    default:
      return texto;
  }
}

/**
 * Respostas no formato da definição, só das variáveis visíveis e desenhadas.
 * Campo vazio fica de fora (o servidor decide se era obrigatório).
 *
 * @param offset - Deslocamento do navegador para `data_hora`, por `deslocamento()`.
 */
export function respostasDoFormulario(definicao: Definicao, valores: ValoresDoFormulario, offset: string): Respostas {
  const respostas: Respostas = {};
  for (const v of definicao) {
    if (!desenhavel(v)) continue;
    const valor = converter(v, valores[v.nome_tecnico], offset);
    if (valor !== undefined) respostas[v.nome_tecnico] = valor;
  }
  // Variável oculta pela condição sai, como o servidor faz (RN-062).
  for (const v of definicao) {
    if (!condicaoVerdadeira(v.condicao_visibilidade, respostas)) delete respostas[v.nome_tecnico];
  }
  return respostas;
}

/** Nomes das variáveis visíveis com as respostas atuais (RF-010). */
export function variaveisVisiveis(definicao: Definicao, respostas: Respostas): Set<string> {
  return new Set(definicao.filter((v) => condicaoVerdadeira(v.condicao_visibilidade, respostas)).map((v) => v.nome_tecnico));
}

/** Obrigatória agora: marca fixa ou condição de obrigatoriedade verdadeira. */
export function obrigatoriaAgora(v: Variavel, respostas: Respostas): boolean {
  if (v.obrigatoria) return true;
  return Array.isArray(v.obrigatoria_quando) && v.obrigatoria_quando.length > 0 && condicaoVerdadeira(v.obrigatoria_quando, respostas);
}

/**
 * Aviso do item que pede uma informação que o portal não coleta (usuário,
 * grupo, anexo e os outros tipos fora de `TIPOS_DESENHADOS`): a pessoa não
 * consegue enviar, então a tela diz antes (spec 0018, RF-E09; PEND-167).
 */
export const AVISO_INFORMACAO_NAO_COLETADA =
  'Este serviço ainda não pode ser pedido pelo portal, porque precisa de uma informação que o portal não coleta. Fale com a equipe de atendimento.';

/**
 * Item que o portal não consegue pedir em caso nenhum: uma variável que a
 * tela não desenha, obrigatória sempre e visível sempre. Com condição, o
 * formulário aparece e o envio confere `camposNaoColetadosAgora`.
 */
export function itemBloqueadoPeloPortal(definicao: Definicao): boolean {
  return definicao.some((v) => !desenhavel(v) && v.obrigatoria === true && (v.condicao_visibilidade ?? null) === null);
}

/** Nomes das variáveis visíveis e obrigatórias agora que a tela não desenha (RF-E09). */
export function camposNaoColetadosAgora(definicao: Definicao, respostas: Respostas): string[] {
  return definicao
    .filter((v) => !desenhavel(v) && condicaoVerdadeira(v.condicao_visibilidade, respostas) && obrigatoriaAgora(v, respostas))
    .map((v) => v.nome_tecnico);
}
