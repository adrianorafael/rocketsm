# Spec: Contas no Auth, repasse de aprovações, ciclo do convite e importação de pessoas, no servidor e sem telas

| | |
| --- | --- |
| **Spec** | `0012-contas-no-auth-repasse-e-importacao` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-10 |
| **Versão alvo** | 0.11.0 |
| **Stack** | Next.js 16.5.0, @supabase/supabase-js 2.120.0 (com @supabase/auth-js 2.120.0), zod 4.6.7, postgres 3.4.10, Postgres 16 nos testes locais, vitest 5.1.2. Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

A spec 0011 deixou os pedidos de conta, banimento e desbanimento esperando na fila (`sem_adaptador`). Esta spec liga o adaptador do Auth Admin à etapa `contas` do tique e à etapa `retencao` (ADR 0036, ADR 0025 item 3), e fecha o que a 0011 deixou aberto sobre pessoas: o repasse das aprovações pendentes de quem é desativado (RN-417, RN-511, PEND-062), o fim do conteúdo do convite (PEND-063), a anonimização que limpa os ids de estrutura e os convites da pessoa (PEND-064), a troca de e-mail com confirmação no novo endereço e a redefinição do MFA pelo administrador (RN-504), e a importação de pessoas por CSV (RF-323). Sem tela (P-050): ficam as Server Actions e os dados de que as TELA-202, TELA-203 e a tela de importação precisam.

Princípio, o mesmo das specs 0007 a 0011: **o banco é a barreira, o servidor é a mensagem** (ADR 0032). Nenhuma requisição fala com o Auth Admin: as RPCs gravam o pedido na fila e só a etapa `contas` do tique entrega, pela porta, com a secret key (ADR 0036). O domínio repete as regras que cabem sem banco para devolver a mensagem antes de gravar; o leitor do CSV é domínio puro, a 100%.

**Recorte.** Dos seis blocos pedidos para a 0012, entram os cinco primeiros e a PEND-065 (etapas `retencao` e `contas` nos runbooks). O sexto (RF-331 a RF-341, RF-344, RF-346, RF-350, RF-351, RF-353 e o canal do Teams por grupo) é configuração de catálogo, portais, marca, SLA, notificações, integrações, parâmetros, SSO, prioridade, kanban e go-live: cada um é um editor com regras próprias e nenhum cabe com qualidade junto do adaptador. Fica para a spec 0013 (seção 3), com o canal do Teams junto do RF-341, porque a cifra da URL (ADR 0023) ainda não tem implementação no servidor.

## 2. O que já existe e não se repete

- A fila de pedidos de conta (`convites_usuario`, `pendencias_contas`), a etapa `contas` (`lib/casos-de-uso/jobs/contas.ts`) com a porta `PortaContasExterna` e o repositório `lib/dados/contas.ts` (spec 0011).
- A porta `PortaLgpdExterna` e as pendências externas da LGPD (`pendencias_lgpd_externas`, spec 0008): anonimizar a conta no Auth e remover objeto do Storage.
- A sequência de substituição do aprovador (`privado.substituto_aprovacao`, RN-415), a delegação (`privado.delegacao_cobre`, RN-418 a RN-422) e o efeito da decisão (`trg_aprovacoes_efeito`, spec 0007; o da mudança, spec 0009).
- O corte de sessões (`privado.cortar_sessoes`, RF-349) e a entrada do administrador (`privado.entrar_na_administracao`; `privado.exigir_administrador_aal2`, spec 0008).
- A retenção por categoria (`public.politicas_retencao`, `privado.executar_retencao`, spec 0008) e a porta de e-mail (`ProvedorEmail`, spec 0005).
- `SUPABASE_SECRET_KEY` em `lib/env.ts` e no `.env.example`, obrigatória desde a spec 0001 (desvio 1).

## 3. Fora de escopo

