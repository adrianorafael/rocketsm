# 0034. Guardas de problema e mudança por gatilho e ações do gestor em security definer

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-10 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0009-problemas-e-mudancas-no-servidor.md`, ADR 0029, ADR 0032, P-060, P-061 |

## Contexto

Quem atende um PRB ou uma CHG pode chamar `mudar_estado_registro` ou atualizar `tarefas` direto pela Data API. As guardas de avanço dependem de dado (causa raiz, artigo publicado, janela, congelamento, conjunto de aprovações, CTASK por fase, resultado, revisão pós-implementação), e algumas colunas (`risco`, `risco_elevado`, `resultado`, `tipo_mudanca`, `revisao_pos_implementacao`, `excecao_congelamento`) só podem mudar pela regra do gestor. A RLS sozinha não expressa nenhuma das duas coisas.

## Decisão

1. As guardas de avanço do PRB e da CHG ficam em gatilhos `before` (migração 20261209100100). O domínio (`lib/dominio/{problemas,mudancas}/guardas.ts`) repete as mesmas guardas só para devolver a mensagem do campo antes de gravar (ADR 0032).
2. As colunas protegidas não têm grant de update. Só funções `security definer` as alteram, e cada uma confere `auth.uid()`, conta ativa, MFA e papel antes do efeito, no molde da ADR 0029.
3. As funções auxiliares de `privado` que as RPCs `security invoker` chamam (`incidentes_do_problema`, `artigo_erro_conhecido`, `conflitos_mudanca`, `sugerir_resolucao_incidente`, `motivo_incidente_pendente`) têm `execute` para `authenticated`. Cada uma filtra pela leitura (`privado.pode_ler_interno`) ou confere `pode_atender_tarefa`.

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Guardas só no servidor | A Data API passa por cima; o banco deixa de ser a barreira (ADR 0032) |
| Toda ação do PRB e da CHG em definer | Amplia a superfície que contorna a RLS; o que o atendente grava fica sob a RLS em invoker |
| Auxiliares sem grant, chamadas só por definer | Obrigaria a converter as RPCs invoker em definer |

## Consequências

- **Melhora:** nenhum caminho leva a CHG a `agendada` sem o conjunto aprovado, nem muda risco ou resultado sem a regra; a Prova 11 do ensaio prova isso.
- **Custa:** a recusa do gatilho chega como 23514, antes do WITH CHECK da RLS (MUD03b), e cada auxiliar com grant precisa do próprio filtro de leitura. A paridade das guardas em TypeScript e em SQL é manutenção dobrada.
