/**
 * Instância do log da aplicação, com a instalação, a versão e o nível do
 * ambiente validado (SD-080). Código de servidor importa daqui; os testes usam
 * `criarLog` de ./log com saída e relógio próprios.
 */
import 'server-only';
import { env } from '@/lib/env';
import pacote from '@/package.json';
import { criarLog, montarVersao } from './log';

export { pilhaSemMensagem } from './log';

export const log = criarLog({
  instalacao: env.FEEDSM_INSTALACAO_SLUG,
  versao: montarVersao(pacote.version, env.VERCEL_GIT_COMMIT_SHA),
  nivelMinimo: env.FEEDSM_LOG_NIVEL,
});

export { CABECALHO_CORRELACAO, idCorrelacaoDe, idCurto } from './correlacao';