- Telas (TELA-202, TELA-203 e a importação). Esperam o design aprovado (P-050).
- **Para a spec 0013:** RF-331 a RF-341, RF-344, RF-346, RF-350, RF-351 e RF-353, e o canal do Teams por grupo (URL cifrada, ADR 0023) junto do RF-341.
- E-mail de aviso a administradores e coordenadores (RN-517, RN-531, RN-511) e o aviso de desativação: dependem dos modelos de mensagem (RF-340, spec 0013). Esta spec grava a notificação no aplicativo. O convite e o link de definição de senha saem pelo próprio Auth (PEND-061 parcial).
- Encerrar no Auth a sessão de outra pessoa pelo id: o Auth Admin só encerra pelo JWT da própria pessoa (`admin.signOut(jwt, scope)`); o corte continua no banco (spec 0011, divergência 4).
- Reautenticação nos últimos 10 minutos antes de redefinir o MFA: é da tela; o banco exige `aal2` (divergência 6).

## 4. Requisitos funcionais

### Adaptador e etapas do tique

| # | Requisito |
| --- | --- |
| RF-V01 | Adaptador do Auth Admin em `lib/supabase/admin.ts` (ADR 0025, item 3): cliente com `SUPABASE_SECRET_KEY`, sem sessão persistida, e as portas `PortaContasExterna` e `PortaLgpdExterna` sobre ele. Chamadas conferidas em `@supabase/auth-js` 2.120.0: `admin.inviteUserByEmail`, `admin.createUser`, `resetPasswordForEmail`, `admin.updateUserById` (com `ban_duration`, `email`, `email_confirm`, `user_metadata`), `admin.generateLink` (`email_change_new`), `admin.mfa.listFactors` e `admin.mfa.deleteFactor` (marcadas `@experimental`), e `storage.from(bucket).remove`. Erro do Auth vira exceção com o `code` curto do Auth, nunca a mensagem (SD-080). Comportamento num projeto: a verificar (PEND-060). |
| RF-V02 | Conta idempotente: `criarConta` cria pelo modo do pedido (`convite`: e-mail de convite do Auth; `cadastro`: conta com e-mail confirmado e link de definição de senha pelo Auth, RF-322). Quando o Auth responde `email_exists` ou `user_already_exists` (conta criada numa tentativa anterior), o id vem de `privado.conta_auth_por_email`, lido pela conexão dos jobs, e o link de definição de senha é reenviado. Reenvio de convite com a conta já criada (`usuarioId` preenchido) só manda o link de novo. |
| RF-V03 | Banir com `ban_duration` de `876000h` (cem anos; a unidade maior aceita é `h`) e desbanir com `none`. |
| RF-V04 | Etapa `contas` com despacho exaustivo pelos quatro tipos de pedido (`banir`, `desbanir`, `trocar_email`, `remover_fatores`), lidos por `privado.reservar_pedidos_de_conta`. A função antiga `privado.reservar_pendencias_contas` passa a devolver só `banir` e `desbanir` (R10: o código da 0.10.0 não recebe tipo que não sabe tratar). |
| RF-V05 | Etapa `retencao` com a porta da LGPD: anonimizar a conta no Auth (e-mail trocado por `anonimizado+<id>@feedsm.invalid` confirmado, metadados apagados, banida e sem fatores) e remover objeto quando a pendência traz o bucket; sem bucket continua `sem_adaptador`. |
| RF-V06 | Sem `SUPABASE_SECRET_KEY` válida não há como subir (lib/env.ts); com ela, `dependenciasDosJobs` liga as duas portas. Nenhuma Server Action importa o adaptador (lint e `tests/unit/arquitetura.test.ts`). |

### Escrita (RPCs `security definer`, administrador ativo, MFA satisfeito, correlação)

