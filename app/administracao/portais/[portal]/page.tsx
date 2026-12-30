/**
 * TELA-215 `/administracao/portais/[portal]` (spec 0032, RF-CA21 a 23):
 * configurar o portal pelo slug. Slug desconhecido dá `notFound()`. Guarda
 * antes de ler `params`; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AbasDoPortal } from '@/components/administracao/catalogo/abas-do-portal';
import { FormularioDoPortal } from '@/components/administracao/catalogo/formulario-do-portal';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { slugDoPortalValido } from '@/lib/dominio/catalogo/administracao';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../_sessao';
import { lerPortaisDaTela } from '../../catalogo/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Portal | Administração | FeedSM' };
}

export default async function Portal({ params }: { params: Promise<{ portal: string }> }) {
  const sessao = await sessaoDaAdministracao();
  const slug = (await params).portal;
  if (!slugDoPortalValido(slug)) notFound();
  const leitura = await lerPortaisDaTela(sessao, slug);
  const volta = rota('administracao.portal', { portal: slug });
  const migalhas = <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Portais', href: rota('administracao.portais') }, { rotulo: 'Portal' }]} />;
  if (leitura === null) {
    return (
      <>
        {migalhas}
        <h1 className="t-titulo-2" tabIndex={-1}>Portal</h1>
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar o portal"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      </>
    );
  }
  const lido = leitura.lido;
  const p = lido?.portal;
  if (!lido || !p) notFound();
  return (
    <>
      {migalhas}
      <h1 className="t-titulo-2" tabIndex={-1}>{p.nome}</h1>
      <AbasDoPortal slug={p.slug} atual="configuracao" />
      <FormularioDoPortal
        key={p.atualizado_em}
        portal={{
          id: p.id, nome: p.nome, slug: p.slug, descricao: p.descricao, publico: p.publico, ativo: p.ativo, padrao: p.padrao,
          demonstracao: p.demonstracao, atualizadoEm: p.atualizado_em, grupos: p.grupos.map((g) => g.id),
          itensPublicos: p.itens_publicos, artigosPublicos: p.artigos_publicos,
        }}
        grupos={lido.grupos.map((g) => ({ id: g.id, nome: g.nome }))} primeiro={false} volta={volta}
      />
    </>
  );
}
