/**
 * "Salvar alterações" da ficha (spec 0021, RF-D12; R0021-04, R0021-05,
 * R0021-21 e R0021-29). Uma ação, três RPCs, na ordem dados, papéis e
 * e-mail, só as partes que mudaram:
 *  1. decide o que mudou: os dados contra a leitura do servidor, os papéis
 *     contra `papeisCarregados` (nunca contra os do banco), o e-mail contra
 *     `emailCarregado`; nada mudou, "Nada a salvar." sem RPC nenhuma;
 *  2. papéis mudados: confere que os do banco ainda são os carregados
 *     (senão, o conflito) antes do código e antes de gravar qualquer parte;
 *     a gravação dos papéis repete a conferência no banco, sob a trava da
 *     linha do perfil (`definirPapeisConferidos`, emenda da PEND-283), e
 *     fecha a janela entre esta releitura e a gravação;
 *  3. confirmação do papel e reautenticação (RF-D20) antes de qualquer gravação;
 *  4. grava e para na primeira falha, dizendo o que ficou gravado;
 *  5. relê a ficha e devolve a trava nova só se os dados relidos forem os do
 *     formulário; senão, a trava antiga (o próximo salvar dá o conflito).
 */
import type { FichaDaPessoa } from '@/lib/dados/administracao';
import type { EntradaSalvarFicha } from '@/lib/dominio/administracao/entradas';
import { MENSAGENS_DE_ADMINISTRACAO as M } from '@/lib/dominio/administracao/mensagens';
import { decidirPapeis } from '@/lib/dominio/administracao/papeis';
import type { PapelGravavel } from '@/lib/dominio/administracao/tipos';
import { conferirGestor } from '@/lib/dominio/administracao/pessoas';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import type { ContextoAdministracao } from './pessoas';
import { conferirReautenticacao, ErroDeReautenticacao, mudaPapelPrivilegiado, refinarRecusa, temPapelPrivilegiado } from './reautenticacao';

export type PartesGravadas = { dados: boolean; papeis: boolean; email: boolean };

/** O que o formulário adota: a trava, os carregados e as partes gravadas; `recusa` quando parou no meio. */
export type FichaSalva = {
  gravadas: PartesGravadas;
  atualizadoEm: string;
  papeisCarregados: string[];
  emailCarregado: string;
  aviso: string;
  recusa: { codigo: string; mensagem: string; reautenticacao?: ErroDeReautenticacao['motivo'] } | null;
};

type Dados = Pick<EntradaSalvarFicha, 'nome' | 'telefone' | 'cargo' | 'departamentoId' | 'localizacaoId' | 'gestorId' | 'fuso' | 'vip'>;

const dadosDe = (e: EntradaSalvarFicha): Dados => ({
  nome: e.nome, telefone: e.telefone, cargo: e.cargo, departamentoId: e.departamentoId, localizacaoId: e.localizacaoId,
  gestorId: e.gestorId, fuso: e.fuso, vip: e.vip,
});

/** Se os dados da ficha são os do formulário. */
export function dadosIguais(d: Dados, f: FichaDaPessoa): boolean {
  return d.nome === f.nome && (d.telefone ?? null) === f.telefone && (d.cargo ?? null) === f.cargo
    && (d.departamentoId ?? null) === f.departamento_id && (d.localizacaoId ?? null) === f.localizacao_id
    && (d.gestorId ?? null) === (f.gestor ? String(f.gestor.id) : null) && (d.fuso ?? null) === f.fuso && d.vip === f.vip;
}

const mesmoConjunto = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

function avisoDaFalha(g: PartesGravadas, parte: 'papeis' | 'email', mensagem: string): string {
  if (parte === 'papeis') return g.dados ? M.dadosSalvosPapeisNao(mensagem) : mensagem;
  if (g.dados && g.papeis) return M.dadosEPapeisSalvosEmailNao(mensagem);
  if (g.dados) return M.dadosSalvosEmailNao(mensagem);
  if (g.papeis) return M.papeisSalvosEmailNao(mensagem);
  return mensagem;
}

