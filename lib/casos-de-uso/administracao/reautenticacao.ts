/**
 * Reautenticação das ações que dão ou tiram conta privilegiada (spec 0021,
 * RF-D20 a RF-D23). A pré-conferência da Server Action: o fator estabelecido
 * (`motivoDoFator` sobre a lista crua de `mfa.listFactors()` e o relógio de
 * `public.meu_relogio_de_fatores()`) e o `totp` do `amr` há até 540 s
 * (`reautenticacaoRecente` com a margem de 60 s). A barreira é a do banco
 * (`privado.exigir_reautenticacao`, `28R02` antes de `28R01`); esta conferência
 * dá a mensagem certa e evita a gravação em vão.
 *
 * Falha de `listFactors` ou do relógio sobe como `FalhaDeDependencia` (R0021-33):
 * nunca vira lista vazia, que diria "cadastre" a quem tem fator.
 */
import {
  MARGEM_DA_ACAO_SEGUNDOS, motivoDoFator, PRAZO_DA_REAUTENTICACAO_SEGUNDOS, PRAZO_DO_FATOR_SEGUNDOS, reautenticacaoRecente,
  type MotivoDoFator,
} from '@/lib/dominio/reautenticacao';
import { FUSO_DE_RESERVA } from '@/lib/dominio/administracao/apresentacao';
import { dataEHoraNoFuso } from '@/lib/dominio/administracao/datas';
import { MENSAGENS_DE_ADMINISTRACAO as M } from '@/lib/dominio/administracao/mensagens';
import { PAPEIS_COM_CONFIRMACAO } from '@/lib/dominio/administracao/tipos';
import { ErroDeDominio, falha, type Resultado } from '@/lib/dominio/erros';
import type { ContextoExecucao } from '@/lib/casos-de-uso/contexto';

/** Por que a ação pediu a reautenticação: o motivo do fator, ou `codigo` (falta a confirmação recente). */
export type MotivoDaReautenticacao = Exclude<MotivoDoFator, 'estabelecido'> | 'codigo';

/** Recusa da reautenticação, com o motivo para a tela escolher entre o diálogo, o link e a mensagem. */
export class ErroDeReautenticacao extends ErroDeDominio {
  readonly motivo: MotivoDaReautenticacao;

  constructor(motivo: MotivoDaReautenticacao, mensagem: string) {
    super(motivo === 'codigo' ? 'reautenticacao_exigida' : 'fator_nao_estabelecido', mensagem);
    this.name = 'ErroDeReautenticacao';
    this.motivo = motivo;
  }
}

/** O mínimo do contexto que a conferência lê. */
export type ContextoDaReautenticacao = Pick<ContextoExecucao, 'dados' | 'agora'> & {
  /** Horário (segundos) do método `totp` no `amr` assinado da sessão; nulo sem ele. */
  segundoFatorEm?: number | null;
};

/** Se o conjunto de papéis tem `administrador` ou `auditor` (P-315). */
export function temPapelPrivilegiado(papeis: readonly string[]): boolean {
  return papeis.some((p) => (PAPEIS_COM_CONFIRMACAO as readonly string[]).includes(p));
}

/** Se um papel privilegiado entra ou sai entre os dois conjuntos (RF-D20, primeira linha). */
export function mudaPapelPrivilegiado(antes: readonly string[], depois: readonly string[]): boolean {
  return (PAPEIS_COM_CONFIRMACAO as readonly string[]).some((p) => antes.includes(p) !== depois.includes(p));
}

async function liberacaoEm(contexto: ContextoDaReautenticacao, relogio: number | null): Promise<string | null> {
  if (relogio === null) return null;
  // Sem os parâmetros, o fuso de reserva: a data da liberação ainda aparece.
  const parametros = await contexto.dados.configuracao.lerParametros().catch(() => null);
  const fuso = parametros?.ok ? parametros.valor.fuso : FUSO_DE_RESERVA;
  return dataEHoraNoFuso(new Date((relogio + PRAZO_DO_FATOR_SEGUNDOS) * 1000), fuso);
}

