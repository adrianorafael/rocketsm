/**
 * Pessoas (spec 0011, RF-U01 a RF-U04, RF-U07): gestor sem ciclo, decisões
 * sobre a própria conta e o aviso da desativação. `criaCicloDeGestor` é a
 * porta TypeScript de `privado.gestor_cria_ciclo`, provada pelas mesmas
 * fixtures (bloco `ciclos`). Domínio puro (SD-005).
 */
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import { MENSAGENS_DE_ADMINISTRACAO as M } from './mensagens';

/**
 * RF-324: a pessoa não pode aparecer na cadeia de gestores do novo gestor
 * (o próprio gestor é o primeiro elo da cadeia).
 */
export function criaCicloDeGestor(pessoa: string, cadeia: readonly string[]): boolean {
  return cadeia.includes(pessoa);
}

/**
 * Cadeia de gestores a partir de uma pessoa (ela inclusive), pelo mapa
 * pessoa -> gestor, até `limite` elos (o banco sobe até 200).
 */
export function cadeiaDeGestores(inicio: string, gestorDe: ReadonlyMap<string, string | null>, limite = 200): string[] {
  const cadeia: string[] = [];
  let atual: string | null | undefined = inicio;
  while (atual && cadeia.length < limite && !cadeia.includes(atual)) {
    cadeia.push(atual);
    atual = gestorDe.get(atual);
  }
  return cadeia;
}

/** Recusa a ação sobre a própria conta (desativar e encerrar sessões). */
export function recusarPropriaConta(alvo: string, quemPede: string, mensagem: string): Resultado<void> {
  return alvo === quemPede ? falha(new ErroDeDominio('sem_permissao', mensagem)) : sucesso(undefined);
}

/** Gestor escolhido: não a própria pessoa (o banco confere o ciclo e se está ativo). */
export function conferirGestor(pessoa: string, gestor: string | null): Resultado<void> {
  return gestor !== null && gestor === pessoa ? falha(new ErroDeDominio('regra_violada', M.cicloDeGestores)) : sucesso(undefined);
}