export async function salvarFichaDoUsuario(contexto: ContextoAdministracao, e: EntradaSalvarFicha): Promise<Resultado<FichaSalva>> {
  const ficha = await contexto.dados.administracao.lerUsuario(e.usuarioId);
  if (!ficha.ok) return ficha;
  const dados = dadosDe(e);
  const mudouDados = !dadosIguais(dados, ficha.valor);
  const mudouPapeis = !mesmoConjunto(e.papeis, e.papeisCarregados);
  const mudouEmail = e.email !== e.emailCarregado;
  const carregados = { atualizadoEm: e.atualizadoEm, papeisCarregados: e.papeisCarregados, emailCarregado: e.emailCarregado };
  if (!mudouDados && !mudouPapeis && !mudouEmail) {
    return sucesso({ gravadas: { dados: false, papeis: false, email: false }, ...carregados, aviso: M.nadaASalvar, recusa: null });
  }
  if (mudouDados) {
    const g = conferirGestor(e.usuarioId, dados.gestorId);
    if (!g.ok) return g;
  }
  let papeisNovos: PapelGravavel[] = [];
  if (mudouPapeis) {
    if (!mesmoConjunto(ficha.valor.papeis, e.papeisCarregados)) return falha(new ErroDeDominio('conflito_de_versao', M.conflitoDeVersao));
    const p = decidirPapeis(e.papeis, ficha.valor.papeis, e.confirmacao);
    if (!p.ok) return p;
    if (ficha.valor.ultimo_administrador && !p.valor.includes('administrador')) return falha(new ErroDeDominio('regra_violada', M.ultimoAdministrador));
    papeisNovos = p.valor;
  }
  if (mudouEmail && ficha.valor.email?.toLowerCase() === e.email) return falha(new ErroDeDominio('entrada_invalida', M.emailIgual));
  const exigir = (mudouPapeis && mudaPapelPrivilegiado(ficha.valor.papeis, papeisNovos)) || (mudouEmail && temPapelPrivilegiado(ficha.valor.papeis));
  if (exigir) {
    const erro = await conferirReautenticacao(contexto);
    if (erro) return falha(erro);
  }

  const gravadas: PartesGravadas = { dados: false, papeis: false, email: false };
  let recusa: FichaSalva['recusa'] = null;
  let aviso: string = M.fichaSalva;
  const parar = (parte: 'dados' | 'papeis' | 'email', r: Resultado<unknown>) => {
    if (r.ok) return false;
    const motivo = r.erro instanceof ErroDeReautenticacao ? r.erro.motivo : undefined;
    recusa = { codigo: r.erro.codigo, mensagem: r.erro.message, ...(motivo ? { reautenticacao: motivo } : {}) };
    aviso = parte === 'dados' ? r.erro.message : avisoDaFalha(gravadas, parte, r.erro.message);
    return true;
  };

  if (mudouDados) {
    const r = await contexto.dados.administracao.salvarUsuario(e.usuarioId, e.atualizadoEm, dados, contexto.idCorrelacao);
    if (parar('dados', r)) return falha(new ErroDeDominio(r.ok ? 'regra_violada' : r.erro.codigo, aviso));
    gravadas.dados = true;
  }
  if (mudouPapeis && recusa === null) {
    const r = await refinarRecusa(contexto, await contexto.dados.administracao.definirPapeisConferidos(
      e.usuarioId, e.papeisCarregados, papeisNovos, e.confirmacao, contexto.idCorrelacao));
    if (!parar('papeis', r)) gravadas.papeis = true;
  }
  if (mudouEmail && recusa === null) {
    const r = await refinarRecusa(contexto, await contexto.dados.administracao.trocarEmailUsuario(e.usuarioId, e.email, contexto.idCorrelacao));
    if (!parar('email', r)) gravadas.email = true;
  }
  const nada = !gravadas.dados && !gravadas.papeis && !gravadas.email;
  const pendente = recusa as FichaSalva['recusa'];
  if (nada && pendente) {
    return falha(pendente.reautenticacao
      ? new ErroDeReautenticacao(pendente.reautenticacao, pendente.mensagem)
      : new ErroDeDominio(pendente.codigo as ErroDeDominio['codigo'], pendente.mensagem));
  }

  // Passo 5 (R0021-21): a trava da releitura só se os dados relidos forem os do formulário.
  const relida = await contexto.dados.administracao.lerUsuario(e.usuarioId);
  const atualizadoEm = relida.ok && dadosIguais(dados, relida.valor) ? relida.valor.atualizado_em : e.atualizadoEm;
  if (gravadas.email && aviso === M.fichaSalva) aviso = `${M.fichaSalva} ${M.trocaDeEmailPedida}`;
  return sucesso({
    gravadas, atualizadoEm,
    papeisCarregados: gravadas.papeis ? papeisNovos : e.papeisCarregados,
    emailCarregado: gravadas.email ? e.email : e.emailCarregado,
    aviso, recusa: pendente,
  });
}
