/**
 * O 404 da administração sai igual ao da rota inexistente (spec 0021, RF-D02,
 * RN-532; revisão R020B-01).
 *
 * A causa da diferença (medida com `next start` em next@16.5.0, 2026-12-18):
 * todo `notFound()` lançado por uma página ou layout, até o mais simples,
 * derruba o shell da renderização no servidor (o React não roda error
 * boundary no servidor), e o Next responde com a casca
 * `<html id="__next_error__">` e o payload do RSC da rota pedida, com a
 * árvore de segmentos (`administracao`, `usuarios`) e os chunks da página; o
 * navegador desenha o not-found depois. Só a rota que não casa com nenhuma
 * pasta recebe o `/_not-found` desenhado no servidor. Por isso o proxy
 * reescreve a requisição de quem não administra para um caminho que nunca
 * casa (pasta com `_` é privada no App Router,
 * dist/docs/app/getting-started/project-structure.md, "Private folders"): a
 * resposta é a mesma da rota inexistente, e o payload leva só o caminho que a
 * pessoa já pediu.
 *
 * A convenção (ADR 0046, proposta): o proxy lê papel só neste prefixo e só
 * para escolher a página do 404; não é barreira, e a guarda da página, das
 * Server Actions e do banco continuam valendo. O `matcher` do `proxy.ts` tem
 * uma entrada própria para a área, sem exceção por extensão (R0201-01).
 *
 * Os papéis ficam aqui para o proxy e `app/administracao/_sessao.ts` usarem a
 * mesma lista. Página da administração que aceitar outro papel (as de
 * auditoria e privacidade, com o auditor) precisa de regra por caminho aqui
 * antes de existir, senão o proxy a esconde de quem pode vê-la.
 */
import type { Papel } from '@/lib/dominio/autenticacao';
import { rota } from '@/lib/rotas';

/** Quem vê as telas de `/administracao` (RF-D01; o auditor não vê as de pessoas, divergência 3). */
export const PAPEIS_DA_ADMINISTRACAO: readonly Papel[] = ['administrador'];

/** Destino da reescrita: pasta privada, nunca casa com rota (o 404 da raiz, `app/not-found.tsx`). */
export const DESTINO_DO_NAO_ENCONTRADO = '/_nao-encontrado';

/**
 * Se o caminho é da área de administração.
 *
 * @param caminho - O `pathname` da requisição.
 */
export function ehCaminhoDaAdministracao(caminho: string): boolean {
  const base = rota('administracao');
  return caminho === base || caminho.startsWith(`${base}/`);
}
