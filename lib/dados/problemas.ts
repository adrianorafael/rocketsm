/**
 * Acesso a dados do problema (spec 0009, RF-P01 a RF-P08, RF-P26). Tudo
 * pelo cliente da pessoa (publishable key e cookies), só por RPC da
 * migração 20261209100000; nenhuma chamada usa a secret key. Os avanços pela
 * RPC genérica (`mudar_estado`) ficam em lib/dados/registros.ts.
 */
import 'server-only';
import { z } from 'zod';
import type { Resultado } from '@/lib/dominio/erros';
import { ErroDeDominio, falha, sucesso } from '@/lib/dominio/erros';
import type { ContextoDeProblema } from '@/lib/dominio/problemas/guardas';
import { MOTIVOS_PENDENTES, type MotivoPendente } from '@/lib/dominio/problemas/guardas';
import { MENSAGENS_DE_PROBLEMA as M } from '@/lib/dominio/problemas/mensagens';
import type { Gravacao } from './registros';
import { chamarRpc, type ClienteRpc, comoGravacao, formato, Gravado, traducoesPadrao } from './rpc';

export type ClienteProblemas = ClienteRpc;

const PADRAO = traducoesPadrao({
  semPermissao: M.semPermissao, naoEncontrado: M.naoEncontrado, conflitoDeVersao: M.conflitoDeVersao,
  regraViolada: M.regraViolada, entradaInvalida: M.entradaInvalida,
});

const Contexto = z.object({
  id: z.number().int(),
  servico_preenchido: z.boolean(),
  causa_raiz_tamanho: z.number().int(),
  contorno_preenchido: z.boolean(),
  solucao_definitiva_tamanho: z.number().int(),
  justificativa_sem_mudanca: z.boolean(),
  artigo_id: z.number().int().nullable(),
  artigo_estado: z.string().nullable(),
  mudanca_resolveu: z.boolean(),
  ptask_abertas: z.number().int(),
  dias_uteis_desde_resolucao: z.number().int().nullable(),
  incidentes: z.array(z.object({
    id: z.number().int(), numero: z.string(), estado: z.string(), motivo_pendente: z.enum(MOTIVOS_PENDENTES).nullable(),
  })),
}).strict();

/** Os sinais das guardas (`public.contexto_de_problema`); nulo quando a pessoa não lê o interno ou não é PRB. */
export async function lerContexto(cliente: ClienteProblemas, tarefaId: number): Promise<ContextoDeProblema | null> {
  const r = await chamarRpc(cliente, 'contexto_de_problema', { p_tarefa_id: tarefaId }, PADRAO);
  if (!r.ok || r.valor === null) return null;
  const c = formato(Contexto, r.valor);
  return {
    id: c.id, servicoPreenchido: c.servico_preenchido, causaRaizTamanho: c.causa_raiz_tamanho, contornoPreenchido: c.contorno_preenchido,
    solucaoDefinitivaTamanho: c.solucao_definitiva_tamanho, justificativaSemMudanca: c.justificativa_sem_mudanca, artigoId: c.artigo_id,
    artigoEstado: c.artigo_estado, mudancaResolveu: c.mudanca_resolveu, ptaskAbertas: c.ptask_abertas,
    diasUteisDesdeResolucao: c.dias_uteis_desde_resolucao,
    incidentes: c.incidentes.map((i) => ({ id: i.id, numero: i.numero, estado: i.estado, motivoPendente: i.motivo_pendente })),
  };
}

export type NovoProblema = {
  titulo: string | null; descricao: string | null; impacto: string; urgencia: string; grupoId: number; servicoId: number | null;
  categoriaId: number | null; sistemasAfetados: string | null; responsavelId: string | null; incidentes: number[] | null;
};

/**
 * A causa do 23514 do registro, lida da mensagem do banco SÓ para escolher a
 * do domínio (RF-PB08): incidente já vinculado, demonstração com real, ou a
 * regra genérica. A mensagem do banco nunca sai daqui.
 */
function causaDaRegra(mensagem: unknown): string {
  const texto = typeof mensagem === 'string' ? mensagem : '';
  if (texto.includes('vinculado a um problema')) return M.incidenteJaVinculado;
  if (texto.includes('demonstração')) return M.misturaDeDemonstracao;
  return M.regraViolada;
}

