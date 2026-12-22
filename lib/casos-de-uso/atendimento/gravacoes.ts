/**
 * Gravações do console (spec 0023, RF-Q19 a RF-Q25 e a emenda do G1):
 * assumir, classificar, espera com pergunta, resolução com categoria e
 * reabertura. As três últimas reaproveitam os casos de uso da spec 0004;
 * as respostas parciais (divergências 11 e 12) dizem o que entrou e o que
 * faltou, nunca sucesso total nem erro total (CT-Q17).
 */
import { mudarEstado } from '@/lib/casos-de-uso/registros/estado';
import { resolverIncidente } from '@/lib/casos-de-uso/registros/incidente';
import { adicionarNota } from '@/lib/casos-de-uso/registros/notas';
import type { Gravacao } from '@/lib/dados/registros';
import { textoDoConflito } from '@/lib/dominio/atendimento/conflito';
import type { EntradaClassificar, EntradaEspera, EntradaReabrir, EntradaResolucao } from '@/lib/dominio/atendimento/entradas';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { ErroDeDominio, falha, FalhaDeDependencia, sucesso, type Resultado } from '@/lib/dominio/erros';
import { MENSAGENS_DE_REGISTRO as R } from '@/lib/dominio/registros/mensagens';
import type { ContextoDoAtendimento } from './fila';

const naoEncontrado = () => falha(new ErroDeDominio('nao_encontrado', R.naoEncontrado));

/** O console escreve "item" no lugar de "incidente" para o RITM (spec 0028). */
const ehItem = (numero: string) => numero.startsWith('RITM');

/**
 * Troca a recusa por versão pela faixa com o autor e a hora (RF-Q23,
 * G0023-08), relendo o registro. As outras recusas passam como vieram.
 */
export async function explicarConflito<T>(contexto: ContextoDoAtendimento, numero: string, r: Resultado<T>): Promise<Resultado<T>> {
  if (r.ok || r.erro.codigo !== 'conflito_de_versao') return r;
  const lido = await contexto.dados.atendimento.lerRegistro(numero);
  if (lido === null || !lido.pode_ler_interno) return r;
  return falha(new ErroDeDominio('conflito_de_versao', textoDoConflito(lido.numero, lido.atualizado_em, lido.ultimo_evento)));
}

export type Assumido = { mensagem: string; versao: number | null; reler: boolean };

/**
 * Assume o registro (RF-Q22, RF-Q25). `ja_assumido` não é erro: a faixa
 * diz quem assumiu e a página relê. A recusa por grupo leva o nome do grupo
 * (G0023-03); a do registro sem grupo, a mensagem do G0023-07.
 */
export async function assumir(contexto: ContextoDoAtendimento, tarefaId: number, numero: string): Promise<Resultado<Assumido>> {
  const lido = await contexto.dados.atendimento.lerRegistro(numero);
  if (lido === null || lido.id !== tarefaId) return naoEncontrado();
  const r = await contexto.dados.atendimento.assumir(tarefaId, contexto.idCorrelacao);
  if (!r.ok) {
    if (r.erro.codigo === 'sem_permissao' && lido.pode_ler_interno && lido.grupo_nome) {
      return falha(new ErroDeDominio('sem_permissao', A.assumirForaDoGrupo(lido.grupo_nome, ehItem(numero) ? 'item' : 'incidente')));
    }
    return r;
  }
  switch (r.valor.resultado) {
    case 'assumido':
      return sucesso({ mensagem: A.assumido(r.valor.numero), versao: r.valor.versao, reler: false });
    case 'ja_responsavel':
      return sucesso({ mensagem: A.jaResponsavel, versao: r.valor.versao, reler: false });
    case 'ja_assumido':
      return sucesso({ mensagem: A.jaAssumido(r.valor.responsavel_nome ?? 'outra pessoa'), versao: r.valor.versao, reler: true });
  }
}

/**
 * Mapeia a recusa da classificação: `22023` com só a categoria mudada é a
 * categoria fora da lista da tela (sensível, inativa ou de outro tipo;
 * G0023-01): o texto da categoria sensível, que é o caso que a tela não
 * mostra. Com outra mudança junto, a mensagem geral.
 */
