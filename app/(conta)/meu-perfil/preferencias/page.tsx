/** TELA-025: as preferências da pessoa (spec 0030, RF-CP09 a RF-CP15). */
import type { Metadata } from 'next';
import { FormularioDePreferencias } from '@/components/conta/formulario-de-preferencias';
import { lerPreferencias } from '@/lib/casos-de-uso/conta/conta';
import { linhasDeAviso, paginaInicial } from '@/lib/dominio/conta/preferencias';
import { sessaoDaConta } from '../../_sessao';

export const metadata: Metadata = { title: 'Preferências' };

export default async function Preferencias() {
  const { contexto, atende } = await sessaoDaConta();
  const { perfil, fusos, emailDesligado } = await lerPreferencias(contexto);
  const p = perfil.preferencias;
  const { redefinida } = paginaInicial(p.pagina_inicial, p.portal_inicial_id, perfil.portais);
  return (
    <>
      <h1 className="t-titulo-2" tabIndex={-1}>Preferências</h1>
      <FormularioDePreferencias
        key={JSON.stringify([p, emailDesligado])}
        inicial={{
          pagina: redefinida ? 'feed' : p.pagina_inicial,
          portal: redefinida ? null : p.portal_inicial_id,
          tema: p.tema,
          densidade: p.densidade,
          fuso: p.fuso ?? '',
          redefinida,
          desligados: emailDesligado,
        }}
        portais={perfil.portais}
        fusos={fusos}
        linhas={linhasDeAviso(atende)}
      />
    </>
  );
}
