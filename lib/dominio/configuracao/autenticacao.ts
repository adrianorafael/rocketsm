/**
 * Autenticação da instalação (spec 0033, emenda 2; TELA-234): a lista
 * fechada de papéis da verificação em duas etapas, a mesma de
 * `public.definir_mfa_obrigatorio`, e os textos da tela. Sem Zod: o Client
 * Component importa valores daqui.
 */
export const PAPEIS_DE_MFA = ['solicitante', 'agente', 'coordenador', 'gestor_de_mudancas', 'administrador', 'auditor'] as const;
export type PapelDeMfa = (typeof PAPEIS_DE_MFA)[number];

export const ROTULOS_DOS_PAPEIS_DE_MFA: Readonly<Record<PapelDeMfa, string>> = {
  solicitante: 'Solicitante (todas as pessoas)',
  agente: 'Agente',
  coordenador: 'Coordenador',
  gestor_de_mudancas: 'Gestor de mudanças',
  administrador: 'Administrador',
  auditor: 'Auditor',
};

/** RF-347: o aviso persistente enquanto `administrador` estiver desligado. */
export const AVISO_SEM_MFA_DO_ADMINISTRADOR =
  'A verificação em duas etapas não é exigida dos administradores. Recomendamos exigir: ela protege quem pode mudar tudo na instalação.';

export type ConfirmacaoDoMfa = { ligados: PapelDeMfa[]; desligados: PapelDeMfa[]; textos: string[] };

/**
 * O que a mudança faz, para o diálogo de confirmação. O efeito vale na
 * próxima requisição de quem está sem a segunda etapa, não no próximo login.
 *
 * @returns `null` quando nada muda (nada a confirmar).
 */
export function confirmacaoDoMfa(antes: readonly string[], depois: readonly string[]): ConfirmacaoDoMfa | null {
  const ligados = PAPEIS_DE_MFA.filter((p) => depois.includes(p) && !antes.includes(p));
  const desligados = PAPEIS_DE_MFA.filter((p) => antes.includes(p) && !depois.includes(p));
  if (ligados.length === 0 && desligados.length === 0) return null;
  const textos: string[] = [];
  if (ligados.includes('solicitante')) {
    textos.push('Todas as pessoas da instalação, inclusive quem só pede pelo portal, passam a precisar do segundo fator já na próxima página que abrirem.');
  } else if (ligados.length > 0) {
    textos.push('Quem tem um desses papéis e ainda não cadastrou o segundo fator será levado ao cadastro já na próxima página que abrir.');
  }
  if (desligados.length > 0) textos.push('Nos papéis desligados, o segundo fator deixa de ser exigido já na próxima página.');
  return { ligados, desligados, textos };
}
