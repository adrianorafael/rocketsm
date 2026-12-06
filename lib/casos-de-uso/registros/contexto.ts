/**
 * Contexto dos casos de uso de registros (spec 0004, SD-006): o acesso a
 * dados já ligado ao cliente da sessão, o id de correlação (que as RPCs
 * gravam nos eventos) e o relógio. O caso de uso nunca lê sessão, cabeçalho
 * nem variável de ambiente.
 */
import type { ContextoExecucao } from '@/lib/casos-de-uso/contexto';
import { ErroDeDominio, falha } from '@/lib/dominio/erros';
import { MENSAGENS_DE_REGISTRO } from '@/lib/dominio/registros/mensagens';

export type ContextoRegistros = Pick<ContextoExecucao, 'dados' | 'idCorrelacao' | 'agora'>;

/** Registro que não existe ou que a pessoa não vê: 404, sem dizer qual dos dois (SD-010, RF-083). */
export const naoEncontrado = () => falha(new ErroDeDominio('nao_encontrado', MENSAGENS_DE_REGISTRO.naoEncontrado));

/** A versão lida pela tela já não é a do banco (RN-018). */
export const conflitoDeVersao = () => falha(new ErroDeDominio('conflito_de_versao', MENSAGENS_DE_REGISTRO.conflitoDeVersao));
