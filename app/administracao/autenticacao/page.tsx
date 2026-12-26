/**
 * TELA-234 `/administracao/autenticacao` (spec 0033, RF-PS16 a RF-PS18):
 * o modo de entrada em leitura e a verificação em duas etapas por papel. O
 * cartão de SSO não é desenhado. A guarda vem antes de ler `searchParams`;
 * sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { FormularioDoMfa } from '@/components/administracao/autenticacao';
import { Migalhas } from '@/components/ui/migalhas';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { lerAutenticacao } from '@/lib/casos-de-uso/administracao/configuracao';
import { modoDaLeitura } from '@/lib/dominio/administracao/modo-de-cadastro';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../_sessao';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Autenticação | Administração | FeedSM' };
}

export default async function Autenticacao({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sessao = await sessaoDaAdministracao();
  const busca = await searchParams;
  const reconfirmado = (Array.isArray(busca.reconfirmado) ? busca.reconfirmado[0] : busca.reconfirmado) === '1';
  let r: Awaited<ReturnType<typeof lerAutenticacao>> | null = null;
  try {
    r = await lerAutenticacao({ ...sessao.contexto, permiteDemo: false, cifrar: indisponivel, conferirDestino: indisponivel });
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('administracao.autenticacao_falhou', { id_correlacao: sessao.sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  }
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Autenticação' }]} />
      <div className="adm-topo">
        <h1 className="t-titulo-2" tabIndex={-1}>Autenticação</h1>
      </div>
      {r?.ok ? (
        <>
          <section className="cartao cartao-p flex flex-col gap-2" aria-labelledby="cartao-email">
            <h2 id="cartao-email" className="t-titulo-4">E-mail e senha</h2>
            <p className="t-corpo-m">{r.valor.login_senha_ativo ? 'Ativo.' : 'Desativado.'}</p>
            <p className="t-corpo-m text-texto-secundario">
              {modoDaLeitura(r.valor.convitesAtivos) === 'convite'
                ? 'Entrada por convite: a pessoa recebe um e-mail para definir a própria senha.'
                : 'Entrada por cadastro: o administrador cadastra e a pessoa recebe um e-mail para definir a própria senha.'}
            </p>
          </section>
          <FormularioDoMfa papeis={r.valor.mfa_obrigatorio_papeis} atualizadoEm={r.valor.atualizado_em} reconfirmado={reconfirmado} />
        </>
      ) : (
        <EstadoVazio
          erro icone="circle-alert" titulo="Não foi possível carregar a autenticação"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={rota('administracao.autenticacao')}>Tentar de novo</BotaoLink>}
        />
      )}
    </>
  );
}

/** A leitura não cifra nem resolve nome. */
function indisponivel(): never {
  throw new Error('a leitura da autenticação não usa isto');
}
