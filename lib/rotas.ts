/**
 * Mapa único de rotas e o gerador de URLs `rota()` (SD-065, R15).
 *
 * Nenhum href é escrito à mão duas vezes: telas, e-mails e mensagens de chat
 * montam a URL por aqui. Cada entrada aponta para uma pasta que existe em app/
 * (teste tests/unit/rotas.test.ts); rota nova entra junto com a pasta, salvo as
 * listadas em ROTAS_SEM_TELA, que o servidor já usa e cuja tela espera o design.
 * Combinação com `typedRoutes` a conferir na spec da primeira tela.
 */

export type NomeDeRota = keyof typeof ROTAS;

/** Modelos de caminho, no formato das pastas do App Router. */
export const ROTAS = {
  // Entrada (SD-027 reduzida, spec 0015, desvio 16) e política de privacidade sem sessão (RNF-046).
  inicio: '/',
  'politica-de-privacidade': '/politica-de-privacidade',
  manutencao: '/manutencao',
  'api.saude': '/api/saude',
  // Leituras do sino (spec 0030, E1): só GET, sem redirecionar.
  'api.conta.notificacoes-contagem': '/api/conta/notificacoes/contagem',
  'api.conta.notificacoes': '/api/conta/notificacoes',
  'api.interno.tique': '/api/interno/tique',
  // API pública v1 e webhooks de entrada (spec 0006, SD-058, SD-059).
  'api.v1.incidentes': '/api/v1/incidentes',
  'api.v1.incidente': '/api/v1/incidentes/[numero]',
  'api.v1.incidente.notas': '/api/v1/incidentes/[numero]/notas',
  'api.v1.incidente.notas-publicas': '/api/v1/incidentes/[numero]/notas-publicas',
  'api.v1.incidente.notas-privadas': '/api/v1/incidentes/[numero]/notas-privadas',
  'api.v1.registro.status': '/api/v1/registros/[numero]/status',
  'api.v1.webhook': '/api/v1/webhooks/entrada/[identificador]',
  // Autenticação e conta (SD-054). Telas das specs 0018 e 0019.
  entrar: '/entrar',
  'recuperar-acesso': '/recuperar-acesso',
  'redefinir-senha': '/redefinir-senha', // scan-secrets:allow (nome de rota, não credencial)
  'aceitar-convite': '/aceitar-convite',
  'trocar-senha': '/trocar-senha', // scan-secrets:allow (nome de rota, não credencial)
  'configurar-segundo-fator': '/configurar-segundo-fator',
  'confirmar-segundo-fator': '/confirmar-segundo-fator',
  // Troca do link do e-mail por sessão no servidor (spec 0018, RF-E08).
  'confirmar-acesso': '/confirmar-acesso',
  // Página inicial padrão depois do login (RN-508, D-011) e área de administração (SD-057).
  feed: '/feed',
  administracao: '/administracao',
  // Telas de pessoas da administração (spec 0021, TELA-202 a TELA-204).
  'administracao.usuarios': '/administracao/usuarios',
  'administracao.usuarios.convidar': '/administracao/usuarios/convidar',
  'administracao.usuario': '/administracao/usuarios/[usuario]',
  // Spec 0031: estrutura, grupos, papéis, categorias e serviços.
  'administracao.grupos': '/administracao/grupos',
  'administracao.grupos.novo': '/administracao/grupos/novo',
  'administracao.grupo': '/administracao/grupos/[grupo]',
  'administracao.papeis': '/administracao/papeis',
  'administracao.estrutura': '/administracao/estrutura-organizacional',
  'administracao.categorias': '/administracao/categorias',
  'administracao.servicos': '/administracao/servicos',
  // Spec 0034, entrega A: TELA-201 e TELA-236. A Autenticação é a TELA-234, da spec 0033.
  'administracao.go-live': '/administracao/checklist-de-go-live',
  'administracao.privacidade': '/administracao/privacidade-e-retencao',
  'administracao.auditoria': '/administracao/auditoria',
  // Spec 0034, entrega C: Notificações (TELA-224, 225 e 244); a raiz leva às regras.
  'administracao.notificacoes': '/administracao/notificacoes',
  'administracao.notificacoes.regras': '/administracao/notificacoes/regras',
  'administracao.notificacoes.modelos': '/administracao/notificacoes/modelos',
  'administracao.notificacoes.entregas': '/administracao/notificacoes/entregas',
  // Spec 0033: processo, SLA e instalação.
  'administracao.autenticacao': '/administracao/autenticacao',
  'administracao.sla': '/administracao/sla',
  'administracao.sla.nova': '/administracao/sla/nova',
  'administracao.sla.definicao': '/administracao/sla/[definicao]',
  'administracao.calendarios.novo': '/administracao/calendarios/novo',
  'administracao.calendario': '/administracao/calendarios/[calendario]',
  'administracao.prioridade': '/administracao/prioridade',
  'administracao.parametros': '/administracao/parametros',
  'administracao.estados-e-motivos': '/administracao/estados-e-motivos',
  // Spec 0032 (entrega A): catálogo, modelos de tarefas e portais.
  'administracao.catalogo': '/administracao/catalogo',
  'administracao.catalogo.item.novo': '/administracao/catalogo/itens/novo',
  'administracao.catalogo.item': '/administracao/catalogo/itens/[item]',
  'administracao.catalogo.formulario': '/administracao/catalogo/itens/[item]/formulario',
  'administracao.catalogo.aprovacoes': '/administracao/catalogo/itens/[item]/aprovacoes',
  'administracao.modelos': '/administracao/modelos-de-tarefas',
  'administracao.modelos.novo': '/administracao/modelos-de-tarefas/novo',
  'administracao.modelo': '/administracao/modelos-de-tarefas/[modelo]',
  'administracao.portais': '/administracao/portais',
  'administracao.portais.novo': '/administracao/portais/novo',
  'administracao.portal': '/administracao/portais/[portal]',
  'administracao.portal.identidade': '/administracao/portais/[portal]/identidade-visual',
  'administracao.marca': '/administracao/marca',
  // Spec 0032, seção 17: a folha da cor da marca (Route Handler `text/css`).
  'estilos.marca': '/estilos/marca',
  // Console do atendimento (spec 0023, SD-055 e SD-061; PEND-370: `/filas/minhas-tarefas` e
  // `?responsavel=nenhum` ainda não estão no SD-055). Detalhes sem tela respondem "em construção".
  atendimento: '/atendimento',
  filas: '/filas',
  'filas.do-meu-grupo': '/filas/do-meu-grupo',
  'filas.atribuidos-a-mim': '/filas/atribuidos-a-mim',
  'filas.minhas-tarefas': '/filas/minhas-tarefas',
  'filas.grupo': '/filas/grupos/[grupo]',
  incidente: '/incidentes/[numero]',
  // Spec 0024, leva B1: registrar e assumir (TELA-112 e TELA-115).
  'incidentes.registrar': '/incidentes/registrar-incidente',
  'incidente.assumir': '/incidentes/[numero]/assumir',
  requisicao: '/requisicoes/[numero]',
  // Spec 0028, entrega C (TELA-118): pedido em nome de outra pessoa.
  'pedido.registrar': '/requisicoes/registrar-pedido',
  tarefa: '/tarefas/[numero]',
  problema: '/problemas/[numero]',
  'problemas.registrar': '/problemas/registrar-problema',
  'mudancas.configuracao': '/mudancas/configuracao',
  mudanca: '/mudancas/[numero]',
  // Telas de mudança (spec 0026, TELA-117 e TELA-110). O detalhe é a `mudanca` acima.
  'mudancas.registrar': '/mudancas/registrar-mudanca',
  'mudancas.calendario': '/mudancas/calendario',
  registro: '/registros/[numero]',
  // Base de conhecimento para quem atende, administra ou audita (spec 0029, TELA-126 a TELA-128).
  conhecimento: '/conhecimento',
  'conhecimento.escrever': '/conhecimento/escrever-artigo',
  'conhecimento.artigo': '/conhecimento/[numero]',
  'conhecimento.editar': '/conhecimento/[numero]/editar',
  'conhecimento.markdown': '/conhecimento/[numero]/markdown',
  'anexos.imagens': '/anexos/artigos',
  'anexos.imagem': '/anexos/artigos/[id]',
  // Busca global de quem atende (spec 0029, TELA-113).
  buscar: '/buscar',
  // Portal do solicitante (spec 0015, ADR 0026). Item e categoria pelo id
  // numérico até a coluna de slug existir (spec 0015, divergência 1).
  portal: '/portais/[portal]',
  'portal.categoria': '/portais/[portal]/catalogo/[categoria]',
  'portal.item': '/portais/[portal]/itens/[item]',
  'portal.carrinho': '/portais/[portal]/carrinho',
  'portal.solicitacoes': '/portais/[portal]/minhas-solicitacoes',
  'portal.solicitacao': '/portais/[portal]/minhas-solicitacoes/[numero]',
  aprovacoes: '/aprovacoes',
  aprovacao: '/aprovacoes/[numero]',
  // Spec 0030: a conta da pessoa (os endereços antigos redirecionam em next.config.ts).
  perfil: '/meu-perfil',
  'perfil.preferencias': '/meu-perfil/preferencias',
  'perfil.meus-dados': '/meu-perfil/meus-dados',
  // Spec 0030, fase B: a segurança da conta (TELA-026).
  'perfil.seguranca': '/meu-perfil/seguranca',
  // Spec 0025: busca, relato e base de conhecimento no portal.
  'portal.buscar': '/portais/[portal]/buscar',
  'portal.relatar-problema': '/portais/[portal]/relatar-problema',
  'portal.artigos': '/portais/[portal]/artigos',
  'portal.artigo': '/portais/[portal]/artigos/[artigo]',
} as const;

