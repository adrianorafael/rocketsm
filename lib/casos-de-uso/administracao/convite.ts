/**
 * O convite pela TELA-204 (spec 0021, RF-D17 e RF-D18): sem coordenação
 * (P-309); o aviso pelo `modo` que o banco devolveu na gravação. Os textos
 * da tela seguem `public.ler_modo_de_cadastro` desde a 0.20.3 (PEND-308),
 * lida pela página; o aviso continua pelo `modo` gravado, que é o que valeu
 * para o pedido mesmo se o modo mudou entre a leitura e o envio. E-mail repetido:
 * a pessoa é achada pela comparação EXATA do e-mail, sem diferença de caixa,
 * sobre o que `listar_usuarios` devolve para o termo (a busca do banco usa
 * `like`, em que `_` e `%` são curingas).
 */
import type { PedidoGravado } from '@/lib/dados/administracao';
import type { EntradaConvidarUsuario } from '@/lib/dominio/administracao/entradas';
import { MENSAGENS_DE_ADMINISTRACAO as M } from '@/lib/dominio/administracao/mensagens';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import { convidarUsuario, type ContextoAdministracao } from './pessoas';

/** E-mail que já existe: o erro vai ao campo, com a ficha da pessoa quando há uma. */
export class ErroDeEmailRepetido extends ErroDeDominio {
  readonly existente: { id: string; nome: string } | null;

  constructor(mensagem: string, existente: { id: string; nome: string } | null) {
    super('regra_violada', mensagem);
    this.name = 'ErroDeEmailRepetido';
    this.existente = existente;
  }
}

export type ConviteFeito = PedidoGravado & { aviso: string };

export async function convidarPelaTela(contexto: ContextoAdministracao, e: EntradaConvidarUsuario): Promise<Resultado<ConviteFeito>> {
  const r = await convidarUsuario(contexto, { ...e, coordenadorDe: [] });
  if (r.ok) return sucesso({ ...r.valor, aviso: r.valor.modo === 'cadastro' ? M.cadastroCriado(e.nome) : M.conviteEnviado(e.nome) });
  if (r.erro.codigo !== 'regra_violada' || r.erro.message !== M.emailRepetido) return r;
  const l = await contexto.dados.administracao.listarUsuarios({
    termo: e.email, papel: null, grupoId: null, estado: null, origem: null, limite: 100, deslocamento: 0,
  });
  const iguais = l.ok ? l.valor.itens.filter((p) => p.email?.toLowerCase() === e.email) : [];
  const pessoa = iguais.find((p) => p.id !== null);
  if (pessoa?.id) return falha(new ErroDeEmailRepetido(M.emailRepetidoNoCampo, { id: pessoa.id, nome: pessoa.nome }));
  return falha(new ErroDeEmailRepetido(iguais.length > 0 ? M.convitePendenteNoCampo : M.emailRepetidoNoCampo, null));
}
