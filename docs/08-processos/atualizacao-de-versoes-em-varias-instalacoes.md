# Atualização de versões em várias instalações

Este documento define como uma versão nova do FeedSM chega a todas as instalações sem que elas divirjam entre si (R-007). Como o produto é single-tenant (D-022), cada empresa tem projeto Vercel, projeto Supabase e banco próprios: uma release não é um deploy, são N deploys e N migrações, cada um com backup, alvo nomeado e caminho de volta. O documento cobre o modelo de distribuição do código (com a comparação das duas opções e a recomendação), o versionamento semântico, os canais estável e de pré-lançamento, o inventário de instalações, a ordem de rollout, as migrações expandir, migrar e contrair aplicadas por instalação antes da promoção (R10 da skill), a verificação pós-deploy, o rollback, a comunicação ao cliente, a janela de manutenção e o tratamento de customização por cliente.

Fase: todo o procedimento é **MVP**, porque a primeira instalação de cliente já convive com a instalação de demonstração. A automação do rollout (seção 6.3) é **Fase 2**.

## 1. Convenções

| Item | Convenção |
| --- | --- |
| Identificadores | `AT-nn` para regras deste documento. Prefixo local, sem faixa no README (ver relatório da Fase 1). |
| Instalações de exemplo | `demo` (demonstração), `metalpar` (piloto, Supabase Free), `agrosul` (produção, Supabase Pro), `transvale` (produção, Supabase Pro). |
| Fontes | "Conferido": documentação oficial lida em 2026-12-05, com URL. "Segundo a skill": conferido pela skill `development-pattern-for-web-apps`. "A verificar": não conferido. |

## 2. Modelo de distribuição do código

### 2.1 As duas opções

**Opção 1: repositório upstream mais um repositório por instalação.** O fornecedor mantém o repositório privado `feedsm` (upstream), onde todo desenvolvimento acontece e de onde saem as tags de versão. Cada instalação tem um repositório privado próprio (`feedsm-metalpar`, `feedsm-agrosul`), criado do template, que é um **espelho de distribuição**: não recebe commits próprios, só avança o `main` por fast-forward até uma tag do upstream. O projeto Vercel da instalação está ligado ao repositório da instalação.

**Opção 2: um repositório para todas, projetos Vercel distintos.** Todas as instalações apontam para o mesmo repositório `feedsm`. Cada projeto Vercel (em contas diferentes, por D-022) tem o seu banco e as suas variáveis.

### 2.2 Comparação contra as restrições do FeedSM

| Restrição | Opção 1: upstream e espelho por instalação | Opção 2: repositório único |
| --- | --- | --- |
| Migração aplicada **por instalação, antes** da promoção daquela instalação (R10) | Natural: a pessoa aplica a migração na instalação X e só então avança o `main` de X. Nada acontece nas outras | Um merge em `main` dispara deploy de produção em **todos** os projetos ao mesmo tempo, antes de as migrações terem sido aplicadas em cada banco. Só funciona desligando a atribuição automática de produção em cada projeto e promovendo à mão, o que é fácil de esquecer |
| Ordem de rollout demo, piloto, demais | Cada espelho avança quando chega a vez dele | Exige o controle manual acima, ou um branch de produção por instalação (o que recria a Opção 1 dentro de um repositório só) |
| Contas Vercel distintas (D-022) e conta do cliente (L-006, Modelo A) | O espelho pode morar na organização GitHub do cliente; a conta Vercel do cliente só precisa enxergar o repositório dele | A conta Vercel de cada cliente precisaria acessar o repositório privado do fornecedor. Se a integração Git da Vercel permite isso entre contas e organizações diferentes está a verificar em vercel.com/docs/git/vercel-for-github; mesmo que permita, dá a cada cliente visibilidade sobre o repositório de todos |
| Rollback de uma instalação sem afetar as outras | Sim | Sim (o rollback é por projeto), mas o próximo merge atinge todas |
| Saber qual versão cada instalação roda | O `main` do espelho aponta para uma tag; o inventário confirma | Depende do deploy promovido em cada projeto; a tag do repositório não diz nada |
| Custo de operação | Um repositório a mais por instalação; um comando por atualização | Menos repositórios, mais disciplina manual a cada release |
| Risco de customização por fork | Existe se alguém commitar no espelho; barrado pela regra AT-03 e pelo `--ff-only` | Baixo |

### 2.3 Recomendação (AT-01)

