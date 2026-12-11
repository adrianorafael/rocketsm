# 0039. Saída para destino externo conferida e fixada; segredo de webhook cifrado na aplicação

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-11 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0014-notificacoes-e-integracoes-de-saida.md`, ADR 0023, ADR 0038, P-160 a P-172 |

## Contexto

Webhooks de saída mandam dados do FeedSM para URLs cadastradas por um administrador. Uma URL que resolve para endereço interno (SSRF) exporia a rede da Vercel ou do Supabase; um segredo de assinatura guardado em claro permitiria forjar entregas. A chave de cifra precisa poder ser trocada sem perder os segredos.

## Decisão

1. A URL de destino é conferida em duas portas (`lib/dominio/integracoes/saida.ts` e `privado.url_de_saida_invalida`, mesmas fixtures) e num gatilho que vale também para o dono do banco.
2. O DNS é conferido no servidor, com todos os endereços, no cadastro e a cada entrega. A conexão é fixada no endereço conferido (opção `lookup` de `https.request`), sem seguir redirecionamento, com 10 s e 64 KB de limite. `fetch` nunca é usado para destino vindo do administrador.
3. O segredo é gerado e cifrado na aplicação com o identificador prévio como AAD; o banco nunca vê o texto em claro.
4. A rotação da chave de integrações é feita por `FEEDSM_VERSAO_CHAVE_INTEGRACOES` e pela etapa `segredos` do tique, com troca condicionada ao nonce e lista fechada de colunas.

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Conferir só a sintaxe da URL | Nome público que resolve para IP privado passaria |
| `fetch` com conferência prévia do DNS | Corrida entre a conferência e a conexão (DNS rebinding) |
| Segredo gerado e guardado no banco | A chave de cifra teria de chegar ao banco (ADR 0023) |

## Consequências

- **Melhora:** nenhuma entrega sai para endereço não público, provado pela Prova 17; a chave de integrações pode ser trocada.
- **Custa:** a fixação do IP, o SNI e o TLS no runtime da Vercel ficam a verificar (PEND-101); a recifragem de `FEEDSM_CHAVE_DADOS` ainda não existe (PEND-103).
