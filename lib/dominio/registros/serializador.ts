/**
 * Serializador único de saída dos registros (ADR 0006, spec 0004 RF-N16).
 * Toda saída de registro para fora do servidor (tela, API, e-mail, chat)
 * passa por aqui: recebe o registro, as notas e o leitor, e devolve só o que
 * esse leitor pode ver.
 *
 * Regras:
 *   - allowlist: cada campo de saída é copiado um a um; nada é espalhado do
 *     objeto de entrada, então campo novo no banco não sai sem decisão;
 *   - quem não lê o interno (decidido pelo banco, registro a registro, por
 *     `pode_ler_interno`) não recebe nota privada, nem contagem dela,
 *     prioridade, impacto, grupo, responsável, contadores ou motivo de
 *     cancelamento interno (RN-035, RN-351);
 *   - nota pública excluída ou oculta sai só para quem lê o interno, marcada.
 *
 * Domínio puro (SD-005).
 */
import type { TipoDeRegistro } from './tipos';

export type RegistroParaSaida = {
  id: number;
  numero: string;
  tipo: TipoDeRegistro;
  estado: string;
  motivoEspera: string | null;
  titulo: string;
  descricao: string | null;
  urgencia: string | null;
  impacto: string | null;
  prioridade: string | null;
  solicitanteId: string | null;
  grupoAtribuidoId: number | null;
  responsavelId: string | null;
  categoriaId: number | null;
  servicoId: number | null;
  sistemasAfetados: string | null;
  reatribuicoes: number;
  reaberturas: number;
  motivoCancelamentoId: number | null;
  observacaoCancelamento: string | null;
  versao: number;
  resolvidoEm: string | null;
  fechadoEm: string | null;
  criadoEm: string;
  atualizadoEm: string;
};

export type NotaParaSaida = {
  id: number;
  privada: boolean;
  autorId: string | null;
  corpo: string;
  criadoEm: string;
  editadaEm: string | null;
  excluidaEm: string | null;
  ocultaEm: string | null;
};

/** Quem vai ler. `podeLerInterno` vem do banco para este registro, nunca do papel sozinho. */
export type Leitor = { podeLerInterno: boolean };

export type NotaSerializada = {
  id: number;
  visibilidade: 'publica' | 'interna';
  autorId: string | null;
  corpo: string;
  criadoEm: string;
  editadaEm: string | null;
  /** Só para quem lê o interno. */
  excluida?: boolean;
  oculta?: boolean;
};

export type RegistroSerializado = {
  id: number;
  numero: string;
  tipo: TipoDeRegistro;
  estado: string;
  motivoEspera: string | null;
  titulo: string;
  descricao: string | null;
  urgencia: string | null;
  solicitanteId: string | null;
  categoriaId: number | null;
  servicoId: number | null;
  sistemasAfetados: string | null;
  versao: number;
  resolvidoEm: string | null;
  fechadoEm: string | null;
  criadoEm: string;
  atualizadoEm: string;
  notas: NotaSerializada[];
  /** Só para quem lê o interno. */
  interno?: {
    prioridade: string | null;
    impacto: string | null;
    grupoAtribuidoId: number | null;
    responsavelId: string | null;
    reatribuicoes: number;
    reaberturas: number;
    motivoCancelamentoId: number | null;
    observacaoCancelamento: string | null;
  };
};

function serializarNota(n: NotaParaSaida, interno: boolean): NotaSerializada {
  const base: NotaSerializada = {
    id: n.id,
    visibilidade: n.privada ? 'interna' : 'publica',
    autorId: n.autorId,
    corpo: n.corpo,
    criadoEm: n.criadoEm,
    editadaEm: n.editadaEm,
  };
  if (interno) {
    base.excluida = n.excluidaEm !== null;
    base.oculta = n.ocultaEm !== null;
  }
  return base;
}

/** Diz se a nota sai para o leitor. */
export function notaVisivel(n: NotaParaSaida, leitor: Leitor): boolean {
  if (leitor.podeLerInterno) return true;
  return !n.privada && n.excluidaEm === null && n.ocultaEm === null;
}

/**
 * Serializa o registro e as notas para o leitor.
 *
 * @param registro - A linha completa, lida pelo servidor.
 * @param notas - Públicas e privadas, na ordem em que devem sair.
 * @param leitor - O que o banco disse sobre quem lê este registro.
 * @returns Só os campos e as notas que o leitor pode ver.
 */
export function serializarRegistro(registro: RegistroParaSaida, notas: readonly NotaParaSaida[], leitor: Leitor): RegistroSerializado {
  const interno = leitor.podeLerInterno === true;
  const saida: RegistroSerializado = {
    id: registro.id,
    numero: registro.numero,
    tipo: registro.tipo,
    estado: registro.estado,
    motivoEspera: registro.motivoEspera,
    titulo: registro.titulo,
    descricao: registro.descricao,
    urgencia: registro.urgencia,
    solicitanteId: registro.solicitanteId,
    categoriaId: registro.categoriaId,
    servicoId: registro.servicoId,
    sistemasAfetados: registro.sistemasAfetados,
    versao: registro.versao,
    resolvidoEm: registro.resolvidoEm,
    fechadoEm: registro.fechadoEm,
    criadoEm: registro.criadoEm,
    atualizadoEm: registro.atualizadoEm,
    notas: notas.filter((n) => notaVisivel(n, { podeLerInterno: interno })).map((n) => serializarNota(n, interno)),
  };
  if (interno) {
    saida.interno = {
      prioridade: registro.prioridade,
      impacto: registro.impacto,
      grupoAtribuidoId: registro.grupoAtribuidoId,
      responsavelId: registro.responsavelId,
      reatribuicoes: registro.reatribuicoes,
      reaberturas: registro.reaberturas,
      motivoCancelamentoId: registro.motivoCancelamentoId,
      observacaoCancelamento: registro.observacaoCancelamento,
    };
  }
  return saida;
}