**Opção 1**, com o espelho tratado como artefato de distribuição. Motivo: é a única que respeita, sem disciplina extra, as três restrições juntas (migração por instalação antes da promoção, ordem de rollout, contas separadas). A variante "repositório único com um branch de produção por instalação" é aceitável **só** no Modelo B de L-006 (todas as instalações no time Vercel do fornecedor) e fica como alternativa registrada.

Regras do espelho:

| ID | Regra |
| --- | --- |
| AT-02 | O espelho tem o remoto `upstream` apontando para `feedsm` e só recebe atualizações por `git merge --ff-only <tag>`. |
| AT-03 | Nenhum commit próprio no espelho. Se o `--ff-only` falha, alguém commitou: é incidente de processo, não se resolve com merge. |
| AT-04 | Proteção de branch no `main` do espelho: push só pelos operadores do fornecedor (ou do cliente, no Modelo A), sem force push. Configuração a verificar em docs.github.com/repositories/configuring-branches-and-merges-in-your-repository. |
| AT-05 | O espelho é privado, como o upstream (D-001, R2). |

```bash
# Atualizar o espelho da instalação metalpar para a 1.5.0 (depois da migração, seção 6)
git clone git@github.com:SUA-ORG/feedsm-metalpar.git && cd feedsm-metalpar
git remote add upstream git@github.com:SUA-ORG/feedsm.git     # uma vez
git fetch upstream --tags
git merge --ff-only v1.5.0                                     # falha se houver commit próprio
git push origin main                                           # dispara o deploy de produção da Vercel
```

## 3. Versionamento semântico e canais

### 3.1 SemVer em termos de instalação (AT-06)

Segue a skill (release-e-deploy, seção 1): a versão é para quem usa e para quem opera.

| Nível | Quando, no FeedSM | Exemplo |
| --- | --- | --- |
| MAJOR | Migração de contração (remove coluna ou tabela); variável de ambiente obrigatória nova; mudança de URL existente; correção de segurança que exige ação do cliente | `2.0.0`: remove `incidentes.servico_texto` |
| MINOR | Funcionalidade nova compatível; migração aditiva (expandir) ou de dados (migrar) | `1.5.0`: copia o serviço afetado para o catálogo de serviços |
| PATCH | Correção sem mudança de comportamento esperado e sem migração destrutiva | `1.4.2`: corrige cálculo de SLA em feriado móvel |

A versão vive no `package.json` e aparece no rodapé e em Administração, Sobre. A versão do banco é a última linha de `supabase_migrations.schema_migrations`.

### 3.2 Canais (AT-07)

| Canal | Tag | Quem recebe | Critério para sair |
| --- | --- | --- | --- |
| Pré-lançamento | `v1.5.0-rc.1`, `v1.5.0-rc.2` | Projeto de desenvolvimento do fornecedor e instalação `demo` | Roteiro de QA verde (R11), 48 horas na demo sem defeito crítico, revisão humana (D-008) |
| Estável | `v1.5.0` | Pilotos e depois demais instalações | Último `rc` aprovado mais um único commit que só troca a versão no `package.json` e data o CHANGELOG (a versão exibida sai do `package.json`, por isso não pode ser o mesmo commit do `rc`); nenhuma outra mudança de código entre o `rc` e a estável |

Instalação de cliente **nunca** recebe tag de pré-lançamento. Correção urgente de segurança (PATCH) pode pular as 48 horas na demo, com registro no CHANGELOG e aprovação explícita do Product Owner.

## 4. Inventário de instalações (AT-08)

Fonte única de "onde está cada coisa". Mora no repositório privado de operação do fornecedor (`feedsm-operacao`), nunca no repositório do produto: contém nomes de clientes e refs de projeto. Não contém segredos.

| Campo | Exemplo | Atualizado quando |
| --- | --- | --- |
| Slug | `metalpar` | Provisionamento |
| Empresa | Metalúrgica Paranaense S.A. | Provisionamento |
| Modelo de conta (L-006) | fornecedor | Provisionamento |
| Projeto Vercel e time | `feedsm-metalpar`, `SEU-TIME-VERCEL` | Provisionamento |
| Repositório espelho | `SUA-ORG/feedsm-metalpar` | Provisionamento |
| Ref do projeto Supabase | `SEU-PROJECT-REF` | Provisionamento |
| Plano Supabase e região | Free, `sa-east-1` (a verificar) | Mudança de plano |
| Plano Vercel | Pro | Mudança de plano |
| Domínio | `servicos.metalpar.com.br` | Provisionamento |
| Versão atual | `1.4.2` | Cada atualização |
| Data da atualização | 2026-11-30 | Cada atualização |
| Última migração aplicada | `20261128140000_sla_feriado_movel` | Cada atualização |
| Deploy de produção anterior (para rollback) | URL do deploy da `1.4.1` | Cada atualização |
| Último backup verificado | 2026-12-04 (dump diário) | Diário (automático) |
| Último ensaio de restauração | 2026-10-15, 14 min | Trimestral |
| Janela de manutenção combinada | Domingo, 07h às 09h | Contrato |
| Contato técnico do cliente | Renata Moura, `usuario@example.com` | Contrato |
| Onda de rollout | 2 (piloto) | Classificação |

