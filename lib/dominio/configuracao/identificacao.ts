/**
 * Identificação da instalação (spec 0034, RF-AD08, condição C2): nome da
 * empresa e encarregado de dados. Porta TypeScript de
 * `privado.conferir_identificacao`; as duas são provadas pelas mesmas
 * fixtures (`tests/fixtures/identificacao-casos.json`, lidas por
 * tests/unit/identificacao.test.ts e por qa/banco/administracao-golive.sql):
 * mudar uma exige mudar a outra. O banco continua sendo quem decide.
 * Domínio puro, sem Zod (um componente cliente lê os tetos daqui).
 */

export const LIMITES_DA_IDENTIFICACAO = { nomeEmpresa: 120, dpoNome: 120, dpoEmail: 254 } as const;

/** O nome de fábrica: o checklist o reprova, e a tela não o aceita. */
export const NOME_DE_FABRICA = 'Empresa não configurada';

export const MENSAGENS_DA_IDENTIFICACAO = {
  caractere: 'Retire os caracteres invisíveis ou de controle.',
  nomeEmpresa: 'Informe o nome da empresa, com até 120 caracteres.',
  encarregadoIncompleto: 'Informe o nome e o e-mail do encarregado, ou nenhum dos dois.',
  encarregado: 'Confira o encarregado: nome com até 120 caracteres e e-mail válido com até 254.',
  naoSeApaga: 'Depois do go-live, o encarregado pode mudar, mas não pode ser apagado.',
  salva: 'Identificação salva.',
  publico: 'O nome e o e-mail do encarregado são públicos: aparecem para quem não entrou.',
  semAal2: 'Para gravar, confirme o segundo fator.',
} as const;

const PROIBIDOS = /[\u0001-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/;
const EMAIL = /^[^@ ]+@[^@ ]+\.[^@ ]+$/;

export type CamposDaIdentificacao = { nomeEmpresa: string; dpoNome: string; dpoEmail: string };
export type IdentificacaoConferida = { nomeEmpresa: string; dpoNome: string | null; dpoEmail: string | null };

const aparar = (texto: string) => texto.replace(/^ +| +$/g, '');
/** Caracteres como o Postgres conta (pontos de código). */
const tamanho = (texto: string) => [...texto].length;

/** Normaliza e confere; devolve os valores (encarregado vazio é nulo) ou a mensagem da recusa. */
export function conferirIdentificacao(
  campos: CamposDaIdentificacao,
): { ok: true; valor: IdentificacaoConferida } | { ok: false; mensagem: string } {
  const recusa = (mensagem: string) => ({ ok: false as const, mensagem });
  if (PROIBIDOS.test(campos.nomeEmpresa + campos.dpoNome + campos.dpoEmail)) return recusa(MENSAGENS_DA_IDENTIFICACAO.caractere);
  const nomeEmpresa = aparar(campos.nomeEmpresa);
  const dpoNome = aparar(campos.dpoNome) || null;
  const dpoEmail = aparar(campos.dpoEmail) || null;
  const n = tamanho(nomeEmpresa);
  if (n < 1 || n > LIMITES_DA_IDENTIFICACAO.nomeEmpresa || nomeEmpresa === NOME_DE_FABRICA) {
    return recusa(MENSAGENS_DA_IDENTIFICACAO.nomeEmpresa);
  }
  if ((dpoNome === null) !== (dpoEmail === null)) return recusa(MENSAGENS_DA_IDENTIFICACAO.encarregadoIncompleto);
  if (dpoNome !== null && dpoEmail !== null
    && (tamanho(dpoNome) > LIMITES_DA_IDENTIFICACAO.dpoNome || tamanho(dpoEmail) > LIMITES_DA_IDENTIFICACAO.dpoEmail || !EMAIL.test(dpoEmail))) {
    return recusa(MENSAGENS_DA_IDENTIFICACAO.encarregado);
  }
  return { ok: true, valor: { nomeEmpresa, dpoNome, dpoEmail } };
}