/**
 * Rotas já usadas pelo servidor (redirecionamentos da spec 0003) cuja tela
 * ainda espera o design (P-050). O teste CT-030 dispensa a pasta só para
 * estas, e recusa a entrada que já tiver pasta: quem criar a tela tira o nome
 * daqui no mesmo commit.
 */
export const ROTAS_SEM_TELA: ReadonlySet<NomeDeRota> = new Set<NomeDeRota>([
  'feed',
]);

/**
 * Telas de entrada que nunca são destino de volta: a pessoa voltaria para a
 * tela de que acabou de sair (spec 0018, RF-E06). As de senha ficam de fora
 * da lista: a sessão do link de recuperação com MFA exigido passa pelo
 * segundo fator e precisa voltar a `/redefinir-senha`. O aceite do convite
 * entra (spec 0019): ele vem antes do segundo fator e nunca é a volta dele.
 */
const TELAS_DE_ENTRADA: readonly NomeDeRota[] = [
  'entrar', 'recuperar-acesso', 'aceitar-convite', 'configurar-segundo-fator', 'confirmar-segundo-fator', 'confirmar-acesso',
];

/**
 * Cabeçalho em que o proxy grava o caminho pedido (com a busca), para
 * `exigirSessao` montar o `?voltar=`. O proxy sobrescreve o que o cliente
 * mandar, e o valor ainda passa por `destinoDeVolta`.
 */
