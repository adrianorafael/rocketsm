# 0023. Segredos recuperáveis de integração são cifrados na aplicação com AES-256-GCM e chave em variável de ambiente, sem Supabase Vault

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G2) |
| **Relacionada a** | L-007, CTRL-018, CTRL-019, RNF-037, RN-625, `05-dados/retencao-e-lgpd.md` seção 8, `07-integracoes/saida-chat-email-whatsapp-sms.md` seção 9, `09-seguranca/controles-e-lgpd.md` seção 4, ADR 0020 |

## Contexto

Segredos que o FeedSM precisa usar de volta (segredo HMAC dos webhooks de saída, bot token e Signing Secret do Slack, URL do Workflows do Teams, segredo HMAC de webhook de entrada quando não puder ser hash) ficam no banco de cada instalação. O documento de retenção (RN-625) já fixou AES-256-GCM no servidor com a chave `FEEDSM_CHAVE_DADOS` para respostas sensíveis de catálogo, e os documentos de integração e de controles citam outra variável, `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES`, deixando Vault ou aplicação "a verificar". O Supabase Vault guarda segredos cifrados no próprio banco e os expõe decifrados pela visão `vault.decrypted_secrets` a quem tem privilégio no banco (https://supabase.com/docs/guides/database/vault; situação do pgsodium por trás dele **a verificar**). A ADR 0020 não coloca nenhum segredo de chamada dentro do banco (sem `pg_net`), então o banco não precisa decifrar nada sozinho.

## Decisão

1. **Cifragem na aplicação**, em `lib/cifragem.ts` (só servidor, `import 'server-only'`), com AES-256-GCM do módulo `crypto` do Node: nonce aleatório de 12 bytes por valor, etiqueta de autenticação de 16 bytes, e dados adicionais autenticados (AAD) no formato `<tabela>:<coluna>:<id da linha>`, para que um valor copiado para outra linha não decifre.
2. **Duas chaves, uma por finalidade**, para limitar o alcance de um vazamento: `FEEDSM_CHAVE_DADOS` (respostas sensíveis de catálogo, RN-625, dado pessoal) e `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` (segredos de integração). Cada uma com 32 bytes em base64 (44 caracteres), validada por `lib/env.ts` com Zod, marcada como Sensitive na Vercel, diferente por instalação e por ambiente, nunca com `NEXT_PUBLIC_`.
3. **Formato gravado:** colunas `*_cifrado bytea` (texto cifrado com etiqueta), `*_nonce bytea` e `versao_chave smallint`. Pedido de esquema para `webhooks_saida` e para as colunas de segredo de Slack e Teams que ainda não existem (`filas-jobs-e-sla.md` SD-140).
4. **Rotação** (CTRL-019): variáveis `..._ANTERIOR` aceitas só na leitura durante a troca; o job manual `recifrar_segredos` regrava tudo com a versão nova em lotes e registra em `execucoes_job` e na auditoria (sem valor). Vazamento: recifrar e girar todos os segredos protegidos pela chave antiga, porque podem ter sido lidos.
5. **Supabase Vault não é usado no MVP.** Se o plano de saída da ADR 0020 algum dia exigir que o `pg_cron` chame a Vercel por `pg_net`, o token dessa chamada (de baixo valor, só dispara o tique) é o único segredo que pode morar no Vault, por decisão registrada em nova ADR.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Supabase Vault | Nativo, sem código de cifra | Chave e texto cifrado no mesmo provedor; quem tem acesso de dono ao banco ou um dump com a chave lê tudo pela visão decifrada; dependência da situação do pgsodium a verificar | Chave fora do banco protege contra vazamento de dump e de credencial do banco |
| Uma chave única para tudo | Uma variável a menos | Vazamento de um segredo de integração expõe dado pessoal e vice-versa | Duas finalidades, duas chaves |
| Serviço de gerenciamento de chaves externo (KMS de nuvem, Vercel KMS) | Chave nunca sai do serviço; trilha própria | Mais um provedor e uma chamada de rede por decifragem por instalação; disponibilidade e preço a verificar | Peso operacional; reavaliar se cliente exigir |
| Guardar só hash | Nada recuperável | Esses segredos precisam ser usados para assinar e chamar | Só serve para tokens de entrada e chaves de API (já é assim) |

## Consequências

- **Melhora:** dump do banco ou credencial do banco vazada não revelam segredos sem a variável da Vercel; uma única biblioteca de cifra para dado pessoal e segredo de integração.
- **Custa:** código de cifra próprio (pequeno, mas crítico), duas variáveis Sensitive por ambiente e por instalação, rotina de recifragem.
- **Passa a ser obrigatório:** testes unitários de ida e volta, de nonce único, de AAD trocado (falha) e de chave errada (falha); teste que lê a coluna direto no banco e não encontra o texto em claro (RNF-037); revisão humana de `lib/cifragem.ts` (RNF-042); as duas variáveis no checklist de provisionamento e no inventário de segredos de `controles-e-lgpd.md` seção 4.
