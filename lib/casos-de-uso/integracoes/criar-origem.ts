/**
 * Criação de origem de integração (spec 0006 RF-I21; J-04 passos 1 e 3;
 * RN-553, RN-565). Pronto para a tela de Administração > Integrações, que
 * espera o design (P-050): a credencial é gerada no servidor, o banco guarda
 * só o prefixo e o SHA-256, e o valor em claro volta uma única vez, nesta
 * resposta. Escopo sensível (`notas_privadas:*`, `chat:acoes`) é recusado
 * aqui e de novo na função do banco.
 */
import { z } from 'zod';
import type { ContextoExecucao } from '@/lib/casos-de-uso/contexto';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import { montarChaveApi, montarIdentificador, montarPrefixo } from '@/lib/dominio/integracoes/credenciais';
import { ESCOPOS, ESCOPOS_SENSIVEIS } from '@/lib/dominio/integracoes/escopos';
import { EsquemaMapeamento } from '@/lib/dominio/integracoes/mapeador';
import { regrasDaPredefinicao } from '@/lib/dominio/integracoes/predefinicoes';
import type { GeradorDeCredenciais } from '@/lib/seguranca/credenciais';
import { rota } from '@/lib/rotas';

export const EsquemaNovaOrigem = z.strictObject({
  nome: z.string().trim().min(3).max(120),
  tipo: z.enum(['api_rest', 'webhook_generico', 'alertmanager']),
  escopos: z.array(z.enum(ESCOPOS)).max(ESCOPOS.length).default([]),
  todosOsGrupos: z.boolean().default(false),
  grupos: z.array(z.number().int().positive()).max(200).default([]),
  grupoPadraoId: z.number().int().positive().nullable().default(null),
  solicitantePadraoId: z.uuid().nullable().default(null),
  validadeDias: z.number().int().min(1).max(730).default(365),
  /** Regras próprias do webhook genérico; sem elas, o payload nativo de 07. */
  regras: EsquemaMapeamento.optional(),
  autoResolver: z.boolean().default(false),
  /** Segmento `<ambiente>` da chave (`fsm_<ambiente>_...`). */
  ambiente: z.string().regex(/^[a-z]{2,10}$/).default('prod'),
});
export type EntradaNovaOrigem = z.input<typeof EsquemaNovaOrigem>;

export type CredencialCriada =
  | { tipo: 'chave_api'; chave: string; prefixo: string }
  | { tipo: 'webhook'; identificador: string; token: string; caminho: string };

const MENSAGEM_INVALIDA = 'Confira o tipo, os escopos, os grupos e a validade da origem.';
const MENSAGEM_SEM_SOLICITANTE = 'Escolha o solicitante padrão dos incidentes que o webhook abrir.';
const MENSAGEM_SENSIVEL = 'Escopos de notas privadas e de ações de chat pedem aprovação própria e não são criados aqui.';

/**
 * Cria a origem e devolve a credencial em claro, uma vez.
 *
 * @param contexto - Acesso a dados do administrador da sessão.
 * @param gerador - Bytes aleatórios e SHA-256 (lib/seguranca/credenciais.ts).
 */
export async function criarOrigemIntegracao(
  contexto: Pick<ContextoExecucao, 'dados'>,
  gerador: GeradorDeCredenciais,
  entrada: EntradaNovaOrigem,
): Promise<Resultado<{ origemId: number; credencial: CredencialCriada }>> {
  const v = EsquemaNovaOrigem.safeParse(entrada);
  if (!v.success) return falha(new ErroDeDominio('entrada_invalida', MENSAGEM_INVALIDA));
  const e = v.data;
  if (e.escopos.some((s) => ESCOPOS_SENSIVEIS.includes(s))) return falha(new ErroDeDominio('entrada_invalida', MENSAGEM_SENSIVEL));
  const ehApi = e.tipo === 'api_rest';
  if (ehApi && e.regras) return falha(new ErroDeDominio('entrada_invalida', MENSAGEM_INVALIDA));
  // O alerta vira INC pelo papel de integração: a política de `tarefas` pede
  // `incidentes:escrever` e um solicitante (o padrão da origem).
  if (!ehApi && !e.solicitantePadraoId) return falha(new ErroDeDominio('entrada_invalida', MENSAGEM_SEM_SOLICITANTE));

  let credencial: CredencialCriada;
  let segredo: string;
  let prefixo: string | null;
  let identificador: string | null = null;
  if (ehApi) {
    const c = montarChaveApi(e.ambiente, gerador.bytes(32), gerador.bytes(96));
    if (!c) throw new Error('bytes insuficientes para a chave');
    credencial = { tipo: 'chave_api', chave: c.chave, prefixo: c.prefixo };
    segredo = c.chave;
    prefixo = c.prefixo;
  } else {
    identificador = montarIdentificador(gerador.bytes(64));
    prefixo = montarPrefixo(gerador.bytes(32));
    if (!identificador || !prefixo) throw new Error('bytes insuficientes para o identificador');
    segredo = Buffer.from(gerador.bytes(32)).toString('base64url');
    credencial = { tipo: 'webhook', identificador, token: segredo, caminho: rota('api.v1.webhook', { identificador }) };
  }
  const predefinicao = e.tipo === 'alertmanager' ? 'alertmanager' : e.tipo === 'webhook_generico' ? 'generico' : null;
  const regras = e.regras ?? (e.tipo === 'alertmanager' ? regrasDaPredefinicao('alertmanager') : null);

  const r = await contexto.dados.integracoes.criarOrigem({
    nome: e.nome, tipo: e.tipo, prefixo, hashHex: gerador.resumo(segredo), identificador,
    escopos: ehApi ? e.escopos : ['incidentes:escrever'], todosOsGrupos: e.todosOsGrupos, grupos: e.grupos,
    grupoPadraoId: e.grupoPadraoId, solicitantePadraoId: e.solicitantePadraoId, validadeDias: e.validadeDias,
    predefinicao: regras ? predefinicao : null, regras, autoResolver: e.autoResolver,
  });
  if (!r.ok) return r;
  return sucesso({ origemId: r.valor, credencial });
}
