/**
 * Dependências reais da API pública e do webhook (spec 0006): o repositório
 * do papel `feedsm_integracao` (FEEDSM_INTEGRACAO_POSTGRES_URL), o limitador
 * (POSTGRES_URL, tabela eventos_limite) e o log. Só as rotas importam daqui.
 */
import 'server-only';
import { repositorioIntegracao } from '@/lib/dados/integracao';
import { limitador } from '@/lib/dados/limite';
import { log } from '@/lib/observabilidade';
import type { DependenciasDaIntegracao } from './comum';

/** Monta as dependências; importar não abre conexão. */
export function dependenciasDaIntegracao(): DependenciasDaIntegracao {
  return { repo: repositorioIntegracao(), limite: limitador(), log };
}
