/**
 * Checklist de go-live (spec 0013, RF-W09 e RF-W15; RF-353, RN-544,
 * RN-548): `avaliarChecklist` é a porta TypeScript de
 * `privado.avaliar_go_live`, provada pelas mesmas fixtures (bloco
 * `checklist`). Fato ausente reprova (falha fechada). Domínio puro (SD-005).
 */
import { ITENS_AUTOMATICOS, ITENS_MANUAIS, type ItemDoChecklist } from './tipos';

/** Os fatos do banco (`privado.fatos_go_live`); `permite_demo` é `instalacao.permite_demo`, espelho do ambiente. */
export type FatosDoGoLive = {
  nome_configurado: boolean;
  bootstrap_concluido: boolean;
  administradores_ativos: number;
  mfa_administradores: boolean;
  permite_demo: boolean;
  modo_demo_ativo: boolean;
  lotes_demo_ativos: number;
  encarregado: boolean;
  bases_legais_confirmadas: boolean;
  chaves_sem_validade: number;
  confirmados: readonly string[];
};

export type ItemAvaliado = { item: ItemDoChecklist; tipo: 'automatico' | 'manual'; ok: boolean };
export type AvaliacaoDoGoLive = { itens: ItemAvaliado[]; concluivel: boolean };

/** Avalia os treze itens na ordem da tela. */
export function avaliarChecklist(fatos: Partial<FatosDoGoLive>): AvaliacaoDoGoLive {
  const f = {
    nome: fatos.nome_configurado ?? false,
    bootstrap: fatos.bootstrap_concluido ?? false,
    administradores: fatos.administradores_ativos ?? 0,
    mfa: fatos.mfa_administradores ?? false,
    permiteDemo: fatos.permite_demo ?? true,
    modoDemo: fatos.modo_demo_ativo ?? true,
    lotes: fatos.lotes_demo_ativos ?? 1,
    encarregado: fatos.encarregado ?? false,
    bases: fatos.bases_legais_confirmadas ?? false,
    chaves: fatos.chaves_sem_validade ?? 1,
    confirmados: fatos.confirmados ?? [],
  };
  const automaticos: Record<(typeof ITENS_AUTOMATICOS)[number], boolean> = {
    nome_da_empresa: f.nome,
    primeiro_administrador: f.bootstrap,
    segundo_administrador: f.administradores >= 2,
    mfa_administradores: f.mfa,
    demonstracao_bloqueada: !f.permiteDemo && !f.modoDemo && f.lotes === 0,
    politica_de_privacidade: f.encarregado && f.bases,
    chaves_com_validade: f.chaves === 0,
  };
  const itens: ItemAvaliado[] = [
    ...ITENS_AUTOMATICOS.map((item) => ({ item, tipo: 'automatico' as const, ok: automaticos[item] })),
    ...ITENS_MANUAIS.map((item) => ({ item, tipo: 'manual' as const, ok: f.confirmados.includes(item) })),
  ];
  return { itens, concluivel: itens.every((i) => i.ok) };
}
