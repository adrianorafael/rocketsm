/**
 * Spec 0024, entrega B2 (TELA-119, 120 e 122): o que o menu "Mais ações" do
 * incidente aberto oferece. A tela só esconde o que a pessoa não pode pedir;
 * quem decide é o banco (coordenação, faixa P1 e P2, estado). Domínio puro,
 * sem Zod (a tela importa).
 */

export type EstadoDasAcoesB2 = {
  coordena: boolean;
  grupoNome: string | null;
  prioridade: string | null;
  ajustada: boolean;
  ajustadaPor: string | null;
  grave: boolean;
  semAnaliseDeCausa: boolean;
  temProblema: boolean;
  sensivel: boolean;
};

export type AcaoDaB2 = 'prioridade' | 'escalar' | 'grave' | 'justificar';

/** As ações, na ordem do quadro; o incidente já está aberto. */
export function acoesDaB2(b2: EstadoDasAcoesB2): { acao: AcaoDaB2; rotulo: string }[] {
  const itens: { acao: AcaoDaB2; rotulo: string }[] = [];
  if (b2.coordena) itens.push({ acao: 'prioridade', rotulo: 'Ajustar prioridade' });
  itens.push({ acao: 'escalar', rotulo: 'Escalar' });
  if (b2.coordena && !b2.grave && (b2.prioridade === 'P1' || b2.prioridade === 'P2')) itens.push({ acao: 'grave', rotulo: 'Declarar incidente grave' });
  if (b2.coordena && b2.grave && b2.prioridade !== 'P1') itens.push({ acao: 'grave', rotulo: 'Retirar incidente grave' });
  if (b2.coordena && b2.grave && !b2.temProblema && !b2.semAnaliseDeCausa) itens.push({ acao: 'justificar', rotulo: 'Justificar sem análise de causa' });
  return itens;
}

/** O grave sem problema e sem justificativa não resolve (RF-IN25). */
export function graveSemCausa(b2: EstadoDasAcoesB2 | undefined): boolean {
  return b2 !== undefined && b2.grave && !b2.temProblema && !b2.semAnaliseDeCausa;
}
