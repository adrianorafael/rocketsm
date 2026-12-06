'use server';
/**
 * Server Actions dos direitos do titular, sem tela (spec 0008, RF-L16), para
 * `/meu-perfil/meus-dados` quando o design vier. Assinatura
 * `(estadoAnterior, formulario)` para `useActionState`.
 *
 * Adaptador fino (ADR 0025): `exigirSessao`, Zod e o caso de uso com o
 * acesso a dados ligado ao cliente da pessoa. Titular, prazo e limite são do
 * banco; nenhum identificador vem do formulário. Nenhuma mensagem do banco
 * chega ao retorno (CTRL-045); o log nunca leva nome, e-mail nem conteúdo.
 *
 * CSRF: Server Actions têm a conferência de Origin do Next (CTRL-023).
 */
import type { z } from 'zod';
import type { ContextoLgpd } from '@/lib/casos-de-uso/lgpd/titular';
import { exportarMeusDados, pedirCorrecao as casoCorrecao, pedirEliminacao as casoEliminacao } from '@/lib/casos-de-uso/lgpd/titular';
import { FalhaDeDependencia, type Resultado } from '@/lib/dominio/erros';
import { EsquemaExportar, EsquemaPedirCorrecao, EsquemaPedirEliminacao } from '@/lib/dominio/lgpd/entradas';
import { ESTADO_DE_FALHA, estadoDaValidacao, estadoDoResultado, type EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { exigirSessao } from '@/lib/sessao';

function camposDe(formulario: FormData): Record<string, string | undefined> {
  const campos: Record<string, string | undefined> = {};
  for (const [nome, valor] of formulario.entries()) campos[nome] = typeof valor === 'string' ? valor : undefined;
  return campos;
}

async function executar<S extends z.ZodType, T>(
  esquema: S, formulario: FormData, caso: (contexto: ContextoLgpd, entrada: z.infer<S>) => Promise<Resultado<T>>, evento: string,
): Promise<EstadoDaAcaoDeRegistro<T>> {
  const sessao = await exigirSessao();
  const r = esquema.safeParse(camposDe(formulario));
  if (!r.success) return estadoDaValidacao(r.error);
  const contexto: ContextoLgpd = { dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId };
  try {
    return estadoDoResultado(await caso(contexto, r.data));
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro(evento, { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
}

/** Exporta os próprios dados (RF-L12): devolve o nome e o conteúdo do arquivo JSON. */
export async function exportar(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaExportar, formulario, async (contexto) => {
    const r = await exportarMeusDados(contexto);
    return r.ok ? { ok: true as const, valor: { nome: r.valor.nome, conteudo: r.valor.conteudo } } : r;
  }, 'lgpd.exportar_falhou');
}

/** Pede a correção de nome, cargo, departamento ou localidade (RF-L14). */
export async function pedirCorrecao(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaPedirCorrecao, formulario, casoCorrecao, 'lgpd.pedido_falhou');
}

/** Pede a eliminação dos próprios dados (RF-L14). */
export async function pedirEliminacao(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaPedirEliminacao, formulario, casoEliminacao, 'lgpd.pedido_falhou');
}
