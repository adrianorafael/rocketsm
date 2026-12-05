# 0010. O modo demonstração usa lotes marcados e, de preferência, uma instalação dedicada

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad (arquiteta e segurança), com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | D-009, P-008, P-029, `03-regras-de-negocio/regras-gerais.md` (RN-650 em diante) |

## Contexto

O Product Owner precisa demonstrar o produto com dados críveis, ligando e desligando o modo, sem nunca misturar dado fictício com dado real.

## Decisão

Tabela `lotes_demo` e coluna `lote_demo_id` nas tabelas de negócio. A carga só é permitida com `FEEDSM_PERMITE_DEMO=true`, desligada em produção de cliente. Datas são relativas ao momento da carga. Notificações externas de registros de demonstração são desviadas. A remoção apaga os dados de negócio do lote; as linhas de auditoria ficam, marcadas com o lote e filtradas da interface. O caminho recomendado é uma instalação dedicada de demonstração com reset agendado.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Banco separado só para demonstração, sem modo na aplicação | Isolamento total | Não permite demonstrar numa instalação já configurada | Mantido como caminho recomendado, não único |
| Apagar também a auditoria do lote | Instalação fica limpa | Quebra a imutabilidade da auditoria (ADR 0011) | Exceção a uma invariante |

## Consequências

- **Melhora:** demonstração realista e reversível.
- **Custa:** coluna extra em várias tabelas; filtro na interface de auditoria.
- **Passa a ser obrigatório:** teste de que a carga falha sem a variável; teste de remoção completa.