export const CABECALHO_DO_CAMINHO = 'x-feedsm-caminho';

/** Tamanho máximo do endereço de volta, em caracteres. */
export const TAMANHO_MAXIMO_DA_VOLTA = 2000;

/** Origem fictícia só para o `URL` resolver o caminho; nunca sai daqui. */
const ORIGEM_DE_CONFERENCIA = 'http://feedsm.invalid';

/**
 * Uma passada da conferência: o valor como veio, resolvido pelo `URL`.
 * Sozinha não basta: a saída resolvida pode começar com `//` mesmo quando a
 * entrada não começa (`/.//x`, `/a/..//x`, `/%2e%2e//x`; revisão da spec
 * 0018, achado 1). `destinoDeVolta` exige que a saída seja ponto fixo.
 */
function conferirUmaVez(valor: string): string | null {
  if (valor.length === 0 || valor.length > TAMANHO_MAXIMO_DA_VOLTA) return null;
  if (!valor.startsWith('/') || valor.startsWith('//') || valor.includes('\\')) return null;
  for (const caractere of valor) {
    const codigo = caractere.codePointAt(0)!;
    if (codigo < 0x20 || (codigo >= 0x7f && codigo <= 0x9f)) return null;
  }
  const url = new URL(valor, ORIGEM_DE_CONFERENCIA);
  /* v8 ignore next -- defesa: um valor que começa por uma barra só não troca de origem */
  if (url.origin !== ORIGEM_DE_CONFERENCIA) return null;
  // Barra codificada no caminho (`%2F`, `%5C`) não tem uso legítimo aqui e
  // vira barra em quem decodifica antes de resolver: recusada por defesa.
  if (/%(2f|5c)/i.test(url.pathname)) return null;
  // `/entrar/` conta como `/entrar` (achado 13): o Next tira a barra final.
  const semBarraFinal = url.pathname.replace(/\/+$/, '') || ROTAS.inicio;
  if (semBarraFinal === ROTAS.inicio || TELAS_DE_ENTRADA.some((nome) => semBarraFinal === ROTAS[nome])) return null;
  return `${url.pathname}${url.search}`;
}

