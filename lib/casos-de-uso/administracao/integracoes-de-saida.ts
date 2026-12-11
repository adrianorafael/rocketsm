/**
 * Webhooks de saída e registros de entrega e de chamadas (spec 0014,
 * RF-X03 a RF-X05, RF-X09, RF-X16 a RF-X19). Só o administrador; o banco
 * confere de novo papel, MFA, a assinatura e o destino (gatilho
 * `trg_webhooks_saida_conferir`).
 *
 * O destino passa por duas conferências antes do banco: a sintática do
 * domínio (`conferirUrlDeSaida`) e a resolução do nome (RF-X02), que recusa
 * o nome que aponta para rede interna. A entrega confere de novo, porque o
 * DNS muda depois do cadastro.
 *
 * O segredo nasce no servidor (lib/seguranca/assinatura-webhook.ts), é
 * cifrado com AAD do identificador gerado aqui (divergência 4) e volta em
 * claro uma única vez, na criação e na troca (RN-541). Nunca vai para log,
 * trilha nem outra resposta. Geração, cifragem e DNS chegam pelo contexto:
 * a Server Action os liga ao servidor.
 */
import type { SegredoCifrado as SegredoGravavel, Webhook } from '@/lib/dados/saida';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import type {
  EntradaCriarWebhook, EntradaSalvarWebhook,
} from '@/lib/dominio/integracoes/entradas-de-saida';
import { MENSAGENS_DE_SAIDA as M } from '@/lib/dominio/integracoes/mensagens-de-saida';
import { type EntradaDefinirGruposWebhook, LIMITE_DE_TESTE } from '@/lib/dominio/notificacoes/entradas-de-alcance';
import { conferirUrlDeSaida } from '@/lib/dominio/integracoes/saida';
import { aadDoSegredoDoWebhook, finalDoSegredo } from '@/lib/dominio/integracoes/webhooks-saida';
import type { SegredoCifrado } from './configuracao';
import type { ContextoAdministracao } from './pessoas';

/** O resultado da resolução do nome (lib/integracoes/http/saida.ts, `conferirDestino`). */
export type ConferenciaDeDestino = { ok: true } | { ok: false; falha: 'dns' | 'destino_nao_publico' };

/** O contexto da administração mais o que só o servidor tem. */
export type ContextoSaida = ContextoAdministracao & {
  cifrar: (texto: string, aad: string) => SegredoCifrado;
  /** `whsec_` mais 32 bytes aleatórios em base64url. */
  gerarSegredo: () => string;
  /** UUID novo para o identificador da assinatura (AAD). */
  novoIdentificador: () => string;
  conferirDestino: (host: string) => Promise<ConferenciaDeDestino>;
};

/** A assinatura criada ou com segredo novo: o segredo em claro aparece só aqui. */
export type WebhookComSegredo = Webhook & { segredo: string };

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');
const recusa = (mensagem: string) => falha(new ErroDeDominio('entrada_invalida', mensagem));

/** As duas conferências do destino; devolve a URL normalizada. */
async function destino(contexto: ContextoSaida, bruta: string): Promise<Resultado<string>> {
  const d = conferirUrlDeSaida(bruta);
  if (!d.ok) return d;
  const r = await contexto.conferirDestino(d.valor.host);
  if (!r.ok) return recusa(r.falha === 'dns' ? M.destinoSemResposta : M.destinoInterno);
  return sucesso(d.valor.url);
}

function segredoNovo(contexto: ContextoSaida, identificador: string): { claro: string; gravavel: SegredoGravavel } {
  const claro = contexto.gerarSegredo();
  const s = contexto.cifrar(claro, aadDoSegredoDoWebhook(identificador));
  return { claro, gravavel: { cifradoHex: hex(s.cifrado), nonceHex: hex(s.nonce), versaoChave: s.versao, final: finalDoSegredo(claro) } };
}

/** As assinaturas, sem segredo (RF-X16). */
export async function lerWebhooks(contexto: ContextoSaida) {
  return contexto.dados.saida.lerWebhooks();
}

/** Cria a assinatura e devolve o segredo uma vez (RF-X03). */
export async function criarWebhook(contexto: ContextoSaida, e: EntradaCriarWebhook): Promise<Resultado<WebhookComSegredo>> {
  const url = await destino(contexto, e.url);
  if (!url.ok) return url;
  const identificador = contexto.novoIdentificador();
  const s = segredoNovo(contexto, identificador);
  const r = await contexto.dados.saida.criarWebhook(identificador, {
    nome: e.nome, url: url.valor, eventos: e.eventos, tiposRegistro: e.tiposRegistro,
  }, s.gravavel, contexto.idCorrelacao);
  return r.ok ? sucesso({ ...r.valor, segredo: s.claro }) : r;
}

