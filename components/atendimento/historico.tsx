/**
 * Aba Histórico da TELA-106 (spec 0024, RF-IN11): quem mudou o quê, de quanto
 * para quanto, sem corpo de nota. A leitura e o recorte são do banco
 * (`public.ler_historico_do_registro`). "Ver anteriores" é um link com o
 * cursor na URL.
 */
import type { ContextoDoAtendimento } from '@/lib/casos-de-uso/atendimento/fila';
import { fraseDaMudanca, tituloDoHistorico } from '@/lib/dominio/atendimento/historico';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { dataEHora } from '@/lib/dominio/portal/apresentacao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';

export const ITENS_POR_PAGINA_DO_HISTORICO = 30;

/** O `?antes=` da URL; fora da forma, começa do mais novo. */
export function cursorDoHistorico(valor: string | string[] | undefined): number | null {
  return typeof valor === 'string' && /^[1-9][0-9]{0,15}$/.test(valor) ? Number(valor) : null;
}

export async function AbaDoHistorico({ contexto, tarefaId, antes, base }: {
  contexto: ContextoDoAtendimento; tarefaId: number; antes: number | null; base: string;
}) {
  let lido = null;
  try {
    lido = await contexto.dados.atendimento.lerHistorico(tarefaId, antes, ITENS_POR_PAGINA_DO_HISTORICO);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('atendimento.historico_falhou', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  }
  if (lido === null || !lido.ok) {
    return <EstadoVazio erro icone="circle-alert" titulo="O histórico não carregou" texto={A.falhaDaLeitura} acao={<BotaoLink href={`${base}?aba=historico`}>Tentar de novo</BotaoLink>} />;
  }
  const { itens, proximo } = lido.valor;
  if (itens.length === 0) return <p className="t-corpo-m text-texto-secundario">As mudanças do incidente aparecem aqui.</p>;
  return (
    <>
      <ol className="flex flex-col gap-3" aria-label="Histórico de mudanças">
        {itens.map((i) => (
          <li key={i.id} className="atd-bloco">
            <p className="t-rotulo-p text-texto-secundario">
              <strong>{tituloDoHistorico(i.objeto, i.operacao)}</strong> · {i.quem ?? (i.tipo_de_ator === 'usuario' ? 'Sem nome' : 'Sistema')} ·{' '}
              <time dateTime={i.em}>{dataEHora(i.em) ?? ''}</time>
            </p>
            {i.mudancas.length > 0 ? (
              <ul className="flex flex-col gap-1">
                {i.mudancas.map((m) => <li key={m.campo} className="t-corpo-m atd-quebra">{fraseDaMudanca(i.objeto, m)}</li>)}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-3">
        {proximo !== null ? <BotaoLink href={`${base}?aba=historico&antes=${proximo}`}>Ver anteriores</BotaoLink> : null}
        {antes !== null ? <BotaoLink tipo="terciario" href={`${base}?aba=historico`}>Voltar aos mais novos</BotaoLink> : null}
      </div>
    </>
  );
}
