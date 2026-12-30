/**
 * TELA-217 `/administracao/marca` (spec 0032, seção 17): a cor primária da
 * instalação. Guarda antes de tudo; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { FormularioDaMarca } from '@/components/administracao/catalogo/marca-da-instalacao';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../_sessao';
import { lerMarcaDaTela } from '../catalogo/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Marca da instalação | Administração | FeedSM' };
}

export default async function Marca() {
  const sessao = await sessaoDaAdministracao();
  const volta = rota('administracao.marca');
  const marca = await lerMarcaDaTela(sessao);
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Marca' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>Marca da instalação</h1>
      <p className="t-corpo-m text-texto-secundario">Vale para os portais sem cor própria.</p>
      {marca === null ? (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar a marca"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      ) : (
        <FormularioDaMarca key={marca.atualizado_em} cor={marca.cor_primaria} atualizadoEm={marca.atualizado_em} volta={volta} />
      )}
    </>
  );
}
