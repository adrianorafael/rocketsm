# Revisão de segurança da 0.23.0, da 0.23.1 e da 0.24.0

Revisor: agente de segurança do squad, sem participação na escrita das três versões (R19). Data: 2026-12-22. Nível do projeto: N3 (P-001).

Objeto:

- **0.23.0:** `git diff 3aa7b7e 5666b00`, a spec 0023 (console do atendimento), com a emenda do G1 (`docs/09-seguranca/revisao-spec-0023.md`);
- **0.23.1:** `git diff 9b71a1e dba59a6`, as correções de R0220-01 a R0220-04;
- **0.24.0:** commit `6773f18`, a entrega A da spec 0028 (central de aprovações), com o parecer `docs/09-seguranca/revisao-spec-0028.md` (condições C1 a C8).

Os ids são R0231-nn (também os da 0.24.0). Nada rodou contra Supabase ou Vercel reais. O que se diz sobre o Postgres foi executado num Postgres 16 local, com os stubs do ensaio, salvo onde está escrito "lido". O comportamento num projeto hospedado continua **a verificar** (R4).

## 1. Veredito

**0.23.0: não segue ao portão de release até corrigir o R0231-01.** É um defeito introduzido por esta versão que apaga, sem aviso, o que outra pessoa gravou. A autorização das leituras e das ações resistiu. Independentemente deste parecer, a PEND-421 (alta, já registrada) continua sendo condição para grupos grandes.

**0.23.1: segue ao portão de release.** R0220-01 a R0220-04 estão fechados. Sem achado.

**0.24.0: a entrega A segue ao portão de release.** Só há achados baixos. A versão 0.24.0 contém o código da 0.23.0, então ela só vai a release com o R0231-01 corrigido.

| Severidade | Quantidade | Ids | Bloqueia |
| --- | --- | --- | --- |
| Crítica ou alta | 0 | | |
| Média | 1 | R0231-01 | sim (0.23.0) |
| Baixa | 7 | R0231-02 a R0231-08 | não |

| Versão | Achados |
| --- | --- |
| 0.23.0 | R0231-01 a R0231-05 e R0231-08 |
| 0.23.1 | nenhum |
| 0.24.0 | R0231-06 e R0231-07 |

### Condições do G1 da spec 0023

| Condição | Situação |
| --- | --- |
| G0023-01 (categoria sensível) | Cumprida na RPC e na lista (ATD08b, Prova 119). A porta da tabela fica aberta (R0231-04) |
| G0023-02 (barreiras com prova) | Cumprida (Provas 120 a 123). Outras guardas não têm verificação (R0231-05) |
| G0023-03 (assumir e grupo pai) | Cumprida (ATD07) |
| G0023-04 (guarda no layout e telas de recusa) | **Parcial:** `not-found.tsx` do grupo não existe (R0231-03) |
| G0023-05 (trilha do sensível) | Cumprida por pendência (PEND-378) |
| G0023-06 (quem lê sem o interno) | **Parcial:** link e texto divergem da emenda (R0231-02) |
| G0023-07 e G0023-08 | Cumpridas (lidas) |
| G0023-09 a G0023-13 e G0023-16 | Cumpridas nos pontos lidos e nas verificações do ensaio |
| G0023-14 e G0023-15 | Não conferidas item a item |
| G0023-17 (custo do resumo) | Meta não atendida, registrada (PEND-421) |

### Condições do G1 da spec 0028 (entrega A)

| Condição | Situação |
| --- | --- |
| C1 (o que a pessoa delegada lê) | Cumprida (ARA02, ARA03, Provas 212 e 223 a 224) |
| C2 (ordem das travas) | Cumprida como a emenda E2 descreve (ARA15, Prova 225), com o resíduo do R0231-07 |
| C3 (segundo fator, foco, contratos) | Cumprida (ARA01 por função, Prova 211; o foco vai ao título, lido). Ver R0231-06 |
| C4 (texto sobre o que o titular lê) | Cumprida (P-540) |
| C5 a C7 | Não se aplicam (entregas B e C) |
| C8 (ajustes baixos) | É das entregas B e C; PEND-550 e PEND-552 já registram parte |