Exemplo do estado em 2026-12-05:

| Slug | Onda | Plano Supabase | Versão | Última migração | Atualizada em |
| --- | --- | --- | --- | --- | --- |
| `demo` | 1 | Free | 1.5.0-rc.2 | `20261202100000_servico_catalogo_migrar` | 2026-12-03 |
| `metalpar` | 2 | Free | 1.4.2 | `20261128140000_sla_feriado_movel` | 2026-11-30 |
| `agrosul` | 3 | Pro | 1.4.2 | `20261128140000_sla_feriado_movel` | 2026-12-01 |
| `transvale` | 3 | Pro | 1.4.1 | `20261110090000_servico_catalogo_expandir` | 2026-11-12 |

Regra AT-09: o inventário é conferido contra a realidade a cada rollout (`supabase migration list --remote=<ref>` e a versão no rodapé). Divergência abre um INC na instalação interna do fornecedor.

## 5. Ordem de rollout (AT-10)

```mermaid
flowchart LR
    A["Tag v1.5.0-rc.N"] --> B["Onda 0: projeto de desenvolvimento do fornecedor"]
    B --> C["Onda 1: demo, 48 h de observação"]
    C --> D["Tag estável v1.5.0"]
    D --> E["Onda 2: pilotos, 3 dias úteis de observação"]
    E --> F["Onda 3: demais instalações, uma por vez ou em lotes de 3"]
    F --> G["Inventário atualizado e release encerrada"]
```

| Onda | Instalações | Observação antes da próxima | Critério de parada |
| --- | --- | --- | --- |
| 0 | Desenvolvimento do fornecedor | Roteiro de QA completo | Qualquer defeito crítico |
| 1 | `demo` | 48 h | Defeito crítico, erro novo no log de runtime, job de SLA parado |
| 2 | Pilotos (`metalpar`) | 3 dias úteis | Mesmo critério, mais reclamação de usuário classificada como regressão |
| 3 | Demais (`agrosul`, `transvale`) | 1 dia útil entre lotes | Mesmo critério |

Uma parada interrompe o rollout inteiro: nenhuma instalação nova recebe a versão até a correção virar PATCH e recomeçar da onda 1.

## 6. Procedimento por instalação

### 6.1 Sequência (AT-11)

Para cada instalação, na janela combinada, com o alvo nomeado e o "sim" do Product Owner (portão de produção da skill):

```bash
# 0. Alvo, copiado do inventário
SLUG=metalpar
REF=SEU-PROJECT-REF-DA-METALPAR
VERSAO=1.5.0

# 1. Ponto de restauração: três dumps, fora do Git (pasta backups/ ignorada), depois levados ao armazenamento de backup
npx supabase db dump --remote=$REF -f backups/$SLUG-antes-$VERSAO-papeis.sql --role-only
npx supabase db dump --remote=$REF -f backups/$SLUG-antes-$VERSAO-schema.sql
npx supabase db dump --remote=$REF -f backups/$SLUG-antes-$VERSAO-dados.sql --data-only --use-copy

# 2. O que vai rodar
npx supabase migration list --remote=$REF
npx supabase db push --remote=$REF --dry-run

# 3. Aplicar: o CLI pede confirmação, a pessoa lê e responde no terminal dela (nunca --yes)
npx supabase db push --remote=$REF

# 4. Só agora o código: espelho avança até a tag (seção 2.3), a Vercel implanta produção
#    (no repositório espelho)  git fetch upstream --tags && git merge --ff-only v$VERSAO && git push origin main

# 5. Verificação pós-deploy (seção 8) e atualização do inventário
```

