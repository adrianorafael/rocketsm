/**
 * Leituras das telas de operação da administração (spec 0034, entrega A):
 * TELA-201, Checklist de go-live, e TELA-236, Privacidade e retenção. Só
 * leitura; a gravação é pelas ações de configuração e de LGPD.
 */
import type { ChecklistLido, Identificacao } from '@/lib/dados/configuracao';
import type { FinalidadeLida, PedidoNaFila, PoliticaLida } from '@/lib/dados/lgpd';
import { FUSO_DE_RESERVA } from '@/lib/dominio/administracao/apresentacao';
import type { AbaDePrivacidade } from '@/lib/dominio/lgpd/tela';
import { FalhaDeDependencia, type Resultado, sucesso } from '@/lib/dominio/erros';
import type { ContextoAdministracao } from './pessoas';

async function fusoDaInstalacao(contexto: ContextoAdministracao): Promise<string> {
  const r = await contexto.dados.configuracao.lerParametros().catch(semDependencia);
  return r?.ok ? r.valor.fuso : FUSO_DE_RESERVA;
}

/** Leitura que só enfeita a tela: falha de dependência vira `null`, o resto sobe. */
function semDependencia(erro: unknown): null {
  if (erro instanceof FalhaDeDependencia) return null;
  throw erro;
}

export type PaginaDoGoLive = {
  checklist: ChecklistLido;
  identificacao: Identificacao;
  fuso: string;
  /** Regras de notificação ativas; `null` quando não deu para ler (o aviso diz isso). */
  regrasAtivas: number | null;
  /** Definições de SLA ativas (PEND-607); `null` quando não deu para ler. Não impede o go-live. */
  slasAtivos: number | null;
};

/** O checklist, a identificação, o fuso e quantas regras e definições de SLA estão ativas. */
export async function lerPaginaDoGoLive(contexto: ContextoAdministracao, permiteDemo: boolean): Promise<Resultado<PaginaDoGoLive>> {
  const [checklist, identificacao, fuso, regras, sla] = await Promise.all([
    contexto.dados.configuracao.lerChecklistGoLive(permiteDemo),
    contexto.dados.configuracao.lerIdentificacao(),
    fusoDaInstalacao(contexto),
    contexto.dados.notificacoes.lerRegras().catch(semDependencia),
    contexto.dados.configuracao.lerSla().catch(semDependencia),
  ]);
  if (!checklist.ok) return checklist;
  if (!identificacao.ok) return identificacao;
  return sucesso({
    checklist: checklist.valor, identificacao: identificacao.valor, fuso,
    regrasAtivas: regras?.ok ? regras.valor.filter((r) => r.ativo).length : null,
    slasAtivos: sla?.ok ? sla.valor.definicoes.filter((d) => d.ativo).length : null,
  });
}

export type PaginaDePrivacidade =
  | { aba: 'pedidos'; fuso: string; pedidos: PedidoNaFila[] }
  | { aba: 'retencao'; fuso: string; politicas: PoliticaLida[]; finalidades: FinalidadeLida[] }
  | { aba: 'encarregado'; identificacao: Identificacao };

/** Só a aba pedida é lida. */
export async function lerPaginaDePrivacidade(
  contexto: ContextoAdministracao, aba: AbaDePrivacidade,
): Promise<Resultado<PaginaDePrivacidade>> {
  if (aba === 'encarregado') {
    const r = await contexto.dados.configuracao.lerIdentificacao();
    return r.ok ? sucesso({ aba, identificacao: r.valor }) : r;
  }
  const fuso = await fusoDaInstalacao(contexto);
  if (aba === 'pedidos') {
    const r = await contexto.dados.lgpd.filaDePedidos();
    return r.ok ? sucesso({ aba, fuso, pedidos: r.valor }) : r;
  }
  const [politicas, finalidades] = await Promise.all([contexto.dados.lgpd.lerPoliticas(), contexto.dados.lgpd.lerFinalidades()]);
  if (!politicas.ok) return politicas;
  if (!finalidades.ok) return finalidades;
  return sucesso({ aba, fuso, politicas: politicas.valor, finalidades: finalidades.valor });
}
