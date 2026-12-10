/**
 * Matriz de permissões por papel e funcionalidade (spec 0011, RF-U17;
 * RF-329, TELA-208): a da seção 5 de
 * docs/06-acessos-e-administracao/autenticacao-e-papeis.md, linha por linha.
 * Mudar a matriz do documento exige mudar esta (e o teste que confere a
 * contagem e as linhas citadas). Domínio puro (SD-005).
 */
import type { Papel } from '@/lib/dominio/autenticacao';

/**
 * S sim; G só nos registros dos seus grupos, atribuídos a você ou de tipos
 * que o grupo atende; P só nos registros em que participa; A só quando
 * designado aprovador; L só leitura; N não. A observação entre parênteses
 * do documento vai em `nota`.
 */
export type Permissao = 'S' | 'G' | 'P' | 'A' | 'L' | 'N';
export type Celula = { permissao: Permissao; nota?: string };
export type LinhaDaMatriz = { funcionalidade: string; papeis: Record<Papel, Celula> };

export const ORDEM_DOS_PAPEIS = ['solicitante', 'agente', 'coordenador', 'gestor_de_mudancas', 'administrador', 'auditor'] as const satisfies readonly Papel[];

export const LEGENDA_DA_MATRIZ: Record<Permissao, string> = {
  S: 'sim',
  G: 'só nos registros dos seus grupos, atribuídos a você ou de tipos que seu grupo atende',
  P: 'só nos registros em que participa',
  A: 'só quando designado aprovador',
  L: 'só leitura',
  N: 'não',
};

/** Célula a partir do texto do documento: "L (todos sem sensíveis)" vira L com a nota. */
export function celulaDaMatriz(texto: string): Celula {
  const m = /^([SGPALN])(?: \((.+)\))?$/.exec(texto);
  if (!m) throw new Error(`célula inválida na matriz: ${texto}`);
  return m[2] === undefined ? { permissao: m[1] as Permissao } : { permissao: m[1] as Permissao, nota: m[2] };
}

function linha(funcionalidade: string, ...valores: [string, string, string, string, string, string]): LinhaDaMatriz {
  const papeis = {} as Record<Papel, Celula>;
  ORDEM_DOS_PAPEIS.forEach((p, i) => { papeis[p] = celulaDaMatriz(valores[i] as string); });
  return { funcionalidade, papeis };
}