Os comandos e flags do CLI do Supabase 3.x (`--remote=<ref>`, `--dry-run`, `--data-only --use-copy`, `--role-only`): segundo a skill, conferidos com `--help` em `supabase` 3.4.0. Em instalação Pro, o backup diário soma mas não substitui os dumps: ele pode ter até 24 horas (backup diário com 7 dias de retenção no Pro, conferido em supabase.com/docs/guides/platform/backups). Os dumps cobrem só o banco; anexos no Storage não entram (mesma página).

Por que a migração pode vir antes do código: toda migração é compatível com o código da versão anterior (R10). Entre o passo 3 e o passo 4, a instalação roda a versão antiga sobre o schema novo sem quebrar.

### 6.2 Variável de ambiente nova

Release que exige variável nova (sempre MAJOR, se obrigatória): a variável é cadastrada em Production de cada instalação **antes** do passo 4. Sem ela, o `prebuild` com `lib/env.ts` derruba o build daquela instalação e nomeia a variável (R9); a produção continua no deploy anterior. A lista de variáveis novas vem no CHANGELOG, seção "Requisitos".

### 6.3 Automação (Fase 2)

Script `scripts/atualizar-instalacao.ts` no repositório de operação: lê o inventário, imprime o bloco da seção 6.1 com os valores preenchidos, confere o resultado de cada passo (`migration list` com Local igual a Remote, versão no rodapé via `curl` na rota pública de saúde) e grava o inventário. O passo 3 continua sendo executado pela pessoa: o script para e espera.

## 7. Migrações expandir, migrar e contrair em várias instalações

### 7.1 Exemplo: serviço afetado de texto livre para catálogo de serviços

| Release | Fase | Migração | Código |
| --- | --- | --- | --- |
| `1.4.0` | Expandir | `20261110090000_servico_catalogo_expandir.sql`: cria `servicos` (com RLS, grants e políticas no mesmo arquivo) e a coluna `incidentes.servico_id` nula | Escreve em `servico_texto` e em `servico_id`; lê `servico_id` com retorno para o texto |
| `1.5.0` | Migrar | `20261202100000_servico_catalogo_migrar.sql`: cria um serviço para cada texto distinto e preenche `servico_id` em lotes | Lê e escreve só `servico_id` |
| `2.0.0` | Contrair | `20270115090000_servico_texto_contrair.sql`: remove `incidentes.servico_texto` | Nenhuma mudança: já não usava |

Nomes de tabelas e colunas ilustrativos; os reais vêm de `05-dados/modelo-de-dados.md`.

### 7.2 Regras para várias instalações

| ID | Regra | Por quê |
| --- | --- | --- |
| AT-12 | Cada instalação aplica as migrações de uma versão **antes** de receber o código dessa versão, na própria janela. | R10: o deploy de uma instalação não pode depender de migração que ainda não rodou no banco dela. |
| AT-13 | Nenhuma instalação pula um release de "migrar" para chegar a um "contrair". Uma instalação na `1.4.x` sobe para a `1.5.x`, observa um ciclo, e só então para a `2.0.0`. | Se `transvale` (na `1.4.1`) recebesse a `2.0.0` de uma vez, o `db push` aplicaria migrar e contrair juntos, e o código `1.4.1`, ainda no ar até o passo 4, escreveria em `servico_texto`, que acabou de deixar de existir. |
| AT-14 | Se uma instalação precisar pular (cliente parado há meses), a atualização é feita em janela de manutenção com o aviso de indisponibilidade ligado (seção 10), aplicando versão por versão. | Rollback seguro deixa de existir entre os saltos. |
| AT-15 | O release de "contrair" só é publicado como estável quando **todas** as instalações do inventário estão no release de "migrar" ou além. | O inventário é que diz se a contração é segura em todo lugar. |
| AT-16 | O CHANGELOG de toda versão MAJOR diz até qual versão o rollback é seguro. | Skill, release-e-deploy, seção 6. |
| AT-17 | Arquivo de migração já aplicado em qualquer instalação nunca é editado: correção é migração nova. | O CLI compara só o número da versão, não o conteúdo (segundo a skill); editar faria as instalações divergirem em silêncio. |

Estado do exemplo, em 2026-12-05: `transvale` está na `1.4.1` (expandir aplicado). A `2.0.0` não pode virar estável até `transvale` chegar à `1.5.x` (AT-15).

## 8. Verificação pós-deploy (AT-18)

Para cada instalação, logo depois do passo 4:

