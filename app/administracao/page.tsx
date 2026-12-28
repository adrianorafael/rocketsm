/**
 * TELA-200 `/administracao` (spec 0031, RF-M03; DA-01): a entrada com um
 * cartão por seção que existe e o atalho "Convidar usuário". Nenhum número
 * e nenhuma leitura além da guarda, que vem antes de tudo (C5). As seções
 * saem de `SECOES_DA_ADMINISTRACAO`, a mesma lista da moldura: tela nova
 * entra lá e aparece aqui.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { SECOES_DA_ADMINISTRACAO } from '@/components/administracao/secoes';
import { BotaoLink } from '@/components/ui/botao';
import { Icone } from '@/components/ui/icone';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from './_sessao';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Administração | FeedSM' };
}

/** Uma frase do que se faz em cada seção. */
const FRASES: Record<string, string> = {
  'administracao.usuarios': 'Convide, edite, desative e dê papéis às pessoas.',
  'administracao.estrutura': 'Departamentos, gestores e localizações.',
  'administracao.grupos': 'Equipes que atendem, aprovam ou avaliam mudanças, e o que cada uma vê.',
  'administracao.papeis': 'O que cada papel faz e por que uma pessoa vê um registro.',
  'administracao.go-live': 'O que falta conferir antes de abrir o FeedSM para todos.',
  'administracao.notificacoes': 'Quem recebe cada aviso, o texto das mensagens e as entregas.',
  'administracao.catalogo': 'Itens que as pessoas pedem, com formulário e aprovações.',
  'administracao.modelos': 'Tarefas que nascem com cada pedido.',
  'administracao.portais': 'Portais do solicitante e quem os vê.',
  'administracao.auditoria': 'Quem fez o quê, quando e por onde, com antes e depois.',
  'administracao.privacidade': 'Finalidades, prazos de retenção e pedidos de titulares.',
  'administracao.sla': 'Metas de atendimento e calendários.',
  'administracao.prioridade': 'Prioridade por impacto e urgência.',
  'administracao.estados-e-motivos': 'Estados dos registros e motivos de espera.',
  'administracao.categorias': 'Categorias de incidentes, problemas, mudanças e requisições.',
  'administracao.servicos': 'Serviços atendidos, donos e grupos padrão.',
  'administracao.parametros': 'Prazos, limites e o fuso da instalação.',
  'administracao.autenticacao': 'Quem precisa da verificação em duas etapas.',
};

export default async function InicioDaAdministracao() {
  await sessaoDaAdministracao();
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="t-titulo-2" tabIndex={-1}>Administração</h1>
        <BotaoLink tipo="primario" icone="users" href={rota('administracao.usuarios.convidar')}>Convidar usuário</BotaoLink>
      </div>
      {SECOES_DA_ADMINISTRACAO.filter((s) => s.itens.some((i) => !i.exato)).map((secao) => (
        <section key={secao.titulo} className="flex flex-col gap-3" aria-labelledby={`secao-${secao.titulo}`}>
          <h2 id={`secao-${secao.titulo}`} className="t-titulo-4">{secao.titulo}</h2>
          <ul className="grade-cartoes">
            {secao.itens.filter((i) => !i.exato).map((i) => (
              <li key={i.rota} className="cartao cartao-p flex items-start gap-3">
                <Icone nome={i.icone} />
                <span className="flex min-w-0 flex-col gap-1">
                  <Link className="link-acesso t-rotulo-m" href={rota(i.rota)}>{i.rotulo}</Link>
                  <span className="t-corpo-p text-texto-secundario">{FRASES[i.rota] ?? ''}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
