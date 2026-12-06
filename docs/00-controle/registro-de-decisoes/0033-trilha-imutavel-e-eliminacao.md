# 0033. Trilha de auditoria imutável e direito de eliminação

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-06 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0008-lgpd-retencao-e-direitos-do-titular.md`, RN-612, RN-618, ADR 0030, ADR 0032 |

## Contexto

A auditoria do FeedSM é imutável (prompt mestre, nível N3), mas a LGPD dá ao titular o direito de eliminação e manda anonimizar pessoa desligada ao fim da retenção. Apagar ou reescrever linhas da trilha quebraria a imutabilidade; manter a carga original exporia dado pessoal por anos.

## Decisão

1. A trilha de auditoria nunca é alterada nem apagada linha a linha.
2. Depois da anonimização, linhas novas que citam o registro ou o perfil anonimizado já entram redigidas.
3. Cargas antigas ficam até a partição vencer e ser descartada inteira. Até lá, só são lidas por `privado.mascarar_carga_auditoria`, que devolve `{"lgpd":"mascarado"}` para registro anonimizado.
4. O `ator_id` continua apontando para o perfil, que passa a mostrar o pseudônimo "Pessoa anonimizada XXXX" (RN-612).

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Reescrever a carga antiga | Quebra a imutabilidade e a prova da trilha |
| Manter tudo sem máscara | Expõe dado pessoal após o pedido de eliminação |
| Cifrar a carga com chave por pessoa e destruir a chave | Mais forte, mas exige gestão de chaves que o MVP não tem; fica para a Fase 2 |

## Consequências

- **Melhora:** a trilha segue imutável e a leitura nunca mostra dado de pessoa anonimizada.
- **Custa:** risco residual aceito, a carga antiga segue no banco até o descarte da partição; toda leitura da trilha precisa passar pela máscara (PEND-037).
