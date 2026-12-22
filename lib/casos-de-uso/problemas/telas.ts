/**
 * Casos de uso das telas de problema (spec 0027): o registro com a mudança
 * causadora, os vínculos pelo número e o erro conhecido. As regras de dado
 * são as dos casos da spec 0009 e 0010; o banco confere tudo de novo.
 */
import type { ContextoRegistros } from '@/lib/casos-de-uso/registros/contexto';
import { naoEncontrado } from '@/lib/casos-de-uso/registros/contexto';
import { vincular } from '@/lib/casos-de-uso/registros/vinculos';
import type { ProblemaDoAtendimento } from '@/lib/dados/problemas';
import type { Gravacao } from '@/lib/dados/registros';
import { numeroCanonico, rotaDoNumero } from '@/lib/dominio/atendimento/numero';
import { validarArtigo } from '@/lib/dominio/conhecimento/artigo';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import type {
  EntradaCompletarErroConhecido, EntradaPublicarErroConhecido, EntradaRegistrarProblemaDaTela, EntradaVincularNoProblema,
} from '@/lib/dominio/problemas/entradas';
import { MENSAGENS_DE_PROBLEMA as M } from '@/lib/dominio/problemas/mensagens';
import { corpoAoCompletar, motivoParaNaoPublicar } from '@/lib/dominio/problemas/telas';
import { avancarProblema, registrarProblema, vincularErroConhecido } from './problema';

const regra = (mensagem: string) => falha(new ErroDeDominio('regra_violada', mensagem));
const ausente = (mensagem: string) => falha(new ErroDeDominio('nao_encontrado', mensagem));

/** O id do registro do número, pela leitura do console (a RLS decide o que a pessoa vê). */
async function acharPorNumero(contexto: ContextoRegistros, texto: string, rota: 'incidente' | 'mudanca'): Promise<number | null> {
  const numero = numeroCanonico(texto);
  if (numero === null || rotaDoNumero(numero) !== rota) return null;
  const lido = await contexto.dados.atendimento.lerRegistro(numero);
  return lido === null ? null : lido.id;
}

export type ProblemaRegistrado = Gravacao & { mudancaNaoVinculada?: boolean };

/**
 * Registra o PRB e, com mudança, liga por `causado_por` (RF-PB08b). A
 * mudança é procurada antes; se só o vínculo falhar, o PRB fica e a resposta
 * diz que a mudança não foi vinculada.
 */
export async function registrarProblemaDaTela(
  contexto: ContextoRegistros, e: EntradaRegistrarProblemaDaTela,
): Promise<Resultado<ProblemaRegistrado>> {
  let mudancaId: number | null = null;
  if (e.mudanca !== null) {
    mudancaId = await acharPorNumero(contexto, e.mudanca, 'mudanca');
    if (mudancaId === null) return ausente(M.mudancaNaoEncontrada);
  }
  const r = await registrarProblema(contexto, e);
  if (!r.ok || mudancaId === null) return r;
  const v = await vincular(contexto, { origemId: r.valor.id, destinoId: mudancaId, tipo: 'causado_por' });
  return v.ok ? r : sucesso({ ...r.valor, mudancaNaoVinculada: true });
}

/**
 * Vincula pelo número (RF-PB15): o incidente é a origem do `causado_por`; a
 * causadora é o destino; a mudança que resolve é a origem do `resolve`.
 */
export async function vincularNoProblema(contexto: ContextoRegistros, e: EntradaVincularNoProblema): Promise<Resultado<Gravacao>> {
  const rota = e.papel === 'incidente' ? 'incidente' : 'mudanca';
  const numero = numeroCanonico(e.numeroDoVinculo);
  if (numero !== null && rotaDoNumero(numero) !== rota) return falha(new ErroDeDominio('entrada_invalida', M.numeroDeOutroTipo));
  const outro = await acharPorNumero(contexto, e.numeroDoVinculo, rota);
  if (outro === null) return ausente(M.registroNaoEncontrado);
  if (e.papel === 'incidente') return vincular(contexto, { origemId: outro, destinoId: e.tarefaId, tipo: 'causado_por' });
  if (e.papel === 'causadora') return vincular(contexto, { origemId: e.tarefaId, destinoId: outro, tipo: 'causado_por' });
  return vincular(contexto, { origemId: outro, destinoId: e.tarefaId, tipo: 'resolve' });
}

