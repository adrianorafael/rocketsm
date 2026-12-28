/**
 * Configuração da instalação e do processo (spec 0013, RF-W01 a RF-W16):
 * parâmetros, fuso, matriz de prioridade, estados e motivos, categorias,
 * serviços, checklist de go-live e o canal do Teams por grupo. Só o
 * administrador grava; o banco confere de novo papel, MFA e cada regra.
 *
 * O domínio decide antes do banco para dar a mensagem certa (o banco
 * recusa do mesmo jeito, com o mesmo código, e não diz o motivo). O que
 * vem do ambiente (`FEEDSM_PERMITE_DEMO`) e a cifragem chegam pelo
 * contexto: a Server Action os liga a lib/env.ts e a lib/cifragem.ts. O
 * banco não confia no `permiteDemo` que recebe: o checklist lê
 * `instalacao.permite_demo` (spec 0013, desvio 4).
 */
import type { CanalGravado } from '@/lib/dados/configuracao';
import { avaliarCategoria, type MotivoDaCategoria } from '@/lib/dominio/configuracao/categorias';
import {
  type EntradaConfirmarItem, type EntradaIdentificacao, type EntradaSalvarCalendario, type EntradaSalvarDefinicaoSla, type EntradaDefinirMfa, type EntradaDefinirCanalTeams, type EntradaDefinirEventosCanal, type EntradaSalvarCategoria, type EntradaSalvarCodigoResolucao,
  type EntradaSalvarMotivoCancelamento, type EntradaSalvarMotivoEspera, type EntradaSalvarParametro, type EntradaSalvarRotuloEstado,
  type EntradaSalvarServico, interpretarValor,
} from '@/lib/dominio/configuracao/entradas';
import { conferirIdentificacao } from '@/lib/dominio/configuracao/identificacao';
import { matrizDePrioridadeValida } from '@/lib/dominio/configuracao/matriz';
import { MENSAGENS_DA_CONFIGURACAO as M } from '@/lib/dominio/configuracao/mensagens';
import { mensagemDoParametro, motivoDoParametroInvalido } from '@/lib/dominio/configuracao/parametros';
import { conferirUrlDoTeams } from '@/lib/dominio/configuracao/teams';
import { EXEMPLO_DO_NUMERO } from '@/lib/dominio/configuracao/tipos';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import type { ContextoAdministracao } from './pessoas';
import { comReautenticacao } from './reautenticacao';

/** O texto cifrado pronto para gravar (lib/cifragem.ts). */
export type SegredoCifrado = { cifrado: Uint8Array; nonce: Uint8Array; versao: number };

/** O resultado da resolução do nome (lib/integracoes/http/saida.ts, `conferirDestino`). */
export type ConferenciaDoDestino = { ok: true } | { ok: false; falha: 'dns' | 'destino_nao_publico' };

/** O contexto da administração mais o ambiente, a cifragem das integrações e o DNS. */
export type ContextoConfiguracao = ContextoAdministracao & {
  /** `FEEDSM_PERMITE_DEMO`; vai à RPC só por compatibilidade, o banco lê `instalacao.permite_demo`. */
  permiteDemo: boolean;
  cifrar: (texto: string, aad: string) => SegredoCifrado;
  /** Spec 0016 (RF-Y05): resolve o nome e confere todos os endereços. */
  conferirDestino: (host: string) => Promise<ConferenciaDoDestino>;
};

const recusa = (mensagem: string) => falha(new ErroDeDominio('entrada_invalida', mensagem));
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');

// ---------------------------------------------------------------------
// Parâmetros e fuso
// ---------------------------------------------------------------------

/** As chaves, o fuso, o idioma e o exemplo do número (RF-W11). */
export async function lerParametros(contexto: Pick<ContextoConfiguracao, 'dados'>) {
  const r = await contexto.dados.configuracao.lerParametros();
  return r.ok ? sucesso({ ...r.valor, exemploDoNumero: EXEMPLO_DO_NUMERO }) : r;
}

/** Grava o valor de uma chave (RF-W01); o motivo da recusa vem do domínio. */
export async function salvarParametro(contexto: ContextoConfiguracao, e: EntradaSalvarParametro) {
  const valor = interpretarValor(e.chave, e.valor);
  const motivo = motivoDoParametroInvalido(e.chave, valor);
  if (motivo !== null) return recusa(mensagemDoParametro(e.chave, motivo));
  return contexto.dados.configuracao.salvarParametro(e.chave, valor, e.atualizadoEm, contexto.idCorrelacao);
}

