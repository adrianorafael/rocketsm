/**
 * TELA-203 `/administracao/usuarios/[usuario]` (spec 0021, RF-D10 a RF-D16;
 * quadros 72:19282 e 72:19900). O id precisa ser UUID e a pessoa precisa
 * existir: os dois dão `notFound()` antes de qualquer `Suspense` (a leitura
 * é feita no topo da página). As datas saem já formatadas no fuso da
 * instalação; o formulário da ficha é um Client Component que não depende
 * de `key` nem de valor inicial do servidor depois de montado (RF-D12).
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { lerFichaParaATela } from '@/lib/casos-de-uso/administracao/telas';
import { origemPorExtenso } from '@/lib/dominio/administracao/apresentacao';
import { dataEHoraNoFuso, dataNoFuso } from '@/lib/dominio/administracao/datas';
import { ehUuid } from '@/lib/dominio/administracao/ficha';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { FichaDoUsuario } from '@/components/administracao/ficha-do-usuario';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { sessaoDaAdministracao } from '../../_sessao';

/**
 * O título só depois da guarda (revisão R020B-01): sem o papel, o
 * `notFound()` sai daqui e o nome da tela nunca vai no payload. O `cache` de
 * `sessaoDaAdministracao` evita a segunda leitura.
 */
export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Usuário | Administração | FeedSM' };
}

type Parametros = Promise<{ usuario: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

/** A lista IANA do runtime (a verificar na Vercel); indisponível, só o padrão e o valor atual. */
function fusosDoRuntime(): string[] {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return [];
  }
}

const ativosEOAtual = (lista: { id: number; nome: string; ativo: boolean }[], atual: number | null) =>
  lista.filter((i) => i.ativo || i.id === atual).map((i) => ({ id: i.id, nome: i.nome }));

export default async function Usuario({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  // O papel antes de tudo: a página confere por conta própria, sem depender do layout.
  const { contexto, sessao } = await sessaoDaAdministracao();
  const { usuario } = await params;
  if (!ehUuid(usuario)) notFound();
  const busca = await searchParams;
  const volta = rota('administracao.usuario', { usuario });
  let r: Awaited<ReturnType<typeof lerFichaParaATela>> | null = null;
  try {
    r = await lerFichaParaATela(contexto, usuario);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('administracao.ficha_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  }
  if (r && !r.ok && r.erro.codigo === 'nao_encontrado') notFound();
  if (!r?.ok) {
    return (
      <>
        <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Usuários', href: rota('administracao.usuarios') }, { rotulo: 'Usuário' }]} />
        <h1 className="t-titulo-2" tabIndex={-1}>Usuário</h1>
        <EstadoVazio
          erro icone="circle-alert" titulo="Não foi possível carregar o cadastro"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>}
        />
      </>
    );
  }
  const { ficha, acesso, estrutura, grupos, fuso } = r.valor;
  const data = (iso: string | null) => (iso ? dataNoFuso(new Date(iso), fuso) : null);
  const reconfirmado = (Array.isArray(busca.reconfirmado) ? busca.reconfirmado[0] : busca.reconfirmado) === '1';
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Usuários', href: rota('administracao.usuarios') }, { rotulo: ficha.nome }]} />
      <FichaDoUsuario
        ficha={ficha}
        acesso={{
          cadastradoEm: data(acesso.cadastrado_em) ?? '',
          ultimoAcesso: acesso.ultimo_acesso ? (dataEHoraNoFuso(new Date(acesso.ultimo_acesso), fuso) ?? 'Nunca entrou') : 'Nunca entrou',
          sessoes: acesso.sessoes_abertas,
          fatorDesde: data(acesso.fator_desde),
          bloqueado: acesso.segundo_fator_bloqueado,
        }}
        origem={origemPorExtenso(ficha.origem)}
        departamentos={ativosEOAtual(estrutura.departamentos, ficha.departamento_id)}
        localizacoes={ativosEOAtual(estrutura.localizacoes, ficha.localizacao_id)}
        grupos={grupos === null ? null : grupos.filter((g) => g.ativo).map((g) => ({ id: g.id, nome: g.nome }))}
        fusoPadrao={fuso}
        fusos={fusosDoRuntime()}
        propria={ficha.id === sessao.usuarioId}
        reconfirmado={reconfirmado}
        volta={volta}
      />
    </>
  );
}