## 2. O que foi rodado

| O quê | Resultado |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npx vitest run`, `npm run scan` (`6773f18`) | saída 0 nos quatro (104 arquivos, 2077 testes) |
| `npm run db:ensaio` em `dba59a6` | 2724 de 2724 (bateria 479 de 479) |
| `npm run db:ensaio` em `6773f18` | 2765 de 2765 |
| Provas 104 a 106, 115 a 123, 210 a 214, 223 a 227 e 300 a 309, na árvore `6773f18` | 32 de 32 pegaram o furo |
| `npm run db:ensaio:regressao` inteira | **não rodada** |
| 404 do console no navegador (`6773f18`) | dois `<main>` (R0231-03) |
| e2e só do console (`dba59a6`) | 475 verificações; a falha da primeira execução era do seletor que eu mesmo acrescentei, e a segunda teve a instabilidade do R0231-08 |
| e2e só das aprovações (`6773f18`) | 236 verificações, 0 falha |
| e2e só da spec 0025 (`6773f18`) | 790 verificações, 1 falha: o erro 419 do React na busca, já registrado (PEND-435 e PEND-554) |
| e2e inteiro | **não rodado** |
| `urlSegura` com as variantes de caminho | seção 6 |
| Sabotagens próprias (ensaio inteiro em cada uma) | seção 4 |

As execuções do e2e em `6773f18` rodaram numa cópia do commit, com as portas trocadas, porque as portas fixas estavam ocupadas por outras execuções.

Nenhuma migração existente foi editada ou apagada entre `3aa7b7e` e `6773f18`. Pela busca dos nomes de arquivo no `provar-regressao.sh`, nenhuma prova antiga sabota ou remove os arquivos com as cópias anteriores das cinco funções que a 0.24.0 recria (`cabecalho_requisicao`, `resumo_tarefas_irmas`, `decidir_aprovacao`, `minhas_aprovacoes` e `decidir_aprovacao_pelo_chat`), então nenhuma prova antiga passa a mentir por causa das cópias novas.

## 3. Achados

### R0231-01 (média, 0.23.0): depois do conflito de versão, o segundo "Salvar" apaga a mudança da outra pessoa

`components/atendimento/detalhes-do-incidente.tsx`. O formulário usa `defaultValue` e continua montado depois do conflito. A recusa chama `router.refresh()`, que troca `dados.versao`, mas os campos guardam os valores de quando a edição começou, inclusive os que a pessoa nunca tocou. O segundo envio manda os cinco campos (título, descrição, categoria, serviço e sistema) com a versão nova.

**Executado no Supabase falso, pelo navegador:**

1. Rafaela abre "Editar" no INC0004512 e muda só o "Sistema afetado".
2. Outra sessão muda o título para "Titulo corrigido pela Joana" e a descrição.
3. Rafaela salva: recusa, com a faixa "INC0004512 foi alterado por Joana Prado às HH:MM. Confira e tente de novo."
4. Rafaela salva de novo: grava. O título volta a "Impressora do 3º andar não imprime" e a descrição volta à antiga.

No banco real, pela leitura: `classificar` (`lib/casos-de-uso/atendimento/gravacoes.ts`) só usa a releitura para decidir o que mudou, e `public.classificar_registro` grava os cinco campos recebidos quando a versão confere.

Rafaela não tem como "conferir": o modo de edição esconde os valores relidos. O conflito de versão (RN-018) existe para impedir esta perda, e aqui ele só a adia em um clique. A linha do tempo não mostra a classificação.

**Correção proposta:** guardar os valores do começo da edição e, depois do conflito, atualizar no formulário os campos que a pessoa não tocou, mostrando ao lado o valor atual dos que ela tocou. Acrescentar ao CT-Q14 o segundo "Salvar", conferindo que o que a outra sessão gravou continua lá. O e2e atual só confere que o texto digitado fica.

### R0231-02 (baixa, 0.23.0): "Ir para o portal" volta ao console

`app/(atendimento)/incidentes/[numero]/page.tsx`, ramo de quem lê sem o atendimento interno. O botão aparece sempre e aponta para `rota('inicio')`. Quem chega a essa tela passou pela guarda do console, ou seja, tem papel de atendimento, e `app/page.tsx` redireciona essas pessoas para `/atendimento`. O link nunca leva ao portal (lido; o redirecionamento de `/` para `/atendimento` é conferido pelo e2e).

A emenda (G0023-06) pede o link "Ver no portal" só quando a pessoa é solicitante. A tela também diz "Acompanhe o seu pedido pelo portal." a quem não pediu nada. Não está nos "Desvios" da spec.

**Correção proposta:** mostrar o link só com `ehSolicitante`, apontando para o portal de entrada (`lerPortalDeEntrada`), e tirar a frase para os demais.

### R0231-03 (baixa, 0.23.0): falta o `not-found.tsx` do console, e o 404 tem dois `<main>`

A emenda G0023-04 diz que o 404 do registro invisível vale `app/(atendimento)/not-found.tsx`, sem `<main>` (a moldura já tem um), com "Voltar para a fila". O arquivo não existe.

Executado no navegador, em `/incidentes/INC9999999`: a moldura do console é desenhada, e dentro dela sai a página da raiz, com "Ir para o início". O documento fica com **dois elementos `<main>`**, um dentro do outro, o que a emenda queria evitar (marcos duplicados para leitor de tela). Não há vazamento: o invisível e o inexistente saem iguais. Não está nos "Desvios", e o CT-Q15 não confere o texto nem os marcos.

**Correção proposta:** criar o arquivo e conferir no e2e o texto e que há um só `<main>`.

### R0231-04 (baixa, 0.23.0): a categoria sensível entra pelo `PATCH` direto

Executado, com a sessão de uma atendente do grupo em `aal2`:

```
classificar_registro(..., categoria sensível)        ERROR: categoria sensível
update public.tarefas set categoria_id = <sensível>  INC10000070 | 5 | sensivel = f
```

A concessão de coluna é anterior (`update (..., categoria_id, ...) on public.tarefas`, da spec 0004). O registro fica com categoria sensível e continua visível a todos os que já o viam, sem o grupo restrito. Quem faz já podia ler e escrever no registro. A PEND-380 cobre só `registrar_incidente`.

**Correção proposta:** ampliar a PEND-380 para as duas portas e resolver num gatilho de `tarefas` (recusar a troca para categoria sensível fora do caminho previsto, ou tornar o registro sensível).

### R0231-05 (baixa, 0.23.0): guardas do console sem verificação

Tiradas uma de cada vez, o ensaio passa inteiro: `mfa_satisfeito()` das seis funções novas, `usuario_ativo()` das mesmas, `pode_atender_tarefa` de `assumir_registro`, `b.interno` (prioridade e relógio da fila) e `e.interno` (filtro de SLA).

São funções `security invoker`, com a RLS por baixo. **Executado** só para o segundo fator: em `aal1` com MFA exigido, `tarefas`, `relogios_sla` e `tarefas_internas` devolvem 0 linhas e o `update` atinge 0. **Pela leitura**, sem sonda: `relogios_sla_select` e a visão `tarefas_internas` usam `pode_ler_interno`, o que cobre `b.interno` e `e.interno`; a conta inativa e o `for update` do assumir sem `pode_atender_tarefa` dependem das políticas de `tarefas` (a verificar). O que falta é a prova de que cada guarda continua lá.

**Correção proposta:** uma verificação `42501` em `aal1` para cada função, com o controle em `aal2`.

### R0231-06 (baixa, 0.24.0): a conta ativa não é provada nas funções da central

Sem `privado.usuario_ativo()` nas migrações `20261231100100`, `100150` e `100160`, o ensaio passa com 2765 de 2765. Aqui as funções são `security definer` e o aprovador não precisa de papel: a guarda é a única barreira para a pessoa desativada (ou com sessão cortada) que ainda tem um token válido ler o registro e **decidir**, o que é irreversível. O código está correto; falta a verificação.

Passam também, na mesma linha:

- as duas chamadas de `papel_na_aprovacao` fora da leitura por número: a do cursor de `listar_minhas_aprovacoes` (sem ela, a resposta diz se um número de APR existe) e a da aba "Decididas" (sem ela, o perfil de demonstração isolado lista decisão sobre registro real);
- `envolvido_no_registro` em `minhas_aprovacoes` (condição anterior a esta versão, numa cópia nova).

**Correção proposta:** no `requisicoes-atendimento.sql`, `contar`, `listar`, `ler`, `ler_minha_delegacao` e `decidir` com o perfil inativo (`42501`), e o cursor de APR alheia (`22023`), com a sua prova.

### R0231-07 (baixa, 0.24.0): decidir e cancelar o último item ainda fazem deadlock, e só a decisão traduz o erro

A decisão nova trava pedido, registro e aprovação; `cancelar_meu_item` trava o item e a derivação trava o pedido depois. A emenda E2 reconhece o cruzamento e traduz o `40P01` para "tente de novo" nas decisões.

Reproduzido 3 de 3 com três sessões: uma auxiliar segurando a linha da APR, o cancelamento e, meio segundo depois, a decisão. O cancelamento recebeu `40P01`, a decisão gravou e o item ficou `aberto`: estado consistente. Essa ordem escolheu a vítima por causa da sessão auxiliar. Sem ela, quem costuma esperar primeiro é a decisão, que é traduzida. Quando a vítima é o cancelamento, `lib/dados/catalogo.ts` não traduz `40P01` e a pessoa recebe o erro genérico.

Do mesmo tipo, lido e não executado: a cópia nova de `decidir_aprovacao_pelo_chat` continua travando a aprovação antes do registro. Nenhum código de `lib/` ou `app/` a chama hoje.

**Correção proposta:** traduzir `40P01` também nos cancelamentos; pôr a função do chat na mesma ordem antes de ligar o chat.

### R0231-08 (baixa, 0.23.0): o CT-Q15 falha ao acaso

A comparação dos corpos dos dois 404 falhou numa execução e passou noutra. Repetida 6 vezes, 2 pares saíram diferentes, nos dois sentidos (ora o invisível, ora o inexistente). A diferença é só em qual bloco do streaming chega a contagem da moldura ("137 registros do meu grupo"): o conteúdo é o mesmo. Não é vazamento. Um teste de segurança que falha sem motivo passa a ser ignorado.

**Correção proposta:** na normalização, juntar os blocos `self.__next_f` antes de separar as linhas.

## 4. Sabotagens próprias

Cada uma rodou o ensaio inteiro numa cópia das migrações.

| Sabotagem | Resultado |
| --- | --- |
| Sem `mfa_satisfeito()` no console | passa (R0231-05) |
| Sem `usuario_ativo()` no console | passa (R0231-05) |
| Sem `pode_atender_tarefa` no assumir | passa (R0231-05) |
| Sem `b.interno` na fila | passa (R0231-05) |
| Sem `e.interno` no filtro de SLA | passa (R0231-05) |
| Sem `usuario_ativo()` na central | passa (R0231-06) |
| Sem o alcance do cursor e da aba "Decididas" | passa (R0231-06) |
| Sem `envolvido_no_registro` em `minhas_aprovacoes` | passa (R0231-06) |
| `pode_decidir` sem nível corrente nem papel | cai ARA03g |
| Sem a restrição de papel na lista de pendentes | passa; as outras condições da mesma consulta cobrem (mutante equivalente) |

## 5. Regressão

Rodaram as 32 provas das três entregas, na árvore `6773f18`, em três séries: 104 a 106 e 115 a 123 (console), 210 a 214 e 223 a 227 (aprovações) e 300 a 309 (R0220-02). Todas pegaram o furo. A regressão inteira não foi rodada: os blocos em linha das primeiras provas e as demais ficaram de fora.

## 6. O que foi conferido e está correto

**0.23.0**

- As quatro leituras são `security invoker`, com guarda na primeira linha, lista fechada de ordem, grupo conferido por `meus_grupos()` e `execute` só para `authenticated`. A RLS decide as linhas.
- Quem não tem `pode_ler_interno` recebe só a identificação; nota oculta ou excluída sai sem corpo.
- `assumir_registro` trava a linha, e a corrida responde "já assumido" (ATD06).
- O layout guarda antes de ler, o `Suspense` envolve só a contagem, e `generateMetadata` chama a guarda primeiro.
- As Server Actions conferem o papel antes de ler o formulário.
- Os componentes só escrevem texto pelo React: sem `dangerouslySetInnerHTML`, sem `style` e sem valor do Zod no cliente.
- R10: as duas migrações só acrescentam funções.

**0.23.1**

- R0220-01: `/.//x`, `/..//x`, `/%2e//x`, `/%2E//x`, `/.%2E//x`, `/a/..//x`, `/a/%2e%2e//x`, barra invertida, `%5c` e `%5C`, tab, nova linha e `//x` saem nulos. `/%2f%2fx` e `/.%2f/x` saem como estão e continuam na mesma origem. Nenhuma variante devolveu caminho que comece por `//`.
- R0220-02: as Provas 300 a 309 pegam cada guarda.
- R0220-03: "Cancelar" apaga o rascunho (código e e2e).
- R0220-04: `comParametros` só omite o 1 na chave `pagina`.

