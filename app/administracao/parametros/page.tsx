/**
 * TELA-237 `/administracao/parametros` (spec 0033, RF-PS15), pelas RPCs da
 * spec 0013. Guarda antes de tudo; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { ParametrosGerais } from '@/components/administracao/processo/parametros';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { lerParametros } from '@/lib/casos-de-uso/administracao/configuracao';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../_sessao';
import { fusosDoRuntime, lerComFalha } from '../sla/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Parâmetros gerais | Administração | FeedSM' };
}

export default async function Parametros() {
  const sessao = await sessaoDaAdministracao();
  const lidos = await lerComFalha(sessao, 'administracao.parametros_falhou', () => lerParametros(sessao.contexto));
  const volta = rota('administracao.parametros');
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Parâmetros gerais' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>Parâmetros gerais</h1>
      {lidos ? (
        <ParametrosGerais
          parametros={lidos.parametros.map((p) => ({ chave: p.chave, valor: p.valor, descricao: p.descricao, atualizadoEm: p.atualizado_em }))}
          fuso={lidos.fuso} fusoAtualizadoEm={lidos.atualizado_em} fusos={fusosDoRuntime()} exemploDoNumero={lidos.exemploDoNumero} volta={volta}
        />
      ) : (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar os parâmetros"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      )}
    </>
  );
}
