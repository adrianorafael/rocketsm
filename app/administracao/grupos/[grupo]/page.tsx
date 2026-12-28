/**
 * TELA-207 `/administracao/grupos/[grupo]` (spec 0031, RF-M05 a RF-M09):
 * dados, membros, acesso por tipo (só finalidade de atendimento) e os itens
 * sensíveis em leitura. Guarda antes de `params` (C5); grupo que não existe
 * é 404; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AcessosDoGrupo } from '@/components/administracao/estrutura/acessos-do-grupo';
import { FormularioDoGrupo } from '@/components/administracao/estrutura/formulario-do-grupo';
import { MembrosDoGrupo } from '@/components/administracao/estrutura/membros-do-grupo';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { niveisCompletos } from '@/lib/dominio/administracao/estrutura-telas';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../_sessao';
import { idDaRota } from '../../sla/_leitura';
import { grupoNoFormulario, lerFichaDoGrupo, lerListaDeGrupos, paisPossiveis } from '../_leitura';

type Props = { params: Promise<{ grupo: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const sessao = await sessaoDaAdministracao();
  const id = idDaRota((await params).grupo);
  const lido = id === null ? null : await lerFichaDoGrupo(sessao, id);
  return { title: `${lido?.lido?.nome ?? 'Grupo'} | Administração | FeedSM` };
}

export default async function Grupo({ params }: Props) {
  const sessao = await sessaoDaAdministracao();
  const texto = (await params).grupo;
  const id = idDaRota(texto);
  if (id === null) notFound();
  const [ficha, grupos] = await Promise.all([lerFichaDoGrupo(sessao, id), lerListaDeGrupos(sessao)]);
  if (ficha && ficha.lido === null) notFound();
  const volta = rota('administracao.grupo', { grupo: texto });
  const migalhas = [{ rotulo: 'Administração', href: rota('administracao') }, { rotulo: 'Grupos', href: rota('administracao.grupos') }];
  if (!ficha?.lido || !grupos) {
    return (
      <>
        <Migalhas itens={[...migalhas, { rotulo: 'Grupo' }]} />
        <h1 className="t-titulo-2" tabIndex={-1}>Grupo</h1>
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar o grupo"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      </>
    );
  }
  const g = ficha.lido;
  return (
    <>
      <Migalhas itens={[...migalhas, { rotulo: g.nome }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>{g.nome}</h1>
      <FormularioDoGrupo grupo={grupoNoFormulario(g)} pais={paisPossiveis(grupos, g.id, g.pai_id)} />
      <MembrosDoGrupo grupoId={g.id} ativo={g.ativo} membros={g.membros} />
      {g.finalidade === 'atendimento' ? <AcessosDoGrupo grupoId={g.id} niveis={niveisCompletos(g.niveis)} /> : null}
      {g.itens_sensiveis.length > 0 ? (
        <section className="cartao cartao-p flex flex-col gap-2" aria-labelledby="grupo-itens-sensiveis">
          <h2 id="grupo-itens-sensiveis" className="t-titulo-4">Itens sensíveis</h2>
          <p className="t-corpo-m">Os pedidos destes itens do catálogo são sensíveis e abertos a este grupo. A lista é editada no item.</p>
          <ul className="flex flex-col gap-1">
            {g.itens_sensiveis.map((i) => <li key={i.id} className="t-corpo-m">{i.nome}</li>)}
          </ul>
        </section>
      ) : null}
    </>
  );
}
