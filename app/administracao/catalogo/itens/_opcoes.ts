/** As opções do formulário do item (spec 0032, TELA-210), lidas junto com o item. */
import type { LeituraDoItem } from '@/lib/dados/catalogo-administracao';

export function opcoesDoItem(lido: LeituraDoItem) {
  return {
    categorias: lido.categorias.map((c) => ({ id: c.id, nome: c.nome, portal: c.portal, ativo: c.ativo })),
    gruposDeAtendimento: lido.grupos.filter((g) => g.finalidade === 'atendimento').map((g) => ({ id: g.id, nome: g.nome })),
    grupos: lido.grupos.map((g) => ({ id: g.id, nome: g.nome })),
    modelos: lido.modelos.map((m) => ({ id: m.id, nome: m.nome })),
  };
}