| # | Verificação | Como | Esperado |
| --- | --- | --- | --- |
| 1 | Deploy de produção concluído | Painel ou `vercel inspect <url>` | Estado pronto, domínio da instalação apontando para ele |
| 2 | Versão no rodapé | Abrir a página de login | `1.5.0` |
| 3 | Banco na migração esperada | `npx supabase migration list --remote=$REF` | Local igual a Remote |
| 4 | Login e área logada | Usuário de verificação da instalação (não administrador real) | Entra sem erro |
| 5 | Fluxo crítico | Abrir INC pelo portal, criar nota privada e nota pública, conferir o feed do solicitante | Nota privada não aparece para o solicitante (R-001) |
| 6 | Agendamento (`tique` e `pg_cron`) | `execucoes_job` com `tique` e `sla` em `ok` no último minuto; relógio de SLA de um registro aberto avançou; `fila_envios` sem itens `pendente` há mais de 5 minutos | RB-04 e RB-05 de [operacao-e-runbooks.md](operacao-e-runbooks.md) como referência |
| 7 | Erros de runtime | `vercel logs --deployment <url>` (projeto de time; flags a conferir com `--help` na versão em uso) | Nenhum erro novo em 30 minutos |
| 8 | Cabeçalhos de segurança | `curl -I https://servicos.metalpar.com.br` | Cabeçalhos presentes |
| 9 | Inventário | Atualizar versão, data, última migração, deploy anterior | Linha atualizada |

> **Dado** a instalação `metalpar` atualizada para a `1.5.0`,
> **Quando** o operador conclui a verificação pós-deploy,
> **Então** o rodapé mostra `1.5.0`, `migration list --remote` mostra `20261202100000_servico_catalogo_migrar` em Local e Remote, e o inventário registra a URL do deploy da `1.4.2` como caminho de volta.

## 9. Rollback (AT-19)

O rollback da Vercel aponta o domínio de volta para um deploy anterior, sem rebuild, em segundos; no Hobby só volta ao deploy de produção imediatamente anterior (conferido em vercel.com/docs/deployments/rollback-production-deployment e vercel.com/docs/cli/rollback). Ele **volta o código, não o banco**. Depois de um rollback, a atribuição automática do domínio de produção fica desligada até alguém promover um deploy: `vercel promote` desfaz e religa (conferido em vercel.com/docs/instant-rollback). No modelo de espelho isso significa que um push novo no `main` do espelho não entra no ar sozinho depois de um rollback.

```bash
vercel rollback https://URL-DO-DEPLOY-ANTERIOR-DO-INVENTARIO.vercel.app
vercel rollback status                       # confere a conclusão (conferido em vercel.com/docs/deployments/rollback-production-deployment)
```

| Situação | Ação no banco |
| --- | --- |
| Release era "expandir" ou "migrar" (compatível com a anterior) | Nada. O código anterior funciona com o schema novo (R10). |
| Release era "contrair" e o rollback é para a versão imediatamente anterior | Nada, se o CHANGELOG diz que é seguro (AT-16). |
| Rollback para antes do "contrair" | Não é rollback de código: é restauração. Corrigir para a frente com PATCH é a primeira opção; restaurar os dumps do passo 1 é o último recurso, com aviso ao cliente sobre dados perdidos (RB-03). |

Depois do rollback: espelho continua na tag nova, mas o deploy ativo é o anterior. Registrar no inventário "versão ativa 1.4.2 (rollback), espelho em 1.5.0", abrir INC interno, e só promover de novo depois do PATCH.

> **Dado** a `agrosul` na `1.5.0` com erro no carrinho,
> **Quando** o operador roda `vercel rollback` para o deploy da `1.4.2` registrado no inventário,
> **Então** o rodapé volta a `1.4.2`, o carrinho funciona com o schema da `1.5.0`, e o próximo push no espelho não é implantado em produção até um `vercel promote`.

## 10. Comunicação ao cliente e janela de manutenção

### 10.1 Janela (AT-20)

| Tipo de release | Precisa de janela? | Aviso prévio |
| --- | --- | --- |
| PATCH sem migração | Não; aplicada em horário comercial de baixo uso | Nota no CHANGELOG visível em Administração, Sobre |
| MINOR com migração aditiva | Sim, a janela combinada (ex.: domingo 07h às 09h), sem indisponibilidade esperada | 5 dias úteis |
| MAJOR, ou migração com tempo medido acima de 30 segundos no ensaio | Sim, com aviso de indisponibilidade no portal | 10 dias úteis |
| Correção de segurança urgente | Janela extraordinária | O mais cedo possível, com a urgência nomeada |

