'use server';
/**
 * Server Actions da administração de pessoas e grupos, sem tela (spec 0011,
 * RF-U19; spec 0012, troca de e-mail, MFA e importação por CSV). As telas (TELA-202 a TELA-208 e TELA-241) esperam o design
 * aprovado; a assinatura `(estadoAnterior, formulario)` serve a
 * `useActionState` quando vierem.
 *
 * Adaptador fino (ADR 0025): sessão, Zod (R6, CTRL-010), caso de uso e as
 * mensagens do domínio; nenhuma mensagem do banco chega ao retorno
 * (CTRL-045). `exigirAdministracao` responde 404 a quem não tem o papel e
 * leva a tentativa à trilha (P-051, RN-532); as consultas servem também ao
 * auditor. Membros também pelo coordenador do grupo, com `exigirPapel` (o
 * banco confere se ele coordena o grupo). O banco exige de novo o papel
 * com MFA satisfeito em cada RPC.
 *
 * CSRF: Server Actions têm a conferência de Origin do Next (CTRL-023).
 */
import type { z } from 'zod';
import {
  listarEstrutura as casoEstrutura, explicarAcesso as casoExplicar, lerGrupo as casoLerGrupo, lerUsuario as casoLerUsuario,
  listarGrupos as casoGrupos, listarUsuarios as casoUsuarios, matrizDePermissoes as casoMatriz,
} from '@/lib/casos-de-uso/administracao/consulta';
import {
  definirAcessos as casoAcessos, definirGruposSensiveis as casoSensiveis, incluirMembro as casoIncluir,
  retirarMembro as casoRetirar, salvarGrupo as casoGrupo,
} from '@/lib/casos-de-uso/administracao/grupos';
import {
  importarUsuarios as casoImportar, liberarConvites as casoLiberar, previaDaImportacao as casoPrevia,
} from '@/lib/casos-de-uso/administracao/importacao';
import {
  cancelarConvite as casoCancelar, type ContextoAdministracao, convidarUsuario as casoConvidar, definirPapeis as casoPapeis,
  desativarUsuario as casoDesativar, desbloquearSegundoFator as casoDesbloquearFator, encerrarSessoes as casoEncerrar,
  reativarUsuario as casoReativar, redefinirMfa as casoRedefinirMfa, reenviarConvite as casoReenviar, salvarDepartamento as casoDepartamento,
  salvarLocalizacao as casoLocalizacao, salvarUsuario as casoSalvarUsuario, trocarEmail as casoTrocarEmail,
} from '@/lib/casos-de-uso/administracao/pessoas';
import {
  EsquemaConvidarUsuario, EsquemaConvite, EsquemaDefinirAcessos, EsquemaDefinirPapeis, EsquemaExplicarAcesso, EsquemaGrupo,
  EsquemaGruposSensiveis, EsquemaImportacao, EsquemaLiberarConvites, EsquemaListarUsuarios, EsquemaMembro, EsquemaNada,
  EsquemaRetirarMembro, EsquemaSalvarDepartamento, EsquemaSalvarFicha, EsquemaSalvarGrupo, EsquemaSalvarLocalizacao, EsquemaSalvarUsuario,
  EsquemaTrocarEmail, EsquemaUsuario,
} from '@/lib/dominio/administracao/entradas';
import { convidarPelaTela as casoConvidarPelaTela, ErroDeEmailRepetido } from '@/lib/casos-de-uso/administracao/convite';
import { salvarFichaDoUsuario as casoFicha } from '@/lib/casos-de-uso/administracao/ficha';
import { ErroDeReautenticacao } from '@/lib/casos-de-uso/administracao/reautenticacao';
import { LIMITES_DA_IMPORTACAO } from '@/lib/dominio/administracao/importacao';
import type { Papel } from '@/lib/dominio/autenticacao';
import { FalhaDeDependencia, type Resultado } from '@/lib/dominio/erros';
import { ESTADO_DE_FALHA, estadoDaValidacao, estadoDoResultado, type EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { exigirAdministracao, exigirPapel, type Sessao } from '@/lib/sessao';

const ADMINISTRADOR: readonly Papel[] = ['administrador'];
const CONSULTA: readonly Papel[] = ['administrador', 'auditor'];
const MEMBROS: readonly Papel[] = ['coordenador', 'administrador'];

function camposDe(formulario: FormData): Record<string, string | undefined> {
  const campos: Record<string, string | undefined> = {};
  for (const [nome, valor] of formulario.entries()) campos[nome] = typeof valor === 'string' ? valor : undefined;
  return campos;
}

/**
 * O arquivo da importação vira o campo `texto`, lido só até o teto mais um
 * byte (o domínio recusa o que passa). Roda depois da sessão conferida.
 */
async function camposComArquivo(formulario: FormData): Promise<Record<string, string | undefined>> {
  const campos = camposDe(formulario);
  const arquivo = formulario.get('arquivo');
  if (arquivo instanceof Blob) campos.texto = await arquivo.slice(0, LIMITES_DA_IMPORTACAO.bytes + 1).text();
  return campos;
}

async function executar<S extends z.ZodType, T>(
  entrar: () => Promise<Sessao>, esquema: S, formulario: FormData,
  caso: (contexto: ContextoAdministracao, entrada: z.infer<S>) => Promise<Resultado<T>>,
  ler: (formulario: FormData) => Promise<Record<string, string | undefined>> = async (f) => camposDe(f),
): Promise<EstadoDaAcaoDeRegistro<T>> {
  const sessao = await entrar();
  const r = esquema.safeParse(await ler(formulario));
  if (!r.success) return estadoDaValidacao(r.error);
  const contexto: ContextoAdministracao = {
    dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId,
    papeis: sessao.autorizacao.papeis, segundoFatorEm: sessao.segundoFatorEm,
  };
  try {
    return estadoComReautenticacao(await caso(contexto, r.data));
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('administracao.acao_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
}

/** O estado da ação com o motivo da reautenticação, quando a recusa foi dela (RF-D20). */
function estadoComReautenticacao<T>(r: Resultado<T>): EstadoDaAcaoDeRegistro<T> {
  if (r.ok) return estadoDoResultado(r);
  if (r.erro instanceof ErroDeEmailRepetido) {
    return {
      ok: false, codigo: r.erro.codigo, mensagem: r.erro.message, campos: { email: r.erro.message },
      ...(r.erro.existente ? { existente: r.erro.existente } : {}),
    };
  }
  if (!(r.erro instanceof ErroDeReautenticacao)) return estadoDoResultado(r);
  return { ok: false, codigo: r.erro.codigo, mensagem: r.erro.message, reautenticacao: r.erro.motivo };
}

const admin = () => exigirAdministracao(ADMINISTRADOR);
const consulta = () => exigirAdministracao(CONSULTA);
const membros = () => exigirPapel(MEMBROS);

// Pessoas (RF-U01 a RF-U05)
export async function salvarUsuario(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaSalvarUsuario, formulario, casoSalvarUsuario);
}
export async function convidarUsuario(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaConvidarUsuario, formulario, casoConvidar);
}
export async function reenviarConvite(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaConvite, formulario, casoReenviar);
}
export async function cancelarConvite(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaConvite, formulario, casoCancelar);
}
export async function desativarUsuario(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaUsuario, formulario, casoDesativar);
}
export async function reativarUsuario(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaUsuario, formulario, casoReativar);
}
export async function encerrarSessoesUsuario(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaUsuario, formulario, casoEncerrar);
}
export async function definirPapeisUsuario(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaDefinirPapeis, formulario, casoPapeis);
}

