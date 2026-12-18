/**
 * Textos e regras de apresentação das telas de pessoas da administração
 * (spec 0021, TELA-202 a TELA-204). Domínio puro e sem Zod: os Client
 * Components importam valor daqui (a CSP sem `unsafe-eval` recusa o Zod 4
 * no navegador).
 */
import { partesNoFuso } from './datas';
import { ESTADOS_DE_PESSOA, LIMITES_DA_ADMINISTRACAO as L, PAPEIS_GRAVAVEIS, type EstadoDePessoa, type PapelGravavel } from './tipos';

/** Fuso usado quando a leitura do fuso da instalação falha. */
export const FUSO_DE_RESERVA = 'America/Sao_Paulo';

export const ROTULO_DO_PAPEL: Record<PapelGravavel | 'solicitante', string> = {
  solicitante: 'Solicitante', agente: 'Agente', coordenador: 'Coordenador', gestor_de_mudancas: 'Gestor de mudanças',
  administrador: 'Administrador', auditor: 'Auditor',
};

/** A frase do quadro sob cada caixa de papel (RF-D11). */
export const DESCRICAO_DO_PAPEL: Record<PapelGravavel, string> = {
  agente: 'Atende registros dos grupos de que faz parte',
  coordenador: 'Gere a fila, os membros e os limites do seu grupo',
  gestor_de_mudancas: 'Avalia, agenda e conduz o CAB',
  administrador: 'Configura a instalação. Pede confirmação e novo código do segundo fator.',
  auditor: 'Só leitura. Não combina com papéis que alteram registros.',
};

export type TomDoSelo = 'sucesso' | 'informacao' | 'neutro' | 'alerta' | 'critico';
export type Situacao = { rotulo: string; tom: TomDoSelo; icone: 'circle-check' | 'mail' | 'ban' | 'circle-x' };

/** O `Selo` da situação, com ícone e texto (H1; divergência 11, sem gênero). */
export const SITUACAO: Record<EstadoDePessoa, Situacao> = {
  ativo: { rotulo: 'Ativo', tom: 'sucesso', icone: 'circle-check' },
  convidado: { rotulo: 'Convidado', tom: 'informacao', icone: 'mail' },
  desativado: { rotulo: 'Desativado', tom: 'neutro', icone: 'ban' },
  anonimizado: { rotulo: 'Anonimizado', tom: 'neutro', icone: 'circle-x' },
};

/** As opções do filtro "Situação" (RF-D05). */
export const SITUACOES_DO_FILTRO: Record<EstadoDePessoa, string> = {
  ativo: 'Ativos', convidado: 'Convidados', desativado: 'Desativados', anonimizado: 'Anonimizados',
};

/** A origem por extenso (RF-D10). */
export function origemPorExtenso(origem: string): string {
  const mapa: Record<string, string> = {
    convite: 'convite', manual: 'cadastro manual', csv: 'importação', sso_jit: 'SSO', seed: 'instalação', demo: 'demonstração',
  };
  return mapa[origem] ?? origem;
}

/** "Agente, Coordenador"; "Solicitante" quando não há outro papel (RF-D06). */
export function papeisEmTexto(papeis: readonly string[]): string {
  const conhecidos = PAPEIS_GRAVAVEIS.filter((p) => papeis.includes(p));
  return conhecidos.length === 0 ? 'Solicitante' : conhecidos.map((p) => ROTULO_DO_PAPEL[p]).join(', ');
}

/** "Rede, Servidores"; "Nenhum" sem grupo (RF-D06). */
export function gruposEmTexto(ids: readonly number[], nomes: ReadonlyMap<number, string>): string {
  const lista = ids.map((id) => nomes.get(id)).filter((n): n is string => Boolean(n));
  return lista.length === 0 ? 'Nenhum' : lista.join(', ');
}

/** Duas iniciais do nome, em maiúsculas. */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  const letras = partes.length > 1 ? [partes[0]!, partes.at(-1)!] : partes.slice(0, 1);
  return letras.map((p) => p.charAt(0).toUpperCase()).join('') || '?';
}

// ---------------------------------------------------------------------
// Filtros da lista (RF-D05): saneados campo a campo antes do esquema
// ---------------------------------------------------------------------

export type FiltrosDaLista = {
  termo: string | null; papel: PapelGravavel | null; grupoId: number | null; estado: EstadoDePessoa | null; pagina: number;
};

type Busca = Record<string, string | string[] | undefined>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || null;

/**
 * Cada campo da URL conferido sozinho; o inválido vira ausente ("todos"), e
 * os outros valem. Os nomes já são os do esquema (`grupoId`, `estado`).
 */
export function sanearFiltros(busca: Busca): FiltrosDaLista {
  const termo = um(busca.termo);
  const papel = um(busca.papel);
  const grupo = um(busca.grupo);
  const situacao = um(busca.situacao);
  const pagina = um(busca.pagina);
  const grupoId = grupo && /^[1-9]\d{0,9}$/.test(grupo) && Number(grupo) <= 2_147_483_647 ? Number(grupo) : null;
  const numero = pagina && /^[1-9]\d{0,4}$/.test(pagina) ? Number(pagina) : 1;
  return {
    termo: termo && termo.length <= L.termoMaximo ? termo : null,
    papel: (PAPEIS_GRAVAVEIS as readonly string[]).includes(papel ?? '') ? (papel as PapelGravavel) : null,
    grupoId,
    estado: (ESTADOS_DE_PESSOA as readonly string[]).includes(situacao ?? '') ? (situacao as EstadoDePessoa) : null,
    pagina: numero <= 10_000 ? numero : 1,
  };
}

