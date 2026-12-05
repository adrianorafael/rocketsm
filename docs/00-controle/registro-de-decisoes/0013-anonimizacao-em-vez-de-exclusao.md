# 0013. Pessoas são anonimizadas, não excluídas, e o histórico de atendimento é preservado

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad (arquiteta e segurança), com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | US-014, `05-dados/retencao-e-lgpd.md` |

## Contexto

A LGPD dá ao titular o direito de eliminação, mas registros de atendimento são usados por outras pessoas e em indicadores. Excluir em cascata apagaria incidentes de terceiros.

## Decisão

`perfis` com chaves estrangeiras `ON DELETE RESTRICT`. O pedido de eliminação anonimiza o perfil (nome, e-mail, telefone, cargo substituídos), remove dados pessoais livres onde a regra permitir e registra a solicitação em `solicitacoes_titular`. Registros vencidos pela retenção são anonimizados ou removidos pelo job de retenção.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Exclusão em cascata | Simples | Apaga registros de terceiros e quebra indicadores | Perda de dados legítimos |
| Manter tudo | Nada a fazer | Descumpre a LGPD | Inaceitável |

## Consequências

- **Melhora:** direito do titular atendido sem destruir histórico.
- **Custa:** texto livre pode conter dado pessoal que exige revisão humana.
- **Passa a ser obrigatório:** procedimento de anonimização testado e auditado.