| # | Requisito |
| --- | --- |
| RF-V07 | Repasse ao desativar (RN-417, RN-511, PEND-062): `public.desativar_usuario` passa a chamar `privado.repassar_aprovacoes(usuario)`. Cada APR pendente da pessoa vai a `cancelada` ("Aprovador desativado") e nasce outra para o substituto, no mesmo nível, conjunto, modo e grupo, com prazo novo (a duração do prazo original, ou 48 h): o delegado vigente que cobre a APR (RN-418, RN-419), senão a sequência da RN-415 (gestor, aprovador substituto do item, coordenador do grupo padrão do item; na mudança, os gestores de mudança). Solicitante, beneficiário e quem já aprova o nível ficam fora. Sem substituto, a APR continua pendente e os administradores são avisados (divergências 1 a 3). Os coordenadores do grupo de aprovação e o substituto são avisados no aplicativo. A resposta traz `aprovacoes_repassadas` e `aprovacoes_sem_substituto`. |
| RF-V08 | Troca de e-mail (painel 3.1, RN-534): `public.trocar_email_usuario(usuario, novo_email)` confere o formato, a unicidade sem diferenciar maiúsculas entre perfis não anonimizados, convites abertos e trocas pendentes, e grava o pedido `trocar_email`; uma troca pendente anterior da mesma pessoa é substituída. A etapa `contas` gera o link `email_change_new` no Auth e o manda ao novo endereço pelo provedor de e-mail da instalação (ProvedorEmail). `perfis.email` só muda quando o Auth troca o e-mail: o gatilho `trg_auth_users_sincronizar_email` copia o novo endereço para o perfil não anonimizado. A trilha grava a ação sem os endereços. |
| RF-V09 | Redefinir MFA (RN-504): `public.redefinir_mfa_usuario(usuario)` exige administrador com sessão `aal2` (`privado.exigir_administrador_aal2`), recusa a própria conta, corta as sessões da pessoa, grava o pedido `remover_fatores` e a linha `mfa_redefinido_pelo_administrador` na trilha. A etapa `contas` remove os fatores pelo Auth Admin; no próximo login a pessoa cadastra de novo se o papel exige. |
| RF-V10 | Importação por CSV (RF-323, RN-513, painel 3.1): `public.importar_usuarios(linhas, modo, enviar, confirmacao)` recebe as linhas já lidas pelo domínio (até 2.000) e grava numa transação, linha a linha com subtransação: modo `criar` (só novos) ou `criar_e_atualizar` (atualiza nome, cargo, departamento, localização e gestor de quem já existe pelo e-mail; papéis e grupos de quem existe não mudam). Departamento, localização e grupos por nome (sem diferenciar maiúsculas, ativos); gestor pelo e-mail, ativo e sem ciclo. Papel `administrador` ou `auditor` só com a confirmação. Cada pedido de conta nasce com `origem = 'csv'` (o perfil nasce com `origem = 'csv'`) e, sem `enviar`, com `envio_liberado = false`: a etapa `contas` não o reserva até `public.liberar_convites(ids)` (RF-323: "não envia e-mail sem confirmação explícita"). Devolve o relatório: contagens e, por linha com erro, o número e o código. |
| RF-V11 | `public.liberar_convites(convites)` libera para envio os pedidos retidos da importação. |

### Leitura e domínio

| # | Requisito |
| --- | --- |
| RF-V12 | Leitor de CSV puro em `lib/dominio/administracao/importacao.ts`: UTF-8 (com ou sem BOM), ponto e vírgula, aspas duplas com aspas dobradas, CRLF ou LF, cabeçalho obrigatório com as oito colunas `nome;email;cargo;departamento;localidade;email_gestor;grupos;papeis` em qualquer ordem, grupos e papéis separados por vírgula, até 2.000 linhas e 512 KiB. Validação Zod linha a linha com o motivo em pt-BR ("Linha 14: e-mail inválido"); e-mail repetido no próprio arquivo é erro da segunda linha. A prévia ("296 válidas, 4 com erro") sai do domínio, sem banco. |
| RF-V13 | Relatório final: o banco devolve por linha `criada`, `atualizada`, `ignorada` (existe e o modo é `criar`) ou o código do erro (`email_repetido`, `departamento`, `localizacao`, `grupo`, `gestor`, `ciclo`, `papel_amplo`, `papeis`); o domínio traduz para as frases da prévia. |
| RF-V14 | Server Actions sem tela em `app/_acoes/administracao.ts`: `trocarEmailUsuario`, `redefinirMfaUsuario`, `previaDaImportacao`, `importarUsuarios` e `liberarConvites`, com `exigirAdministracao`, Zod e as mensagens do domínio. |

