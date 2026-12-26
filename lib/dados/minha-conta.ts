/**
 * Acesso a dados da conta da pessoa (spec 0030, RF-CP04 a RF-CP17): só RPC
 * das migrações 20270105100000 e 100100, com o cliente da pessoa. Nenhuma
 * recebe o id de alguém. A resposta tem forma fixa, lida por esquema estrito.
 *
 * O `22023` traz o nome do campo em `details`; a mensagem é a do domínio e a
 * do banco nunca sai (CTRL-045).
 */
import 'server-only';
import { z } from 'zod';
import { FalhaDeDependencia } from '@/lib/dominio/erros';

type Resposta = { data: unknown; error: unknown };
export type ClienteMinhaConta = { rpc(nome: string, argumentos?: Record<string, unknown>): PromiseLike<Resposta> };

const Texto = z.string().nullable();
export const EsquemaDoPerfil = z.strictObject({
  nome: z.string(), email: z.string(), nome_exibicao: Texto, telefone: Texto, cargo: Texto, departamento: Texto,
  localidade: Texto, gestor: Texto, papeis: z.array(z.string()),
  grupos: z.array(z.strictObject({ nome: z.string(), coordenador: z.boolean() })),
  preferencias: z.strictObject({
    pagina_inicial: z.string(), portal_inicial_id: z.number().int().nullable(), tema: z.string(), densidade: z.string(), fuso: Texto,
  }),
  portais: z.array(z.strictObject({ id: z.number().int(), slug: z.string(), nome: z.string() })),
});
export type MeuPerfil = z.infer<typeof EsquemaDoPerfil>;

const Aparencia = z.strictObject({ tema: z.string(), densidade: z.string() });
const Fusos = z.strictObject({ fusos: z.array(z.string()) });
const Desligados = z.strictObject({ email_desligado: z.array(z.string()) });
const Exportacoes = z.strictObject({ usadas: z.number().int(), limite: z.number().int(), libera_em: Texto });
const Salvo = z.strictObject({ salvo: z.literal(true) });

export type RecusaDaConta = 'sem_permissao' | 'limite' | { campo: string };
export type Gravacao = { ok: true } | { ok: false; recusa: RecusaDaConta };

async function chamar(cliente: ClienteMinhaConta, nome: string, argumentos?: Record<string, unknown>): Promise<Resposta> {
  try {
    return await cliente.rpc(nome, argumentos);
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
}

async function ler<S extends z.ZodType>(cliente: ClienteMinhaConta, nome: string, esquema: S): Promise<z.infer<S>> {
  const r = await chamar(cliente, nome);
  if (r.error) throw new FalhaDeDependencia('banco', r.error);
  const v = esquema.safeParse(r.data);
  if (!v.success) throw new FalhaDeDependencia('banco', v.error);
  return v.data;
}

async function gravar(cliente: ClienteMinhaConta, nome: string, argumentos: Record<string, unknown>): Promise<Gravacao> {
  const r = await chamar(cliente, nome, argumentos);
  if (r.error) {
    const { code, details } = r.error as { code?: unknown; details?: unknown };
    if (code === '42501') return { ok: false, recusa: 'sem_permissao' };
    if (code === '54000') return { ok: false, recusa: 'limite' };
    if (code === '22023') return { ok: false, recusa: { campo: typeof details === 'string' ? details : '' } };
    throw new FalhaDeDependencia('banco', r.error);
  }
  if (!Salvo.safeParse(r.data).success) throw new FalhaDeDependencia('banco', r.data);
  return { ok: true };
}

export const lerPerfil = (c: ClienteMinhaConta) => ler(c, 'ler_meu_perfil', EsquemaDoPerfil);
export const lerAparencia = (c: ClienteMinhaConta) => ler(c, 'ler_minha_aparencia', Aparencia);
export const listarFusos = async (c: ClienteMinhaConta) => (await ler(c, 'listar_fusos', Fusos)).fusos;
export const emailDesligado = async (c: ClienteMinhaConta) => (await ler(c, 'minhas_preferencias_de_notificacao', Desligados)).email_desligado;
export const exportacoes = (c: ClienteMinhaConta) => ler(c, 'minhas_exportacoes', Exportacoes);

export function salvarPerfil(c: ClienteMinhaConta, nomeExibicao: string, telefone: string) {
  return gravar(c, 'salvar_meu_perfil', { p_nome_exibicao: nomeExibicao, p_telefone: telefone });
}

export type PreferenciasParaGravar = {
  pagina: string; portal: number | null; tema: string; densidade: string; fuso: string; emailDesligado: string[];
};

export function salvarPreferencias(c: ClienteMinhaConta, p: PreferenciasParaGravar) {
  return gravar(c, 'salvar_minhas_preferencias', {
    p_pagina: p.pagina, p_portal: p.portal, p_tema: p.tema, p_densidade: p.densidade, p_fuso: p.fuso,
    p_email_desligado: p.emailDesligado,
  });
}
