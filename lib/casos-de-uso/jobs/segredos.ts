/**
 * Recifragem dos segredos (spec 0014, RF-X11; ADR 0023 item 4, CTRL-019,
 * PEND-093), etapa `segredos` do tique: o que foi cifrado com número de
 * chave abaixo do atual é decifrado (chave atual ou anterior), cifrado de
 * novo com a atual e o mesmo AAD, e regravado só se o nonce antigo ainda
 * é o da linha. O que não decifra conta `sem_chave` e fica como está: a
 * chave anterior saiu cedo demais (runbook da rotação).
 *
 * A lista de colunas é fechada nas duas pontas: o `switch` exaustivo de
 * `aadDoSegredo` aqui e o `case` de `privado.regravar_segredo` no banco.
 * Coluna nova cifrada entra nos dois e em `privado.segredos_a_recifrar`.
 */
import type { BytesCifrados, RepositorioSaida, SegredoARecifrar } from '@/lib/dados/filas';
import { aadDoSegredoDoWebhook } from '@/lib/dominio/integracoes/webhooks-saida';

export type ContagemDeSegredos = { lidos: number; recifrados: number; trocados_no_caminho: number; sem_chave: number; desconhecidos: number };

export type DependenciasSegredos = {
  saida: Pick<RepositorioSaida, 'segredosARecifrar' | 'regravarSegredo'>;
  /** Número da chave atual (`FEEDSM_VERSAO_CHAVE_INTEGRACOES`). */
  versaoAtual: number;
  decifrar: (cifrado: Buffer, nonce: Buffer, aad: string) => string;
  /** Cifra com a chave atual. */
  cifrar: (texto: string, aad: string) => BytesCifrados;
};

type ColunaCifrada = 'grupos.canal_teams_url_cifrada' | 'webhooks_saida.segredo_cifrado' | 'webhooks_saida.segredo_anterior_cifrado';

/**
 * O AAD de cada coluna cifrada. O segredo anterior do webhook foi movido
 * da coluna vigente sem recifrar: continua com o AAD dela.
 */
export function aadDoSegredo(s: Pick<SegredoARecifrar, 'tabela' | 'coluna' | 'chave'>): string | null {
  const coluna = `${s.tabela}.${s.coluna}` as ColunaCifrada;
  switch (coluna) {
    case 'grupos.canal_teams_url_cifrada':
      return `grupos:canal_teams_url_cifrada:${s.chave}`;
    case 'webhooks_saida.segredo_cifrado':
    case 'webhooks_saida.segredo_anterior_cifrado':
      return aadDoSegredoDoWebhook(s.chave);
    default: {
      // Exaustivo: coluna nova na união sem AAD aqui não compila.
      const exaustivo: never = coluna;
      void exaustivo;
      return null;
    }
  }
}

/** O que a recifragem de um lote precisa: ler o AAD, decifrar, cifrar e regravar. */
export type PassosDaRecifragem<S extends SegredoARecifrar> = {
  versaoAtual: number;
  aad: (s: S) => string | null;
  decifrar: (cifrado: Buffer, nonce: Buffer, aad: string) => string;
  cifrar: (texto: string, aad: string) => BytesCifrados;
  regravar: (s: S, novo: BytesCifrados & { versao: number }) => Promise<boolean>;
};

/**
 * O laço comum das etapas `segredos` e `dados_cifrados` (spec 0016,
 * RF-Y03): decifra com a chave atual ou a anterior, cifra com a atual e o
 * mesmo AAD e regrava condicionado ao nonce antigo.
 */
export async function recifrarLista<S extends SegredoARecifrar>(lista: readonly S[], p: PassosDaRecifragem<S>): Promise<ContagemDeSegredos> {
  const c: ContagemDeSegredos = { lidos: lista.length, recifrados: 0, trocados_no_caminho: 0, sem_chave: 0, desconhecidos: 0 };
  for (const s of lista) {
    const aad = p.aad(s);
    if (aad === null) {
      c.desconhecidos++;
      continue;
    }
    let texto: string;
    try {
      texto = p.decifrar(s.cifrado, s.nonce, aad);
    } catch {
      c.sem_chave++;
      continue;
    }
    const novo = p.cifrar(texto, aad);
    if (await p.regravar(s, { ...novo, versao: p.versaoAtual })) c.recifrados++;
    else c.trocados_no_caminho++;
  }
  return c;
}

/** Recifra um lote (até 50 por tique). */
export async function recifrarSegredos(dep: DependenciasSegredos, opcoes: { lote?: number } = {}): Promise<ContagemDeSegredos> {
  const lista = await dep.saida.segredosARecifrar(dep.versaoAtual, opcoes.lote ?? 50);
  return recifrarLista(lista, {
    versaoAtual: dep.versaoAtual, aad: aadDoSegredo, decifrar: dep.decifrar, cifrar: dep.cifrar,
    regravar: (s, novo) => dep.saida.regravarSegredo(s, novo),
  });
}