### Guardas do banco (leem dados, não quem chama; valem para o dono)

| # | Requisito |
| --- | --- |
| RF-V15 | Retenção do convite (PEND-063): categoria nova `convites_encerrados` (excluir, dias, 30, mínimo 1, máximo 365). `privado.executar_retencao` apaga o pedido de conta encerrado há mais que o prazo: cancelado; enviado com a senha já definida; ou cuja pessoa foi anonimizada ou desativada. Pedido pendente, falho ou enviado à espera da senha fica (ainda pode ser reenviado). |
| RF-V16 | Anonimização completa (PEND-064): `privado.anonimizar_titular` passa a limpar `departamento_id`, `localizacao_id` e `sessoes_encerradas_em` do perfil, apagar os convites da pessoa (pelo id e pelo e-mail anterior) e os pedidos de troca de e-mail pendentes, e tirar a pessoa da gestão de departamentos. Prova 14: sem a migração, a anonimização deixa nome e e-mail no convite. |

## 5. Requisitos não funcionais

- `lib/dominio/administracao/` continua a 100% (linhas, ramos, funções, instruções), com o leitor de CSV; os demais domínios continuam a 100%.
- Nenhuma chamada ao Auth Admin fora de `lib/supabase/admin.ts`, importado só por `lib/casos-de-uso/jobs/` (ADR 0025). Nenhuma dependência nova: o leitor de CSV é próprio.
- O adaptador nunca grava e-mail, link, mensagem do Auth nem id em log; o código de falha é o `code` do Auth (até 40 caracteres) ou o nome do erro.
- A importação de 2.000 linhas cabe numa Server Action: 512 KiB de CSV, abaixo do limite padrão de 1 MB do corpo (`node_modules/next/dist/docs/app/api-reference/config/next-config-js/serverActions.md`).

## 6. Modelo de dados

Quatro migrações aditivas e idempotentes (R10). Nenhuma coluna removida, nenhuma assinatura removida.

`20261212100000_amplia_pedidos_de_conta.sql`:

| Objeto | Papel |
| --- | --- |
| `pendencias_contas.novo_email`, tipos `trocar_email` e `remover_fatores` (restrição `ck_pendencias_contas_tipo` no lugar da anônima) | RF-V08, RF-V09 |
| `convites_usuario.origem` (`painel` ou `csv`) e `envio_liberado` | RF-V10, RF-V11 |
| `privado.reservar_convites` (mesma assinatura, pula o retido), `privado.reservar_pendencias_contas` (só banir e desbanir), `privado.reservar_pedidos_de_conta`, `privado.concluir_convite` (origem `csv`), `privado.conta_auth_por_email` | RF-V02, RF-V04 |
| gatilho `trg_auth_users_sincronizar_email` em `auth.users` | RF-V08 |
| `public.trocar_email_usuario`, `public.redefinir_mfa_usuario`, `public.liberar_convites`, `public.importar_usuarios` | RF-V08 a RF-V11 |

`20261212100100_repassa_aprovacoes_de_desativado.sql`: `privado.repassar_aprovacoes` e `public.desativar_usuario` (mesma assinatura) que a chama.

`20261212100200_retem_convites_encerrados.sql`: a categoria `convites_encerrados` e `privado.executar_retencao` (mesma assinatura) com o bloco novo.

`20261212100300_completa_anonimizacao.sql`: `privado.anonimizar_titular` (mesma assinatura) com a limpeza de RF-V16. Migração própria para a Prova 14.

Nenhuma tabela nova: as restritivas `_mfa` e `_demo_isolado` das tabelas tocadas já existem (spec 0011).

## 7. Telas e rotas

