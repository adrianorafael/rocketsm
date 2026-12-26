/**
 * As seções da administração (spec 0021, RF-D03; spec 0033, RF-PS01): a
 * subnavegação e a seleção abaixo de 768 px saem desta lista, e só entra a
 * tela que existe. Sem Zod: a moldura e um Client Component importam.
 */
import type { NomeDoIcone } from '@/components/ui/icone';

export type ItemDaSecao = { rota: 'administracao.usuarios' | 'administracao.autenticacao'; rotulo: string; icone: NomeDoIcone };
export type Secao = { titulo: string; itens: readonly ItemDaSecao[] };

export const SECOES_DA_ADMINISTRACAO: readonly Secao[] = [
  { titulo: 'Pessoas e acessos', itens: [{ rota: 'administracao.usuarios', rotulo: 'Usuários', icone: 'users' }] },
  { titulo: 'Instalação', itens: [{ rota: 'administracao.autenticacao', rotulo: 'Autenticação', icone: 'shield-check' }] },
];
