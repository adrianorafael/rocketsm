# 0032. O banco é a barreira, o servidor é a mensagem

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-06 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0007-catalogo-carrinho-e-aprovacoes.md`, ADR 0025, ADR 0029, spec 0005 (paridade do relógio), CTRL-001 |

## Contexto

O catálogo, o carrinho e as aprovações têm regras que a Data API do Supabase permitiria contornar se morassem só no servidor Next: validação do formulário dinâmico (RN-064), limite de 20 linhas ou 50 itens (RN-070), solicitante e beneficiário que não aprovam o próprio pedido (REV-002) e os efeitos de cada decisão no RITM. Ao mesmo tempo, a interface precisa de erros por campo antes de gravar, o que o banco não devolve com o rótulo.

## Decisão

1. Toda regra que a Data API pode contornar mora no banco, em gatilho, política ou RPC. É a barreira, e vale para qualquer cliente.
2. O domínio TypeScript (`lib/dominio/catalogo`, `requisicoes`, `aprovacoes`) repete a mesma regra só para devolver mensagens por campo antes da gravação. Nunca é a única proteção.
3. As duas portas são provadas pelas mesmas fixtures (unitários e `qa/banco/catalogo.sql`), como o relógio de SLA da spec 0005. Mudar uma exige mudar a outra.
4. Quando o banco recusa algo que o servidor deixou passar, a resposta é uma mensagem genérica segura; o detalhe fica no log estruturado.

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Regra só no servidor Next | A Data API com a chave publishable contornaria o limite e a autoaprovação |
| Regra só no banco | O usuário receberia erro genérico sem indicar o campo |

## Consequências

- **Melhora:** nenhum cliente contorna a regra; a interface ainda mostra erro por campo.
- **Custa:** a regra existe duas vezes e depende do teste de paridade para não divergir. Provas de regressão 7 e 8 mostram que a barreira do banco é a que segura.