/** Fuso padrão (RF-W02); o banco confere o nome em `pg_timezone_names`. */
export async function salvarFusoPadrao(contexto: ContextoConfiguracao, e: { fuso: string; atualizadoEm: string }) {
  return contexto.dados.configuracao.salvarFusoPadrao(e.fuso, e.atualizadoEm, contexto.idCorrelacao);
}

// ---------------------------------------------------------------------
// Autenticação (spec 0033, emenda 2)
// ---------------------------------------------------------------------

/** A exigência da segunda etapa e o modo de cadastro (nulo quando a leitura dele falha). */
export async function lerAutenticacao(contexto: Pick<ContextoConfiguracao, 'dados'>) {
  const [r, modo] = await Promise.all([
    contexto.dados.configuracao.lerAutenticacao(), contexto.dados.administracao.lerModoDeCadastro(),
  ]);
  return r.ok ? sucesso({ ...r.valor, convitesAtivos: modo.ok ? modo.valor.convites_ativos : null }) : r;
}

/** Grava os papéis que exigem a segunda etapa (RF-PS17); sempre com a reautenticação (RF-D20). */
export async function definirMfaObrigatorio(contexto: ContextoConfiguracao, e: EntradaDefinirMfa) {
  return comReautenticacao(contexto, true,
    () => contexto.dados.configuracao.definirMfaObrigatorio(e.papeis, e.atualizadoEm, contexto.idCorrelacao));
}

// ---------------------------------------------------------------------
// SLA e calendários (spec 0033, TELA-218 a 220)
// ---------------------------------------------------------------------

/** Definições vigentes e calendários (RF-PS03). */
export async function lerSla(contexto: Pick<ContextoConfiguracao, 'dados'>) {
  return contexto.dados.configuracao.lerSla();
}

/** "Carregar padrão FeedSM" (RF-PS04): o banco recusa quando já há definição. */
export async function carregarSlaPadrao(contexto: ContextoConfiguracao) {
  return contexto.dados.configuracao.carregarSlaPadrao(contexto.idCorrelacao);
}

/** Cria, edita ou versiona a definição (RF-PS06, RF-PS08). */
export async function salvarDefinicaoSla(contexto: ContextoConfiguracao, e: EntradaSalvarDefinicaoSla) {
  return contexto.dados.configuracao.salvarDefinicaoSla(e.id, e.atualizadoEm, {
    nome: e.nome, tipo: e.tipo, metrica: e.metrica, prioridade: e.prioridade, minutos: e.minutos, calendarioId: e.calendarioId,
    pausaEmEspera: e.pausaEmEspera, alertas: e.alertas, reatribuir: e.reatribuir, ativo: e.ativo,
  }, contexto.idCorrelacao);
}

/** Cria ou edita o calendário (RF-PS09 a RF-PS11): faixas e feriados vão inteiros, o banco grava a diferença. */
export async function salvarCalendario(contexto: ContextoConfiguracao, e: EntradaSalvarCalendario) {
  return contexto.dados.configuracao.salvarCalendario(e.id, e.atualizadoEm, {
    nome: e.nome, fuso: e.fuso, vinteQuatroSete: e.vinteQuatroSete, ativo: e.ativo, horarios: e.horarios, feriados: e.feriados,
  }, contexto.idCorrelacao);
}

// ---------------------------------------------------------------------
// Matriz de prioridade
// ---------------------------------------------------------------------

/** As nove células, o hash da trava e as últimas versões (RF-W12). */
export async function lerMatrizPrioridade(contexto: Pick<ContextoConfiguracao, 'dados'>) {
  return contexto.dados.configuracao.lerMatrizPrioridade();
}

/** Troca a matriz inteira com a trava pelo hash (RF-W03). */
export async function definirMatrizPrioridade(contexto: ContextoConfiguracao, e: { celulas: unknown[]; hash: string }) {
  if (!matrizDePrioridadeValida(e.celulas)) return recusa(M.matrizIncompleta);
  return contexto.dados.configuracao.definirMatrizPrioridade(e.celulas, e.hash, contexto.idCorrelacao);
}

// ---------------------------------------------------------------------
// Estados, motivos e códigos
// ---------------------------------------------------------------------

