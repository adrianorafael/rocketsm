/**
 * Tamanhos dos textos da LGPD (spec 0008). Módulo sem Zod: um componente
 * cliente importa daqui (o Zod testa `Function("")` ao carregar, e a CSP recusa).
 */
export const TAMANHO_RESPOSTA = { minimo: 10, maximo: 2000 } as const;
export const TAMANHO_MOTIVO = { minimo: 10, maximo: 300 } as const;
