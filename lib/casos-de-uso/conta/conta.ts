/**
 * A conta da própria pessoa (spec 0030, RF-CP04 a RF-CP18): perfil,
 * preferências, contador da exportação e aparência. Titular, permissões e
 * limites são do banco; nenhum identificador de pessoa entra por aqui.
 */
import type { ContextoExecucao } from '@/lib/casos-de-uso/contexto';
import { motivoDoPerfil, MENSAGENS_DO_PERFIL, type CampoDoPerfil } from '@/lib/dominio/conta/perfil';
import { eventosDesligados } from '@/lib/dominio/conta/preferencias';
import type { Gravacao, MeuPerfil, RecusaDaConta } from '@/lib/dados/minha-conta';

export type ContextoDaConta = Pick<ContextoExecucao, 'dados'>;

export const MENSAGENS_DA_CONTA = {
  perfilSalvo: 'Perfil salvo.',
  preferenciasSalvas: 'Preferências salvas.',
  semPermissao: 'Sua sessão não permite esta ação. Entre de novo e tente outra vez.',
  limite: 'Você salvou muitas vezes seguidas. Espere um minuto e tente de novo.',
  falha: 'Não foi possível salvar agora. Tente de novo em instantes.',
  invalido: 'Confira os campos e tente de novo.',
};

const DOS_CAMPOS: Record<string, string> = {
  ...MENSAGENS_DO_PERFIL,
  pagina: 'Escolha uma página inicial da lista.',
  portal: 'Escolha um portal da lista.',
  tema: 'Escolha um tema.',
  densidade: 'Escolha uma densidade.',
  fuso: 'Escolha um fuso da lista.',
  email_desligado: 'Confira os avisos por e-mail.',
};

export type Salvamento =
  | { ok: true; mensagem: string }
  | { ok: false; mensagem: string; campos?: Partial<Record<string, string>> };

function recusaDe(recusa: RecusaDaConta): Salvamento {
  if (recusa === 'sem_permissao') return { ok: false, mensagem: MENSAGENS_DA_CONTA.semPermissao };
  if (recusa === 'limite') return { ok: false, mensagem: MENSAGENS_DA_CONTA.limite };
  const texto = DOS_CAMPOS[recusa.campo];
  return { ok: false, mensagem: MENSAGENS_DA_CONTA.invalido, ...(texto ? { campos: { [recusa.campo]: texto } } : {}) };
}

function resultado(g: Gravacao, mensagem: string): Salvamento {
  return g.ok ? { ok: true, mensagem } : recusaDe(g.recusa);
}

/**
 * Salva nome de exibição e telefone. Só o campo que mudou é conferido no
 * domínio (um telefone antigo fora da regra não impede salvar o nome), como
 * faz o banco.
 */
export async function salvarPerfil(
  contexto: ContextoDaConta, entrada: { nome_exibicao: string; telefone: string },
): Promise<Salvamento> {
  const atual = await contexto.dados.conta.lerPerfil();
  const mudou = (novo: string, antes: string | null) => (novo !== (antes ?? '') ? novo : null);
  const campo: CampoDoPerfil | null = motivoDoPerfil(mudou(entrada.nome_exibicao, atual.nome_exibicao), mudou(entrada.telefone, atual.telefone));
  if (campo !== null) return recusaDe({ campo });
  return resultado(await contexto.dados.conta.salvarPerfil(entrada.nome_exibicao, entrada.telefone), MENSAGENS_DA_CONTA.perfilSalvo);
}

/** Os fusos que o servidor sabe formatar (RF-CP11): o banco lista, o `Intl` confere. */
export function fusosAceitos(nomes: readonly string[]): string[] {
  return nomes.filter((nome) => {
    try {
      new Intl.DateTimeFormat('pt-BR', { timeZone: nome });
      return true;
    } catch {
      return false;
    }
  });
}

export type TelaDePreferencias = { perfil: MeuPerfil; fusos: string[]; emailDesligado: string[] };

export async function lerPreferencias(contexto: ContextoDaConta): Promise<TelaDePreferencias> {
  const [perfil, fusos, emailDesligado] = await Promise.all([
    contexto.dados.conta.lerPerfil(), contexto.dados.conta.listarFusos(), contexto.dados.conta.emailDesligado(),
  ]);
  return { perfil, fusos: fusosAceitos(fusos), emailDesligado };
}

export type PreferenciasDaTela = {
  pagina: 'feed' | 'portal' | 'paineis'; portal: string; tema: string; densidade: string; fuso: string; email: string[];
};

/**
 * Salva as preferências. `email` são as caixas marcadas na grade; o que se
 * grava é o desligado.
 */
export async function salvarPreferencias(
  contexto: ContextoDaConta, entrada: PreferenciasDaTela, atende: boolean,
): Promise<Salvamento> {
  const antes = await contexto.dados.conta.emailDesligado();
  const g = await contexto.dados.conta.salvarPreferencias({
    pagina: entrada.pagina,
    portal: entrada.pagina === 'portal' && entrada.portal !== '' ? Number(entrada.portal) : null,
    tema: entrada.tema,
    densidade: entrada.densidade,
    fuso: entrada.fuso,
    emailDesligado: eventosDesligados(entrada.email, antes, atende),
  });
  return resultado(g, MENSAGENS_DA_CONTA.preferenciasSalvas);
}
