/**
 * TELA-243 `/administracao/servicos` (spec 0031, RF-M16): a tabela dos
 * serviços e o diálogo. Guarda antes de tudo (C5); sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { Servicos } from '@/components/administracao/estrutura/servicos';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { listarGrupos } from '@/lib/casos-de-uso/administracao/consulta';
import { lerCategoriasEServicos } from '@/lib/casos-de-uso/administracao/configuracao';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../_sessao';
import { lerComFalha } from '../sla/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Serviços | Administração | FeedSM' };
}

export default async function PaginaDeServicos() {
  const sessao = await sessaoDaAdministracao();
  const [lido, grupos] = await Promise.all([
    lerComFalha(sessao, 'administracao.servicos_falhou', () => lerCategoriasEServicos(sessao.contexto)),
    lerComFalha(sessao, 'administracao.grupos_falhou', () => listarGrupos(sessao.contexto)),
  ]);
  const volta = rota('administracao.servicos');
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração', href: rota('administracao') }, { rotulo: 'Serviços' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>Serviços</h1>
      {!lido || !grupos ? (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar os serviços"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      ) : (
        <Servicos volta={volta}
          grupos={grupos.filter((g) => g.finalidade === 'atendimento').map((g) => ({ id: g.id, nome: g.nome, ativo: g.ativo }))}
          servicos={lido.servicos.map((s) => ({
            id: s.id, nome: s.nome, descricao: s.descricao, criticidade: s.criticidade, grupoId: s.grupo_suporte_id, grupo: s.grupo_suporte,
            dono: s.dono_id && s.dono ? { id: s.dono_id, nome: s.dono } : null, janela: s.janela_manutencao, sistemas: s.sistemas,
            ativo: s.ativo, atualizadoEm: s.atualizado_em,
          }))} />
      )}
    </>
  );
}
