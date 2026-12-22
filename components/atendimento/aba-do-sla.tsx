/** Os relógios de SLA do registro (spec 0023, RF-Q18), usados pelo incidente, pelo item de requisição (spec 0028) e pela mudança (spec 0026, RF-MU26). */
import type { RegistroDaTela } from '@/lib/casos-de-uso/atendimento/registro';
import { textoDoRelogio } from '@/lib/dominio/atendimento/relogio';
import { dataEHora } from '@/lib/dominio/portal/apresentacao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Icone } from '@/components/ui/icone';

const data = (iso: string | null): string => (iso ? (dataEHora(iso) ?? 'Não informado') : 'Não informado');

/** Sem relógio: o incidente e o item usam o texto comum com o termo; a mudança traz o título e o texto próprios. */
type SemRelogio = { termo: 'incidente' | 'item' } | { titulo: string; vazio: string };

export function AbaDoSla({ tela, agora, ...semRelogio }: { tela: RegistroDaTela; agora: Date } & SemRelogio) {
  const rs = tela.registro.relogios;
  if (rs.length === 0) {
    const { titulo, vazio } = 'termo' in semRelogio ? { titulo: 'Nenhum SLA aplicado', vazio: `Os prazos de resposta e de resolução aparecem aqui quando uma definição de SLA vale para o ${semRelogio.termo}.` } : semRelogio;
    return <EstadoVazio icone="clock" titulo={titulo} texto={vazio} />;
  }
  return (
    <ul className="flex flex-col gap-4">
      {rs.map((r) => {
        const cal = r.calendario_id === null ? null : (tela.calendarios.get(r.calendario_id) ?? null);
        const texto = textoDoRelogio(r, cal, agora, r.estado === 'pausado' ? tela.registro.motivo_espera : null);
        const criterios = [`tipo ${r.definicao_tipo}`, r.definicao_prioridade ? `prioridade ${r.definicao_prioridade}` : null, r.definicao_item ? 'item do catálogo' : null].filter(Boolean).join(', ');
        return (
          <li key={r.id} className="atd-bloco">
            <h3 className="t-titulo-4">{r.metrica === 'resposta' ? 'Resposta' : 'Resolução'}: {r.definicao_nome}</h3>
            <span className={`etiqueta tom-${texto.tom}`}><Icone nome={texto.icone} tamanho={16} />{texto.texto}</span>
            <dl className="definicoes">
              <div><dt>Início</dt><dd>{data(r.iniciado_em)}</dd></div>
              <div><dt>Vencimento</dt><dd>{data(r.prazo_em)}</dd></div>
              <div><dt>Consumido</dt><dd>{`${r.consumido_minutos} de ${r.meta_minutos} min da meta`}</dd></div>
              <div><dt>Pausas</dt><dd>{r.pausado_desde ? `Pausado desde ${data(r.pausado_desde)}` : `${r.minutos_pausados} min pausados`}</dd></div>
              <div className="largo"><dt>Por que esta definição</dt><dd>{`Casou pelos critérios: ${criterios}.`}</dd></div>
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
