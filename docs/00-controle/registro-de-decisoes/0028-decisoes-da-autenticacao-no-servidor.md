# 0028. Decisões da autenticação no servidor (spec 0003)

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0003-autenticacao-e-autorizacao.md`, ADR 0007, ADR 0025, RN-508, P-035, P-043, P-051, CTRL-009 |

## Contexto

A implementação da autenticação no servidor exigiu quatro escolhas que os documentos das Fases 1 e 2 não fixavam, ou fixavam de um jeito que não funciona com as ferramentas atuais.

## Decisão

| # | Decisão | Motivo |
| --- | --- | --- |
| 1 | A marca de troca de senha obrigatória mora em `perfis.troca_de_senha_pendente`, e não em `app_metadata` (ajusta RN-508). Ela só é limpa quando o hash da senha em `auth.users` muda, conferido contra um resumo guardado em `privado.senhas_conhecidas`, sem grant para ninguém | Alterar `app_metadata` exige a chave secreta, proibida fora de jobs e scripts. Assim, a regra de ler a autorização do banco vale também aqui, e chamar a RPC direto não pula a troca |
| 2 | O 403 na própria rota (P-035) usa `forbidden()` do Next 16, com `experimental.authInterrupts` ligado | É o mecanismo do framework para responder 403 renderizando a rota; o 404 de `/administracao` (P-051) usa `notFound()` |
| 3 | O limitador de taxa usa o driver `postgres` 3.x com conexão direta, inserção e contagem num só comando, e chave longa trocada por hash | A 3.x é a linha estável indicada pelo pacote; a contagem atômica evita corrida entre requisições |
| 4 | RPCs públicas (`minha_autorizacao`, `registrar_evento_de_acesso`, `concluir_definicao_de_senha`) servem de portas para o esquema `privado`, que não é exposto pela Data API. O registro de evento aceita uma lista fechada de ações, com o ator sempre igual a `auth.uid()` | `authenticated` não grava direto em `auditoria` nem lê `privado` |

## Riscos aceitos, com revisão do revisor humano (N3)

- Quem chama a RPC direto pode gravar eventos de si mesmo da lista fechada (por exemplo, sessões encerradas).
- O IP usado no limite de taxa só é confiável atrás da Vercel.
- O tempo de resposta da recuperação de acesso pode variar entre e-mail com e sem conta.

## Consequências

- **Melhora:** a autorização inteira depende do banco; a troca de senha não pode ser pulada; o limite vale em várias instâncias.
- **Custa:** uma opção experimental do Next a acompanhar nas atualizações e uma tabela privada a mais.