function recusaDaClassificacao(r: Resultado<{ id: number; versao: number }>, soCategoria: boolean): Resultado<{ id: number; versao: number }> {
  if (r.ok || r.erro.codigo !== 'entrada_invalida' || !soCategoria) return r;
  return falha(new ErroDeDominio('entrada_invalida', A.categoriaSensivel));
}

/**
 * Grava título, descrição, categoria, serviço e sistema afetado (RF-Q24).
 * A entrada traz só os campos que a pessoa mudou (R0231-01): os outros são
 * completados com o registro relido, e só quando a versão lida é a que a
 * pessoa viu (a RPC confere de novo, sob a trava da linha). Versão
 * diferente é conflito, sem gravar. A categoria fora da lista da tela
 * (sensível, inativa, de outro tipo) volta com o texto da categoria
 * sensível: a tela só oferece as permitidas.
 */
export async function classificar(contexto: ContextoDoAtendimento, e: EntradaClassificar): Promise<Resultado<{ id: number; versao: number }>> {
  const lido = await contexto.dados.atendimento.lerRegistro(e.numero);
  if (lido === null || lido.id !== e.tarefaId || !lido.pode_ler_interno) return naoEncontrado();
  if (lido.versao !== e.versao) {
    return explicarConflito(contexto, e.numero, falha(new ErroDeDominio('conflito_de_versao', R.conflitoDeVersao)));
  }
  const novo = {
    titulo: e.titulo ?? lido.titulo,
    descricao: e.descricao === undefined ? lido.descricao : e.descricao,
    categoriaId: e.categoriaId === undefined ? lido.categoria_id : e.categoriaId,
    servicoId: e.servicoId === undefined ? lido.servico_id : e.servicoId,
    sistemasAfetados: e.sistemasAfetados === undefined ? lido.sistemas_afetados : e.sistemasAfetados,
  };
  const mudou = {
    titulo: novo.titulo !== lido.titulo,
    descricao: novo.descricao !== lido.descricao,
    categoria: novo.categoriaId !== lido.categoria_id,
    servico: novo.servicoId !== lido.servico_id,
    sistemas: novo.sistemasAfetados !== lido.sistemas_afetados,
  };
  if (!Object.values(mudou).some(Boolean)) return falha(new ErroDeDominio('entrada_invalida', A.nadaMudou));
  const soCategoria = mudou.categoria && novo.categoriaId !== null && !mudou.servico;
  const r = await contexto.dados.atendimento.classificar({ tarefaId: e.tarefaId, versao: e.versao, ...novo }, contexto.idCorrelacao);
  return explicarConflito(contexto, e.numero, recusaDaClassificacao(r, soCategoria));
}

/**
 * Resposta parcial: a primeira gravação entrou, a segunda não. `falhaDoBanco`
 * é a falha de dependência da segunda (o banco caiu ou respondeu fora do
 * formato): ela não vira erro total, porque a primeira já está gravada
 * (CT-Q17); a Server Action a registra no log.
 */
export type Parcial = { gravado: 'espera' | 'categoria'; versao: number | null; faltou: string; falhaDoBanco?: FalhaDeDependencia };

/**
 * A segunda gravação de um par: a falha de dependência volta como recusa,
 * com a causa guardada, em vez de subir como erro total.
 */
async function segunda<T>(f: () => Promise<Resultado<T>>): Promise<{ r: Resultado<T>; falhaDoBanco?: FalhaDeDependencia }> {
  try {
    return { r: await f() };
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    return { r: falha(new ErroDeDominio('regra_violada', R.falhaDoBanco)), falhaDoBanco: erro };
  }
}

export type ResultadoComParcial = { ok: true; gravacao: Gravacao } | { ok: false; erro: ErroDeDominio; parcial?: Parcial };

/**
 * Espera (TELA-132): o "Outro" vai como nota privada na mesma transação; a
 * pergunta ao solicitante, preenchida, sai em seguida como nota pública
 * (divergência 11). Se ela falhar, a espera continua gravada e a resposta
 * é parcial, com o texto da pergunta mantido pela tela.
 */