export const MATRIZ_DE_PERMISSOES: readonly LinhaDaMatriz[] = [
  linha('Navegar portal e catálogo', 'S', 'S', 'S', 'S', 'S', 'S'),
  linha('Pedir item, montar carrinho, submeter', 'S', 'S', 'S', 'S', 'S', 'N'),
  linha('Abrir incidente pelo portal', 'S', 'S', 'S', 'S', 'S', 'N'),
  linha('Ver "Meus pedidos"', 'P', 'P', 'P', 'P', 'P', 'N'),
  linha('Nota pública nos próprios pedidos', 'P', 'S', 'S', 'S', 'P', 'N'),
  linha('Cancelar o próprio pedido ainda não atendido', 'P', 'P', 'P', 'P', 'P', 'N'),
  linha('Confirmar ou reabrir incidente resolvido', 'P', 'P', 'P', 'P', 'P', 'N'),
  linha('Aprovar ou rejeitar (APR)', 'A', 'A', 'A', 'A', 'A', 'N'),
  linha('Delegar as próprias aprovações', 'S', 'S', 'S', 'S', 'S', 'N'),
  linha('Ver filas e kanban', 'N', 'G', 'G', 'G', 'L (todos sem sensíveis)', 'L'),
  linha('Assumir registro', 'N', 'G', 'G', 'G', 'N', 'N'),
  linha('Abrir INC, ITASK, PTASK em nome de outra pessoa', 'N', 'G', 'G', 'G', 'N', 'N'),
  linha('Alterar estado, categoria, serviço, notas de resolução', 'N', 'G', 'G', 'G', 'N', 'N'),
  linha('Reatribuir para outro grupo (escalonamento funcional)', 'N', 'G', 'G', 'G', 'N', 'N'),
  linha('Reatribuir pessoa dentro do grupo e mudar prioridade fora da matriz', 'N', 'N', 'G', 'G (CHG)', 'N', 'N'),
  linha('Nota privada', 'N', 'G', 'G', 'G', 'N', 'L'),
  linha('Anexo interno', 'N', 'G', 'G', 'G', 'N', 'L'),
  linha('Vincular registros', 'N', 'G', 'G', 'G', 'N', 'N'),
  linha('Abrir PRB', 'N', 'G', 'G', 'G', 'N', 'N'),
  linha('Abrir CHG', 'N', 'G', 'G', 'S', 'N', 'N'),
  linha('Avaliar, aprovar como gestor e agendar CHG; conduzir CAB', 'N', 'N', 'N', 'S', 'N', 'N'),
  linha('Calendário de mudanças', 'L (aprovadas e publicadas)', 'L', 'L', 'S', 'L', 'L'),
  linha('Base de conhecimento: ler artigos do portal', 'S', 'S', 'S', 'S', 'S', 'S'),
  linha('Base de conhecimento: escrever, publicar, marcar erro conhecido', 'N', 'S', 'S', 'S', 'N', 'N'),
  linha('Painel operacional (fila, backlog, SLA em risco)', 'N', 'G', 'G', 'G', 'L', 'L'),
  linha('Exportar lista de registros (CSV)', 'N', 'G', 'G', 'G', 'L', 'L'),
  linha('Ver auditoria de um registro', 'N', 'N', 'G', 'G (CHG)', 'L (sem sensíveis)', 'L'),
  linha('Ver trilha de auditoria global', 'N', 'N', 'N', 'N', 'L (sem sensíveis)', 'L'),
  linha('Revelar resposta sensível (com finalidade)', 'N', 'G', 'G', 'G', 'N', 'L'),
  linha('Feed pessoal e página inicial', 'S', 'S', 'S', 'S', 'S', 'S'),
  linha('Visões salvas pessoais', 'N', 'S', 'S', 'S', 'S', 'S'),
  linha('Compartilhar visão com o grupo', 'N', 'N', 'G', 'G', 'N', 'N'),
  linha('Gerir membros do próprio grupo', 'N', 'N', 'G', 'N', 'S', 'N'),
  linha('Painel de administração (usuários, grupos, catálogo, SLA, integrações, marca)', 'N', 'N', 'N', 'N', 'S', 'L (só telas de auditoria e privacidade)'),
  linha('Conceder papéis', 'N', 'N', 'N', 'N', 'S', 'N'),
  linha('Modo demonstração (carregar e remover lote)', 'N', 'N', 'N', 'N', 'S (com FEEDSM_PERMITE_DEMO=true)', 'N'),
  linha('Atender pedidos LGPD e anonimizar', 'N', 'N', 'N', 'N', 'S (com aal2)', 'L'),
];

/** Campo de CSV: aspas dobradas e, se começar por = + - @, um apóstrofo antes (injeção de fórmula). */
export function campoCsv(valor: string): string {
  const seguro = /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor;
  return /[",;\n\r]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro;
}

function textoDaCelula(c: Celula): string {
  return c.nota === undefined ? c.permissao : `${c.permissao} (${c.nota})`;
}

/** A matriz em CSV (separador vírgula, fim de linha CRLF, RFC 4180). */
export function matrizEmCsv(matriz: readonly LinhaDaMatriz[] = MATRIZ_DE_PERMISSOES): string {
  const cabecalho = ['Funcionalidade', ...ORDEM_DOS_PAPEIS].map(campoCsv).join(',');
  const linhas = matriz.map((l) => [l.funcionalidade, ...ORDEM_DOS_PAPEIS.map((p) => textoDaCelula(l.papeis[p]))].map(campoCsv).join(','));
  return [cabecalho, ...linhas].join('\r\n') + '\r\n';
}
