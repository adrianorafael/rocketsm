/**
 * Aprovação da mudança (spec 0009, RF-P15, RF-P16; RN-265, RN-266,
 * RN-268, RN-272; P-060 e P-061 propostas). Domínio puro.
 *
 * `planoDeAprovacao` e `resultadoDoNivel` são a porta de
 * `privado.plano_aprovacao_mudanca` e `privado.resultado_nivel_mudanca`,
 * provadas pelas fixtures `plano` e `nivel` de
 * tests/fixtures/mudancas-casos.json. O RITM continua com a regra da spec
 * 0007 (lib/dominio/aprovacoes/decisao.ts), sem maioria.
 */
import type { VarianteDeMudanca } from '@/lib/dominio/registros/tipos';
import type { Risco } from './risco';

export const ALVOS_DE_APROVACAO = ['dono_servico', 'gestores', 'cab'] as const;
export type AlvoDeAprovacao = (typeof ALVOS_DE_APROVACAO)[number];

export const MODOS_DE_NIVEL = ['todos', 'qualquer_um', 'maioria'] as const;
export type ModoDeNivel = (typeof MODOS_DE_NIVEL)[number];

export type NivelDoPlano = { nivel: number; alvo: AlvoDeAprovacao; modo: ModoDeNivel };

const GESTORES: readonly NivelDoPlano[] = [{ nivel: 1, alvo: 'gestores', modo: 'qualquer_um' }];

/**
 * O plano fixo da RN-265: a padrão não passa por aprovação; reprogramação,
 * emergencial e risco baixo, um nível dos gestores; médio, o dono do serviço
 * e depois os gestores; alto, o dono e depois o CAB em maioria.
 */
export function planoDeAprovacao(variante: VarianteDeMudanca, risco: Risco, reprogramacao: boolean): readonly NivelDoPlano[] {
  if (variante === 'padrao') return [];
  if (reprogramacao || variante === 'emergencial' || risco === 'baixo') return GESTORES;
  const dono: NivelDoPlano = { nivel: 1, alvo: 'dono_servico', modo: 'todos' };
  return risco === 'medio'
    ? [dono, { nivel: 2, alvo: 'gestores', modo: 'qualquer_um' }]
    : [dono, { nivel: 2, alvo: 'cab', modo: 'maioria' }];
}

export type ResultadoDoNivel = 'aprovado' | 'rejeitado' | null;

/**
 * Resultado do nível pelas decisões até aqui; nulo enquanto indeciso.
 * `maioria` aprova com mais da metade aprovada e rejeita quando a maioria
 * fica impossível (metade ou mais rejeitada).
 */
export function resultadoDoNivel(modo: ModoDeNivel, aprovadas: number, rejeitadas: number, total: number): ResultadoDoNivel {
  if (total <= 0) return null;
  switch (modo) {
    case 'qualquer_um':
      if (aprovadas > 0) return 'aprovado';
      return rejeitadas === total ? 'rejeitado' : null;
    case 'maioria':
      if (aprovadas * 2 > total) return 'aprovado';
      return rejeitadas * 2 >= total ? 'rejeitado' : null;
    case 'todos':
      if (rejeitadas > 0) return 'rejeitado';
      return aprovadas === total ? 'aprovado' : null;
  }
}
