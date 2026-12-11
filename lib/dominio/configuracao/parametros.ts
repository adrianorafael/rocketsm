/**
 * Valor de parâmetro (spec 0013, RF-W01): `motivoDoParametroInvalido` é a
 * porta TypeScript de `privado.parametro_invalido`, provada pelas mesmas
 * fixtures (bloco `parametros` de tests/fixtures/configuracao-casos.json).
 * Domínio puro (SD-005).
 */
import { MENSAGENS_DA_CONFIGURACAO as M } from './mensagens';
import {
  CHAVE_TIPOS_DE_ANEXO, type ChaveInteira, FAIXAS_DOS_PARAMETROS, FORMATO_DE_TIPO_MIME, LIMITES_DA_CONFIGURACAO as L,
  TIPOS_DE_CONTEUDO_ATIVO,
} from './tipos';

/** chave desconhecida, não inteiro, fora da faixa, lista malformada ou tipo de conteúdo ativo. */
export type MotivoDoParametro = 'chave' | 'inteiro' | 'faixa' | 'lista' | 'ativo';

function ehChaveInteira(chave: string): chave is ChaveInteira {
  return Object.hasOwn(FAIXAS_DOS_PARAMETROS, chave);
}

function motivoDaLista(valor: unknown): MotivoDoParametro | null {
  if (!Array.isArray(valor) || valor.some((t) => typeof t !== 'string')) return 'lista';
  const tipos = valor as string[];
  if (tipos.length < 1 || tipos.length > L.tiposDeAnexo || tipos.some((t) => !FORMATO_DE_TIPO_MIME.test(t))
    || new Set(tipos).size !== tipos.length) return 'lista';
  if (tipos.some((t) => (TIPOS_DE_CONTEUDO_ATIVO as readonly string[]).includes(t))) return 'ativo';
  return null;
}

/**
 * Nulo quando o valor vale para a chave; senão o motivo, na mesma ordem do
 * banco. `valor` é o JSON já interpretado (número, lista, texto).
 */
export function motivoDoParametroInvalido(chave: string, valor: unknown): MotivoDoParametro | null {
  if (chave === CHAVE_TIPOS_DE_ANEXO) return motivoDaLista(valor);
  if (!ehChaveInteira(chave)) return 'chave';
  if (typeof valor !== 'number' || !Number.isInteger(valor)) return 'inteiro';
  const { minimo, maximo } = FAIXAS_DOS_PARAMETROS[chave];
  return valor < minimo || valor > maximo ? 'faixa' : null;
}

/** A mensagem da tela para o motivo. */
export function mensagemDoParametro(chave: string, motivo: MotivoDoParametro): string {
  switch (motivo) {
    case 'chave':
      return M.parametroDesconhecido;
    case 'lista':
      return M.listaDeTipos;
    case 'ativo':
      return M.tipoAtivo;
    default: {
      if (chave === 'anexo_tamanho_maximo_mb') return M.anexoMaximo;
      const { minimo, maximo } = FAIXAS_DOS_PARAMETROS[chave as ChaveInteira];
      return M.faixa(minimo, maximo);
    }
  }
}
