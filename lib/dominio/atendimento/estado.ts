/**
 * Estado que as Server Actions do console devolvem (spec 0023, RF-Q29). Um
 * arquivo 'use server' só exporta funções assíncronas; por isso o tipo mora
 * aqui. Domínio puro, sem Zod (os Client Components importam o tipo).
 */
import type { CodigoDeErro } from '@/lib/dominio/erros';

export type EstadoDoAtendimento =
  | {
    ok: true;
    /** O que a faixa diz (região viva educada). */
    mensagem: string;
    /** A versão nova do registro, quando a ação a conhece. */
    versao?: number;
    /** O registro saiu do alcance da pessoa (atribuído a outro grupo): a tela volta para a fila (divergência 13). */
    saiuDoAlcance?: boolean;
  }
  | {
    ok: false;
    codigo: CodigoDeErro | 'falha_de_dependencia';
    mensagem: string;
    campos?: Partial<Record<string, string>>;
    /**
     * Resposta parcial (divergências 11 e 12, CT-Q17): a primeira gravação
     * entrou, a segunda não. `versao` é a nova, para tentar de novo.
     */
    parcial?: { gravado: 'espera' | 'categoria'; versao: number | null };
    /** A página deve reler o registro (conflito, já assumido). */
    reler?: boolean;
  };
