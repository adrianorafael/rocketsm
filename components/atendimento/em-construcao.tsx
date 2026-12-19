/**
 * Detalhe sem tela nesta leva (spec 0023, RF-Q05; divergência 4): o
 * `EstadoVazio` "Esta página chega na próxima versão." com o resumo do
 * registro (número, título, estado e, para quem lê o interno, o grupo) e
 * "Voltar para a fila". A página confere antes que a pessoa vê o registro
 * (senão, 404).
 */
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { rota } from '@/lib/rotas';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';

export function EmConstrucao({ numero, titulo, estado, grupo }: { numero: string; titulo: string; estado: string; grupo: string | null }) {
  return (
    <>
      <div className="atd-cabecalho">
        <div className="flex flex-col gap-2">
          <p className="t-mono-m text-texto-secundario">{numero}</p>
          <h1 className="t-titulo-2" tabIndex={-1}>{titulo}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <EtiquetaEstado codigo={estado} />
            {grupo ? <span className="t-corpo-m text-texto-secundario">Grupo: {grupo}</span> : null}
          </div>
        </div>
      </div>
      <EstadoVazio icone="wrench" titulo={A.emConstrucao} texto="Enquanto isso, acompanhe o registro pela fila." acao={<BotaoLink href={rota('filas.do-meu-grupo')}>Voltar para a fila</BotaoLink>} />
    </>
  );
}
