/**
 * Regras da TELA-235, trilha de auditoria (spec 0034, entrega B, RF-AD16 a
 * RF-AD18 e seção 18): os tipos de evento da lista fechada, o período (padrão
 * 7 dias, máximo 92), a leitura dos filtros do endereço e os rótulos. Módulo
 * sem Zod: os componentes do cliente importam daqui.
 */

/** Um tipo de evento do filtro: traduzido em tabela, operação e ação. */
export type TipoDeEvento = { codigo: string; rotulo: string; tabela?: string; operacao?: string; acao?: string };

/** A lista fechada do filtro "Tipo de evento" (RF-AD16). */
export const TIPOS_DE_EVENTO: readonly TipoDeEvento[] = [
  { codigo: 'registro_criado', rotulo: 'Registro criado', tabela: 'tarefas', operacao: 'INSERT' },
  { codigo: 'registro_alterado', rotulo: 'Registro alterado', tabela: 'tarefas', operacao: 'UPDATE' },
  { codigo: 'nota', rotulo: 'Nota pública', tabela: 'notas_publicas' },
  { codigo: 'nota_privada', rotulo: 'Nota privada', tabela: 'notas_privadas' },
  { codigo: 'vinculo', rotulo: 'Vínculo entre registros', tabela: 'vinculos_tarefas' },
  { codigo: 'aprovacao', rotulo: 'Aprovação', tabela: 'aprovacoes' },
  { codigo: 'perfil', rotulo: 'Perfil de pessoa', tabela: 'perfis' },
  { codigo: 'papel', rotulo: 'Papel de pessoa', tabela: 'papeis_usuario' },
  { codigo: 'convite', rotulo: 'Convite', tabela: 'convites_usuario' },
  { codigo: 'grupo', rotulo: 'Grupo', tabela: 'grupos' },
  { codigo: 'membro', rotulo: 'Membro de grupo', tabela: 'membros_grupo' },
  { codigo: 'parametro', rotulo: 'Parâmetro', tabela: 'parametros' },
  { codigo: 'instalacao', rotulo: 'Instalação', tabela: 'instalacao' },
  { codigo: 'lgpd_anonimizar', rotulo: 'Anonimização (LGPD)', acao: 'lgpd.anonimizar_titular' },
  { codigo: 'lgpd_pedido', rotulo: 'Pedido do titular (LGPD)', acao: 'lgpd.atender_pedido' },
  { codigo: 'lgpd_exportar', rotulo: 'Exportação do titular (LGPD)', acao: 'lgpd.exportar' },
  { codigo: 'lgpd_retencao', rotulo: 'Prazo de retenção alterado', acao: 'lgpd.alterar_retencao' },
  { codigo: 'lgpd_base_legal', rotulo: 'Base legal registrada', acao: 'lgpd.registrar_base_legal' },
  { codigo: 'retencao', rotulo: 'Retenção executada', acao: 'retencao.executar' },
  { codigo: 'acesso_explicado', rotulo: 'Acesso explicado', acao: 'acesso.explicado' },
] as const;

/** Período padrão e máximo, em dias (RF-AD16). */
export const DIAS_PADRAO = 7;
export const DIAS_MAXIMOS = 92;
/** Linhas por página (RF-AD17). */
export const LINHAS_DA_TRILHA = 50;
/**
 * Cursores guardados no endereço: os mais recentes. Depois de 50 páginas,
 * "Anterior" volta à primeira (seção 18 da spec 0034); "Próxima" nunca para.
 */
export const CURSORES_NO_ENDERECO = 50;

/** O que o banco recebe em `p_filtros` (chaves fechadas). */
export type FiltrosDaTrilha = {
  de: string; ate: string; pessoa?: string; numero?: string; tabela?: string; operacao?: string; acao?: string; demo?: boolean;
};
/** O cursor `{criado_em, id}` como o banco devolveu (texto, nunca `Date`). */
export type CursorDaTrilha = { criado_em: string; id: number };

