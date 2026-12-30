/**
 * TELA-216 `/administracao/portais/[portal]/identidade-visual` (spec 0032,
 * seção 17): a cor primária e o texto de boas-vindas do portal. Guarda antes
 * de ler `params`; slug desconhecido dá `notFound()`; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AbasDoPortal } from '@/components/administracao/catalogo/abas-do-portal';
import { FormularioDaIdentidade } from '@/components/administracao/catalogo/identidade-do-portal';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { slugDoPortalValido } from '@/lib/dominio/catalogo/administracao';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../../_sessao';
import { lerIdentidadeDaTela, lerPortaisDaTela } from '../../../catalogo/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Identidade visual do portal | Administração | FeedSM' };
}

export default async function IdentidadeVisual({ params }: { params: Promise<{ portal: string }> }) {
  const sessao = await sessaoDaAdministracao();
  const slug = (await params).portal;
  if (!slugDoPortalValido(slug)) notFound();
  const volta = rota('administracao.portal.identidade', { portal: slug });
  const migalhas = (
    <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Portais', href: rota('administracao.portais') },
      { rotulo: 'Portal', href: rota('administracao.portal', { portal: slug }) }, { rotulo: 'Identidade visual' }]} />
  );
  const portais = await lerPortaisDaTela(sessao, slug);
  const p = portais?.lido?.portal;
  if (portais !== null && !p) notFound();
  const identidade = p ? await lerIdentidadeDaTela(sessao, p.id) : null;
  if (!p || identidade === null) {
    return (
      <>
        {migalhas}
        <h1 className="t-titulo-2" tabIndex={-1}>Identidade visual do portal</h1>
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar a identidade visual"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      </>
    );
  }
  const i = identidade.lido;
  if (!i) notFound();
  return (
    <>
      {migalhas}
      <h1 className="t-titulo-2" tabIndex={-1}>{`Identidade visual do portal ${p.nome}`}</h1>
      <p className="t-corpo-m text-texto-secundario">Campos em branco herdam a marca da instalação.</p>
      <AbasDoPortal slug={p.slug} atual="identidade" />
      <FormularioDaIdentidade key={i.atualizado_em} volta={volta} portal={{
        id: p.id, nome: p.nome, cor: i.cor_primaria, texto: i.texto_boas_vindas, atualizadoEm: i.atualizado_em,
        corDaInstalacao: i.cor_da_instalacao,
      }} />
    </>
  );
}
