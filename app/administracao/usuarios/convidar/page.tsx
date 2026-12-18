/**
 * TELA-204 `/administracao/usuarios/convidar` (spec 0021, RF-D17 a RF-D19;
 * quadros 73:13359, 73:13629 e 73:13771). A sessão não lê
 * `instalacao.convites_ativos` (nenhuma leitura no banco dá o valor a ela):
 * a tela usa os textos do convite e o aviso de sucesso sai do `modo` que o
 * banco devolve (desvio registrado na spec). Os departamentos e os grupos
 * ativos vêm da estrutura e da lista de grupos.
 */
import type { Metadata } from 'next';
import { gruposParaATela } from '@/lib/casos-de-uso/administracao/telas';
import { rota } from '@/lib/rotas';
import { FormularioDeConvite } from '@/components/administracao/formulario-de-convite';
import { Faixa } from '@/components/ui/faixa';
import { Migalhas } from '@/components/ui/migalhas';
import { sessaoDaAdministracao } from '../../_sessao';

/**
 * O título só depois da guarda (revisão R020B-01): sem o papel, o
 * `notFound()` sai daqui e o nome da tela nunca vai no payload. O `cache` de
 * `sessaoDaAdministracao` evita a segunda leitura.
 */
export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Convidar usuário | Administração | FeedSM' };
}

type Busca = Promise<Record<string, string | string[] | undefined>>;

export default async function ConvidarUsuario({ searchParams }: { searchParams: Busca }) {
  const { contexto } = await sessaoDaAdministracao();
  const { reconfirmado } = await searchParams;
  const [estrutura, grupos] = await Promise.all([
    contexto.dados.administracao.listarEstrutura().catch(() => null), gruposParaATela(contexto),
  ]);
  const departamentos = estrutura?.ok ? estrutura.valor.departamentos.filter((d) => d.ativo).map((d) => ({ id: d.id, nome: d.nome })) : [];
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Usuários', href: rota('administracao.usuarios') }, { rotulo: 'Convidar', mono: true }]} />
      <div className="flex flex-col gap-2">
        <h1 className="t-titulo-2" tabIndex={-1}>Convidar usuário</h1>
        <p className="t-corpo-g text-texto-secundario">A pessoa recebe um e-mail com um link de uso único para definir a própria senha.</p>
      </div>
      {(Array.isArray(reconfirmado) ? reconfirmado[0] : reconfirmado) === '1' ? <Faixa tom="sucesso">Código confirmado. Refaça a alteração.</Faixa> : null}
      <FormularioDeConvite departamentos={departamentos} grupos={grupos.filter((g) => g.ativo).map((g) => ({ id: g.id, nome: g.nome }))} />
    </>
  );
}
