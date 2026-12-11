/**
 * Recifragem da chave de dados (spec 0016, RF-Y03; ADR 0023 item 4,
 * CTRL-019, PEND-103), etapa `dados_cifrados` do tique: as respostas
 * sensíveis do catálogo (RN-625) cifradas com número de chave abaixo de
 * `FEEDSM_VERSAO_CHAVE_DADOS` são decifradas (chave atual ou anterior),
 * cifradas de novo com a atual e o mesmo AAD, e regravadas só se o nonce
 * antigo ainda é o da linha. O que não decifra conta `sem_chave` e fica
 * como está: a chave anterior saiu cedo demais (RB-12).
 *
 * Etapa e funções próprias (divergência 14), sem ampliar as da etapa
 * `segredos`: o código da 0.13.0 em execução durante o deploy não conhece a
 * coluna nova. A lista de colunas é fechada nas duas pontas: o `switch`
 * exaustivo de `aadDoDadoCifrado` aqui e o `case` de
 * `privado.regravar_dado_cifrado` no banco. Coluna nova cifrada com a chave
 * de dados entra nos dois e em `privado.dados_a_recifrar`.
 */
import type { BytesCifrados, RepositorioSaida, SegredoARecifrar } from '@/lib/dados/filas';
import { aadDaRespostaSensivel, chaveDaRespostaSensivel } from '@/lib/dominio/catalogo/respostas-sensiveis';
import { recifrarLista, type ContagemDeSegredos } from './segredos';

export type DependenciasDadosCifrados = {
  saida: Pick<RepositorioSaida, 'dadosARecifrar' | 'regravarDadoCifrado'>;
  /** Número da chave atual (`FEEDSM_VERSAO_CHAVE_DADOS`). */
  versaoAtual: number;
  decifrar: (cifrado: Buffer, nonce: Buffer, aad: string) => string;
  /** Cifra com a chave atual de dados. */
  cifrar: (texto: string, aad: string) => BytesCifrados;
};

type ColunaDeDados = 'respostas_sensiveis.valor_cifrado';

/** O AAD de cada coluna cifrada com a chave de dados; nulo para chave fora do formato. */
export function aadDoDadoCifrado(s: Pick<SegredoARecifrar, 'tabela' | 'coluna' | 'chave'>): string | null {
  const coluna = `${s.tabela}.${s.coluna}` as ColunaDeDados;
  switch (coluna) {
    case 'respostas_sensiveis.valor_cifrado': {
      const k = chaveDaRespostaSensivel(s.chave);
      return k ? aadDaRespostaSensivel(k.itemRequisicaoId, k.nomeTecnico) : null;
    }
    default: {
      // Exaustivo: coluna nova na união sem AAD aqui não compila.
      const exaustivo: never = coluna;
      void exaustivo;
      return null;
    }
  }
}

/** Recifra um lote (até 50 por tique). */
export async function recifrarDadosCifrados(dep: DependenciasDadosCifrados, opcoes: { lote?: number } = {}): Promise<ContagemDeSegredos> {
  const lista = await dep.saida.dadosARecifrar(dep.versaoAtual, opcoes.lote ?? 50);
  return recifrarLista(lista, {
    versaoAtual: dep.versaoAtual, aad: aadDoDadoCifrado, decifrar: dep.decifrar, cifrar: dep.cifrar,
    regravar: (s, novo) => dep.saida.regravarDadoCifrado(s, novo),
  });
}