Indisponibilidade planejada: o administrador da instalação (ou o operador) liga o aviso de manutenção do portal (RF-001 a RF-049); restauração de backup deixa o projeto inacessível durante o processo (conferido em supabase.com/docs/guides/platform/backups).

### 10.2 Mensagens

| Momento | Para quem | Canal | Conteúdo mínimo |
| --- | --- | --- | --- |
| Aviso prévio | Contato técnico e administradores da instalação | E-mail e notificação no app | Versão, data e horário da janela, o que muda (resumo do CHANGELOG), se haverá indisponibilidade, ação exigida do cliente |
| Início | Mesmos | E-mail | "Iniciamos a atualização para a 1.5.0 às 07:02" |
| Fim | Mesmos | E-mail | "Atualização concluída às 07:41. Versão 1.5.0. Nenhuma ação necessária." |
| Rollback | Mesmos, mais os usuários afetados se houve impacto | E-mail e aviso no portal | O que aconteceu, versão ativa, próximo passo e prazo |
| Correção de segurança | Contato técnico | E-mail | Falha nomeada, gravidade, urgência de atualizar (skill: falha de segurança corrigida é nomeada no CHANGELOG) |

Modelo de aviso prévio:

> Assunto: [FeedSM Metalpar] Atualização para a versão 1.5.0 em 20/12/2026, das 07h às 09h
>
> Olá, Renata. No domingo, 20/12/2026, entre 07h e 09h (horário de Brasília), vamos atualizar o FeedSM da Metalpar para a versão 1.5.0. Não esperamos indisponibilidade. O que muda: o campo "Serviço afetado" dos incidentes passa a usar o catálogo de serviços, preenchido automaticamente a partir dos valores atuais. Nenhuma ação é necessária da sua parte. Se preferir outra data, responda até quarta-feira.

## 11. Customização por cliente (AT-21)

**Regra:** cliente se diferencia **só por configuração**: variáveis de ambiente e configurações no banco feitas pelo administrador. Nunca por fork ou commit no espelho (AT-03).

O que é configurável no MVP (resumo; detalhes em RF-320 a RF-369): marca, cores e logotipo por portal; portais, catálogo, formulários de variáveis e modelos de tarefas; grupos, papéis atribuídos e acessos por tipo de registro; rótulos de estado e motivos de espera (P-002); definições de SLA e calendários (D-007); regras de notificação; origens de integração e predefinições; página inicial padrão.

Por que nunca fork de código:

| Motivo | Consequência de um fork |
| --- | --- |
| R-007 (divergência entre instalações) | Cada fork vira um produto à parte; o `merge --ff-only` deixa de funcionar e cada release passa a exigir resolução de conflito por cliente |
| R10 e AT-17 | Uma migração própria num fork cria um histórico de schema que nenhuma outra instalação tem; a próxima migração do upstream pode colidir no número ou no objeto |
| Segurança (P-001, N3) | Código de cliente não passa pelo squad, pela revisão humana nem pelos scanners da release |
| Custo | O tempo de atualização cresce com o número de clientes, em vez de ficar constante |

Pedido de customização que a configuração não atende: vira item do backlog do produto (`01-produto/roadmap-e-backlog.md`), generalizado para servir a qualquer cliente e entregue como configuração desligada por padrão. Exemplo: "a Agrosul quer o campo Fazenda no incidente" vira "campos adicionais configuráveis por tipo de registro" (Fase 2), não uma coluna `fazenda` no fork da Agrosul.

> **Dado** o espelho `feedsm-agrosul` com um commit que não existe no upstream,
> **Quando** o operador executa `git merge --ff-only v1.5.0`,
> **Então** o merge falha, a atualização da `agrosul` é suspensa e um INC interno registra "commit próprio no espelho" para análise.

## 12. Dependências deste documento

| Assunto | Documento | O que conferir |
| --- | --- | --- |
| Modelo de conta e acesso do fornecedor | L-006 | Seção 2.2 e acesso aos espelhos no Modelo A |
| Aviso de manutenção no portal | RF-001 a RF-049 | Seção 10.1 |
| Lista do que é configurável | RF-320 a RF-369 | Seção 11 |
| Rota pública de saúde para a automação | `02-requisitos/requisitos-nao-funcionais.md` | Seção 6.3 |
| Tabelas reais do exemplo de migração | `05-dados/modelo-de-dados.md` | Seção 7.1 |
