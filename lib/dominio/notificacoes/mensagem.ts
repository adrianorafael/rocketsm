/**
 * Texto das notificações de saída (spec 0005 RF-S05, CTRL-003, ADR 0006).
 *
 * O texto nasce do resumo do evento, que nunca leva corpo de nota (spec 0004),
 * e do número do registro. Regras:
 * - registro sensível nunca mostra o título (RN-331), em canal nenhum;
 * - nota privada tem texto fixo, sem resumo nem corpo (RN-580, REV-031);
 * - SLA tem texto próprio a partir de `dados` (métrica e percentual).
 *
 * O gatilho `privado.recusar_nota_privada_na_saida` continua como segunda
 * barreira no banco. Os modelos editáveis (RF-257) ficam em modelos.ts
 * (spec 0014), que volta a este texto quando não há modelo.
 */

export type EventoParaMensagem = {
  tipo_evento: string;
  resumo: string;
  dados: Record<string, unknown>;
};

export type RegistroParaMensagem = {
  numero: string;
  titulo: string;
  sensivel: boolean;
};

export type Mensagem = {
  /** Assunto do e-mail e título do aviso no app. */
  assunto: string;
  /** Texto simples do e-mail e do aviso. */
  corpo: string;
};

const METRICAS: Record<string, string> = { resposta: 'primeira resposta', resolucao: 'resolução' };

function metrica(dados: Record<string, unknown>): string {
  const m = typeof dados.metrica === 'string' ? dados.metrica : '';
  return METRICAS[m] ?? 'atendimento';
}

/** A frase do evento, sem título nem corpo. */
export function fraseDoEvento(evento: EventoParaMensagem): string {
  switch (evento.tipo_evento) {
    case 'nota_privada':
      return 'Nova nota interna';
    case 'sla_alerta': {
      const p = Number(evento.dados.percentual);
      return Number.isFinite(p) ? `SLA de ${metrica(evento.dados)} em ${p}% do prazo` : `Alerta de SLA de ${metrica(evento.dados)}`;
    }
    case 'sla_violado':
      return `SLA de ${metrica(evento.dados)} violado`;
    default:
      return evento.resumo.trim();
  }
}

/**
 * Monta assunto e corpo de uma notificação.
 *
 * @param link - Endereço absoluto do registro, quando a instalação souber montá-lo.
 */
export function montarMensagem(evento: EventoParaMensagem, registro: RegistroParaMensagem, link?: string): Mensagem {
  const frase = fraseDoEvento(evento);
  const referencia = registro.sensivel ? registro.numero : `${registro.numero} (${registro.titulo.trim()})`;
  const linhas = [frase, '', `Registro: ${referencia}`];
  if (link) linhas.push(`Abrir: ${link}`);
  linhas.push('', 'Mensagem automática do FeedSM. Os detalhes ficam no registro, para quem tem acesso.');
  return { assunto: `[${registro.numero}] ${frase}`.slice(0, 300), corpo: linhas.join('\n') };
}
