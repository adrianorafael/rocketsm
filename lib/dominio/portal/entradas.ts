/**
 * Entradas das telas novas do portal (spec 0025), validadas com Zod no
 * servidor (R6, CTRL-010). As mensagens e os limites moram em `./relato.ts`,
 * sem Zod, para as telas poderem importá-los (armadilha do Zod 4 e da CSP).
 */
import { z } from 'zod';
import { Id, opcional, Texto, Versao } from '@/lib/dominio/registros/entradas';
import { LIMITES_DO_RELATO as L, MENSAGENS_DO_RELATO as M } from './relato';

/** Slug de portal como `lerMoldura` aceita (nunca o id do formulário). */
const Slug = z.string().trim().min(1, M.portal).max(120, M.portal);
/** Número de INC fechado para "Relatar de novo"; o banco confere de novo. */
const NumeroDeIncidente = z.string().trim().toUpperCase().regex(/^INC\d{4,10}$/, M.relacionado);

export const EsquemaRelatarProblema = z.object({
  portal: Slug,
  titulo: z.string({ error: M.titulo }).trim().min(L.tituloMinimo, M.titulo).max(L.tituloMaximo, M.titulo),
  descricao: z.string({ error: M.descricao }).trim().min(L.descricaoMinima, M.descricao).max(L.descricaoMaxima, M.descricao),
  urgencia: z.enum(['alta', 'media', 'baixa'], { error: M.urgencia }),
  servicoId: opcional(Id(M.servico)),
  relacionado: opcional(NumeroDeIncidente),
});
export type EntradaRelatarProblema = z.infer<typeof EsquemaRelatarProblema>;

/** Mensagem do solicitante: nunca há `privada` aqui (RF-O18). */
export const EsquemaMensagemDoPortal = z.object({
  tarefaId: Id(M.mensagem),
  corpo: z.string({ error: M.mensagem }).trim().min(1, M.mensagem).max(L.mensagemMaxima, M.mensagem),
});
export type EntradaMensagemDoPortal = z.infer<typeof EsquemaMensagemDoPortal>;

/** Cancelar o próprio INC: o motivo é escolhido no servidor (RF-O21). */
export const EsquemaCancelarMeuIncidenteDoPortal = z.object({
  tarefaId: Id(M.generico),
  versao: Versao,
  observacao: opcional(Texto(L.motivoMaximo, M.motivo)),
});
export type EntradaCancelarMeuIncidenteDoPortal = z.infer<typeof EsquemaCancelarMeuIncidenteDoPortal>;

export const EsquemaPreviaDoCancelamento = z.object({ requisicaoId: Id(M.generico) });
export type EntradaPreviaDoCancelamento = z.infer<typeof EsquemaPreviaDoCancelamento>;

/** `?de=` da URL do relato: só o formato de número; o resto é ignorado. */
export function numeroDeRelatarDeNovo(valor: unknown): string | null {
  const r = NumeroDeIncidente.safeParse(valor);
  return r.success ? r.data : null;
}

/** `?tipo=` da busca. */
export function tipoDaBusca(valor: unknown): 'servicos' | 'artigos' | null {
  return valor === 'servicos' || valor === 'artigos' ? valor : null;
}

/** `?categoria=` da base: id positivo, senão nenhum filtro. */
export function categoriaDaBase(valor: unknown): number | null {
  return typeof valor === 'string' && /^[1-9]\d{0,15}$/.test(valor) ? Number(valor) : null;
}

/** `?termo=` da busca e da base: o texto aparado e cortado em 200; vazio vira nulo. */
export function termoDaUrl(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const t = valor.trim().slice(0, 300);
  return t === '' ? null : t;
}
