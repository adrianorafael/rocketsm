/**
 * TELA-241 `/administracao/estrutura-organizacional` (spec 0031, RF-M12):
 * abas "Departamentos" e "Localizações" (`?aba=`). Guarda antes de
 * `searchParams` (C5); sem `loading.tsx`. A aba "Gestores" (correção em
 * lote) fica fora (DA-04).
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { EstruturaOrganizacional, type AbaDaEstrutura } from '@/components/administracao/estrutura/estrutura-organizacional';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { listarEstrutura } from '@/lib/casos-de-uso/administracao/consulta';
import { comParametro, rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../_sessao';
import { lerComFalha } from '../sla/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Estrutura organizacional | Administração | FeedSM' };
}

const ABAS: readonly { aba: AbaDaEstrutura; rotulo: string }[] = [
  { aba: 'departamentos', rotulo: 'Departamentos' }, { aba: 'localizacoes', rotulo: 'Localizações' },
];

export default async function Estrutura({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sessao = await sessaoDaAdministracao();
  const pedida = (await searchParams).aba;
  const aba: AbaDaEstrutura = pedida === 'localizacoes' ? 'localizacoes' : 'departamentos';
  const lido = await lerComFalha(sessao, 'administracao.estrutura_falhou', () => listarEstrutura(sessao.contexto));
  const caminho = rota('administracao.estrutura');
  const volta = comParametro(caminho, 'aba', aba);
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração', href: rota('administracao') }, { rotulo: 'Estrutura organizacional' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>Estrutura organizacional</h1>
      <nav className="abas" aria-label="Estrutura organizacional">
        {ABAS.map((a) => (
          <Link key={a.aba} className="aba" href={comParametro(caminho, 'aba', a.aba)} aria-current={a.aba === aba ? 'page' : undefined}>{a.rotulo}</Link>
        ))}
      </nav>
      {!lido ? (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar a estrutura"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      ) : (
        <EstruturaOrganizacional key={aba} aba={aba} volta={volta} itens={aba === 'departamentos'
          ? lido.departamentos.map((d) => ({
            id: d.id, nome: d.nome, ativo: d.ativo, atualizadoEm: d.atualizado_em, pessoas: d.pessoas,
            gestor: d.gestor ? { id: String(d.gestor.id), nome: d.gestor.nome } : null,
          }))
          : lido.localizacoes.map((l) => ({ id: l.id, nome: l.nome, ativo: l.ativo, atualizadoEm: l.atualizado_em, pessoas: l.pessoas, gestor: null }))} />
      )}
    </>
  );
}