/** O que a tela leu do endereço, já conferido. */
export type BuscaDaTrilha = {
  de: string; ate: string; pessoa: string | null; pessoaNome: string | null; numero: string | null; tipo: string | null;
  demo: boolean; pilha: CursorDaTrilha[]; evento: { id: number; criadoEm: string } | null; erro: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
/** Data AAAA-MM-DD que existe no calendário (`2026-02-31` não passa). */
const diaValido = (d: string) => DIA.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00Z`)) && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d;
const NUMERO = /^[A-Za-z]{2,5}\d{1,10}$/;

/** A data (AAAA-MM-DD) de `d` em Brasília. */
export function diaDeBrasilia(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Dias entre duas datas AAAA-MM-DD (fim menos começo). */
export function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
}

/** A pilha de cursores do endereço: `id~criado_em` separados por vírgula, com o texto do banco em base64url. */
export function lerPilha(texto: string): CursorDaTrilha[] {
  if (texto === '') return [];
  const pilha: CursorDaTrilha[] = [];
  for (const parte of texto.split(',').slice(-CURSORES_NO_ENDERECO)) {
    const [id, em] = parte.split('~');
    if (!id || !em || !/^\d{1,18}$/.test(id)) return [];
    let criado: string;
    try {
      criado = new TextDecoder().decode(Uint8Array.from(atob(em.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
    } catch {
      return [];
    }
    if (Number.isNaN(Date.parse(criado))) return [];
    pilha.push({ id: Number(id), criado_em: criado });
  }
  return pilha;
}

/** O texto da pilha para o endereço (inverso de `lerPilha`). */
export function textoDaPilha(pilha: readonly CursorDaTrilha[]): string {
  return pilha.slice(-CURSORES_NO_ENDERECO).map((c) => `${c.id}~${btoa(c.criado_em).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`).join(',');
}

const um = (v: string | string[] | undefined) => ((Array.isArray(v) ? v[0] : v) ?? '').trim();

/**
 * Lê os filtros do endereço. Período ausente vale os últimos 7 dias;
 * período inválido ou maior que 92 dias volta ao padrão com a mensagem.
 */
export function lerBuscaDaTrilha(busca: Record<string, string | string[] | undefined>, agora: Date): BuscaDaTrilha {
  const hoje = diaDeBrasilia(agora);
  let de = um(busca.de);
  let ate = um(busca.ate);
  let erro: string | null = null;
  if (de === '' && ate === '') {
    de = somarDias(hoje, -(DIAS_PADRAO - 1));
    ate = hoje;
  } else if (!diaValido(de) || !diaValido(ate)) {
    erro = 'Informe as duas datas do período.';
  } else if (diasEntre(de, ate) < 0) {
    erro = 'A data final vem antes da inicial.';
  } else if (diasEntre(de, ate) + 1 > DIAS_MAXIMOS) {
    erro = `O período pode ter até ${DIAS_MAXIMOS} dias.`;
  }
  if (erro) {
    de = somarDias(hoje, -(DIAS_PADRAO - 1));
    ate = hoje;
  }
  const pessoa = UUID.test(um(busca.pessoa)) ? um(busca.pessoa).toLowerCase() : null;
  const numero = NUMERO.test(um(busca.numero)) ? um(busca.numero).toUpperCase() : null;
  const tipo = TIPOS_DE_EVENTO.some((t) => t.codigo === um(busca.tipo)) ? um(busca.tipo) : null;
  const [aberto] = um(busca.evento).includes(',') ? [] : lerPilha(um(busca.evento));
  const evento = aberto ? { id: aberto.id, criadoEm: aberto.criado_em } : null;
  return {
    de, ate, pessoa, pessoaNome: pessoa ? (um(busca.pnome).slice(0, 120) || null) : null, numero, tipo,
    demo: um(busca.demo) === '1', pilha: lerPilha(um(busca.pilha)), evento, erro,
  };
}

/** Os filtros do banco: o período vai do começo do primeiro dia ao fim do último, em Brasília. */
export function filtrosDoBanco(b: BuscaDaTrilha): FiltrosDaTrilha {
  const tipo = TIPOS_DE_EVENTO.find((t) => t.codigo === b.tipo);
  const f: FiltrosDaTrilha = { de: `${b.de}T00:00:00-03:00`, ate: `${b.ate}T23:59:59.999-03:00` };
  if (b.pessoa) f.pessoa = b.pessoa;
  if (b.numero) f.numero = b.numero;
  if (tipo?.tabela) f.tabela = tipo.tabela;
  if (tipo?.operacao) f.operacao = tipo.operacao;
  if (tipo?.acao) f.acao = tipo.acao;
  if (b.demo) f.demo = true;
  return f;
}

/** O endereço com a busca atual e as trocas pedidas (pilha e evento). */
export function enderecoDaTrilha(base: string, b: BuscaDaTrilha, troca: { pilha?: readonly CursorDaTrilha[]; evento?: CursorDaTrilha | null } = {}): string {
  const p = new URLSearchParams();
  p.set('de', b.de);
  p.set('ate', b.ate);
  if (b.pessoa) {
    p.set('pessoa', b.pessoa);
    if (b.pessoaNome) p.set('pnome', b.pessoaNome);
  }
  if (b.numero) p.set('numero', b.numero);
  if (b.tipo) p.set('tipo', b.tipo);
  if (b.demo) p.set('demo', '1');
  const pilha = troca.pilha ?? b.pilha;
  if (pilha.length > 0) p.set('pilha', textoDaPilha(pilha));
  const evento = troca.evento === undefined ? (b.evento ? { id: b.evento.id, criado_em: b.evento.criadoEm } : null) : troca.evento;
  if (evento) p.set('evento', textoDaPilha([evento]));
  return `${base}?${p.toString()}`;
}

const OPERACOES: Record<string, string> = { INSERT: 'Inclusão', UPDATE: 'Alteração', DELETE: 'Exclusão', ACAO: 'Ação' };
const TABELAS: Record<string, string> = Object.fromEntries(
  TIPOS_DE_EVENTO.filter((t) => t.tabela && !t.operacao).map((t) => [t.tabela as string, t.rotulo]),
);
TABELAS.tarefas = 'Registro';

/** O tipo do evento em texto: a ação quando há, senão a operação e a tabela. */
export function rotuloDoEvento(l: { tabela: string; operacao: string; acao: string | null }): string {
  const tipo = TIPOS_DE_EVENTO.find((t) => t.acao && t.acao === l.acao);
  if (tipo) return tipo.rotulo;
  if (l.acao) return l.acao;
  return `${OPERACOES[l.operacao] ?? l.operacao}: ${TABELAS[l.tabela] ?? l.tabela}`;
}

/** Autor em texto: a pessoa, ou "Sistema" e "Integração" pelo tipo do ator. */
export function rotuloDoAutor(autor: string | null, atorTipo: string): string {
  if (autor) return autor;
  return atorTipo === 'sistema' ? 'Sistema' : atorTipo === 'integracao' ? 'Integração' : 'Pessoa não identificada';
}

const CANAIS: Record<string, string> = { app: 'Aplicativo', api: 'API', webhook: 'Webhook', email: 'E-mail', slack: 'Slack', teams: 'Teams', sistema: 'Sistema' };
/** O canal em texto. */
export function rotuloDoCanal(canal: string | null): string {
  return canal ? (CANAIS[canal] ?? canal) : '';
}

/** O valor de um campo do antes e do depois em texto curto. */
export function valorDoCampo(v: unknown): string {
  if (v === undefined) return '';
  if (v === null) return 'vazio';
  if (typeof v === 'string') return v;
  return JSON.stringify(v);
}