/** A busca da URL (`?termo=&papel=&grupo=&situacao=&pagina=`), só com o que vale. */
export function buscaDosFiltros(f: FiltrosDaLista, pagina: number = f.pagina): string {
  const p = new URLSearchParams();
  if (f.termo) p.set('termo', f.termo);
  if (f.papel) p.set('papel', f.papel);
  if (f.grupoId !== null) p.set('grupo', String(f.grupoId));
  if (f.estado) p.set('situacao', f.estado);
  if (pagina > 1) p.set('pagina', String(pagina));
  const texto = p.toString();
  return texto ? `?${texto}` : '';
}

export const temFiltro = (f: FiltrosDaLista) => Boolean(f.termo || f.papel || f.grupoId !== null || f.estado);

const SINGULAR: Record<EstadoDePessoa, string> = {
  ativo: 'ninguém ativo', convidado: 'ninguém convidado', desativado: 'ninguém desativado', anonimizado: 'ninguém anonimizado',
};

function emLista(itens: string[]): string {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} ou ${itens.at(-1)}`;
}

/**
 * O texto do estado vazio que nomeia os filtros ativos (RF-D09): "Não há
 * ninguém desativado com o papel Auditor. Tire o filtro de situação ou de papel."
 */
export function textoDoVazio(f: FiltrosDaLista, nomeDoGrupo: string | null): string {
  const partes: string[] = [];
  if (f.papel) partes.push(`com o papel ${ROTULO_DO_PAPEL[f.papel]}`);
  if (f.grupoId !== null) partes.push(nomeDoGrupo ? `no grupo ${nomeDoGrupo}` : 'no grupo escolhido');
  if (f.termo) partes.push(`que corresponda a "${f.termo}"`);
  const quem = f.estado ? SINGULAR[f.estado] : 'ninguém';
  const filtros = [f.estado ? 'de situação' : null, f.papel ? 'de papel' : null, f.grupoId !== null ? 'de grupo' : null, f.termo ? 'da busca' : null]
    .filter((x): x is string => x !== null);
  const tire = filtros.length === 1 ? `Tire o filtro ${filtros[0]}.` : `Tire o filtro ${emLista(filtros)}.`;
  return `Não há ${[quem, ...partes].join(' ')}. ${tire}`;
}

/** Os números de página com reticências: 1 … 4 5 6 … 12. */
export function paginasParaMostrar(atual: number, total: number): (number | 'reticencias')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const meio = [atual - 1, atual, atual + 1].filter((p) => p > 1 && p < total);
  const lista: (number | 'reticencias')[] = [1];
  if (meio[0]! > 2) lista.push('reticencias');
  lista.push(...meio);
  if (meio.at(-1)! < total - 1) lista.push('reticencias');
  lista.push(total);
  return lista;
}

/** "Mostrando 21 a 40 de 132 usuários" (RF-D08). */
export function mostrando(pagina: number, total: number): string {
  if (total === 0) return 'Nenhum usuário';
  const de = (pagina - 1) * L.porPagina + 1;
  const ate = Math.min(pagina * L.porPagina, total);
  return `Mostrando ${de} a ${ate} de ${total} ${total === 1 ? 'usuário' : 'usuários'}`;
}

/** O total de páginas; pelo menos uma. */
export const totalDePaginas = (total: number) => Math.max(1, Math.ceil(total / L.porPagina));

/** Apoio do título da lista (RF-D05, RN-534). */
export function apoioDaLista(c: { ativo: number; convidado: number; desativado: number }): string {
  const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;
  return `${plural(c.ativo, 'ativo', 'ativos')}, ${plural(c.convidado, 'convidado', 'convidados')} e ${plural(c.desativado, 'desativado', 'desativados')}. `
    + 'Usuário não é apagado: desativar preserva o histórico.';
}

// ---------------------------------------------------------------------
// Último acesso (RF-D06, R0021-27)
// ---------------------------------------------------------------------

export type LinhaParaAcesso = { id: string | null; convite_id: number | null; estado: EstadoDePessoa };
export type AcessoDaLinha = { ultimo_acesso: string | null; convite_enviado_em: string | null };

/** "Hoje, 09:14" no dia, `dd/mm/aaaa` antes, "Nunca entrou" sem registro; no fuso da instalação. */
export function dataDoAcesso(iso: string | null, agora: Date, fuso: string): string {
  if (!iso) return 'Nunca entrou';
  const d = partesNoFuso(new Date(iso), fuso);
  const h = partesNoFuso(agora, fuso);
  if (!d || !h) return 'Nunca entrou';
  if (d.dia === h.dia && d.mes === h.mes && d.ano === h.ano) return `Hoje, ${d.hora}:${d.minuto}`;
  return `${d.dia}/${d.mes}/${d.ano}`;
}

/**
 * O texto da coluna "Último acesso": o convite sem conta pelo estado do
 * convite; o perfil convidado pela data do envio; os outros pelo último
 * acesso.
 */
export function ultimoAcessoEmTexto(
  linha: LinhaParaAcesso, acesso: AcessoDaLinha | undefined, estadoDoConvite: 'pendente' | 'falhou' | undefined, agora: Date, fuso: string,
): string {
  if (linha.id === null) {
    return estadoDoConvite === 'falhou' ? 'O envio do convite falhou. Reenvie pelo menu.' : 'Convite ainda não enviado';
  }
  if (linha.estado === 'convidado' && acesso?.convite_enviado_em) {
    const p = partesNoFuso(new Date(acesso.convite_enviado_em), fuso);
    if (p) return `Convite enviado em ${p.dia}/${p.mes}`;
  }
  return dataDoAcesso(acesso?.ultimo_acesso ?? null, agora, fuso);
}
