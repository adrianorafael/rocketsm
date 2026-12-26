/**
 * Entradas das Server Actions da conta (spec 0030). O banco decide o valor; o
 * Zod só dá a forma. Só no servidor (o módulo importa o Zod).
 */
import { z } from 'zod';
import { DENSIDADES, TEMAS } from './preferencias';

export const EsquemaPerfil = z.object({
  nome_exibicao: z.string().max(200),
  telefone: z.string().max(200),
});

export const EsquemaPreferencias = z.object({
  pagina: z.enum(['feed', 'portal', 'paineis']),
  portal: z.string().regex(/^[0-9]{0,15}$/),
  tema: z.enum(TEMAS),
  densidade: z.enum(DENSIDADES),
  fuso: z.string().max(100),
  email: z.array(z.string().max(40)).max(20),
});