Nenhuma tela nem rota nova. Arquitetura (ADR 0025): `app/_acoes/administracao.ts` chama `lib/casos-de-uso/administracao/{pessoas,importacao}.ts`, que decidem em `lib/dominio/administracao/{contas,importacao}.ts` e gravam por `lib/dados/administracao.ts`. O adaptador `lib/supabase/admin.ts` é montado só em `lib/casos-de-uso/jobs/dependencias.ts`.

## 8. Regras de negócio e divergências

Divergências entre os documentos, decididas pela regra mais específica (texto proposto para `docs/00-controle` no relatório):

1. **Quem recebe a APR de quem é desativado.** RN-417 manda a sequência da RN-415; RN-511 manda o delegado vigente, depois o gestor, e avisar o coordenador do grupo de aprovação. Vale a RN-511 para a ordem (é a regra da desativação) completada pela RN-415: delegado vigente que cobre a APR, gestor, aprovador substituto do item, coordenador do grupo padrão do item; na mudança, os gestores de mudança (RN-415 da spec 0009). O coordenador do grupo de aprovação é avisado no aplicativo.
2. **Substituto também com outras APR pendentes no nível.** RN-417 só cria a APR nova em "Qualquer um" e "Maioria" quando o nível fica sem pendente. Vale substituir sempre que houver substituto: o efeito do nível só roda numa decisão (`trg_aprovacoes_efeito`), e um cancelamento sozinho poderia deixar o nível decidido sem efeito (por exemplo, todas as outras rejeitadas em "Qualquer um"). Mantém o N do nível.
3. **Sem substituto.** RN-417 cancela de todo jeito. Vale: a APR continua pendente com a pessoa desativada e os administradores ativos são avisados ("APR0003310 ficou sem substituto"); cancelar pararia o nível para sempre.
4. **Confirmação no novo e-mail.** O painel (3.1) exige confirmação no novo endereço; o Auth Admin troca direto em `updateUserById` e não manda e-mail em `generateLink`. Vale: o link `email_change_new` gerado pelo Auth vai ao novo endereço pelo provedor de e-mail da instalação; o perfil só muda quando o Auth troca. Com "secure email change" ligado no projeto, o Auth pode exigir também o link do endereço atual: a verificar (PEND-060).
5. **Redefinir o MFA da própria conta.** RN-504 não diz. Vale: recusado; a própria pessoa troca ou remove o fator em `/meu-perfil/seguranca`, com as regras da RN-504.
6. **Reautenticar para redefinir o MFA.** O painel pede "[reautenticar]"; RN-504 pede `aal2` de quem executa. Vale `aal2` no banco; a reautenticação recente é da tela.
7. **Colunas do CSV.** RF-323 lista sete colunas; RN-513 lista outra ordem com `gestor_email`; o painel (3.1) fixa `nome;email;cargo;departamento;localidade;email_gestor;grupos;papeis`. Vale o painel (o mais específico), com o cabeçalho obrigatório e as colunas em qualquer ordem.
8. **Modo da conta na importação.** RN-513 diz "contas criadas por convite"; RF-322 deixa o convite desligado de fábrica. Vale RF-322: a importação usa o mesmo modo do cadastro manual (`instalacao.convites_ativos`).
9. **"Criar e atualizar".** O painel não diz o que muda em quem já existe. Vale: nome, cargo, departamento, localização e gestor; papéis e grupos de quem já existe só pela tela do usuário (RN-517: confirmação e último administrador).
10. **Papel amplo pela importação.** RN-517 pede confirmação para conceder `administrador` e `auditor`. Vale: a linha com um deles falha com `papel_amplo` sem a confirmação explícita da importação.
11. **Erro e gravação parcial.** O painel diz que nada é gravado enquanto houver erro, salvo "Importar só as linhas válidas"; RF-323 grava as válidas ao confirmar. Vale o painel: a ação recusa o arquivo com erro de prévia, a menos que `so_validas` venha marcado; erro que só o banco vê (e-mail já cadastrado) fica no relatório da linha.
12. **Fim do convite.** Painel e LGPD não têm categoria para o pedido de conta. Vale a categoria nova `convites_encerrados`, de 30 dias, apagando a linha (o nome e o cargo antigos continuam na trilha de `convites_usuario` até a retenção da auditoria; o e-mail e o telefone já ficavam fora dela).

