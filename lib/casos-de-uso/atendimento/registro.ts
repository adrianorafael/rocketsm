/**
 * Registro e linha do tempo do console (spec 0023, RF-Q14 a RF-Q18).
 *
 * O registro sai por allowlist: sem leitura interna, só a identificação
 * (`pode_ler_interno` decidido pelo banco, registro a registro; G0023-06).
 * Cada item da linha do tempo passa por `notaVisivel` do serializador único
 * (ADR 0006) antes de sair: a RLS já corta, o serializador corta de novo.
 */
import type { CursorDaAtividade, FiltroDaAtividade, ItemDaLinha, RegistroCompleto } from '@/lib/dados/atendimento';
import { podeAlterarNota } from '@/lib/dominio/atendimento/nota';
import { textoDoRelogio, type TextoDoRelogio } from '@/lib/dominio/atendimento/relogio';
import { sucesso, type Resultado } from '@/lib/dominio/erros';
import { notaVisivel } from '@/lib/dominio/registros/serializador';
import type { Calendario } from '@/lib/dominio/sla/calendario';
import type { ContextoDoAtendimento } from './fila';

/** O que a página de quem vê sem o interno recebe (nada interno). */
export type RegistroSemInterno = {
  podeLerInterno: false;
  id: number;
  numero: string;
  tipo: string;
  titulo: string;
  estado: string;
  ehSolicitante: boolean;
};

export type RegistroDaTela = { podeLerInterno: true; registro: RegistroCompleto; calendarios: Map<number, Calendario> };

/**
 * Lê o registro pelo número canônico.
 *
 * @returns null quando a pessoa não o vê (404, igual ao do número inexistente).
 * @throws FalhaDeDependencia quando o banco falha ou o formato não confere.
 */
export async function lerRegistroDoAtendimento(contexto: ContextoDoAtendimento, numero: string): Promise<RegistroSemInterno | RegistroDaTela | null> {
  const r = await contexto.dados.atendimento.lerRegistro(numero);
  if (r === null) return null;
  if (!r.pode_ler_interno) {
    return { podeLerInterno: false, id: r.id, numero: r.numero, tipo: r.tipo, titulo: r.titulo, estado: r.estado, ehSolicitante: r.eh_solicitante };
  }
  const calendarios = await contexto.dados.atendimento.lerCalendarios(r.relogios.flatMap((x) => (x.calendario_id === null ? [] : [x.calendario_id])));
  return { podeLerInterno: true, registro: r, calendarios };
}

/**
 * O relógio mais urgente do cabeçalho (RF-Q15): o em curso de prazo mais
 * próximo; senão o pausado; senão o primeiro (o de resolução vem antes).
 */
export function relogioPrincipal(t: RegistroDaTela, agora: Date, motivoDaPausa: string | null): TextoDoRelogio {
  const rs = t.registro.relogios;
  const emCurso = rs.filter((x) => x.estado === 'em_curso' && x.prazo_em !== null)
    .sort((a, b) => Date.parse(a.prazo_em!) - Date.parse(b.prazo_em!))[0];
  const escolhido = emCurso ?? rs.find((x) => x.estado === 'pausado') ?? rs[0] ?? null;
  const cal = escolhido?.calendario_id == null ? null : (t.calendarios.get(escolhido.calendario_id) ?? null);
  return textoDoRelogio(escolhido, cal, agora, escolhido?.estado === 'pausado' ? motivoDaPausa : null);
}

/** Item da linha do tempo como a tela recebe. */
export type ItemApresentado = {
  tipo: 'nota_publica' | 'nota_privada' | 'evento';
  id: number;
  criadoEm: string;
  atorNome: string | null;
  /** Null no marcador da nota excluída ou oculta e nos eventos. */
  corpo: string | null;
  editadaEm: string | null;
  excluidaEm: string | null;
  ocultaEm: string | null;
  resumo: string | null;
  formato: 'texto' | 'markdown_nota';
  /** Número da ITASK quando a nota é de uma tarefa do incidente (RN-366). */
  tarefaNumero: string | null;
  /** A tela oferece editar e excluir (spec 0024, RF-IN15). */
  alteravel: boolean;
};

export type PaginaDaLinhaDoTempo = { itens: ItemApresentado[]; cursor: CursorDaAtividade | null };

/** Quantos itens cada "Carregar anteriores" traz (RF-Q18). */
export const ITENS_POR_PAGINA_DA_ATIVIDADE = 30;

function visivel(i: ItemDaLinha, podeLerInterno: boolean): boolean {
  if (i.tipo === 'evento') return true;
  return notaVisivel({
    id: i.id, privada: i.privada, autorId: null, corpo: i.texto ?? '',
    criadoEm: i.em, editadaEm: i.editada_em, excluidaEm: i.excluida_em, ocultaEm: i.oculta_em,
  }, { podeLerInterno });
}

/**
 * Uma página da linha do tempo, da mais nova para a mais antiga.
 * `podeLerInterno` vem da leitura do registro (o banco decidiu).
 */
export async function lerLinhaDoTempo(
  contexto: ContextoDoAtendimento, tarefaId: number, filtro: FiltroDaAtividade, antes: CursorDaAtividade | null, podeLerInterno: boolean,
  opcoes: { notasDasTarefas?: boolean; registroTerminal?: boolean } = {},
): Promise<Resultado<PaginaDaLinhaDoTempo>> {
  const r = await contexto.dados.atendimento.lerLinhaCompleta(
    tarefaId, filtro, opcoes.notasDasTarefas ?? false, antes, ITENS_POR_PAGINA_DA_ATIVIDADE);
  if (!r.ok) return r;
  if (r.valor === null) return sucesso({ itens: [], cursor: null });
  const agora = contexto.agora();
  return sucesso({
    itens: r.valor.itens.filter((i) => visivel(i, podeLerInterno)).map((i) => {
      const marcada = i.excluida_em !== null || i.oculta_em !== null;
      const evento = i.tipo === 'evento';
      return {
        tipo: i.tipo,
        id: i.id,
        criadoEm: i.em,
        atorNome: i.autor,
        corpo: evento || marcada ? null : i.texto,
        editadaEm: i.editada_em,
        excluidaEm: i.excluida_em,
        ocultaEm: i.oculta_em,
        resumo: evento ? i.texto : null,
        formato: i.formato,
        tarefaNumero: i.tarefa_numero,
        alteravel: !evento && podeAlterarNota({
          minha: i.minha, privada: i.privada, texto: i.texto, criadoEm: i.em, excluidaEm: i.excluida_em, ocultaEm: i.oculta_em,
        }, agora, opcoes.registroTerminal ?? false),
      };
    }),
    cursor: r.valor.proximo,
  });
}
