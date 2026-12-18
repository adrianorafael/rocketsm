/**
 * TELA-204 `/administracao/usuarios/convidar` (spec 0021, RF-D17 a RF-D19;
 * quadros 73:13359, 73:13629 e 73:13771). Os textos seguem o modo de
 * cadastro da instalação (`instalacao.convites_ativos`, lido por
 * `public.ler_modo_de_cadastro`, PEND-308; divergência 13): convite ou
 * cadastro. Sem a leitura, os textos do convite; o aviso de sucesso sai
 * sempre do `modo` que o banco devolve ao gravar. Os departamentos e os
 * grupos ativos vêm da estrutura e da lista de grupos.
 */
import type { Metadata } from 'next';
import { cache } from 'react';
import { gruposParaATela } from '@/lib/casos-de-uso/administracao/telas';
import { modoDaLeitura, TEXTOS_DO_MODO, type ModoDeCadastro } from '@/lib/dominio/administracao/modo-de-cadastro';
import { rota } from '@/lib/rotas';
import { FormularioDeConvite } from '@/components/administracao/formulario-de-convite';
import { Faixa } from '@/components/ui/faixa';
import { Migalhas } from '@/components/ui/migalhas';
import { sessaoDaAdministracao } from '../../_sessao';

/** O modo de cadastro, uma leitura por requisição (o título e a página). */
const modoDaTela = cache(async (): Promise<ModoDeCadastro> => {
  const { contexto } = await sessaoDaAdministracao();
  const r = await contexto.dados.administracao.lerModoDeCadastro().catch(() => null);
  return modoDaLeitura(r?.ok ? r.valor.convites_ativos : null);
});

/**
 * O título só depois da guarda (revisão R020B-01): sem o papel, o
 * `notFound()` sai daqui e o nome da tela nunca vai no payload. O `cache` de
 * `sessaoDaAdministracao` e de `modoDaTela` evita a segunda leitura.
 */
export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: `${TEXTOS_DO_MODO[await modoDaTela()].titulo} | Administração | FeedSM` };
}

type Busca = Promise<Record<string, string | string[] | undefined>>;

export default async function ConvidarUsuario({ searchParams }: { searchParams: Busca }) {
  const { contexto } = await sessaoDaAdministracao();
  const { reconfirmado } = await searchParams;
  const [estrutura, grupos, modo] = await Promise.all([
    contexto.dados.administracao.listarEstrutura().catch(() => null), gruposParaATela(contexto), modoDaTela(),
  ]);
  const textos = TEXTOS_DO_MODO[modo];
  const departamentos = estrutura?.ok ? estrutura.valor.departamentos.filter((d) => d.ativo).map((d) => ({ id: d.id, nome: d.nome })) : [];
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Usuários', href: rota('administracao.usuarios') }, { rotulo: 'Convidar', mono: true }]} />
      <div className="flex flex-col gap-2">
        <h1 className="t-titulo-2" tabIndex={-1}>{textos.titulo}</h1>
        <p className="t-corpo-g text-texto-secundario">{textos.apoio}</p>
      </div>
      {(Array.isArray(reconfirmado) ? reconfirmado[0] : reconfirmado) === '1' ? <Faixa tom="sucesso">Código confirmado. Refaça a alteração.</Faixa> : null}
      <FormularioDeConvite modo={modo} departamentos={departamentos} grupos={grupos.filter((g) => g.ativo).map((g) => ({ id: g.id, nome: g.nome }))} />
    </>
  );
}