/** Registra o PRB, proativo ou a partir de incidentes (`public.registrar_problema`). */
export async function registrarProblema(cliente: ClienteProblemas, p: NovoProblema, idCorrelacao: string): Promise<Resultado<Gravacao>> {
  let mensagemDoBanco: unknown;
  const observado: ClienteProblemas = {
    rpc: async (nome, argumentos) => {
      const r = await cliente.rpc(nome, argumentos);
      mensagemDoBanco = (r.error as { message?: unknown } | null | undefined)?.message;
      return r;
    },
  };
  const r = await chamarRpc(observado, 'registrar_problema', {
    p_titulo: p.titulo, p_descricao: p.descricao, p_impacto: p.impacto, p_urgencia: p.urgencia, p_grupo_id: p.grupoId,
    p_servico_id: p.servicoId, p_categoria_id: p.categoriaId, p_sistemas_afetados: p.sistemasAfetados,
    p_responsavel_id: p.responsavelId, p_incidentes: p.incidentes, p_id_correlacao: idCorrelacao,
  }, PADRAO);
  if (!r.ok && r.erro.codigo === 'regra_violada') {
    return falha(new ErroDeDominio('regra_violada', causaDaRegra(mensagemDoBanco)));
  }
  // Só com incidente o título pode faltar aqui: o primeiro é restrito e não é copiado (RF-PB06).
  if (!r.ok && r.erro.codigo === 'entrada_invalida' && String(mensagemDoBanco).includes('título obrigatório')) {
    return falha(new ErroDeDominio('entrada_invalida', M.tituloDoRestrito));
  }
  return comoGravacao(r);
}

// ---------------------------------------------------------------------
// Leituras das telas (spec 0027, RF-PB27, RF-PB28)
// ---------------------------------------------------------------------

const Texto = z.string().nullable();
const Vinculada = z.strictObject({ id: z.number().int(), numero: z.string(), titulo: z.string(), estado: z.string(), resultado: Texto });

const Artigo = z.strictObject({
  id: z.number().int(), numero: z.string(), titulo: z.string(), estado: z.string(), versao: z.number().int(), visibilidade: z.string(),
  categoria_id: z.number().int().nullable(), servico_id: z.number().int().nullable(), resumo: Texto, palavras_chave: z.array(z.string()),
  corpo: z.string(), sintomas: Texto, causa: Texto, contorno: Texto, proprio: z.boolean(), pode_editar: z.boolean(), pode_publicar: z.boolean(),
});
export type ArtigoDoProblema = z.infer<typeof Artigo>;

const Identificacao = {
  id: z.number().int(), numero: z.string(), estado: z.string(), versao: z.number().int(),
};

const SemInterno = z.strictObject({ ...Identificacao, pode_ler_interno: z.literal(false) });
const Completo = z.strictObject({
  ...Identificacao,
  pode_ler_interno: z.literal(true),
  sensivel: z.boolean(),
  pode_atender: z.boolean(),
  coordena: z.boolean(),
  analise: z.strictObject({
    causa_raiz: Texto, metodo: Texto, contorno: Texto, solucao_definitiva: Texto, justificativa_sem_mudanca: Texto,
    artigo_id: z.number().int().nullable(),
  }),
  causa_identificada: z.strictObject({ em: z.string(), por: Texto }).nullable(),
  incidentes: z.array(z.strictObject({
    id: z.number().int(), numero: z.string(), titulo: z.string(), estado: z.string(), aberto_por: Texto, aberto_em: z.string(),
  })),
  incidentes_ocultos: z.number().int().nonnegative(),
  mudancas_causadoras: z.array(Vinculada),
  mudancas_que_resolvem: z.array(Vinculada),
  tarefas: z.array(z.strictObject({
    id: z.number().int(), numero: z.string(), titulo: z.string(), estado: z.string(), grupo: Texto, responsavel: Texto,
  })),
  artigos: z.array(Artigo),
  tem_rascunho_oculto: z.boolean(),
  categorias: z.array(z.strictObject({ id: z.number().int(), nome: z.string() })),
});
const Leitura = z.discriminatedUnion('pode_ler_interno', [SemInterno, Completo]).nullable();
export type ProblemaDoAtendimento = z.infer<typeof Completo>;
export type LeituraDoProblema = z.infer<typeof Leitura>;

