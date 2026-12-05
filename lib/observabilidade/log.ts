/**
 * Log estruturado: um evento JSON por linha (SD-080), sem segredo nem dado
 * pessoal (SD-082, CTRL-031). Spec 0001, RF-F04.
 *
 * Os campos aceitos são uma lista fechada (os da tabela da SD-080). Qualquer
 * outro é descartado e contado em `campos_descartados`: um nome, um e-mail ou
 * um corpo de requisição passado por engano não chega ao log. É o único
 * arquivo, com `index.ts`, em que o lint permite `console`.
 */

/** Níveis da SD-080, em ordem crescente. */
export const NIVEIS = ['debug', 'info', 'aviso', 'erro'] as const;
export type Nivel = (typeof NIVEIS)[number];

/** Quem agiu (SD-080). */
export type AtorTipo = 'usuario' | 'integracao' | 'sistema' | 'anonimo';

/** Campos que o chamador pode informar. Os fixos (ts, nivel, evento, instalacao, versao) vêm do log. */
export type CamposDoEvento = {
  id_correlacao?: string;
  rota?: string;
  metodo?: string;
  status?: number;
  duracao_ms?: number;
  ator_tipo?: AtorTipo;
  usuario_id?: string;
  origem_id?: number;
  tarefa_id?: number;
  tarefa_numero?: string;
  job?: string;
  execucao_id?: number;
  codigo_erro?: string;
  pilha?: string;
};

const CAMPOS_ACEITOS: ReadonlySet<string> = new Set<keyof CamposDoEvento>([
  'id_correlacao', 'rota', 'metodo', 'status', 'duracao_ms', 'ator_tipo', 'usuario_id', 'origem_id',
  'tarefa_id', 'tarefa_numero', 'job', 'execucao_id', 'codigo_erro', 'pilha',
]);

/** Evento já montado, como vai para a saída. */
export type EventoDeLog = {
  ts: string;
  nivel: Nivel;
  evento: string;
  instalacao: string;
  versao: string;
} & CamposDoEvento & { campos_descartados?: number };

/** Configuração de um log; `escrever` e `agora` são trocados nos testes. */
export type ConfigLog = {
  instalacao: string;
  versao: string;
  nivelMinimo: Nivel;
  escrever?: (linha: string, nivel: Nivel) => void;
  agora?: () => Date;
};

export type Log = {
  [N in Nivel]: (evento: string, campos?: CamposDoEvento) => void;
};

/** Nome estável `modulo.acao` em minúsculas ASCII (SD-080). */
const NOME_DE_EVENTO = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

/**
 * Monta o evento: aplica a lista fechada de campos e as regras de nível.
 * Função pura, exportada para os testes.
 *
 * @param nivel - Nível do evento.
 * @param evento - Nome `modulo.acao`; nome fora do padrão vira `log.evento_invalido`.
 * @param campos - Campos informados pelo chamador, de origem não confiável.
 * @param base - Instalação, versão e relógio.
 * @returns O evento pronto para serializar.
 */
export function montarEvento(
  nivel: Nivel,
  evento: string,
  campos: Record<string, unknown> | undefined,
  base: { instalacao: string; versao: string; agora: () => Date },
): EventoDeLog {
  const saida: EventoDeLog = {
    ts: base.agora().toISOString(),
    nivel,
    evento: NOME_DE_EVENTO.test(evento) ? evento : 'log.evento_invalido',
    instalacao: base.instalacao,
    versao: base.versao,
  };
  let descartados = 0;
  for (const [chave, valor] of Object.entries(campos ?? {})) {
    if (valor === undefined) continue;
    const permitido =
      CAMPOS_ACEITOS.has(chave) &&
      // A pilha só em erro (SD-080); o número legível só em aviso e erro.
      !(chave === 'pilha' && nivel !== 'erro') &&
      !(chave === 'tarefa_numero' && nivel !== 'aviso' && nivel !== 'erro') &&
      (typeof valor === 'string' || typeof valor === 'number');
    if (permitido) {
      (saida as Record<string, unknown>)[chave] = valor;
    } else {
      descartados += 1;
    }
  }
  if (descartados > 0) saida.campos_descartados = descartados;
  return saida;
}

/** Escrita padrão: stdout até aviso, stderr para erro (a Vercel coleta os dois). */
function escreverNaSaida(linha: string, nivel: Nivel): void {
  if (nivel === 'erro') console.error(linha);
  else console.log(linha);
}

/**
 * Cria um log com instalação, versão e nível mínimo fixos.
 *
 * @param config - Instalação, versão, nível mínimo e, nos testes, a saída e o relógio.
 * @returns Um objeto com um método por nível.
 */
export function criarLog(config: ConfigLog): Log {
  const escrever = config.escrever ?? escreverNaSaida;
  const agora = config.agora ?? (() => new Date());
  const minimo = NIVEIS.indexOf(config.nivelMinimo);
  const emitir = (nivel: Nivel) => (evento: string, campos?: CamposDoEvento) => {
    if (NIVEIS.indexOf(nivel) < minimo) return;
    const linha = JSON.stringify(montarEvento(nivel, evento, campos, { instalacao: config.instalacao, versao: config.versao, agora }));
    escrever(linha, nivel);
  };
  return { debug: emitir('debug'), info: emitir('info'), aviso: emitir('aviso'), erro: emitir('erro') };
}

/**
 * Versão no formato da SD-080: SemVer do package.json e SHA curto do commit.
 *
 * @param semver - Campo `version` do package.json.
 * @param sha - VERCEL_GIT_COMMIT_SHA, quando a Vercel o define.
 * @returns `0.1.0+a1b2c3d`, ou só o SemVer sem SHA.
 */
export function montarVersao(semver: string, sha: string | undefined): string {
  return sha ? `${semver}+${sha.slice(0, 7)}` : semver;
}

/**
 * Pilha de um erro sem a primeira linha, que traz a mensagem. A mensagem de um
 * erro de biblioteca pode ecoar dado da linha ou da consulta (SD-082); os
 * quadros da pilha, não.
 *
 * @param erro - Qualquer valor capturado.
 * @returns Os quadros da pilha, ou undefined quando não há pilha.
 */
export function pilhaSemMensagem(erro: unknown): string | undefined {
  if (!(erro instanceof Error) || !erro.stack) return undefined;
  const quadros = erro.stack.split('\n').filter((l) => /^\s+at /.test(l));
  return quadros.length > 0 ? `${erro.name}\n${quadros.join('\n')}` : erro.name;
}