/**
 * Confere o endereço de volta depois de entrar (RF-004; spec 0018, RF-E06).
 * O valor vem da URL (`?voltar=`) ou de um campo do formulário, então é dado
 * de fora: só passa caminho interno, que começa com uma barra só, sem barra
 * invertida nem caractere de controle, até 2.000 caracteres, e que não seja
 * uma tela de entrada (com ou sem a barra final) nem o próprio início. O
 * caminho é o que o `URL` do WHATWG resolve (`/a/../entrar` conta como
 * `/entrar`), e a SAÍDA passa pela mesma conferência e precisa sair igual
 * (ponto fixo): o que normaliza para `//host`, `/\host` ou outro esquema é
 * recusado, assim como a barra codificada (`%2F`, `%5C`) no caminho e os
 * controles C0 e C1. Aplicar de novo não muda o resultado.
 *
 * @param valor - O que veio da requisição, de qualquer tipo.
 * @returns O caminho com a busca, ou null quando não serve (quem chama usa `/`).
 * @example
 *   destinoDeVolta('/portais/ti/carrinho') // '/portais/ti/carrinho'
 *   destinoDeVolta('//outro.exemplo')      // null
 *   destinoDeVolta('/.//outro.exemplo')    // null (a saída seria //outro.exemplo)
 */
export function destinoDeVolta(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const saida = conferirUmaVez(valor);
  if (saida === null || conferirUmaVez(saida) !== saida) return null;
  return saida;
}

/**
 * Para onde redirecionar depois do sucesso: a volta conferida ou o início.
 * Toda página e ação que redireciona para a volta passa por aqui, mesmo com
 * um valor já conferido (revisão da spec 0018, achado 1).
 */
export function destinoOuInicio(valor: unknown): string {
  return destinoDeVolta(valor) ?? ROTAS.inicio;
}

/**
 * Acrescenta `?voltar=` a um caminho do mapa, quando há volta.
 *
 * @param caminho - Resultado de `rota()`, sem busca.
 * @param voltar - Resultado de `destinoDeVolta`.
 */
export function comVoltar(caminho: string, voltar: string | null): string {
  return voltar ? `${caminho}?voltar=${encodeURIComponent(voltar)}` : caminho;
}

/**
 * Acrescenta um parâmetro à busca de um caminho interno (o `reconfirmado=1`
 * e o `reconfirmar=1` da spec 0021, RF-D21 e RF-D24), mantendo o resto.
 */
export function comParametro(caminho: string, nome: string, valor: string): string {
  const u = new URL(caminho, 'http://interno.invalid');
  u.searchParams.set(nome, valor);
  return `${u.pathname}${u.search}${u.hash}`;
}

/** Nomes dos segmentos dinâmicos de um modelo: '/a/[numero]' dá 'numero'. */
type Segmentos<M extends string> = M extends `${string}[${infer S}]${infer Resto}` ? S | Segmentos<Resto> : never;

/** Argumentos de `rota()`: nenhum quando o modelo não tem segmento dinâmico. */
export type ArgumentosDe<N extends NomeDeRota> = [Segmentos<(typeof ROTAS)[N]>] extends [never]
  ? []
  : [Record<Segmentos<(typeof ROTAS)[N]>, string>];

/**
 * Preenche um modelo de caminho. Cada valor é codificado com
 * encodeURIComponent: uma barra ou um `?` dentro do valor não muda a rota.
 *
 * @param modelo - Caminho com segmentos `[nome]`.
 * @param parametros - Valor de cada segmento.
 * @returns O caminho preenchido.
 * @throws Error quando falta parâmetro, sobra parâmetro ou um valor é vazio.
 */
export function preencherModelo(modelo: string, parametros: Record<string, string> = {}): string {
  const usados = new Set<string>();
  const caminho = modelo.replace(/\[([a-z][a-z0-9-]*)\]/g, (_, nome: string) => {
    const valor = parametros[nome];
    if (valor === undefined || valor === '') throw new Error(`rota: falta o parâmetro ${nome} em ${modelo}`);
    usados.add(nome);
    return encodeURIComponent(valor);
  });
  const sobra = Object.keys(parametros).filter((n) => !usados.has(n));
  if (sobra.length > 0) throw new Error(`rota: parâmetro desconhecido ${sobra.join(', ')} em ${modelo}`);
  return caminho;
}

/**
 * URL relativa de uma rota do mapa.
 *
 * @example
 *   rota('manutencao') // '/manutencao'
 */
export function rota<N extends NomeDeRota>(nome: N, ...parametros: ArgumentosDe<N>): string {
  return preencherModelo(ROTAS[nome], parametros[0] ?? {});
}

/**
 * URL absoluta, para e-mail e chat (SD-065).
 *
 * @param base - NEXT_PUBLIC_SITE_URL, passada por quem chama (este módulo não lê ambiente).
 * @param caminho - Resultado de `rota()`.
 */
export function urlAbsoluta(base: string, caminho: string): string {
  return new URL(caminho, base).toString();
}
