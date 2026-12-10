/**
 * Pessoas e estrutura (spec 0011, RF-U01 a RF-U07): editar, pedir a conta,
 * reenviar e cancelar o pedido, desativar, reativar, encerrar sessões,
 * trocar papéis, departamentos e localizações. A porta de entrada exige o
 * administrador (`exigirAdministracao`); o banco exige de novo o
 * administrador ativo com MFA em cada RPC e guarda as regras por gatilho.
 * Aqui só a decisão que dá a mensagem certa antes do banco.
 */
import type { ContextoExecucao } from '@/lib/casos-de-uso/contexto';
import type { Desativado, Gravado, PapeisDefinidos, PedidoGravado } from '@/lib/dados/administracao';
import type {
  EntradaConvidarUsuario, EntradaDefinirPapeis, EntradaSalvarDepartamento, EntradaSalvarLocalizacao, EntradaSalvarUsuario,
} from '@/lib/dominio/administracao/entradas';
import { MENSAGENS_DE_ADMINISTRACAO as M } from '@/lib/dominio/administracao/mensagens';
import { decidirPapeis } from '@/lib/dominio/administracao/papeis';
import { conferirGestor, recusarPropriaConta } from '@/lib/dominio/administracao/pessoas';
import type { Papel } from '@/lib/dominio/autenticacao';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';

/** Contexto da administração: o da execução, a pessoa da sessão e os papéis dela (`exigirAdministracao`). */
export type ContextoAdministracao = Pick<ContextoExecucao, 'dados' | 'idCorrelacao' | 'agora'> & {
  usuarioId: string;
  papeis: readonly Papel[];
};

function camposDe(e: EntradaSalvarUsuario | EntradaConvidarUsuario) {
  return {
    nome: e.nome, telefone: e.telefone, cargo: e.cargo, departamentoId: e.departamentoId, localizacaoId: e.localizacaoId,
    gestorId: e.gestorId, fuso: e.fuso, vip: e.vip,
  };
}

/** Edita a pessoa (RF-U01). A própria pessoa como gestora é recusada antes do banco. */
export async function salvarUsuario(contexto: ContextoAdministracao, e: EntradaSalvarUsuario): Promise<Resultado<Gravado>> {
  const g = conferirGestor(e.usuarioId, e.gestorId);
  if (!g.ok) return g;
  return contexto.dados.administracao.salvarUsuario(e.usuarioId, e.atualizadoEm, camposDe(e), contexto.idCorrelacao);
}

/** Pede a conta (RF-U02): papéis decididos aqui, a conta nasce na etapa `contas`. */
export async function convidarUsuario(contexto: ContextoAdministracao, e: EntradaConvidarUsuario): Promise<Resultado<PedidoGravado>> {
  const p = decidirPapeis(e.papeis, [], e.confirmacao);
  if (!p.ok) return p;
  const grupos = [...new Set([...e.grupos, ...e.coordenadorDe])].map((grupoId) => ({ grupoId, coordenador: e.coordenadorDe.includes(grupoId) }));
  return contexto.dados.administracao.convidarUsuario({ ...camposDe(e), email: e.email, papeis: p.valor, grupos }, e.confirmacao, contexto.idCorrelacao);
}

/** Devolve o pedido de conta à fila, do zero; recusa o cancelado e o já aceito. */
export async function reenviarConvite(contexto: ContextoAdministracao, e: { conviteId: number }) {
  return contexto.dados.administracao.reenviarConvite(e.conviteId, contexto.idCorrelacao);
}

/** Cancela o pedido; com a conta criada e a senha pendente, o banco desativa e pede o banimento. */
export async function cancelarConvite(contexto: ContextoAdministracao, e: { conviteId: number }) {
  return contexto.dados.administracao.cancelarConvite(e.conviteId, contexto.idCorrelacao);
}

export type DesativacaoFeita = Desativado & { aviso: string | null };

/**
 * Desativa (RF-U03): a própria conta é recusada; a resposta traz o aviso dos
 * registros e aprovações que continuam com a pessoa (RN-042).
 */
export async function desativarUsuario(contexto: ContextoAdministracao, e: { usuarioId: string }): Promise<Resultado<DesativacaoFeita>> {
  const propria = recusarPropriaConta(e.usuarioId, contexto.usuarioId, M.propriaConta);
  if (!propria.ok) return propria;
  const ficha = await contexto.dados.administracao.lerUsuario(e.usuarioId);
  if (!ficha.ok) return ficha;
  if (ficha.valor.ultimo_administrador) return falha(new ErroDeDominio('regra_violada', M.ultimoAdministrador));
  const r = await contexto.dados.administracao.desativarUsuario(e.usuarioId, contexto.idCorrelacao);
  if (!r.ok) return r;
  return sucesso({ ...r.valor, aviso: M.avisoDeDesativacao(ficha.valor.nome, r.valor.registros_abertos, r.valor.aprovacoes_pendentes) });
}

/** Reativa com os mesmos papéis e pede o desbanimento; o perfil anonimizado não volta (404). */
export async function reativarUsuario(contexto: ContextoAdministracao, e: { usuarioId: string }) {
  return contexto.dados.administracao.reativarUsuario(e.usuarioId, contexto.idCorrelacao);
}

/** Encerra as sessões de outra pessoa (RF-U04, RF-349); as próprias saem por "Sair dos outros dispositivos". */
export async function encerrarSessoes(contexto: ContextoAdministracao, e: { usuarioId: string }) {
  const propria = recusarPropriaConta(e.usuarioId, contexto.usuarioId, M.propriaSessao);
  if (!propria.ok) return propria;
  return contexto.dados.administracao.encerrarSessoesUsuario(e.usuarioId, contexto.idCorrelacao);
}

/**
 * Troca os papéis (RF-U05). Lê os atuais para pedir a confirmação só do
 * que é novo; o gatilho guarda o último administrador.
 */
export async function definirPapeis(contexto: ContextoAdministracao, e: EntradaDefinirPapeis): Promise<Resultado<PapeisDefinidos>> {
  const ficha = await contexto.dados.administracao.lerUsuario(e.usuarioId);
  if (!ficha.ok) return ficha;
  const p = decidirPapeis(e.papeis, ficha.valor.papeis, e.confirmacao);
  if (!p.ok) return p;
  if (ficha.valor.ultimo_administrador && !p.valor.includes('administrador')) {
    return falha(new ErroDeDominio('regra_violada', M.ultimoAdministrador));
  }
  return contexto.dados.administracao.definirPapeisUsuario(e.usuarioId, p.valor, e.confirmacao, contexto.idCorrelacao);
}

/** Cria ou edita o departamento com a trava; o gestor precisa estar ativo (gatilho). */
export async function salvarDepartamento(contexto: ContextoAdministracao, e: EntradaSalvarDepartamento): Promise<Resultado<Gravado>> {
  return contexto.dados.administracao.salvarDepartamento(e, contexto.idCorrelacao);
}

/** Cria ou edita a localização com a trava; o texto de quem está ligado acompanha o nome. */
export async function salvarLocalizacao(contexto: ContextoAdministracao, e: EntradaSalvarLocalizacao): Promise<Resultado<Gravado>> {
  return contexto.dados.administracao.salvarLocalizacao(e, contexto.idCorrelacao);
}

