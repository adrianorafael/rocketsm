/**
 * Quem pode agir sobre o diálogo "Confirme que é você" (spec 0021, RF-D22;
 * revisões R020B-02 e R020B-03). Um diálogo só por tela, aberto por um dono
 * de cada vez; cada abertura e cada fechamento mudam a geração. O acerto do
 * código só reenvia o pedido se a geração do envio ainda é a vigente: quem
 * desistiu ("Voltar", "Fechar", Esc) durante a conferência não vê a ação
 * acontecer. Puro: o `ProvedorDeReautenticacao` guarda uma instância por tela.
 */
export class ControleDaReconfirmacao<Dono> {
  private geracao = 0;
  private dono: Dono | null = null;

  /** Abre para um dono; devolve a geração desta abertura. */
  abrir(dono: Dono): number {
    this.geracao += 1;
    this.dono = dono;
    return this.geracao;
  }

  /** Se a geração ainda é a do diálogo aberto (ninguém desistiu nem fechou). */
  vigente(geracao: number): boolean {
    return geracao === this.geracao && this.dono !== null;
  }

  /** O dono, só se a geração é a vigente (o acerto do código usa para reenviar). */
  donoVigente(geracao: number): Dono | null {
    return this.vigente(geracao) ? this.dono : null;
  }

  /** A ação terminou: fecha sem desistir. Devolve se fechou (geração vigente). */
  fechar(geracao: number): boolean {
    if (geracao !== this.geracao) return false;
    this.geracao += 1;
    this.dono = null;
    return true;
  }

  /** A pessoa fechou: invalida a geração e devolve quem precisa saber (ou null, se já estava fechado). */
  desistir(): Dono | null {
    const dono = this.dono;
    this.geracao += 1;
    this.dono = null;
    return dono;
  }
}
