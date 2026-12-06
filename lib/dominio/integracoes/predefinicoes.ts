/**
 * Predefinições do mapeador (ADR 0016, RF-374, spec 0006 RF-I15).
 *
 * `alertmanager`: o mapeamento da seção 3.3 de 07-integracoes, sobre o corpo
 * que o Alertmanager envia ao `webhook_config` (versão "4"; campos
 * conferidos em https://prometheus.io/docs/alerting/latest/configuration/#webhook_config
 * em 2026-12-06: `version`, `groupKey`, `truncatedAlerts`, `status`,
 * `receiver`, `groupLabels`, `commonLabels`, `commonAnnotations`,
 * `externalURL`, `notification_reason` e `alerts[]` com `status`, `labels`,
 * `annotations`, `startsAt`, `endsAt`, `generatorURL` e `fingerprint`).
 * Acréscimo: `detalhes` recebe os rótulos do alerta, que a nota privada de
 * abertura mostra (critério de aceite da seção 3.5 de 07).
 *
 * `generico`: sem mapeamento; o corpo já é o payload genérico (07, seção 3.2).
 * Domínio puro (SD-005).
 */
import type { Mapeamento } from './mapeador';

export const PREDEFINICOES = ['alertmanager', 'generico'] as const;
export type Predefinicao = (typeof PREDEFINICOES)[number];

export const MAPEAMENTO_ALERTMANAGER: Mapeamento = {
  nome: 'Alertmanager padrão',
  iterar_em: '$.alerts[*]',
  campos: {
    status: { caminho: '$.status', converter: { firing: 'disparado', resolved: 'resolvido' } },
    chave_deduplicacao: { modelo: 'am:{{ $.fingerprint }}' },
    chave_correlacao: { modelo: 'am:{{ $$.groupKey }}' },
    titulo: { modelo: '[{{ $.labels.severity }}] {{ $.labels.alertname }} em {{ $.labels.instance }}' },
    descricao: { modelo: '{{ $.annotations.summary }}\n\n{{ $.annotations.description }}' },
    impacto: { caminho: '$.labels.severity', converter: { critical: 'alto', warning: 'medio', info: 'baixo' }, padrao: 'medio' },
    urgencia: { caminho: '$.labels.severity', converter: { critical: 'alta', warning: 'media', info: 'baixa' }, padrao: 'media' },
    servico_afetado: { caminho: '$.labels.service', padrao: 'Não informado' },
    grupo: { caminho: '$.labels.team', converter: { infra: 'Infraestrutura', dba: 'Banco de Dados' }, padrao: 'Service Desk N1' },
    link_origem: { caminho: '$.generatorURL' },
    ocorrido_em: { caminho: '$.startsAt' },
    detalhes: { caminho: '$.labels' },
  },
};

/** Regras de cada predefinição; `null` quando o corpo já é o payload genérico. */
export function regrasDaPredefinicao(p: Predefinicao): Mapeamento | null {
  return p === 'alertmanager' ? MAPEAMENTO_ALERTMANAGER : null;
}