/** Edita nome, URL, eventos e tipos (RF-X04); a URL nova passa pelas duas conferências. */
export async function salvarWebhook(contexto: ContextoSaida, e: EntradaSalvarWebhook) {
  const url = await destino(contexto, e.url);
  if (!url.ok) return url;
  return contexto.dados.saida.salvarWebhook(e.id, e.atualizadoEm, {
    nome: e.nome, url: url.valor, eventos: e.eventos, tiposRegistro: e.tiposRegistro,
  }, contexto.idCorrelacao);
}

/** Ativa ou desativa; reativar zera as falhas (RF-X04). */
export async function definirSituacaoWebhook(contexto: ContextoSaida, e: { id: number; atualizadoEm: string; ativa: boolean }) {
  return contexto.dados.saida.definirSituacaoWebhook(e.id, e.atualizadoEm, e.ativa, contexto.idCorrelacao);
}

/** Gera segredo novo; o vigente vale mais 24 h e o novo volta uma vez (RF-X05). */
export async function trocarSegredoWebhook(contexto: ContextoSaida, e: { id: number; atualizadoEm: string }): Promise<Resultado<WebhookComSegredo>> {
  const lidos = await contexto.dados.saida.lerWebhooks();
  if (!lidos.ok) return lidos;
  const w = lidos.valor.find((x) => x.id === e.id);
  if (!w) return falha(new ErroDeDominio('nao_encontrado', M.webhookNaoEncontrado));
  const s = segredoNovo(contexto, w.identificador);
  const r = await contexto.dados.saida.trocarSegredoWebhook(e.id, e.atualizadoEm, w.identificador, s.gravavel, contexto.idCorrelacao);
  return r.ok ? sucesso({ ...r.valor, segredo: s.claro }) : r;
}

/** As últimas entregas de uma assinatura (RF-X17). */
export async function lerEntregas(contexto: ContextoSaida, e: { webhookId: number; estado: string | null }) {
  return contexto.dados.saida.lerEntregas(e.webhookId, e.estado);
}

/** Reenvia uma entrega com o mesmo id_evento (RF-X09). */
export async function reenviarEntrega(contexto: ContextoSaida, e: { entregaId: number }) {
  return contexto.dados.saida.reenviarEntrega(e.entregaId, contexto.idCorrelacao);
}

/** Reenvia as dead_letter do intervalo (RF-X09). */
export async function reenviarDeadLetter(contexto: ContextoSaida, e: { webhookId: number; desde: Date; ate: Date }) {
  return contexto.dados.saida.reenviarDeadLetter(e.webhookId, e.desde, e.ate, contexto.idCorrelacao);
}

/** Registro de entregas da fila de saída (RF-X18). */
export async function lerRegistroDeEntregas(contexto: ContextoSaida, e: { canal: string | null; estado: string | null }) {
  return contexto.dados.saida.lerRegistroDeEntregas(e.canal, e.estado);
}

/** Chamadas recebidas de uma origem (RF-X19). */
export async function lerChamadasDeOrigem(contexto: ContextoSaida, e: { origemId: number; soFalhas: boolean }) {
  return contexto.dados.saida.lerChamadasDeOrigem(e.origemId, e.soFalhas);
}

// ---------------------------------------------------------------------
// Spec 0017 (RF-Z08, RF-Z10)
// ---------------------------------------------------------------------

/** Os grupos que filtram a assinatura (RF-Z08). */
export async function lerGruposDoWebhook(contexto: ContextoSaida, e: { id: number }) {
  return contexto.dados.saida.lerGrupos(e.id);
}

/** Grava os grupos com a trava (RF-Z08); vazia vale todos. */
export async function definirGruposDoWebhook(contexto: ContextoSaida, e: EntradaDefinirGruposWebhook) {
  return contexto.dados.saida.definirGrupos(e.id, e.atualizadoEm, e.grupos, contexto.idCorrelacao);
}

/** Evento de teste com carga sintética (RF-Z10), 5 por hora por pessoa (junto do teste do modelo); o banco confere de novo (R0017-01). */
export async function enviarEventoDeTesteDoWebhook(contexto: ContextoSaida, e: { id: number }) {
  if (!(await contexto.dados.limite.permitir(LIMITE_DE_TESTE, contexto.usuarioId))) {
    return falha(new ErroDeDominio('limite_de_taxa', M.limiteDeTeste));
  }
  return contexto.dados.saida.enviarEventoTeste(e.id, contexto.idCorrelacao);
}
