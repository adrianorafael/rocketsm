/**
 * Os textos da TELA-204 pelo modo de cadastro da instalação (spec 0021,
 * RF-D17 e divergência 13; PEND-308): com `instalacao.convites_ativos`
 * verdadeiro, o convite; falso, o cadastro, com outro título, outro apoio,
 * outro botão e sem a faixa da validade do convite. O valor vem de
 * `public.ler_modo_de_cadastro` (`lib/dados/administracao.ts`). Módulo sem
 * Zod: a tela (Client Component) importa o valor.
 */
export type ModoDeCadastro = 'convite' | 'cadastro';

export type TextosDoModo = {
  titulo: string;
  apoio: string;
  botao: string;
  /** A faixa "O convite expira..." só no modo convite. */
  faixaDaValidade: boolean;
};

export const TEXTOS_DO_MODO: Readonly<Record<ModoDeCadastro, TextosDoModo>> = {
  convite: {
    titulo: 'Convidar usuário',
    apoio: 'A pessoa recebe um e-mail com um link de uso único para definir a própria senha.',
    botao: 'Enviar convite',
    faixaDaValidade: true,
  },
  cadastro: {
    titulo: 'Cadastrar usuário',
    apoio: 'A pessoa recebe um e-mail para definir a própria senha.',
    botao: 'Cadastrar usuário',
    faixaDaValidade: false,
  },
};

/**
 * O modo pela leitura do banco. Sem a leitura (falha ou forma inesperada),
 * o convite, os textos de antes da 0.20.3: o banco grava no modo dele
 * (`convidar_usuario`) e o aviso de sucesso sai do `modo` que ele devolve.
 */
export function modoDaLeitura(convitesAtivos: boolean | null): ModoDeCadastro {
  return convitesAtivos === false ? 'cadastro' : 'convite';
}
