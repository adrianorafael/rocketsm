/**
 * Modelos de mensagem (spec 0014, RF-X12, RF-X13, RF-X15; RF-257, RN-465,
 * RN-540, RN-584): a lista fechada de variáveis, a conferência do modelo
 * e a renderização de passada única.
 *
 * Duas portas para a conferência, provadas pelas mesmas fixtures
 * (`tests/fixtures/saida-casos.json`, bloco `modelos`):
 * `motivoDoModeloInvalido` aqui e `privado.modelo_invalido` no banco,
 * chamada pelo gatilho `trg_modelos_mensagem_conferir`. As duas usam o
 * mesmo algoritmo: corpo e assunto pelo tamanho, chave `{{ }}` sem par,
 * variável proibida (nome com `priv` ou `intern`), variável fora da lista,
 * e `{{link}}` obrigatório nos modelos de conta.
 *
 * A renderização nunca expande de novo o que inseriu, e quem decide o que
 * não pode sair é ela, não o modelo: registro sensível sai sem título
 * (RN-331, RN-457) e a nota privada tem sempre o texto fixo (RN-580).
 * Domínio puro (SD-005).
 */
import { fraseDoEvento, montarMensagem, type EventoParaMensagem, type Mensagem, type RegistroParaMensagem } from './mensagem';

/** Divergência 1: a lista fechada, limitada ao que o despacho lê hoje. */
export const VARIAVEIS_DO_MODELO = [
  'registro.numero', 'registro.tipo', 'registro.titulo', 'registro.estado', 'registro.prioridade', 'evento.frase', 'link',
] as const;
export type VariavelDoModelo = (typeof VARIAVEIS_DO_MODELO)[number];

/** Canais da tabela `modelos_mensagem`. */
export const CANAIS_DO_MODELO = ['email', 'slack', 'teams', 'app'] as const;
export type CanalDoModelo = (typeof CANAIS_DO_MODELO)[number];

/** Tetos do esquema. */
export const LIMITES_DO_MODELO = { assunto: 200, corpo: 20_000 } as const;

/** Por que o modelo não serve; os mesmos códigos de `privado.modelo_invalido`. */
export type MotivoDoModelo =
  | 'corpo_vazio' | 'corpo_longo' | 'assunto_longo' | 'assunto_obrigatorio'
  | 'chave_malformada' | 'variavel_proibida' | 'variavel_desconhecida' | 'link_obrigatorio';

/** O que se confere de um modelo. */
export type ModeloParaConferir = { codigo: string; canal: string; assunto: string | null; corpo: string };

const CHAVE = /\{\{\s*([^{}]*?)\s*\}\}/g;
const PERMITIDAS: ReadonlySet<string> = new Set(VARIAVEIS_DO_MODELO);

function variaveis(texto: string): string[] {
  return [...texto.matchAll(CHAVE)].map((m) => m[1] as string);
}

function malformada(texto: string): boolean {
  const resto = texto.replace(CHAVE, '');
  return resto.includes('{{') || resto.includes('}}');
}

/** O motivo da recusa, ou nulo quando o modelo serve. */
export function motivoDoModeloInvalido(m: ModeloParaConferir): MotivoDoModelo | null {
  const assunto = m.assunto ?? '';
  if (m.corpo.trim().length === 0) return 'corpo_vazio';
  if (m.corpo.length > LIMITES_DO_MODELO.corpo) return 'corpo_longo';
  if (assunto.length > LIMITES_DO_MODELO.assunto) return 'assunto_longo';
  if (m.canal === 'email' && assunto.trim().length === 0) return 'assunto_obrigatorio';
  if (malformada(assunto) || malformada(m.corpo)) return 'chave_malformada';
  const nomes = [...variaveis(assunto), ...variaveis(m.corpo)];
  if (nomes.some((n) => /priv|intern/i.test(n))) return 'variavel_proibida';
  if (nomes.some((n) => !PERMITIDAS.has(n))) return 'variavel_desconhecida';
  if (m.codigo.startsWith('conta_') && !nomes.includes('link')) return 'link_obrigatorio';
  return null;
}

/** Valores das variáveis; o que falta vira texto vazio. */
export type ValoresDoModelo = Partial<Record<VariavelDoModelo, string>>;

/**
 * Troca cada `{{ variavel }}` pelo valor, numa passada só: um valor que
 * contenha `{{...}}` sai como texto, nunca é expandido de novo.
 */
export function renderizar(texto: string, valores: ValoresDoModelo): string {
  return texto.replace(CHAVE, (_, nome: string) => (PERMITIDAS.has(nome) ? valores[nome as VariavelDoModelo] ?? '' : ''));
}