export async function colocarEmEspera(contexto: ContextoDoAtendimento, e: EntradaEspera): Promise<ResultadoComParcial> {
  const espera = await explicarConflito(contexto, e.numero, await mudarEstado(contexto, {
    tarefaId: e.tarefaId,
    versao: e.versao,
    para: 'em_espera',
    motivoEspera: e.motivoEspera,
    nota: e.motivoEspera === 'outro' ? `Motivo da espera: ${e.outro}` : null,
    notaPublica: false,
  }));
  if (!espera.ok) return { ok: false, erro: espera.erro };
  if (!e.pergunta) return { ok: true, gravacao: espera.valor };
  const corpo = e.pergunta;
  const { r: pergunta, falhaDoBanco } = await segunda(() => adicionarNota(contexto, { tarefaId: e.tarefaId, corpo, privada: false }));
  if (pergunta.ok) return { ok: true, gravacao: espera.valor };
  return {
    ok: false,
    erro: new ErroDeDominio(pergunta.erro.codigo, ehItem(e.numero) ? A.esperaSemPerguntaDoItem : A.esperaSemPergunta),
    parcial: { gravado: 'espera', versao: espera.valor.versao ?? null, faltou: pergunta.erro.message, ...(falhaDoBanco && { falhaDoBanco }) },
  };
}

/**
 * Resolução (TELA-132): sem categoria no incidente, o diálogo manda a
 * escolhida, gravada antes por `classificar_registro` com os outros campos
 * como estão; depois resolve com a versão nova (divergência 12). Se a
 * resolução falhar, a categoria fica gravada e a resposta é parcial.
 */
export async function resolverComCategoria(contexto: ContextoDoAtendimento, e: EntradaResolucao): Promise<ResultadoComParcial> {
  let versao = e.versao;
  let categoriaGravada = false;
  if (e.categoriaId !== null) {
    const lido = await contexto.dados.atendimento.lerRegistro(e.numero);
    if (lido === null || lido.id !== e.tarefaId || !lido.pode_ler_interno) return { ok: false, erro: new ErroDeDominio('nao_encontrado', R.naoEncontrado) };
    if (lido.categoria_id !== e.categoriaId) {
      const c = await explicarConflito(contexto, e.numero, recusaDaClassificacao(await contexto.dados.atendimento.classificar({
        tarefaId: e.tarefaId, versao: e.versao, titulo: lido.titulo, descricao: lido.descricao, categoriaId: e.categoriaId,
        servicoId: lido.servico_id, sistemasAfetados: lido.sistemas_afetados,
      }, contexto.idCorrelacao), true));
      if (!c.ok) return { ok: false, erro: c.erro };
      versao = c.valor.versao;
      categoriaGravada = true;
    }
  }
  const entrada = { tarefaId: e.tarefaId, versao, codigo: e.codigo, solucao: e.solucao };
  if (!categoriaGravada) {
    const r = await explicarConflito(contexto, e.numero, await resolverIncidente(contexto, entrada));
    return r.ok ? { ok: true, gravacao: r.valor } : { ok: false, erro: r.erro };
  }
  const { r: resolucao, falhaDoBanco } = await segunda(() => resolverIncidente(contexto, entrada));
  const r: Resultado<Gravacao> = resolucao.ok || falhaDoBanco ? resolucao : await explicarConflito<Gravacao>(contexto, e.numero, resolucao);
  if (r.ok) return { ok: true, gravacao: r.valor };
  return {
    ok: false,
    erro: new ErroDeDominio(r.erro.codigo, A.categoriaSemResolucao(r.erro.message)),
    parcial: { gravado: 'categoria', versao, faltou: r.erro.message, ...(falhaDoBanco && { falhaDoBanco }) },
  };
}

/** Reabertura (`resolvido` para `em_atendimento`, divergência 10): o motivo vai como nota privada na transação. */
export async function reabrir(contexto: ContextoDoAtendimento, e: EntradaReabrir): Promise<Resultado<Gravacao>> {
  return explicarConflito(contexto, e.numero, await mudarEstado(contexto, {
    tarefaId: e.tarefaId, versao: e.versao, para: 'em_atendimento', motivoEspera: null, nota: e.motivo, notaPublica: false,
  }));
}