## 9. Segurança

| Item | Decisão |
| --- | --- |
| **Superfície** | Cinco Server Actions; quatro RPCs públicas novas, só `authenticated`; nenhuma tabela nova |
| **Auth Admin** | Só em `lib/supabase/admin.ts`, montado pelo tique; nenhuma requisição de pessoa chega ao Auth Admin. A secret key nunca sai de `lib/env.ts` para outro lugar além do cliente do adaptador |
| **Autorização** | `exigirAdministracao` em toda ação (404 e trilha); o banco exige de novo o administrador ativo com MFA satisfeito, e `aal2` na redefinição do MFA |
| **Troca de e-mail** | O endereço só muda quando o Auth troca; o link é do Auth e vai só ao novo endereço; nem o link nem os endereços vão ao log ou à trilha |
| **Importação** | Limite de tamanho e de linhas no domínio e no banco (2.000); conteúdo nunca vai ao log; e-mail retido até confirmação |
| **Riscos residuais** | (1) comportamento real do Auth Admin (reenvio de convite, `email_exists`, "secure email change", fatores `@experimental`) a verificar num projeto (PEND-060); (2) o gatilho em `auth.users` depende do privilégio do dono das migrações no projeto hospedado (padrão documentado pelo Supabase, a verificar); (3) a sessão no Auth da pessoa desativada continua até expirar, como na 0011 |
| **Revisor humano (N3)** | pendente; o agente não preenche |

## 9b. Dados pessoais

Campo novo de pessoa: `pendencias_contas.novo_email` (finalidade: trocar o e-mail; apagado com a anonimização e quando a pessoa sai). O conteúdo do convite passa a ter prazo (`convites_encerrados`). A anonimização passa a limpar os ids de estrutura, o corte de sessões, os convites e as trocas pendentes (RF-V16).

## 10. Critérios de aceite

```
RF-V07 (RN-417, RN-511)
  DADO a APR0003310 pendente de Rodrigo, sem delegação, com Helena como gestora
  QUANDO o administrador desativa Rodrigo
  ENTÃO a APR0003310 vai a cancelada com "Aprovador desativado" e nasce outra APR para Helena, no mesmo nível, com prazo novo

RF-V07 (divergência 3)
  DADO a APR pendente de Rodrigo, sem delegação, sem gestor e sem substituto no item
  QUANDO o administrador desativa Rodrigo
  ENTÃO a APR continua pendente e os administradores recebem o aviso

RF-V08
  DADO Carla, com um e-mail já confirmado
  QUANDO o administrador pede a troca para um e-mail que já é de outra pessoa
  ENTÃO recebe "Já existe um usuário com este e-mail" e nada muda

RF-V09 (RN-504)
  DADO Rafael que perdeu o celular
  QUANDO o administrador, em aal1, redefine o MFA dele
  ENTÃO a ação é recusada; em aal2, as sessões de Rafael são cortadas e o pedido de remoção dos fatores vai à fila

RF-V10, RF-V12 (RF-323)
  DADO um CSV com 300 linhas, 4 com e-mail inválido
  QUANDO Marcos pede a prévia
  ENTÃO vê "296 válidas, 4 com erro" com o motivo de cada erro, e só as 296 são gravadas ao confirmar com "Importar só as linhas válidas"

RF-V10 (RF-323)
  DADO uma importação confirmada sem "enviar convites"
  QUANDO o tique roda
  ENTÃO nenhum pedido da importação é reservado até o administrador liberar

RF-V16 (PEND-064)
  DADO Paula com um convite cancelado e um departamento
  QUANDO a retenção ou o pedido do titular a anonimiza
  ENTÃO o perfil fica sem departamento e localização e nenhum convite guarda o nome ou o e-mail dela
```