/** Estados, motivos de espera, códigos de resolução e motivos de cancelamento (RF-W13). */
export async function lerEstadosEMotivos(contexto: Pick<ContextoConfiguracao, 'dados'>) {
  return contexto.dados.configuracao.lerEstadosEMotivos();
}

/** Muda só o rótulo do estado; o código técnico não muda (RF-W04). */
export async function salvarRotuloEstado(contexto: ContextoConfiguracao, e: EntradaSalvarRotuloEstado) {
  return contexto.dados.configuracao.salvarRotuloEstado(e.tipo, e.estado, e.rotulo, e.atualizadoEm, contexto.idCorrelacao);
}

/** Rótulo, ativação e pausa do SLA do motivo de espera (RF-W04); vale para a próxima pausa. */
export async function salvarMotivoEspera(contexto: ContextoConfiguracao, e: EntradaSalvarMotivoEspera) {
  return contexto.dados.configuracao.salvarMotivoEspera(e, contexto.idCorrelacao);
}

/** Cria (sem `atualizadoEm`) ou edita o código de resolução (RF-W05). */
export async function salvarCodigoResolucao(contexto: ContextoConfiguracao, e: EntradaSalvarCodigoResolucao) {
  return contexto.dados.configuracao.salvarCodigoResolucao(e, contexto.idCorrelacao);
}

/** Cria ou edita o motivo de cancelamento (RF-W06); id e versão andam juntos. */
export async function salvarMotivoCancelamento(contexto: ContextoConfiguracao, e: EntradaSalvarMotivoCancelamento) {
  if ((e.id === null) !== (e.atualizadoEm === null)) return recusa(M.entradaInvalida);
  return contexto.dados.configuracao.salvarMotivoCancelamento(e, contexto.idCorrelacao);
}

// ---------------------------------------------------------------------
// Categorias e serviços
// ---------------------------------------------------------------------

/** A árvore de categorias com nível e uso, e os serviços (RF-W14). */
export async function lerCategoriasEServicos(contexto: Pick<ContextoConfiguracao, 'dados'>) {
  return contexto.dados.configuracao.lerCategoriasEServicos();
}

/** O uso de cada categoria comum (spec 0031, RF-M15); a falha não derruba a tela (a página a registra e cai em "Em uso"). */
export async function contarUsoDeCategorias(contexto: Pick<ContextoConfiguracao, 'dados'>) {
  return contexto.dados.configuracao.contarUsoDeCategorias();
}

const MENSAGEM_DA_CATEGORIA: Record<MotivoDaCategoria, string> = {
  ciclo: M.cicloDeCategoria,
  tipo: M.paiDeOutroTipo,
  pai_inativo: M.paiInativo,
  profundidade: M.profundidade,
  filha_ativa: M.filhaAtiva,
  pai_inexistente: M.paiInexistente,
};

/** Cria ou edita a categoria (RF-W07): a hierarquia é conferida na árvore lida antes de gravar. */
export async function salvarCategoria(contexto: ContextoConfiguracao, e: EntradaSalvarCategoria) {
  if ((e.id === null) !== (e.atualizadoEm === null)) return recusa(M.entradaInvalida);
  if (e.sensivel && e.grupoRestritoId === null) return recusa(M.grupoSensivel);
  const lido = await contexto.dados.configuracao.lerCategoriasEServicos();
  if (!lido.ok) return lido;
  const arvore = lido.valor.categorias.map((c) => ({ id: c.id, tipo: c.tipo, paiId: c.pai_id, ativo: c.ativo }));
  if (e.id !== null && !arvore.some((c) => c.id === e.id)) return falha(new ErroDeDominio('nao_encontrado', M.naoEncontrado));
  const motivo = avaliarCategoria(arvore, { id: e.id, tipo: e.tipo, paiId: e.paiId, ativo: e.ativo });
  if (motivo !== null) return falha(new ErroDeDominio(motivo === 'pai_inexistente' ? 'entrada_invalida' : 'regra_violada', MENSAGEM_DA_CATEGORIA[motivo]));
  return contexto.dados.configuracao.salvarCategoria(e, contexto.idCorrelacao);
}

/** Cria ou edita o serviço (RF-W08); grupo, dono e sistemas são conferidos pelo banco. */
export async function salvarServico(contexto: ContextoConfiguracao, e: EntradaSalvarServico) {
  if ((e.id === null) !== (e.atualizadoEm === null)) return recusa(M.entradaInvalida);
  return contexto.dados.configuracao.salvarServico(e, contexto.idCorrelacao);
}