// Spec 0021: as telas de pessoas (TELA-203 e TELA-204)
export async function salvarFichaDoUsuario(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaSalvarFicha, formulario, casoFicha);
}
export async function convidarUsuarioPelaTela(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaConvidarUsuario, formulario, casoConvidarPelaTela);
}

// Spec 0012: e-mail, MFA (RN-504) e importação (RF-323)
export async function trocarEmailUsuario(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaTrocarEmail, formulario, casoTrocarEmail);
}
export async function redefinirMfaUsuario(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaUsuario, formulario, casoRedefinirMfa);
}
// Reconferência da spec 0019 (PEND-226): o teto do dia do segundo fator.
export async function desbloquearSegundoFatorUsuario(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaUsuario, formulario, casoDesbloquearFator);
}
export async function previaDaImportacao(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaImportacao, formulario, casoPrevia, camposComArquivo);
}
export async function importarUsuarios(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaImportacao, formulario, casoImportar, camposComArquivo);
}
export async function liberarConvites(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaLiberarConvites, formulario, casoLiberar);
}

// Estrutura (RF-U06)
export async function salvarDepartamento(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaSalvarDepartamento, formulario, casoDepartamento);
}
export async function salvarLocalizacao(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaSalvarLocalizacao, formulario, casoLocalizacao);
}

// Grupos (RF-U08 a RF-U11)
export async function salvarGrupo(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaSalvarGrupo, formulario, casoGrupo);
}
export async function incluirMembroGrupo(_anterior: unknown, formulario: FormData) {
  return executar(membros, EsquemaMembro, formulario, casoIncluir);
}
export async function retirarMembroGrupo(_anterior: unknown, formulario: FormData) {
  return executar(membros, EsquemaRetirarMembro, formulario, casoRetirar);
}
export async function definirAcessosGrupo(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaDefinirAcessos, formulario, casoAcessos);
}
export async function definirGruposSensiveisItem(_anterior: unknown, formulario: FormData) {
  return executar(admin, EsquemaGruposSensiveis, formulario, casoSensiveis);
}

// Consulta (RF-U13 a RF-U18): administrador e auditor
export async function listarUsuarios(_anterior: unknown, formulario: FormData) {
  return executar(consulta, EsquemaListarUsuarios, formulario, casoUsuarios);
}
export async function lerUsuario(_anterior: unknown, formulario: FormData) {
  return executar(consulta, EsquemaUsuario, formulario, casoLerUsuario);
}
export async function listarGrupos(_anterior: unknown, formulario: FormData) {
  return executar(consulta, EsquemaNada, formulario, (contexto) => casoGrupos(contexto));
}
export async function lerGrupo(_anterior: unknown, formulario: FormData) {
  return executar(consulta, EsquemaGrupo, formulario, casoLerGrupo);
}
export async function listarEstrutura(_anterior: unknown, formulario: FormData) {
  return executar(consulta, EsquemaNada, formulario, (contexto) => casoEstrutura(contexto));
}
export async function matrizDePermissoes(_anterior: unknown, formulario: FormData) {
  return executar(consulta, EsquemaNada, formulario, (contexto) => casoMatriz(contexto));
}
export async function explicarAcesso(_anterior: unknown, formulario: FormData) {
  return executar(consulta, EsquemaExplicarAcesso, formulario, casoExplicar);
}