## 11. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-V01 | RF-V12: leitor de CSV (aspas, BOM, CRLF, cabeçalho, limites, repetidos) e as frases da prévia e do relatório | Unitário | `tests/unit/administracao-importacao.test.ts` |
| CT-V02 | RF-V07 a RF-V09: o texto da troca de e-mail, o aviso do repasse e as entradas Zod | Unitário | `tests/unit/administracao-importacao.test.ts` |
| CT-V03 | RF-V07 a RF-V11, RF-V14: dados, casos de uso e Server Actions com o cliente simulado | Unitário | `tests/unit/administracao-contas.test.ts` |
| CT-V04 | RF-V01 a RF-V03, RF-V05: adaptador com o cliente do Auth simulado (convite, cadastro, conta existente, reenvio, banir, desbanir, troca de e-mail com e sem provedor, fatores, anonimização, Storage) | Unitário | `tests/unit/supabase-admin.test.ts` |
| CT-V05 | RF-V04: etapa `contas` com os quatro tipos | Unitário | `tests/unit/jobs-contas.test.ts` |
| CT-V06 | `lib/dominio/administracao` a 100% | Cobertura | `npm run test:cobertura` |
| CT-V07 | Banco: CNT01 em diante, cada regra como administrador (aal1 e aal2), agente e pela Data API (grants); repasse, troca, MFA, importação, retenção e anonimização | Ensaio de banco | `qa/banco/contas.sql` |
| CT-V08 | Prova 14: sem `20261212100300`, a anonimização deixa o convite com nome e e-mail e falham exatamente as CNT14 | Regressão de banco | `qa/banco/provar-regressao.sh` |
| CT-V09 | Adaptador num projeto hospedado: reenvio, `email_exists`, troca de e-mail, fatores, gatilho em `auth.users` | Integração (QA) | projeto Supabase, a verificar |

## 12. Impacto na documentação e no release

- Versão 0.11.0 no `package.json`, no `package-lock.json` e no CHANGELOG.
- `AGENTS.md`, `README.md`, `qa/banco/README.md`, `docs/manutencao.md`: contagens, Prova 14 e armadilhas.
- PEND-065: etapas `retencao` e `contas` em `docs/08-processos/operacao-e-runbooks.md` e `docs/10-system-design/observabilidade-e-operacao.md`.
- `docs/00-controle` (premissas a partir de P-100, divergências da seção 8, ADR 0037, pendências a partir de PEND-070, matriz): texto proposto no relatório, sem edição.

## 13. Evidências

Rodadas depois da junção com `origin/claude/vigilant-faraday-fp30fl` (protótipo e `docs/11-design` de outra frente).

