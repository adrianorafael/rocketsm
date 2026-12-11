/**
 * Vocabulário da configuração da instalação e do processo (spec 0013): as
 * chaves dos parâmetros com as faixas, os tipos de anexo de conteúdo ativo,
 * os itens do checklist de go-live e as listas fechadas das RPCs. Os mesmos
 * valores de `privado.parametro_invalido`, `privado.avaliar_go_live` e das
 * restrições do banco (migrações 20261213100000 e 20261213100100). Domínio
 * puro (SD-005).
 */

/** Faixa de cada parâmetro inteiro (RF-344; divergências 1 e 11 da spec). */
export const FAIXAS_DOS_PARAMETROS = {
  incidente_dias_confirmacao: { minimo: 1, maximo: 10 },
  anexo_tamanho_maximo_mb: { minimo: 1, maximo: 25 },
  itens_por_pagina: { minimo: 10, maximo: 100 },
  carrinho_validade_dias: { minimo: 1, maximo: 90 },
  nota_janela_edicao_minutos: { minimo: 1, maximo: 60 },
} as const;
export type ChaveInteira = keyof typeof FAIXAS_DOS_PARAMETROS;

/** A chave da lista de tipos MIME aceitos em anexo. */
export const CHAVE_TIPOS_DE_ANEXO = 'anexo_tipos_permitidos';

/** Todas as chaves que a tela grava; chave nova só por migração. */
export const CHAVES_DE_PARAMETRO = [...Object.keys(FAIXAS_DOS_PARAMETROS) as ChaveInteira[], CHAVE_TIPOS_DE_ANEXO] as const;
export type ChaveDeParametro = ChaveInteira | typeof CHAVE_TIPOS_DE_ANEXO;

/** Tipos de conteúdo ativo, recusados na lista de anexos (divergência 11). */
export const TIPOS_DE_CONTEUDO_ATIVO = [
  'text/html', 'application/xhtml+xml', 'image/svg+xml', 'text/javascript', 'application/javascript', 'application/x-msdownload',
] as const;

/** Formato do tipo MIME aceito, o mesmo do banco. */
export const FORMATO_DE_TIPO_MIME = /^[a-z]+\/[a-z0-9][a-z0-9.+-]{0,99}$/;

/** Limites de lista e de texto, os mesmos das RPCs. */
export const LIMITES_DA_CONFIGURACAO = {
  tiposDeAnexo: 50,
  rotuloDeEstado: 60,
  rotuloDeCodigo: 80,
  nomeDeCategoria: 80,
  nomeDeServico: 120,
  descricaoDeServico: 500,
  janelaDeManutencao: 200,
  sistemas: 50,
  sistema: 120,
  ordemMaxima: 999,
  observacao: 300,
  niveisDeCategoria: 3,
  urlDoTeams: 2048,
} as const;

/** Tipos de registro que têm árvore de categorias. */
export const TIPOS_DE_CATEGORIA = ['incidente', 'problema', 'mudanca', 'item_requisicao'] as const;
export type TipoDeCategoria = (typeof TIPOS_DE_CATEGORIA)[number];

/** Tipos dos códigos de resolução. */
export const TIPOS_DE_CODIGO = ['incidente', 'problema'] as const;

/** Tipos dos motivos de cancelamento (os nove tipos com cancelamento). */
export const TIPOS_DE_CANCELAMENTO = [
  'requisicao', 'item_requisicao', 'tarefa_catalogo', 'incidente', 'tarefa_incidente',
  'problema', 'tarefa_problema', 'mudanca', 'tarefa_mudanca',
] as const;

/** Quem usa o motivo de cancelamento. */
export const USOS_DE_MOTIVO = ['solicitante', 'agente', 'ambos'] as const;

export const CRITICIDADES = ['alta', 'media', 'baixa'] as const;

/** Formato do código de resolução novo. */
export const FORMATO_DE_CODIGO = /^[a-z][a-z0-9_]{2,59}$/;

/** Itens do checklist de go-live, na ordem da tela (RF-353, RN-548; divergências 7 a 9). */
export const ITENS_AUTOMATICOS = [
  'nome_da_empresa', 'primeiro_administrador', 'segundo_administrador', 'mfa_administradores',
  'demonstracao_bloqueada', 'politica_de_privacidade', 'chaves_com_validade',
] as const;
export const ITENS_MANUAIS = [
  'backup_agendado', 'restauracao_ensaiada', 'dominio_de_email', 'gancho_de_token', 'retencao_revisada', 'login_revisado',
] as const;
export type ItemAutomatico = (typeof ITENS_AUTOMATICOS)[number];
export type ItemManual = (typeof ITENS_MANUAIS)[number];
export type ItemDoChecklist = ItemAutomatico | ItemManual;

/** Exemplo do formato do número do registro, só leitura (TELA-237). */
export const EXEMPLO_DO_NUMERO = 'INC0001234';
