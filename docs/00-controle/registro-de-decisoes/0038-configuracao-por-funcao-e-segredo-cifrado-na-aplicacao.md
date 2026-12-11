# 0038. Configuração gravada só por função, trava otimista e segredo cifrado na aplicação

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-11 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0013-configuracao-da-instalacao-e-do-processo.md`, ADR 0023, ADR 0029, ADR 0036, P-124 a P-141 |

## Contexto

A configuração da instalação e do processo (parâmetros, matriz de prioridade, categorias, códigos, checklist do go-live, canal do Teams por grupo) muda o comportamento de todo o sistema. Dois administradores podem editar ao mesmo tempo, e a URL do Teams é um segredo que dá acesso ao canal.

## Decisão

1. A sessão não grava em nenhuma tabela de configuração. Toda escrita passa por RPC `security definer` que exige administrador ativo com MFA.
2. Trava otimista por `atualizado_em`, coluna aditiva nas tabelas editadas linha a linha; a matriz de prioridade, gravada inteira, usa hash md5 do conteúdo.
3. O segredo de integração é cifrado na Server Action (AES-256-GCM, `lib/cifragem.ts`, AAD `tabela:coluna:id`) antes da RPC; o banco guarda só a cifra e os quatro últimos caracteres em claro.
4. Fatos do checklist do go-live vêm só do banco; o que vem do ambiente (`FEEDSM_PERMITE_DEMO`) tem espelho em `instalacao.permite_demo`, que só o provisionamento grava.

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Update direto sob RLS | Regras de faixa, códigos fixos e histórico ficariam em gatilhos espalhados, com a Data API como atalho |
| Cifrar no banco (pgcrypto) | A chave teria de chegar ao banco; a ADR 0023 a mantém na aplicação |
| Aceitar o `permite_demo` de quem chama | Administrador pela Data API burlaria a trava (desvio 4 da spec, corrigido) |

## Consequências

- **Melhora:** um só caminho de escrita, provado pelas Provas 15 e 16; o banco nunca vê a URL do Teams em claro.
- **Custa:** a rotação da chave ainda não existe (PEND-093); o espelho `permite_demo` pode divergir do ambiente (PEND-096); a passagem de `bytea` pelo PostgREST fica a verificar (PEND-094).