async function erroDoFator(contexto: ContextoDaReautenticacao, motivo: Exclude<MotivoDoFator, 'estabelecido'>, relogio: number | null) {
  if (motivo === 'sem_fator') return new ErroDeReautenticacao(motivo, M.reautenticacaoSemFator);
  if (motivo === 'mais_de_um') return new ErroDeReautenticacao(motivo, M.reautenticacaoMaisDeUmFator);
  const data = await liberacaoEm(contexto, relogio);
  return new ErroDeReautenticacao(motivo, data ? M.reautenticacaoFatorRecente(data) : M.reautenticacaoFatorRecenteSemData);
}

/** O motivo do fator de quem pede, com o relógio; falha de leitura sobe como `FalhaDeDependencia`. */
async function lerMotivo(contexto: ContextoDaReautenticacao): Promise<{ motivo: MotivoDoFator; relogio: number | null }> {
  const [fatores, relogio] = await Promise.all([
    contexto.dados.autenticacao.listarFatoresCrus(), contexto.dados.autenticacao.lerRelogioDosFatores(),
  ]);
  const agora = Math.floor(contexto.agora().getTime() / 1000);
  return { motivo: motivoDoFator(fatores, relogio, agora), relogio };
}

/**
 * Confere a reautenticação antes de gravar: o fator estabelecido e o código
 * confirmado há até 540 s. Devolve `null` quando a ação pode seguir.
 */
export async function conferirReautenticacao(contexto: ContextoDaReautenticacao): Promise<ErroDeReautenticacao | null> {
  const { motivo, relogio } = await lerMotivo(contexto);
  if (motivo !== 'estabelecido') return erroDoFator(contexto, motivo, relogio);
  const agora = Math.floor(contexto.agora().getTime() / 1000);
  const amr = contexto.segundoFatorEm == null ? [] : [{ method: 'totp', timestamp: contexto.segundoFatorEm }];
  if (!reautenticacaoRecente(amr, agora, PRAZO_DA_REAUTENTICACAO_SEGUNDOS - MARGEM_DA_ACAO_SEGUNDOS)) {
    return new ErroDeReautenticacao('codigo', M.reautenticacaoExigida);
  }
  return null;
}

/**
 * A recusa do banco com o motivo: `28R01` (já traduzido para
 * `reautenticacao_exigida`) abre o diálogo; `28R02` (`fator_nao_estabelecido`)
 * ganha a mensagem pela leitura do fator, e, se a leitura falhar, fica a
 * genérica sem data. Outro resultado passa igual.
 */
export async function refinarRecusa<T>(contexto: ContextoDaReautenticacao, r: Resultado<T>): Promise<Resultado<T>> {
  if (r.ok || r.erro instanceof ErroDeReautenticacao) return r;
  if (r.erro.codigo === 'reautenticacao_exigida') return falha(new ErroDeReautenticacao('codigo', M.reautenticacaoExigida));
  if (r.erro.codigo !== 'fator_nao_estabelecido') return r;
  try {
    const { motivo, relogio } = await lerMotivo(contexto);
    if (motivo !== 'estabelecido') return falha(await erroDoFator(contexto, motivo, relogio));
  } catch {
    // A mensagem genérica basta: nada foi gravado.
  }
  return falha(new ErroDeReautenticacao('recente', M.reautenticacaoFatorRecenteSemData));
}

/**
 * Roda a gravação com a reautenticação: confere antes quando `exigir` é
 * verdadeiro e, depois, refina a recusa do banco (que decide também quando
 * a ação não sabe a condição, como no convite reenviado).
 */
export async function comReautenticacao<T>(
  contexto: ContextoDaReautenticacao, exigir: boolean, gravar: () => Promise<Resultado<T>>,
): Promise<Resultado<T>> {
  if (exigir) {
    const erro = await conferirReautenticacao(contexto);
    if (erro) return falha(erro);
  }
  return refinarRecusa(contexto, await gravar());
}
