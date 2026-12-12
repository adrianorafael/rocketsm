# 0045. Provisionamento do primeiro administrador

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-12 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0020-provisionamento-e-primeiro-administrador.md`, ADR 0044, `docs/provisionamento.md`, P-280 a P-288 |

## Contexto

Desde a versão 0.18.2, só uma conta de origem `seed` conclui o bootstrap da instalação, e nada criava essa conta. O operador precisava de um caminho seguro para criar o primeiro administrador e entregar o primeiro link de acesso, e de uma conferência dos pré-requisitos do projeto antes do go-live.

## Decisão

1. `npm run db:seed -- --link-em <arquivo>` cria a conta pelo `generateLink` (sem e-mail do Auth) e grava perfil `seed` e papel `administrador` por `privado.provisionar_primeiro_administrador`. As recusas (conta que o seed não criou, perfil existente, outro administrador ativo, bootstrap concluído) moram no banco e valem também para o dono (Provas 39 a 42).
2. O link `<site>/confirmar-acesso?token_hash=...&type=invite` vai a um arquivo novo, permissão 0600, fora do repositório; o terminal nunca mostra link, e-mail nem chave. O operador entrega o link.
3. O seed espelha `FEEDSM_PERMITE_DEMO` em `instalacao.permite_demo` (`privado.sincronizar_permite_demo`).
4. `npm run instalacao:conferir` só lê (transação `read only`) e lista à parte o que só o painel do Supabase mostra.
5. O único administrador bloqueado no segundo fator espera a janela ou é desbloqueado pelo operador com chamado e trilha (`privado.desbloquear_segundo_fator_pelo_operador`, Prova 43).

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Convite por e-mail do Auth | Passa pelo `/verify` num GET (ADR 0044) e depende de SMTP no dia zero |
| Mostrar o link no terminal | Fica em histórico de terminal e em logs de CI |
| Promover conta existente a administrador | Abre caminho para tomada da instalação |

## Consequências

- **Melhora:** a instalação nova tem um caminho único e conferido para o primeiro acesso.
- **Custa:** o operador precisa entregar o link por canal seguro; o comportamento real do `generateLink` e dos grants fica a verificar num projeto (PEND-235).
