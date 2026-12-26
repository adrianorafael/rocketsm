/**
 * Acesso a dados da segurança da conta (spec 0030, fase B): as RPCs de
 * 20270105200000_cria_acessos_e_troca_de_senha_propria.sql, pelo cliente do
 * usuário. Nenhuma recebe id de pessoa nem IP; as respostas são de forma
 * fixa e lidas por esquema estrito. Mensagem do banco nunca sai daqui.
 */
import 'server-only';
import { z } from 'zod';
import { FalhaDeDependencia } from '@/lib/dominio/erros';

type Cliente = { rpc(nome: string, argumentos?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }> };

const Acesso = z.strictObject({
  quando: z.string(),
  navegador: z.string().nullable(),
  sistema: z.string().nullable(),
  rede: z.string().nullable(),
});
const AcessoListado = Acesso.extend({ situacao: z.enum(['atual', 'aberta', 'encerrada']) });

export type AcessoDaPessoa = z.infer<typeof Acesso>;
export type AcessoNaLista = z.infer<typeof AcessoListado>;

async function chamar<T>(cliente: Cliente, nome: string, esquema: z.ZodType<T>, argumentos?: Record<string, unknown>): Promise<T> {
  let resposta: { data: unknown; error: unknown };
  try {
    resposta = await cliente.rpc(nome, argumentos);
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (resposta.error) throw new FalhaDeDependencia('banco', resposta.error);
  const r = esquema.safeParse(resposta.data);
  if (!r.success) throw new FalhaDeDependencia('banco', r.error);
  return r.data;
}

/** Sessões abertas e acessos dos últimos 30 dias, até 50, do mais recente ao mais antigo. */
export function listarMeusAcessos(cliente: Cliente): Promise<AcessoNaLista[]> {
  return chamar(cliente, 'listar_meus_acessos', z.array(AcessoListado));
}

/** Os acessos próprios de 30 dias para o arquivo de exportação. */
export function exportarMeusAcessos(cliente: Cliente): Promise<AcessoDaPessoa[]> {
  return chamar(cliente, 'exportar_meus_acessos', z.array(Acesso));
}

/** Trilha da troca de senha própria: `true` quando gravou a trilha, `false` sem resumo guardado. */
export function registrarTrocaDeSenhaPropria(cliente: Cliente, idCorrelacao: string): Promise<boolean> {
  return chamar(cliente, 'registrar_troca_de_senha_propria', z.boolean(), { p_id_correlacao: idCorrelacao });
}