| Conferência | Resultado |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm run build` (com as variáveis falsas da CI) | limpos |
| `npm test` | 63 arquivos, 976 testes, 0 falhas (40 novos da spec 0012: três arquivos novos e um caso em `jobs-contas.test.ts`) |
| `npm run test:cobertura` | 100% de linhas, ramos, funções e instruções nos domínios incluídos, inclusive `administracao` com o leitor de CSV |
| `npm run db:ensaio` | 43 migrações, 1639 verificações, 0 falhas (60 de `contas.sql`; `lgpd.sql` com treze categorias) |
| `npm run db:ensaio:regressao` | as catorze provas passam (a Prova 14 espera exatamente CNT14a a CNT14f) |
| Scanners da CI, `npm audit --omit=dev --audit-level=critical`, travessão em todo arquivo versionado | limpos (o `scan-doc-sync` é consultivo) |
| SQL do RB-14 | rodado no banco do ensaio (`rodar.sh --manter`): as duas consultas respondem |
| CT-V09 (adaptador num projeto hospedado, gatilho em `auth.users`, troca segura de e-mail) | a verificar (PEND-060) |

## 14. Questões em aberto

1. Aceitar as doze decisões da seção 8 (P-100 a P-103 propostas)?
2. Aceitar a ADR 0037 (adaptador do Auth Admin só no tique; troca de e-mail pelo link do Auth no provedor da instalação; o perfil segue o Auth por gatilho)?
3. O prazo de 30 dias da categoria `convites_encerrados` serve ao DPO?
4. A conferência do adaptador num projeto (PEND-060) continua aberta.

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1, P-050) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios na implementação

1. **Sem variável nova.** O pedido previa uma variável nova para a secret key; `SUPABASE_SECRET_KEY` já existe em `lib/env.ts`, no `.env.example` e na SD-066 desde a spec 0001, obrigatória. O adaptador a lê de `env`; nada foi duplicado.
2. **O caso CT-V02 mudou de arquivo.** As mensagens novas, o texto da troca de e-mail e as entradas Zod são provados em `tests/unit/administracao-importacao.test.ts`, junto do leitor, e não em `administracao-dominio.test.ts`: o arquivo da spec 0011 fica como estava.
3. **"Igual ao atual" decidido no caso de uso.** O banco recusa o e-mail inválido e o igual ao atual com o mesmo 22023; para dar a mensagem certa, o caso de uso lê a ficha e recusa o igual antes de chamar a RPC, e o 22023 do banco vira "Informe um e-mail válido.".
4. **Sem provedor de e-mail, a troca fica na fila.** Sem `EMAIL_PROVEDOR_CHAVE_API` e `EMAIL_REMETENTE_PADRAO`, o pedido `trocar_email` falha com `sem_provedor_de_email` e vai a `falhou` depois de cinco tentativas, como qualquer falha da fila (RB-14). O texto do e-mail é simples e fixo em `lib/dominio/administracao/contas.ts` até os modelos de mensagem (RF-340, spec 0013).
5. **Reenviar o convite também o libera.** `public.reenviar_convite` passou a gravar `envio_liberado = true`: o administrador que reenvia um convite retido da importação quer que ele saia.
6. **Treze categorias de retenção no ensaio da LGPD.** `qa/banco/lgpd.sql` contava doze categorias (LGP02a, LGP04k, LGP04l); com `convites_encerrados` são treze, e as três verificações foram atualizadas, sem mudar o que provam.
7. **Arquivo fora de UTF-8 é recusado.** O CSV salvo pelo Excel em Windows-1252 chega com U+FFFD no lugar dos acentos; o leitor recusa o arquivo com "O arquivo não está em UTF-8" em vez de gravar nomes corrompidos.
8. **Chave de idempotência pelo link.** O e-mail da troca usa o hash do link gerado como chave no provedor: um e-mail por link, e o pedido repetido com um link novo sai de novo. Se um segundo `generateLink` invalida o primeiro está a verificar (PEND-060).
9. **A ação lê o arquivo até o teto mais um byte.** `previaDaImportacao` e `importarUsuarios` recebem o `File` no campo `arquivo` e o leem com `slice(0, 512 KiB + 1)`: o arquivo maior é recusado pelo domínio com a mensagem de tamanho, sem ler o resto. O limite do corpo da Server Action (1 MB) continua o teto de fora.

## Rastreabilidade com os requisitos de produto

Liga os requisitos locais desta spec aos RF de `docs/02-requisitos/requisitos-funcionais.md`, só os do MVP. Um RF de produto por linha; `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê só as colunas "RF de produto" e "Cobertura".

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-V01 a RF-V04, RF-V07, RF-V08 | RF-321 | parcial (servidor; tela pendente) | Conta criada, banida e desbanida pelo adaptador; troca de e-mail com confirmação no novo endereço; repasse das aprovações. Comportamento do Auth a verificar num projeto. |
| RF-V01, RF-V02 | RF-322 | parcial (servidor; tela pendente) | Convite e link de definição de senha pelo Auth; reenvio idempotente. |
| RF-V10 a RF-V14 | RF-323 | parcial (servidor; tela pendente) | Leitor e prévia no domínio, gravação linha a linha no banco, envio retido até liberar. |
| RF-V09 | RF-347 | parcial (servidor; tela pendente) | Redefinição do MFA pelo administrador em aal2 (RN-504); a configuração da política segue da spec 0003. |
| RF-V15, RF-V16, RF-V05 | RF-352 | parcial | Anonimização completa no banco e no Auth (a verificar); prazo do convite. |