/** A TELA-107 (`public.ler_problema_do_atendimento`). Nulo: inexistente ou invisível (404). */
export async function lerDoAtendimento(cliente: ClienteProblemas, numero: string): Promise<LeituraDoProblema> {
  const r = await chamarRpc(cliente, 'ler_problema_do_atendimento', { p_numero: numero }, PADRAO);
  return r.ok ? formato(Leitura, r.valor) : null;
}

const Preparacao = z.strictObject({
  itens: z.array(z.strictObject({
    numero: z.string(), id: z.number().int().nullable(), encontrado: z.boolean(), estado: Texto,
    ja_tem_problema: z.boolean(), pode_vincular: z.boolean(), sensivel: z.boolean(),
  })),
  copia: z.strictObject({
    titulo: Texto, descricao: Texto, servico_id: z.number().int().nullable(), impacto: Texto, urgencia: Texto,
    grupo_id: z.number().int().nullable(),
  }).nullable(),
});
export type PreparacaoDeProblema = z.infer<typeof Preparacao>;

/** A prévia dos incidentes de onde o problema nasce (`public.preparar_problema`). */
export async function preparar(cliente: ClienteProblemas, numeros: readonly string[]): Promise<Resultado<PreparacaoDeProblema>> {
  const r = await chamarRpc(cliente, 'preparar_problema', { p_numeros: numeros }, PADRAO);
  return r.ok ? sucesso(formato(Preparacao, r.valor)) : r;
}

export type Analise = {
  tarefaId: number; versao: number; causaRaiz: string | null; metodo: string | null; contorno: string | null;
  solucaoDefinitiva: string | null; justificativaSemMudanca: string | null;
};

/** Grava a análise (`public.registrar_analise_problema`): nulo mantém, vazio limpa. */
export async function registrarAnalise(cliente: ClienteProblemas, a: Analise, idCorrelacao: string): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'registrar_analise_problema', {
    p_tarefa_id: a.tarefaId, p_versao: a.versao, p_causa_raiz: a.causaRaiz, p_metodo: a.metodo, p_contorno: a.contorno,
    p_solucao_definitiva: a.solucaoDefinitiva, p_justificativa_sem_mudanca: a.justificativaSemMudanca, p_id_correlacao: idCorrelacao,
  }, PADRAO));
}

/** Liga o artigo de erro conhecido (`public.vincular_erro_conhecido`). */
export async function vincularErroConhecido(
  cliente: ClienteProblemas, tarefaId: number, versao: number, artigoId: number, idCorrelacao: string,
): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'vincular_erro_conhecido', {
    p_tarefa_id: tarefaId, p_versao: versao, p_artigo_id: artigoId, p_id_correlacao: idCorrelacao,
  }, PADRAO, { '22023': { codigo: 'entrada_invalida', mensagem: M.artigoInvalido } }));
}

export type Resolucao = {
  tarefaId: number; versao: number; solucao: string | null; justificativaSemMudanca: string | null; incidentes: number[] | null; texto: string | null;
};
export type ResolucaoGravada = Gravacao & { resolvidos: number[]; pendentes: { id: number; motivo: MotivoPendente }[] };

const Resolvido = Gravado.extend({
  resolvidos: z.array(z.number().int()),
  pendentes: z.array(z.object({ id: z.number().int(), motivo: z.enum(MOTIVOS_PENDENTES) })),
});

/** Resolve o PRB e os INC escolhidos (`public.resolver_problema`). */
export async function resolverProblema(cliente: ClienteProblemas, r: Resolucao, idCorrelacao: string): Promise<Resultado<ResolucaoGravada>> {
  const resposta = await chamarRpc(cliente, 'resolver_problema', {
    p_tarefa_id: r.tarefaId, p_versao: r.versao, p_solucao: r.solucao, p_justificativa_sem_mudanca: r.justificativaSemMudanca,
    p_incidentes: r.incidentes, p_texto: r.texto, p_id_correlacao: idCorrelacao,
  }, PADRAO);
  return resposta.ok ? sucesso(formato(Resolvido, resposta.valor)) : resposta;
}

/** Fecha o PRB, com a justificativa do fechamento antecipado (`public.fechar_problema`). */
export async function fecharProblema(
  cliente: ClienteProblemas, tarefaId: number, versao: number, justificativa: string | null, idCorrelacao: string,
): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'fechar_problema', {
    p_tarefa_id: tarefaId, p_versao: versao, p_justificativa: justificativa, p_id_correlacao: idCorrelacao,
  }, PADRAO));
}