async function lerCompleto(contexto: ContextoRegistros, numero: string): Promise<ProblemaDoAtendimento | null> {
  const p = await contexto.dados.problemas.lerDoAtendimento(numero);
  return p?.pode_ler_interno ? p : null;
}

/**
 * "Completar" o rascunho (RF-PB20): o que a tela não edita volta como foi
 * lido, e o corpo editado fora dela é mantido.
 */
export async function completarErroConhecido(
  contexto: ContextoRegistros, e: EntradaCompletarErroConhecido,
): Promise<Resultado<Gravacao & { corpoMantido: boolean }>> {
  const p = await lerCompleto(contexto, e.numero);
  if (p === null) return naoEncontrado();
  if (p.sensivel) return regra(M.restritoSemErroConhecido);
  const artigo = p.artigos.find((a) => a.id === e.artigoId);
  if (!artigo || !artigo.pode_editar) return ausente(M.artigoNaoEncontrado);
  const novo = { sintomas: e.sintomas, causa: e.causa, contorno: e.contorno };
  const { corpo, mantido } = corpoAoCompletar(artigo, novo);
  const validado = validarArtigo({
    titulo: artigo.titulo, corpo, resumo: artigo.resumo, categoriaId: e.categoriaId, servicoId: artigo.servico_id,
    palavrasChave: artigo.palavras_chave, erroConhecido: true, problemaId: p.id, ...novo,
  });
  if (!validado.ok) return validado;
  const r = await contexto.dados.conhecimento.salvarArtigo(artigo.id, e.artigoVersao, validado.valor, contexto.idCorrelacao);
  return r.ok ? sucesso({ id: p.id, numero: p.numero, corpoMantido: mantido }) : r;
}

/**
 * "Publicar e registrar erro conhecido" (RF-PB20): só começa com as
 * condições do banco todas valendo; publica, liga o artigo e avança. Falha
 * depois de publicar deixa o artigo publicado, com a mensagem.
 */
export async function publicarErroConhecido(
  contexto: ContextoRegistros, e: EntradaPublicarErroConhecido,
): Promise<Resultado<Gravacao>> {
  const p = await lerCompleto(contexto, e.numero);
  if (p === null || p.id !== e.tarefaId) return naoEncontrado();
  const artigo = p.artigos.find((a) => a.id === e.artigoId);
  if (!artigo) return ausente(M.artigoNaoEncontrado);
  const publicado = artigo.estado === 'publicado';
  const motivo = motivoParaNaoPublicar({
    estado: p.estado, coordena: p.coordena, sensivel: p.sensivel, contornoPreenchido: (p.analise.contorno ?? '').trim() !== '',
    podePublicar: publicado || artigo.pode_publicar, visibilidade: artigo.visibilidade,
  });
  if (motivo !== null) return regra(motivo);
  if (!publicado) {
    const pub = await contexto.dados.conhecimento.publicarArtigo(artigo.id, e.artigoVersao, contexto.idCorrelacao);
    if (!pub.ok) return pub;
  }
  const semRegistro = (mensagem: string) => regra(publicado ? mensagem : M.publicadoSemRegistro);
  const ligado = await vincularErroConhecido(contexto, { tarefaId: e.tarefaId, versao: e.versao, artigoId: artigo.id });
  if (!ligado.ok) return semRegistro(ligado.erro.message);
  const avancado = await avancarProblema(contexto, {
    tarefaId: e.tarefaId, versao: ligado.valor.versao ?? e.versao, para: 'erro_conhecido', nota: null,
  });
  return avancado.ok ? avancado : semRegistro(avancado.erro.message);
}
