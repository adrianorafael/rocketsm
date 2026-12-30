/**
 * As seções da administração (spec 0021, RF-D03; spec 0033, RF-PS01; spec
 * 0031, RF-M01, com "Início" no topo, marcado só na própria página): a
 * subnavegação e a seleção abaixo de 768 px saem desta lista, e só entra a
 * tela que existe. Sem Zod: a moldura e um Client Component importam.
 */
import type { NomeDoIcone } from '@/components/ui/icone';

export type ItemDaSecao = {
  rota: 'administracao' | 'administracao.usuarios' | 'administracao.grupos' | 'administracao.papeis' | 'administracao.estrutura'
    | 'administracao.categorias' | 'administracao.servicos' | 'administracao.go-live' | 'administracao.notificacoes' | 'administracao.privacidade' | 'administracao.auditoria' | 'administracao.autenticacao' | 'administracao.sla'
    | 'administracao.prioridade' | 'administracao.parametros' | 'administracao.estados-e-motivos' | 'administracao.catalogo'
    | 'administracao.modelos' | 'administracao.portais' | 'administracao.marca';
  rotulo: string;
  icone: NomeDoIcone;
  /** Marca a seção só na própria página, nunca nas de baixo (o "Início"). */
  exato?: boolean;
};
export type Secao = { titulo: string; itens: readonly ItemDaSecao[] };

export const SECOES_DA_ADMINISTRACAO: readonly Secao[] = [
  { titulo: 'Geral', itens: [{ rota: 'administracao', rotulo: 'Início', icone: 'settings', exato: true }] },
  { titulo: 'Pessoas e acessos', itens: [
    { rota: 'administracao.usuarios', rotulo: 'Usuários', icone: 'users' },
    { rota: 'administracao.estrutura', rotulo: 'Estrutura organizacional', icone: 'folder-open' },
    { rota: 'administracao.grupos', rotulo: 'Grupos', icone: 'user-check' },
    { rota: 'administracao.papeis', rotulo: 'Papéis', icone: 'key-round' },
  ] },
  { titulo: 'Operação', itens: [
    { rota: 'administracao.go-live', rotulo: 'Checklist de go-live', icone: 'circle-check' },
    { rota: 'administracao.notificacoes', rotulo: 'Notificações', icone: 'bell' },
  ] },
  { titulo: 'Catálogo e portais', itens: [
    { rota: 'administracao.catalogo', rotulo: 'Catálogo', icone: 'shopping-cart' },
    { rota: 'administracao.modelos', rotulo: 'Modelos de tarefas', icone: 'wrench' },
    { rota: 'administracao.portais', rotulo: 'Portais', icone: 'monitor' },
    { rota: 'administracao.marca', rotulo: 'Marca', icone: 'laptop' },
  ] },
  { titulo: 'Controle', itens: [{ rota: 'administracao.auditoria', rotulo: 'Auditoria', icone: 'clock' }, { rota: 'administracao.privacidade', rotulo: 'Privacidade e retenção', icone: 'shield-check' }] },
  { titulo: 'Processo e SLA', itens: [
    { rota: 'administracao.sla', rotulo: 'SLA', icone: 'clock' },
    { rota: 'administracao.prioridade', rotulo: 'Matriz de prioridade', icone: 'triangle-alert' },
    { rota: 'administracao.estados-e-motivos', rotulo: 'Estados e motivos', icone: 'circle-pause' },
    { rota: 'administracao.categorias', rotulo: 'Categorias', icone: 'package' },
    { rota: 'administracao.servicos', rotulo: 'Serviços', icone: 'monitor' },
  ] },
  { titulo: 'Instalação', itens: [{ rota: 'administracao.parametros', rotulo: 'Parâmetros gerais', icone: 'settings' }, { rota: 'administracao.autenticacao', rotulo: 'Autenticação', icone: 'lock' }] },
];
