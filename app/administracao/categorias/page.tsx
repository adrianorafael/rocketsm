/**
 * TELA-242 `/administracao/categorias` (spec 0031, RF-M13 a RF-M15): abas
 * por tipo, a árvore com o uso e o diálogo. A contagem
 * (`contar_uso_de_categorias`) que falha não derruba a tela: vai ao log e o
 * uso cai em "Em uso" ou "Sem uso". Guarda antes de `searchParams` (C5);
 * sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { CategoriasDeRegistro } from '@/components/administracao/estrutura/categorias-de-registro';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { listarGrupos } from '@/lib/casos-de-uso/administracao/consulta';
import { contarUsoDeCategorias, lerCategoriasEServicos } from '@/lib/casos-de-uso/administracao/configuracao';
import { ROTULOS_DOS_TIPOS_DE_CATEGORIA, type TipoDaAbaDeCategoria } from '@/lib/dominio/administracao/estrutura-telas';
import { comParametro, rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../_sessao';
import { lerComFalha } from '../sla/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Categorias | Administração | FeedSM' };
}

const TIPOS = Object.keys(ROTULOS_DOS_TIPOS_DE_CATEGORIA) as TipoDaAbaDeCategoria[];

export default async function Categorias({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sessao = await sessaoDaAdministracao();
  const pedida = (await searchParams).aba;
  const tipo: TipoDaAbaDeCategoria = TIPOS.find((t) => t === pedida) ?? 'incidente';
  const [lido, grupos, uso] = await Promise.all([
    lerComFalha(sessao, 'administracao.categorias_falhou', () => lerCategoriasEServicos(sessao.contexto)),
    lerComFalha(sessao, 'administracao.grupos_falhou', () => listarGrupos(sessao.contexto)),
    lerComFalha(sessao, 'administracao.uso_de_categorias_falhou', () => contarUsoDeCategorias(sessao.contexto)),
  ]);
  const caminho = rota('administracao.categorias');
  const volta = comParametro(caminho, 'aba', tipo);
  const registros = new Map((uso ?? []).map((u) => [u.id, u.registros]));
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração', href: rota('administracao') }, { rotulo: 'Categorias' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>Categorias</h1>
      <nav className="abas" aria-label="Tipos de registro">
        {TIPOS.map((t) => (
          <Link key={t} className="aba" href={comParametro(caminho, 'aba', t)} aria-current={t === tipo ? 'page' : undefined}>{ROTULOS_DOS_TIPOS_DE_CATEGORIA[t]}</Link>
        ))}
      </nav>
      {!lido || !grupos ? (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar as categorias"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      ) : (
        <CategoriasDeRegistro key={tipo} tipo={tipo} rotuloDoTipo={ROTULOS_DOS_TIPOS_DE_CATEGORIA[tipo]} volta={volta}
          grupos={grupos.filter((g) => g.finalidade === 'atendimento').map((g) => ({ id: g.id, nome: g.nome, ativo: g.ativo }))}
          categorias={lido.categorias.filter((c) => c.tipo === tipo).map((c) => ({
            id: c.id, pai_id: c.pai_id, nome: c.nome, sensivel: c.sensivel, grupoId: c.grupo_restrito_id, ativo: c.ativo,
            atualizadoEm: c.atualizado_em, emUso: c.em_uso, registros: registros.get(c.id),
          }))} />
      )}
    </>
  );
}
