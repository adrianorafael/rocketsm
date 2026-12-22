/**
 * O conteúdo de uma linha de resultado (spec 0029, RF-CO17 e RF-CO19), igual
 * no painel e em `/buscar`. Só texto do React: nada de destacar o termo com
 * HTML montado à mão.
 */
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';
import {
  type ItemDeArtigo, type ItemDePessoa, type ItemDeRegistro, MENSAGENS_DA_BUSCA, ROTULOS_DOS_TIPOS_DA_BUSCA, type TipoDaBusca,
} from '@/lib/dominio/busca/busca';

export function LinhaDeRegistro({ item, semPapel }: { item: ItemDeRegistro; semPapel: boolean }) {
  return (
    <span className="resultado">
      <span className="resultado-meta">
        <span className="t-rotulo-m">{item.numero}</span>
        <EtiquetaEstado codigo={item.estado} />
        <span className="t-legenda text-texto-secundario">{ROTULOS_DOS_TIPOS_DA_BUSCA[item.tipo as TipoDaBusca] ?? item.tipo}</span>
        {item.grupo ? <span className="t-legenda text-texto-secundario">{item.grupo}</span> : null}
        {item.onde === 'nota_privada' ? <span className="t-legenda text-texto-secundario">{MENSAGENS_DA_BUSCA.notaPrivada}</span> : null}
      </span>
      <span className="t-corpo-m resultado-titulo">{item.titulo}</span>
      {semPapel ? <span className="t-legenda text-texto-secundario">{MENSAGENS_DA_BUSCA.semPapel}</span> : null}
    </span>
  );
}

export function LinhaDeArtigo({ item }: { item: ItemDeArtigo }) {
  return (
    <span className="resultado">
      <span className="resultado-meta"><span className="t-rotulo-m">{item.numero}</span></span>
      <span className="t-corpo-m resultado-titulo">{item.titulo}</span>
    </span>
  );
}

export function LinhaDePessoa({ item }: { item: ItemDePessoa }) {
  const detalhes = [item.cargo, item.departamento].filter(Boolean).join(', ');
  return (
    <span className="resultado">
      <span className="resultado-meta">
        <span className="t-rotulo-m">{item.nome}</span>
        {item.inativa ? <span className="etiqueta tom-alerta">Inativo</span> : null}
      </span>
      <span className="t-corpo-m resultado-titulo">{item.email}</span>
      {detalhes ? <span className="t-legenda text-texto-secundario">{detalhes}</span> : null}
    </span>
  );
}
