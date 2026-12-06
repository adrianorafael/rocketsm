# 0029. Ações do solicitante por função security definer e motivos de evento por configuração local

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-06 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0004-nucleo-de-registros.md` (seção 8), ADR 0007, ADR 0008, ADR 0009, ADR 0025, RN-161, RN-012 |

## Contexto

O núcleo de registros precisa que o solicitante confirme a solução, diga que o problema não foi resolvido e cancele o próprio incidente. O solicitante não tem política de update em `tarefas`, e o evento de atividade precisa saber o motivo de uma reatribuição sem que ele vire coluna do registro.

## Decisão

1. Confirmar a solução, informar "não foi resolvido" e cancelar o próprio incidente rodam como funções `security definer` com `search_path` fixo. Cada uma confere a pessoa (`auth.uid()` igual ao solicitante), a conta ativa, o nível de MFA exigido e o estado de origem, e muda só as colunas daquela ação. Os ataques ficam em `qa/banco/registros.sql`.
2. O motivo da reatribuição chega ao gatilho pela configuração local da transação (`set_config('feedsm.motivo_reatribuicao', ..., true)`), o mesmo mecanismo da ADR 0008, e é copiado para o evento de atividade.
3. `privado.registrar_violacao_sla()` foi recriada com a mesma assinatura para passar o motivo `sla_violado` pelo mesmo mecanismo, evitando dois eventos de atribuição.

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Política de update em `tarefas` para o solicitante | Daria a ele os grants por coluna do atendente; a RLS não restringe colunas |
| Coluna de motivo em `tarefas` | Guarda dado de evento no registro e cresce a cada motivo novo |

## Consequências

- **Melhora:** o solicitante faz só as três ações previstas, cada uma testada contra abuso.
- **Custa:** três funções com privilégio elevado que entram na lista de revisão a cada release (PEND-025).
