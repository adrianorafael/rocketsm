# 0036. Pessoas, grupos e papéis gravados por função e Auth Admin só pelo tique

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-11 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0011-pessoas-grupos-papeis-e-sessoes.md`, ADR 0029, ADR 0030, ADR 0034, ADR 0035, P-090 a P-093 |

## Contexto

Criar, convidar, desativar e mudar o papel de uma pessoa mexe na autorização de todo o sistema e, em parte, no Supabase Auth, que só aceita essas mudanças com a secret key. Grants e políticas não expressam regras como "sempre há um administrador ativo" ou "papéis incompatíveis" (RN-506), e a secret key não pode chegar à requisição do usuário.

## Decisão

1. Pessoas, grupos e papéis só se gravam por funções `security definer` que conferem conta ativa, MFA, lote de demonstração e papel. A sessão continua gravando só as próprias preferências em `perfis`.
2. A Auth Admin API é chamada só pela etapa `contas` do tique (ADR 0030), que consome as filas `convites_usuario` e `pendencias_contas` pela conexão dos jobs, com a secret key em `lib/supabase/admin.ts`. A ação do administrador só enfileira.
3. Encerrar as sessões de uma pessoa grava `perfis.sessoes_encerradas_em`; `privado.usuario_ativo()` recusa sessão iniciada antes, e fecha na falha.

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Chamar a Auth Admin API na Server Action | Leva a secret key para o caminho da requisição do usuário e mistura transação do banco com chamada externa |
| Edge Function com a secret key | Mais uma superfície de implantação; o tique já tem a conexão e a fila |
| Encerrar sessões só apagando `auth.sessions` | Depende de um privilégio ainda a verificar e não cobre o JWT já emitido até expirar |

## Consequências

- **Melhora:** a secret key fica só nos jobs; o corte de sessão vale na próxima consulta, sem esperar o JWT expirar.
- **Custa:** convite e desativação no Auth são assíncronos (até o próximo tique); o adaptador real ainda não existe (`sem_adaptador`, PEND-060); `usuario_ativo()` roda em toda consulta.
