/** TELA-024: o perfil da pessoa (spec 0030, RF-CP04 a RF-CP08). */
import type { Metadata } from 'next';
import { FormularioDoPerfil } from '@/components/conta/formulario-do-perfil';
import { ROTULO_DO_PAPEL } from '@/lib/dominio/administracao/apresentacao';
import { sessaoDaConta } from '../_sessao';

export const metadata: Metadata = { title: 'Meu perfil' };

export default async function MeuPerfil() {
  const { contexto } = await sessaoDaConta();
  const p = await contexto.dados.conta.lerPerfil();
  const fatos: [string, string][] = [
    ['Nome', p.nome], ['E-mail', p.email], ['Cargo', p.cargo ?? 'Não informado'],
    ['Departamento', p.departamento ?? 'Não informado'], ['Localização', p.localidade ?? 'Não informado'],
    ['Gestor', p.gestor ?? 'Não informado'],
    ['Papéis', p.papeis.map((papel) => ROTULO_DO_PAPEL[papel as keyof typeof ROTULO_DO_PAPEL] ?? papel).join(', ') || 'Nenhum'],
    ['Grupos', p.grupos.map((g) => (g.coordenador ? `${g.nome} (coordenação)` : g.nome)).join(', ') || 'Nenhum'],
  ];
  return (
    <>
      <h1 className="t-titulo-2" tabIndex={-1}>Meu perfil</h1>
      <FormularioDoPerfil nomeExibicao={p.nome_exibicao ?? ''} telefone={p.telefone ?? ''} />
      <section aria-labelledby="dados-da-administracao">
        <h2 className="t-titulo-4" id="dados-da-administracao">Dados do cadastro</h2>
        <p className="ajuda">Alterado pela administração.</p>
        <dl>
          {fatos.map(([rotulo, valor]) => (
            <div key={rotulo}>
              <dt className="t-rotulo-p">{rotulo}</dt>
              <dd className="t-corpo-m">{valor}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
