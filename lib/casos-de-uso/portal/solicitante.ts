/**
 * Relato de problema, INC na visão do solicitante, prévia do cancelamento do
 * pedido e sugestão com limite (spec 0025, TELA-019, TELA-037, TELA-038,
 * RF-O08). O portal vem sempre do slug resolvido sob a RLS, nunca de um id do
 * formulário; o banco confere tudo de novo nas funções de forma fixa.
 */
import type { Gravacao } from '@/lib/dados/registros';
import type { Sugestao } from '@/lib/dados/conhecimento';
import type { IncidenteDoSolicitante, PreviaDoCancelamento, Relatado } from '@/lib/dados/portal';
import { LIMITES } from '@/lib/dominio/autenticacao';
import { ErroDeDominio, falha, FalhaDeDependencia, type Resultado, sucesso } from '@/lib/dominio/erros';
import type { EntradaSugerirArtigos } from '@/lib/dominio/conhecimento/entradas';
import type {
  EntradaCancelarMeuIncidenteDoPortal, EntradaMensagemDoPortal, EntradaPreviaDoCancelamento, EntradaRelatarProblema,
} from '@/lib/dominio/portal/entradas';
import { tituloDeRelatarDeNovo } from '@/lib/dominio/portal/apresentacao';
import { MENSAGENS_DO_RELATO as M } from '@/lib/dominio/portal/relato';
import type { ContextoCatalogo } from '@/lib/casos-de-uso/catalogo/contexto';
import { sugerirArtigos as sugerirSemLimite } from '@/lib/casos-de-uso/conhecimento/leitura';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { cancelarMeuIncidente } from '@/lib/casos-de-uso/registros/incidente';
import { adicionarNota } from '@/lib/casos-de-uso/registros/notas';

/** Número de INC aceito pela TELA-037; o resto é "não encontrado" sem ir ao banco. */
const NUMERO_DE_INCIDENTE = /^INC\d{4,10}$/;

/** O portal ativo pelo slug, sob a RLS; `null` como o inexistente. */
async function portalPeloSlug(contexto: ContextoCatalogo, slug: string): Promise<number | null> {
  const p = await contexto.dados.catalogo.lerPortal(slug);
  return p && p.tipo !== 'redirecionar' ? p.id : null;
}

/** TELA-019 (RF-O07, RF-O11): grava o INC pelo portal do slug. */
export async function relatarProblema(contexto: ContextoCatalogo, entrada: EntradaRelatarProblema): Promise<Resultado<Relatado>> {
  const portalId = await portalPeloSlug(contexto, entrada.portal);
  if (portalId === null) return falha(new ErroDeDominio('nao_encontrado', M.portal));
  return contexto.dados.portal.relatarProblema({
    portalId, titulo: entrada.titulo, descricao: entrada.descricao, urgencia: entrada.urgencia,
    servicoId: entrada.servicoId, relacionado: entrada.relacionado,
  }, contexto.idCorrelacao);
}

/**
 * "Relatar de novo" (RF-O11): o título proposto quando o INC é da pessoa e
 * está fechado; senão `null`, e o formulário abre vazio sem mensagem.
 */
export async function lerRelatarDeNovo(contexto: ContextoCatalogo, numero: string | null): Promise<{ numero: string; titulo: string } | null> {
  if (numero === null || !NUMERO_DE_INCIDENTE.test(numero)) return null;
  const inc = await contexto.dados.portal.lerIncidente(numero);
  if (inc === null || !inc.acoes.pode_relatar_de_novo) return null;
  return { numero: inc.numero, titulo: tituloDeRelatarDeNovo(inc.numero, inc.titulo) };
}

/** TELA-037 (RF-O15, RF-O16): o INC só para a solicitante; qualquer recusa é "não encontrado". */
export async function lerIncidenteParaTela(contexto: ContextoCatalogo, numero: string): Promise<IncidenteDoSolicitante | null> {
  if (!NUMERO_DE_INCIDENTE.test(numero)) return null;
  return contexto.dados.portal.lerIncidente(numero);
}

/**
 * As notas que a TELA-037 desenha formatadas (spec 0024, RF-IN14). Se a
 * leitura falhar, a conversa sai como texto: a página não cai por isso.
 */
export async function lerNotasFormatadas(contexto: ContextoCatalogo, numero: string): Promise<number[]> {
  try {
    return await contexto.dados.portal.lerFormatosDasNotas(numero);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('portal.formatos_das_notas_falhou', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return [];
  }
}

/** RF-O18: nota pública do solicitante; `privada` é sempre falso, nunca do formulário. */
export async function enviarMensagemDoPortal(contexto: ContextoCatalogo, entrada: EntradaMensagemDoPortal): Promise<Resultado<Gravacao>> {
  return adicionarNota(contexto, { tarefaId: entrada.tarefaId, corpo: entrada.corpo, privada: false });
}

/**
 * RF-O21: o motivo é escolhido no servidor, o ativo de `incidente` para o
 * solicitante, sem texto obrigatório, de menor `ordem`. Sem nenhum, a ação
 * não cancela (o banco exige o motivo).
 */
export async function cancelarMeuIncidenteDoPortal(
  contexto: ContextoCatalogo, entrada: EntradaCancelarMeuIncidenteDoPortal,
): Promise<Resultado<Gravacao>> {
  const motivo = (await contexto.dados.portal.lerMotivos('incidente')).find((m) => !m.exigeTexto);
  if (!motivo) throw new FalhaDeDependencia('banco', new Error('nenhum motivo de cancelamento de incidente para o solicitante'));
  return cancelarMeuIncidente(contexto, {
    tarefaId: entrada.tarefaId, versao: entrada.versao, motivoId: motivo.id, observacao: entrada.observacao,
  });
}

/** TELA-038 (RF-O23): a prévia na abertura do diálogo; `null` vira "não encontrado". */
export async function previaDoCancelamento(contexto: ContextoCatalogo, entrada: EntradaPreviaDoCancelamento): Promise<Resultado<PreviaDoCancelamento>> {
  const p = await contexto.dados.portal.previaDoCancelamento(entrada.requisicaoId);
  return p === null ? falha(new ErroDeDominio('nao_encontrado', 'Pedido não encontrado.')) : sucesso(p);
}

/** O que a sugestão com limite informa ao log de quem chama. */
export type AvisoDaSugestao = 'conhecimento.sugestao_limitada' | 'conhecimento.sugestao_sem_limite';

/**
 * RF-O08 (decisão 6): reserva a vaga `sugestao:<id da pessoa>` ANTES de
 * `sugerir_artigos`. Sem vaga ou com o limitador fora, devolve lista vazia sem
 * consultar o banco e avisa quem chama (que registra no log).
 */
export async function sugerirComLimite(
  contexto: ContextoCatalogo, entrada: EntradaSugerirArtigos, avisar: (evento: AvisoDaSugestao) => void,
): Promise<Resultado<Sugestao[]>> {
  let cabe: boolean;
  try {
    cabe = (await contexto.dados.limite.reservar(LIMITES.sugestao, contexto.usuarioId)).cabe;
  } catch {
    avisar('conhecimento.sugestao_sem_limite');
    return sucesso([]);
  }
  if (!cabe) {
    avisar('conhecimento.sugestao_limitada');
    return sucesso([]);
  }
  return sugerirSemLimite(contexto, entrada);
}
