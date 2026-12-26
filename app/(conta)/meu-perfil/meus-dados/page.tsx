/** TELA-041: meus dados (spec 0030, RF-CP16 a RF-CP18). */
import type { Metadata } from 'next';
import Link from 'next/link';
import { ExportarMeusDados } from '@/components/conta/exportar-meus-dados';
import { textoDasExportacoes } from '@/lib/dominio/conta/preferencias';
import { dataEHoraNoFuso } from '@/lib/dominio/portal/apresentacao';
import { rota } from '@/lib/rotas';
import { sessaoDaConta } from '../../_sessao';

export const metadata: Metadata = { title: 'Meus dados' };

export default async function MeusDados() {
  const { contexto, fuso } = await sessaoDaConta();
  const e = await contexto.dados.conta.exportacoes();
  return (
    <>
      <h1 className="t-titulo-2" tabIndex={-1}>Meus dados</h1>
      <p className="t-corpo-m">
        O arquivo traz o seu cadastro, as suas preferências, os seus papéis e grupos, os registros que você abriu ou em que é beneficiário,
        os pedidos sobre os seus dados, quem leu os seus dados pessoais e os seus acessos dos últimos 30 dias. As notas privadas do atendimento ficam de fora.
      </p>
      <p className="t-corpo-m">
        <Link className="link-acesso" href={rota('politica-de-privacidade')}>Política de privacidade</Link>
      </p>
      <ExportarMeusDados
        contador={textoDasExportacoes(e.usadas, e.limite)}
        liberaEm={dataEHoraNoFuso(e.libera_em, fuso)}
        esgotado={e.usadas >= e.limite}
      />
    </>
  );
}