**0.24.0**

- A pessoa delegada lê só a aprovação pendente, do nível corrente, não sensível e sem envolvimento; a mesma recusa vale em `decidir_aprovacao`, `minhas_aprovacoes` e no chat.
- A leitura responde `null` tanto para "não existe" quanto para "não é sua"; o GET não decide.
- A tela decide pelo número: o id e a exigência de justificativa vêm da releitura no servidor.
- Lote e segundo fator são conferidos em cada função nova.
- `cabecalho_requisicao` e `resumo_tarefas_irmas` passaram a exigir conta ativa e segundo fator.
- R10: assinaturas, formatos e erros das funções recopiadas continuam os mesmos.

Fora dos achados: o `CHANGELOG.md` da 0.24.0 diz 2755 verificações no ensaio, e o medido são 2765, como dizem o `AGENTS.md` e o `README.md` (R13). A tabela "Aprovação" da spec 0023 continua "pendente", embora o registro de aprovações traga o G1 (R3, documentação). E `?movido=&para=` na fila mostra a faixa de "foi para o grupo" para quem montar o endereço com um número válido; não grava nada.

### Focos pedidos que não viraram achado

| Foco | Como foi conferido |
| --- | --- |
| Gravação em dois passos (CT-Q17) | Executado: e2e do console e testes unitários. A resposta parcial diz o que gravou |
| Concorrência do "mudar estado" | Lido: usa `mudar_estado_registro` da spec 0004, com a versão. Sem cenário de duas sessões nesta revisão |
| Lote e registro sensível na fila | Executado pelo ensaio (ATD02, com o perfil de demonstração isolado); as quatro leituras são `invoker`, sob a RLS (Provas 104 e 105) |
| Desempenho (PEND-421) | Não medido de novo. Não é o que barra este parecer, mas continua condição para grupos grandes. O efeito do `statement_timeout` do projeto hospedado sobre a fila lenta está **a verificar** |

## 7. Pendências propostas

| Proposta | Origem | Conteúdo |
| --- | --- | --- |
| PEND-440 | R0231-01 | Conflito na aba Detalhes não pode sobrescrever campos que a pessoa não tocou (bloqueia o release) |
| PEND-441 | R0231-02 | Link e texto de quem lê o incidente sem o atendimento interno |
| PEND-442 | R0231-03 | `not-found.tsx` do console |
| PEND-443 | R0231-04 | Categoria sensível pelo `PATCH` direto (junto da PEND-380) |
| PEND-444 | R0231-05 e R0231-06 | Verificações e provas das guardas sem cobertura, a começar pela conta ativa na central |
| PEND-445 | R0231-07 | `40P01` nos cancelamentos e ordem de travas do chat |
| PEND-446 | R0231-08 | CT-Q15 instável |
