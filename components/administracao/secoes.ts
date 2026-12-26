/**
 * As seções da administração (spec 0021, RF-D03; spec 0033, RF-PS01): a
 * subnavegação e a seleção abaixo de 768 px saem desta lista, e só entra a
 * tela que existe. Sem Zod: a moldura e um Client Component importam.
 */
import type { NomeDoIcone } from '@/components/ui/icone';

export type ItemDaSecao = {
  rota: 'administracao.usuarios' | 'administracao.go-live' | 'administracao.privacidade' | 'administracao.autenticacao' | 'administracao.sla';
  rotulo: string;
  icone: NomeDoIcone;
};
export type Secao = { titulo: string; itens: readonly ItemDaSecao[] };

export const SECOES_DA_ADMINISTRACAO: readonly Secao[] = [
  { titulo: 'Pessoas e acessos', itens: [{ rota: 'administracao.usuarios', rotulo: 'Usuários', icone: 'users' }] },
  { titulo: 'Operação', itens: [{ rota: 'administracao.go-live', rotulo: 'Checklist de go-live', icone: 'circle-check' }] },
  { titulo: 'Controle', itens: [{ rota: 'administracao.privacidade', rotulo: 'Privacidade e retenção', icone: 'shield-check' }] },
  { titulo: 'Processo e SLA', itens: [{ rota: 'administracao.sla', rotulo: 'SLA', icone: 'clock' }] },
  { titulo: 'Instalação', itens: [{ rota: 'administracao.autenticacao', rotulo: 'Autenticação', icone: 'lock' }] },
];