// Identificação da instalação (spec 0034, RF-AD08)
export async function salvarIdentificacao(contexto: ContextoConfiguracao, e: EntradaIdentificacao) {
  const v = conferirIdentificacao(e);
  if (!v.ok) return falha(new ErroDeDominio('entrada_invalida', v.mensagem));
  return contexto.dados.configuracao.salvarIdentificacao(v.valor, e.atualizadoEm, contexto.idCorrelacao);
}

// ---------------------------------------------------------------------
// Checklist de go-live
// ---------------------------------------------------------------------

/** Os itens com a situação; todos os fatos vêm do banco (divergência 10, desvio 4). */
export async function lerChecklistGoLive(contexto: ContextoConfiguracao) {
  return contexto.dados.configuracao.lerChecklistGoLive(contexto.permiteDemo);
}

/** Confirma ou desfaz um item manual do checklist, com nome e data (RF-W09). */
export async function confirmarItemGoLive(contexto: ContextoConfiguracao, e: EntradaConfirmarItem) {
  return contexto.dados.configuracao.confirmarItemGoLive(e.item, e.confirmado, e.observacao, contexto.idCorrelacao);
}

/** Marca o go-live só com todos os itens aprovados (RF-W09); a primeira data fica. */
export async function concluirGoLive(contexto: ContextoConfiguracao) {
  return contexto.dados.configuracao.concluirGoLive(contexto.permiteDemo, contexto.idCorrelacao);
}

// ---------------------------------------------------------------------
// Canal do Teams por grupo
// ---------------------------------------------------------------------

/** Canal do grupo: se há URL, os quatro últimos caracteres e a versão da chave (RF-W16). */
export async function lerCanalTeamsGrupo(contexto: ContextoConfiguracao, e: { grupoId: number }) {
  return contexto.dados.configuracao.lerCanalTeamsGrupo(e.grupoId);
}

/**
 * Confere a URL, resolve o nome (spec 0016, RF-Y05: recusa o que aponta
 * para a rede interna), cifra com AAD da linha e grava só o texto cifrado e
 * os quatro últimos caracteres (RF-W10). A URL não vai para log, trilha nem
 * retorno.
 */
export async function definirCanalTeamsGrupo(contexto: ContextoConfiguracao, e: EntradaDefinirCanalTeams): Promise<Resultado<CanalGravado>> {
  const destino = conferirUrlDoTeams(e.url);
  if (!destino.ok) return destino;
  const host = new URL(destino.valor.url).hostname;
  const dns = await contexto.conferirDestino(host.startsWith('[') ? host.slice(1, -1) : host);
  if (!dns.ok) return recusa(dns.falha === 'dns' ? M.teamsSemResposta : M.teamsInterno);
  const s = contexto.cifrar(destino.valor.url, `grupos:canal_teams_url_cifrada:${e.grupoId}`);
  return contexto.dados.configuracao.definirCanalTeamsGrupo(e.grupoId, e.atualizadoEm, {
    cifradoHex: hex(s.cifrado), nonceHex: hex(s.nonce), versaoChave: s.versao, final: destino.valor.final,
  }, contexto.idCorrelacao);
}

/** Apaga a URL cifrada e volta o canal a `nenhum` (RF-W10). */
export async function removerCanalTeamsGrupo(contexto: ContextoConfiguracao, e: { grupoId: number; atualizadoEm: string }) {
  return contexto.dados.configuracao.removerCanalTeamsGrupo(e.grupoId, e.atualizadoEm, contexto.idCorrelacao);
}

/** Spec 0016 (RF-Y04): canal, eventos ligados e a lista permitida. */
export async function lerEventosCanalGrupo(contexto: ContextoConfiguracao, e: { grupoId: number }) {
  return contexto.dados.configuracao.lerEventosCanalGrupo(e.grupoId);
}

/** Spec 0016 (RF-Y04): grava os eventos do canal; o banco recusa grupo sem o canal ligado. */
export async function definirEventosCanalGrupo(contexto: ContextoConfiguracao, e: EntradaDefinirEventosCanal) {
  return contexto.dados.configuracao.definirEventosCanalGrupo(e.grupoId, e.eventos, e.atualizadoEm, contexto.idCorrelacao);
}