/** O modelo ativo que o despacho recebe do banco (`privado.modelos_ativos`). */
export type ModeloAtivo = { codigo: string; canal: string; assunto: string | null; corpo: string };

/** O código do modelo de um evento num canal: `<evento>_<canal>` (RN-465). */
export function codigoDoModelo(tipoEvento: string, canal: string): string {
  return `${tipoEvento}_${canal}`;
}

const NOMES_DOS_TIPOS: Record<string, string> = {
  requisicao: 'Requisição', item_requisicao: 'Item de requisição', tarefa_catalogo: 'Tarefa',
  incidente: 'Incidente', tarefa_incidente: 'Tarefa de incidente', problema: 'Problema',
  tarefa_problema: 'Tarefa de problema', mudanca: 'Mudança', tarefa_mudanca: 'Tarefa de mudança', aprovacao: 'Aprovação',
};

/** O registro como o modelo enxerga (o que `privado.reservar_eventos` devolve). */
export type RegistroDoModelo = RegistroParaMensagem & { tipo: string; estado: string; prioridade: string | null };

/** Os valores de um evento; registro sensível sai sem título. */
export function valoresDoEvento(evento: EventoParaMensagem, registro: RegistroDoModelo, link?: string): ValoresDoModelo {
  return {
    'registro.numero': registro.numero,
    'registro.tipo': NOMES_DOS_TIPOS[registro.tipo] ?? registro.tipo,
    'registro.titulo': registro.sensivel ? '' : registro.titulo.trim(),
    'registro.estado': registro.estado,
    'registro.prioridade': registro.prioridade ?? '',
    'evento.frase': fraseDoEvento(evento),
    link: link ?? '',
  };
}

/**
 * Assunto e corpo pelo modelo, quando há; sem ele, o texto fixo da spec
 * 0005. A nota privada ignora o modelo (RN-580).
 */
export function mensagemDoEvento(
  modelo: ModeloAtivo | undefined, evento: EventoParaMensagem, registro: RegistroDoModelo, link?: string,
): Mensagem {
  if (!modelo || evento.tipo_evento === 'nota_privada') return montarMensagem(evento, registro, link);
  const v = valoresDoEvento(evento, registro, link);
  const assunto = renderizar(modelo.assunto ?? '', v).trim() || `[${registro.numero}] ${v['evento.frase']}`;
  return { assunto: assunto.slice(0, 300), corpo: renderizar(modelo.corpo, v) };
}

/** Texto de fábrica do e-mail de troca de endereço (spec 0012), a reserva do modelo `conta_troca_email`. */
export const TROCA_DE_EMAIL_DE_FABRICA = {
  assunto: 'Confirme o seu novo e-mail no FeedSM',
  corpo: [
    'A administração do FeedSM pediu a troca do e-mail da sua conta para este endereço.',
    '',
    'Para confirmar, abra o link: {{link}}',
    '',
    'Até a confirmação, o e-mail antigo continua valendo. Se você não esperava esta mensagem, ignore-a.',
  ].join('\n'),
} as const;

/** E-mail de conta pelo modelo ativo ou, sem ele, pelo texto de fábrica (PEND-073). */
export function mensagemDeConta(modelo: ModeloAtivo | undefined, link: string): { assunto: string; texto: string } {
  const m = modelo ?? TROCA_DE_EMAIL_DE_FABRICA;
  return { assunto: renderizar(m.assunto ?? '', { link }).trim() || TROCA_DE_EMAIL_DE_FABRICA.assunto, texto: renderizar(m.corpo, { link }) };
}

/** Registro de exemplo da prévia (RF-X15); nada é gravado nem enviado. */
export const EXEMPLO_DA_PREVIA = {
  evento: { tipo_evento: 'nota_publica', resumo: 'Nota pública adicionada', dados: {} },
  registro: { numero: 'INC0004512', titulo: 'Lentidão no ERP na filial Campinas', sensivel: false, tipo: 'incidente', estado: 'em_atendimento', prioridade: 'P2' },
  link: 'https://servicos.exemplo.com.br/incidentes/INC0004512',
} as const;

/** Prévia do modelo com o registro de exemplo (RF-X15). */
export function previsualizarModelo(m: { assunto: string | null; corpo: string }): Mensagem {
  const v = valoresDoEvento(EXEMPLO_DA_PREVIA.evento, EXEMPLO_DA_PREVIA.registro, EXEMPLO_DA_PREVIA.link);
  return { assunto: renderizar(m.assunto ?? '', v), corpo: renderizar(m.corpo, v) };
}
