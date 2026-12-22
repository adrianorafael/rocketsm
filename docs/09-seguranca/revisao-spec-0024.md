# Revisão de segurança: portão G1 da spec 0024

Revisor: agente de segurança e arquitetura do squad, sem participação na escrita (R19). Data: 2026-12-22.
Nível N3 (P-001). Objeto: `specs/0024-resto-das-telas-do-incidente.md` no commit `b400805`, levas A1 e A2
(portão R3). As levas B e C são só recorte e ficam fora. As decisões registradas na seção 14 da spec são
tomadas como dadas. As pendências propostas pela spec são citadas pelo texto.

## 1. Resumo

Foram lidos a spec, a spec 0023 (dependência), as migrações reais (grants, políticas, gatilhos,
`transicoes_estado`, RPCs de registro, de problema, de conhecimento e de integração), a máquina de
`lib/dominio/registros/maquina.ts`, o Markdown de `lib/dominio/conhecimento/markdown.ts` e as fixtures do
ensaio. Parte das hipóteses foi reproduzida em Postgres local com os stubs do ensaio (seção 4), sobre as
migrações atuais e sobre um protótipo de parte das guardas, escrito pelo revisor a partir da seção 6.3.

**Veredito** (primeira passada; o vigente está na "Segunda passada", no fim)

- **Leva A1: reprovada no portão G1.** As brechas que a spec quer fechar continuam abertas por outros
  caminhos (prazo de confirmação, campos de resolução, inserção, prioridade acima da matriz), a guarda
  adiada derruba a resolução de problema inteira, a propagação da solução alcança vínculos que nunca
  fecharam nada e o texto da seção 6.3, aplicado ao pé da letra, quebra o ensaio. Três pontos pedem
  decisão do autor (C1, C5 e C8). Voltar com emenda.
- **Leva A2: aprovada com condições** (C10 a C15). Nenhuma exige decisão nova: são requisitos testáveis que
  podem entrar na própria implementação, desde que registrados na spec antes do código.

| Severidade | Qtde |
| --- | --- |
| Crítica | 0 |
| Alta | 7 |
| Média | 6 |
| Baixa | 6 |

**O que foi conferido e está correto**

- O grafo do INC no banco (`transicoes_estado`) e o de `maquina.ts` concordam nas arestas que a spec usa; a
  spec não pede aresta nova.
- Recusar a mudança que o app atual já não faz (fechar sem duplicado, resolver sem código) é compatível com
  R10 pelo caminho da tela: `resolver_incidente` e `resolverComCategoria` continuam valendo.
- A guarda de resolução precisa mesmo ser adiada: `resolver_incidente` grava `incidentes` antes do estado, e
  `integracao_processar_alerta` grava depois. No protótipo, com a exceção para a origem de integração, o
  arquivo `integracoes.sql` passou (49 de 49): a guarda adiada não quebra o webhook que resolve pela origem.
- A anonimização pelo administrador (`privado.anonimizar_titular`) não mexe em `incidentes`, então a guarda
  dos campos não bloqueia a LGPD; a retenção roda sem sessão.
- `ler_incidente_do_solicitante` já devolve o `id` de cada nota (o item 3 de "a verificar" está atendido).
- O Markdown atual escapa o HTML, recusa URL insegura e o marcador interno não pode ser digitado. Cem mil
  `[` não se repetem numa nota de 20 mil caracteres: 20 mil `[` levaram 145 ms.
- Ler a ITASK e a linha do tempo por `security invoker` mantém a RLS como segunda barreira (ver G0024-14
  sobre as provas).

## 2. Achados

Evidência: **R** reproduzido nas migrações atuais; **P** reproduzido no protótipo das guardas do revisor;
**L** por leitura.

### Leva A1

| ID | Sev. | Onde | Descrição | Evidência | Correção (condição) |
| --- | --- | --- | --- | --- | --- |
| G0024-01 | Alta | RF-IN44, `confirmacao_prazo_em` | A sessão escolhe o prazo. A regra só exige que seja futuro: `now() + 1 segundo` faz o próximo tique fechar o INC e tira do solicitante o direito de confirmar ou recusar (contorna RF-IN43); o ano 9999 impede o fechamento. O grant de coluna não pode sair, porque `resolver_incidente` é `security invoker` (R10). | R (A3) | O banco calcula o prazo (C1) |
| G0024-02 | Alta | RF-IN08, job de fechamento e reabertura | Reabrir (`responder_solucao_incidente`, `mudar_estado_registro`, update direto) não limpa o prazo. Resolver de novo por `mudar_estado_registro`, por update direto ou pelo webhook (que não grava prazo) deixa o INC resolvido com o prazo antigo, vencido: fecha no tique seguinte. Resolvido pela origem sem prazo anterior fica sem prazo e nunca fecha (RN-170). A spec fixa no job só a condição do prazo, não a releitura do estado sob a trava. | R (A4: prazo antigo mantido); L (webhook e job) | C1 e C2 |
| G0024-03 | Alta | RF-IN40, RF-IN44 | As guardas dos campos olham a transição (resolução) ou só o `fechado`. Com o INC `resolvido`, o agente apaga código e solução e grava `resolvido_por_id` em nome de outra pessoa; `resolvido_por_id` não tem guarda nenhuma. A guarda dos campos é `before update`: o `insert` direto aceita código do sistema, solução, autor e prazo passado, e o INC vai a `resolvido` com código "resolvido pela origem" em nome do solicitante. Código e solução que sobram de uma resolução anterior também satisfazem a guarda na seguinte. | R (A1, A2, B1); P (B1 passou) | C3 |
| G0024-04 | Alta | RF-IN40 e spec 0009 | A guarda adiada falha no `commit`, fora do bloco `begin ... exception` de cada incidente em `resolver_problema`. Um INC vinculado sem grupo (com responsável) passa por `privado.motivo_incidente_pendente`, que não olha o grupo, e a chamada inteira falha: o problema não é resolvido e nenhum outro incidente também. Nas migrações atuais, o mesmo INC é resolvido, e a sessão do agente consegue tirar o grupo de um INC em que é o responsável. Quebra a RN-215 e a R10. | R (base e grupo nulo); P (falha) | C4 |
| G0024-05 | Alta | RF-IN de duplicado e propagação | `duplicado_de` é inserido por `vincular_registros` e pela Data API sem fechar nada, a partir de qualquer estado da origem (inclusive `resolvido`), com várias originais por origem e em ciclo de três; e `desfazer_vinculo` recusa o tipo. A propagação percorre os vínculos: quando a original resolve, a solução dela entra como nota pública em INC que nunca foram fechados como duplicados, e chega ao solicitante deles. Basta ao agente ler o registro B para ligar o A a ele. A afirmação "ciclo de três não se forma" só vale para quem fecha. | R (A5: 5 vínculos, ciclo e duas originais); L (propagação) | C6 |
| G0024-06 | Alta | RF-IN41 | A guarda exige prioridade igual à matriz sem olhar a elevação legítima. O SLA (`subir_prioridade`, job) e a correlação do webhook gravam prioridade acima da matriz sem marcar `prioridade_ajustada`. Depois disso: um agente comum baixa P1 para o valor da matriz (muda prioridade sem ser coordenador, a brecha que a guarda quer fechar), e qualquer update que apenas cite `impacto` ou `urgencia` é recusado, mesmo sem mudar o valor, porque `update of` dispara assim mesmo. | R (A6); P (B3) | C5 |

### Leva A1, médias e baixas

| ID | Sev. | Onde | Descrição | Evidência | Correção (condição) |
| --- | --- | --- | --- | --- | --- |
| G0024-07 | Média | Seção 6.3 e ensaio | A spec diz que o dono e os jobs "ficam como hoje" e, ao mesmo tempo, que sem sessão exige-se o código; e `efeitos_do_duplicado` não diz exceção nenhuma. O ensaio só passou no protótipo depois de quatro desvios: isentar quem não tem sessão da regra do código, salvo a origem de integração (`bateria.sql:653` e `portal-solicitante.sql` resolvem como dono sem código); tirar a categoria da guarda (`registros.sql:95`); tirar o ramo de `insert` da guarda de prioridade (v010a e v010b continuam recusadas, mas com 23514 em vez do sqlstate esperado, porque o gatilho `before` roda antes da RLS: o ramo fica, como C3 e C5 precisam, e a expectativa da fixture muda); isentar quem não tem sessão no duplicado (`lgpd.sql:142` e `:328` fecham como dono sem vínculo). | P | C7 |
| G0024-08 | Média | Duplicado como atalho | Agente sozinho fecha um INC `resolvido` sem o solicitante: `resolvido -> em_atendimento` (sem nota, PEND-503 da spec), vínculo `duplicado_de` com qualquer INC aberto que ele leia, `-> fechado`. RF-IN43 não cobre. A RN-024 aceita fechar duplicado; ela não trata de INC já resolvido. | R (A7) | C8 |
| G0024-09 | Média | Propagação | Original resolvida pelo webhook não tem `notas_resolucao`: a nota propagada sai com corpo nulo (ou texto concatenado nulo), a transação aborta no `commit` e a entrega do alerta se perde e se repete. | L | C6 |
| G0024-10 | Média | Provas 170 a 179 | Faltam provas para: releitura do estado no job; inserção direta; campos com o INC `resolvido`; `resolvido_por_id`; prazo escolhido pela sessão; propagação para vínculo que não fechou; `resolver_problema` com INC que a guarda recusa; prioridade acima da matriz. Cada prova precisa exigir também o caminho legítimo, para não passar no vazio quando a guarda recusar tudo. | L | C9 |
| G0024-11 | Baixa | RF-IN42, vínculos | A exigência de PRB para INC grave vale só na transição: desfazer `causado_por` depois de resolver a remove. Mover o INC para um grupo que a própria pessoa coordena permite marcar grave. | L | Recusar desfazer o último `causado_por` de INC grave resolvido ou fechado; registrar o segundo como risco aceito |
| G0024-12 | Baixa | `desfazer_vinculo`, `ler_vinculos_do_registro` | `desfazer_vinculo` é `security definer`: lote de demonstração e MFA não vêm da RLS. A spec não lista prova para eles. | L | Conferir lote e MFA dentro da função, com prova |

### Leva A2

| ID | Sev. | Onde | Descrição | Evidência | Correção (condição) |
| --- | --- | --- | --- | --- | --- |
| G0024-13 | Alta | RF-IN12, "perfil nota" | O perfil não existe: `renderizarMarkdown` emite título, imagem, tabela e citação. Uma tabela larga de 20 mil caracteres vira 42 MB de HTML em 4,4 s (500 colunas) e 144 MB em 14 s (2000 colunas). Uma só nota dessas já derruba a função, no atendimento e no portal do solicitante. A spec deixa a sessão gravar `markdown_nota` pela Data API, sem passar pela tela; o teto de 20 mil caracteres é do `check` das duas tabelas. | R (medido no Node, seção 4) | C10 |
| G0024-14 | Média | Provas da A2 (282, 283 e as de leitura `invoker`) | Onde a função é `invoker`, a RLS de `notas_privadas` e de `tarefas` já esconde o que a conferência de `pode_ler_interno` esconderia: a prova que tira a conferência não falha, e o ensaio de regressão acusa prova no vazio, ou pior, a prova é escrita para passar. | L | C11 |
| G0024-15 | Média | `ler_historico_do_registro` | É `security definer`: pula as restritivas de demonstração e a RLS de vínculos. A linha de auditoria de `vinculos_tarefas` leva o `destino_id` de registro que a pessoa não lê (contraria a decisão de omitir vínculo ilegível). Nomes de grupo e de pessoa de outro lote; linhas cujas colunas foram todas filtradas; paginação. | L | C12 |
| G0024-16 | Baixa | RLS de `notas_publicas` | A política restritiva nova precisa ser só `for insert`: uma `for all` passaria a valer também na leitura. | L | C13 |
| G0024-17 | Baixa | `editar_nota`, `excluir_nota` | A nota "Solução: ..." de `resolver_incidente` tem origem `app` e autor, então o autor a edita ou apaga por 15 minutos com o INC resolvido; o solicitante edita pela Data API a própria nota pública; a nota já enviada por aviso muda depois; a conferência de referência a artigo é só do caso de uso. | L | C14 |
| G0024-18 | Baixa | `markdown.ts` | Código dentro do texto de um link sai como `0` (o marcador não é resolvido dentro de outro). Não é injeção, porque o marcador é removido da entrada. | R | C10 |
| G0024-19 | Baixa | `formatos_das_notas_do_incidente` | É `security definer` sem prova listada. A RPC separada está certa (chave nova em `ler_incidente_do_solicitante` quebraria o esquema estrito), mas precisa das mesmas guardas dela. | L | C15 |

## 3. Respostas aos pontos pedidos

- **As guardas fecham cada caminho?** Não. Update direto: G0024-01, 03 e 06. Inserção: G0024-03. RPC:
  G0024-02 (`mudar_estado_registro`) e 04 (`resolver_problema`). Webhook: grava o estado antes do código; a
  guarda adiada resolve, mas o prazo não é gravado (G0024-02). Jobs: o SLA cria o caso de G0024-06. Dono: a
  regra está contraditória (G0024-07).
- **Fechar sem duplicado, P1 por agente, grave, resolver sem código, fechar sem confirmação, prazo no
  passado:** o protótipo não incluiu a guarda de gravidade nem a de inserção; "marcar grave" e "criar P1
  grave" foram conferidos só por leitura (a guarda de `incidente_grave` cobre `insert` e `update`, o que
  basta). Fechar sem confirmação continua possível por dois atalhos (G0024-01 e 08).
- **Gatilho adiado, webhook e fixtures:** o webhook passa; as fixtures não (G0024-07); a resolução de
  problema quebra (G0024-04).
- **R10:** pelo caminho da tela, sim; quebra em `resolver_problema` com INC sem grupo. As correções abaixo
  precisam respeitar: `resolver_incidente` grava `incidentes` antes do estado, o webhook grava depois, e a
  lista `MOTIVOS_PENDENTES` do código anterior é fechada.
- **Fechamento automático:** ver G0024-01 e 02. A trava precisa ser em `tarefas`, com o estado relido.
- **Vínculos e duplicado sem vazar:** a leitura omite o ilegível (certo); o vazamento é pela propagação
  (G0024-05) e pelo Histórico (G0024-15).
- **Reabertura:** não limpa prazo, código nem solução (G0024-02 e 03).
- **Markdown:** XSS não achado; custo de tabela (G0024-13); `[` custa 145 ms numa nota de 20 mil caracteres (quadrático, limitado pelo `check`), e uma página com 50 notas assim levaria cerca de 7 s: C10 pede orçamento por página.
- **Máscara LGPD e MFA no Histórico:** o desenho chama `mascarar_carga_auditoria` e a guarda de MFA; faltam
  o lote e o vínculo ilegível (G0024-15).
- **Leitura interna da ITASK:** `invoker` com `pode_ler_interno` por tarefa; a sensível herda do pai. O
  problema é só a prova (G0024-14).

## 4. Evidências

Postgres 16 local, stubs de `qa/banco/stubs.sql`, na árvore de `e4ff136`. O protótipo das guardas foi escrito
pelo revisor a partir da seção 6.3, não é código do autor, e ficou fora do repositório.

- E1. Ensaio sem mudança: 2714 de 2714.
- E2. Com o protótipo literal, o ensaio para em `bateria.sql:653` ("resolvido sem código", sem sessão). Com os
  quatro desvios de G0024-07 (e a limpeza dos claims antes de um update do dono em `lgpd.sql`), 2714 de 2714.
  Nessa mesma execução, com a exceção da integração, `integracoes.sql` passou 49 de 49 (inclui o INT27, que
  resolve pela origem) e `problemas-e-mudancas.sql` 191 de 191.
- E3. Ataques com um agente do grupo do INC, todos aceitos nas migrações atuais e também com o protótipo:

```sql
-- A2: resolvido pela RPC e depois apagado
update public.incidentes set codigo_resolucao=null, notas_resolucao=null, resolvido_por_id=<solicitante> where id=<i1>;
--   sem_codigo = t, sem_solucao = t
-- A3
update public.incidentes set confirmacao_prazo_em = now() + interval '1 second' where id=<i1>;   -- aceito
-- A4: resolver, reabrir e resolver por update do estado
update public.tarefas set estado='em_atendimento' where id=<i2>;
update public.tarefas set estado='resolvido' where id=<i2>;            -- prazo_antigo = t
-- A5: ciclo de três e duas originais, sem fechar nada
insert into public.vinculos_tarefas (origem_id,destino_id,tipo) values
  (<c1>,<c2>,'duplicado_de'), (<c2>,<i3>,'duplicado_de'), (<i3>,<c1>,'duplicado_de');          -- aceito
insert into public.vinculos_tarefas (origem_id,destino_id,tipo) values
  (<i2>,<c1>,'duplicado_de'), (<i2>,<c2>,'duplicado_de');                                      -- aceito
-- A6: o dono (no lugar do job) grava P1; o agente volta a P3
update public.tarefas set prioridade='P3' where id=<c1>;                                       -- aceito
-- A7: resolvido -> em_atendimento -> (com duplicado_de de A5) fechado                          -- aceito
```

- E4. B1 (atual e protótipo), pela sessão do agente:

```sql
insert into public.tarefas (tipo,estado,titulo,...) values ('incidente','novo',...);
insert into public.incidentes (id,codigo_resolucao,resolvido_por_id,notas_resolucao)
  values (<f>,'resolvido_pela_origem',<solicitante>,'Solucao forjada antes de qualquer atendimento');
update public.tarefas set estado='resolvido' where id=<f>;
--   resolvido | resolvido_pela_origem | em nome do solicitante = t | sem prazo = t
```

- E5. B2 (protótipo): PRB em `causa_identificada` com um INC vinculado sem grupo e com o agente de
  responsável, um segundo INC vinculado em ordem. Protótipo: `resolver_problema` falha com "G: resolucao
  incompleta" e o PRB continua em `causa_identificada`. Nas migrações atuais, a mesma chamada resolve o PRB
  e os dois INC (`pendentes` vazio). Pela sessão, `update tarefas set grupo_atribuido_id=null` é aceito.
- E6. B3: o dono grava P1; o agente faz `set urgencia='media'` (mesmo valor). Atual: aceito. Protótipo:
  "prioridade fora da matriz".
- E7. `renderizarMarkdown` com `node --experimental-strip-types`: 20 mil `[` 145 ms; 10 mil `![` 138 ms;
  tabela de 500 colunas em 19 997 caracteres 4421 ms e 42 818 009 de saída; de 2000 colunas, 13 982 ms e
  144 002 009. `` [`x`](https://a.example) `` sai com o texto `0`.

Nenhum comando contra Supabase, Vercel ou outro projeto real. `provar-regressao.sh` não foi rodado (as
provas da spec ainda não existem). Ficam a verificar num projeto: o gatilho adiado sob o PostgREST e o
`statement_timeout` dos papéis. Este arquivo foi conferido sem travessão.

## 5. Condições para a implementação

A revisão de código de cada leva (R19) confere as condições e as provas correspondentes.

### Leva A1 (a emenda da spec precisa entrar antes do código)

- C1 (decisão do autor: quem é dono do prazo). Recomendação: o banco calcula o prazo por gatilho ao
  **entrar** em `resolvido`, por qualquer caminho (inclusive o webhook), sobrescrevendo o que
  `resolver_incidente` gravou antes, e o limpa ao sair de `resolvido` para `em_atendimento`. A sessão não
  muda o prazo com o INC `resolvido` ou `fechado`. Fixture e prova para G0024-01 e 02.
- C2. O job trava a linha de `tarefas` (`for no key update ... skip locked`), relê `estado = 'resolvido'` e o
  prazo sob a trava, e tem prova própria para a releitura do estado.
- C3. Para a sessão: com o INC `resolvido` ou `fechado`, código, solução e `resolvido_por_id` não mudam (salvo
  o código `duplicado` do caminho de duplicado); `resolvido_por_id` é gravado pelo banco; no `insert`, os quatro campos de resolução são nulos; código ou solução que sobraram de uma resolução anterior não
  satisfazem a seguinte (uma opção: o banco os limpa ao reabrir, depois de conferir quem os lê num INC
  reaberto; a auditoria guarda os anteriores). Nenhuma regra pode recusar a escrita de `resolver_incidente`, feita ainda em
  `em_atendimento`.
- C4. `privado.motivo_incidente_pendente` passa a cobrir tudo o que a guarda adiada recusa, usando um motivo
  que já existe em `MOTIVOS_PENDENTES` (por exemplo `falhou`), na mesma migração. AIN: PRB com um INC
  recusado resolve os demais.
- C5 (decisão do autor: prioridade acima da matriz). A guarda só compara quando `impacto`, `urgencia` ou
  `prioridade` mudam de valor (`is distinct from`), e a spec diz o que vale para a prioridade elevada pelo
  SLA e pela correlação: recomendação, quem não coordena não baixa a prioridade que o banco elevou (marcar a
  elevação com `prioridade_ajustada`, ou só permitir à sessão recalcular para cima).
- C6. A propagação só alcança origem `fechado` com código `duplicado`; o fechamento como duplicado relê a
  original não terminal sob trava; uma `duplicado_de` por origem e sem cadeia; o vínculo de origem ainda
  aberta pode ser desfeito; original sem `notas_resolucao` usa texto fixo, com AIN do webhook.
- C7. A spec escreve, guarda por guarda, o que vale sem sessão e para a origem de integração, e se a
  categoria é exigida no banco (caso seja, as fixtures mudam na mesma entrega). O ensaio inteiro passa sem
  desvio não registrado.
- C8 (decisão do autor, sem reabrir a RN-024): fechar como duplicado um INC com `resolvido_em` preenchido é
  recusado, ou fica restrito ao coordenador. Se o autor aceitar o atalho, registrar como risco aceito.
- C9. Provas novas para os itens de G0024-10, cada uma com o caminho legítimo conferido; G0024-11 e 12
  tratados ou registrados.

### Leva A2

- C10. O perfil de nota é uma lista fechada **no parser** (negrito, itálico, lista, link e código; sem título,
  imagem, tabela e citação), com teste de tempo e de tamanho da saída para entradas hostis de 20 mil
  caracteres e para uma página cheia delas: custo linear no tamanho (sugestão: 20 ms por nota de 20 mil caracteres, 1 s para 50) e saída até dez vezes a entrada; o código dentro de link corrigido.
- C11. Cada prova da A2 é demonstrada falhando sem a correção; onde a RLS já cobre, a prova passa a exercitar
  um caso que só a função cobre (por exemplo, o auditor), ou a spec declara a conferência redundante e sem
  prova própria.
- C12. O Histórico confere o lote de demonstração, omite a linha de vínculo cuja outra ponta a pessoa não lê
  e não resolve nomes fora do lote; provas para os três e para a paginação com linhas filtradas.
- C13. A política restritiva nova é `for insert`, `to authenticated`.
- C14. A spec decide se a nota "Solução: ..." pode ser editada ou apagada (recomendação: não, origem do
  sistema ou recusa pelo texto do evento) e se o solicitante pode editar a própria nota pela Data API.
- C15. `formatos_das_notas_do_incidente` devolve `null` nas mesmas recusas de `ler_incidente_do_solicitante`,
  com as verificações correspondentes no ensaio.

## 6. Pendências propostas

| Texto proposto | Origem |
| --- | --- |
| O corpo de artigo com tabela larga gera HTML milhares de vezes maior que a entrada (42 MB a 144 MB para 20 KB): limitar colunas e saída em `renderizarMarkdown` | G0024-13 |
| Mover o INC para um grupo que a própria pessoa coordena permite marcar grave | G0024-11 |

## Segunda passada

Data: 2026-12-22. Objeto: a emenda da spec no commit `4188241` (seções 4, 6.3, 6.4, 9, 11 e 16), com as
decisões do orquestrador tomadas como dadas (C1; C5: prioridade elevada só baixa pelo coordenador ou
administrador; C8: INC reaberto fecha como duplicado só pelo coordenador; C14). Os achados acima ficam como
registro da primeira versão.

### Veredito

- **Leva A1: aprovada com condições** (C16 e C17, além das que a emenda incorporou, a conferir no código).
  Nenhuma pede decisão nova.
- **Leva A2: aprovada com condições** (C10 a C15). A emenda as incorporou; são conferidas na revisão de
  código. Não há achado novo na A2, que não tem protótipo.

### O que foi reproduzido

As cinco migrações de rascunho do autor (fora do repositório) foram aplicadas numa cópia da árvore dele, em
Postgres 16 local. `qa/banco/rodar.sh`: 2714 de 2714 e 479 de 479, com os três desvios que a spec registra
(conferidos por `diff`). Os rascunhos não são o código a entregar.

| Ponto | Resultado |
| --- | --- |
| Prazo e autor pela sessão | Descartados; o banco grava os dele |
| Código e solução com o INC resolvido | Recusados com 23514 |
| Reabrir e resolver de novo sem código | Limpo ao reabrir; recusado |
| `piso_de_prioridade` | A sessão não grava, não altera e não lê a coluna; matriz alta seguida de baixa, com a prioridade junto, não deixa piso; o preenchimento num INC fechado não move `fechado_em` (só soma 1 à `versao`) |
| Resolvido perde grupo ou categoria | Recusado |
| `resolver_problema` com INC sem grupo | Resolve o outro e marca `falhou` |
| Reaberto fechado como duplicado por agente | Recusado |
| Categoria obrigatória e webhook | Não quebra: a guarda da categoria só vale para a sessão, e a da integração exige só o código; `integracoes.sql` passa |
| Calendário nulo (INC sem grupo resolvido sem sessão) | O prazo é calculado, sem erro |
| `desfazer_vinculo` por quem não atende | `P0002` |

**`current_user = 'authenticated'` e as `security definer`.** Foi feito o fecho por nome (o texto de cada
função, seguindo as chamadas, inclusive os gatilhos `definer` das tabelas em que a sessão grava). Além das
listadas na seção 6.3, aparecem RPCs de mudança (por `privado.tocar_registro`, que regrava o próprio
título), gatilhos que mexem em tarefas filhas, na requisição e na sensibilidade das filhas, e os gatilhos de
SLA (`sla_ao_inserir_tarefa` e `sla_ao_alterar_tarefa`), que chegam a `registrar_violacao_sla`: ela só
grava `responsavel_id` (reatribuição ao coordenador). Nenhum caminho encontrado grava pela sessão, num INC,
prioridade, gravidade, grupo ou categoria, nem o estado `resolvido` ou `fechado` além do que o próprio
solicitante faz por `responder_solucao_incidente`. Limites do método: SQL dinâmico com nome montado; corpo
`begin atomic` tem `prosrc` vazio (hoje não há nenhum em `public` e `privado`); cadeia por gatilho de tabela
que a sessão só alcança por RPC `definer` não foi seguida. C17 não depende desse alcance.

**Onde a coluna nova aparece.** Nenhuma visão a expõe. As leituras `definer` que carregam a linha inteira de
`tarefas` (`explicar_acesso`, `ler_incidente_do_solicitante`) a usam por dentro e respondem chaves fixas; a
exportação do titular monta as chaves; só a trilha (`registrar_auditoria`) serializa a linha inteira, e
nenhum código em `lib` ou `app` a lê. Sem quebra de R10.

### Achados da primeira passada contra os rascunhos

| Achado | Como foi conferido |
| --- | --- |
| G0024-01 | Reproduzido: prazo e autor enviados são descartados |
| G0024-02 | Reproduzido na reabertura; releitura do job por leitura |
| G0024-03 | Reproduzido, inclusive a inserção forjada (recusada, nada gravado) |
| G0024-04 | Reproduzido |
| G0024-05 | Vínculos reproduzidos (segunda original e ciclo de três recusados); filtro da propagação por leitura |
| G0024-06 | Reproduzido: agente não baixa prioridade elevada, direto nem em duas etapas; repetir o valor passa; coordenador baixa à matriz e apaga o piso |
| G0024-07 | Reproduzido: o ensaio |
| G0024-08 | Reproduzido: agente não fecha reaberto como duplicado |
| G0024-09 e 11 | Por leitura do rascunho |
| G0024-10 | Por leitura da spec (Provas 284 a 296); nenhuma prova existe ainda |
| G0024-12 | Reproduzido para quem não atende; MFA e lote por leitura |
| G0024-13 a 19 | Só na spec; a A2 não tem rascunho |

### Achado novo

| ID | Sev. | Onde | Descrição | Evidência | Correção (condição) |
| --- | --- | --- | --- | --- | --- |
| G0024-20 | Média | `privado.guardar_vinculo` | O gatilho é `before insert` e `security definer`, e roda antes do `WITH CHECK` da RLS. Qualquer pessoa autenticada, inclusive solicitante sem papel, insere pela Data API um vínculo com ids sequenciais de registros que não lê: recebe 23514 com o motivo quando o alvo está resolvido ou encerrado, já é duplicado ou é CHG fora dos três estados, e 42501 nos demais. Revela o estado de registro alheio, também sensível, e trava as linhas até o comando falhar. | Reproduzido por solicitante sem papel: origem aberta alheia, 42501; origem resolvida alheia, "duplicado só de registro aberto". Sensível, já duplicado e CHG: por leitura | C16 |

### Condições que faltam

- C16. As recusas de `guardar_vinculo` só aparecem para quem passa pela autorização do vínculo
  (`pode_atender_tarefa` da origem e `pode_ver_tarefa` do destino, antes de qualquer trava ou leitura de
  estado, deixando a RLS recusar o resto; ou gatilho `after insert`, excluindo a própria linha das
  conferências de unicidade e cadeia). AIN: solicitante e agente de outro grupo recebem 42501 em todos os
  estados do alvo, e quem atende continua recebendo 23514.
- C17. O ensaio fecha a lista de toda função `security definer` de `public` e `privado` cujo corpo grava em
  `tarefas`, `incidentes` ou `vinculos_tarefas`, com ou sem grant e inclusive a de gatilho, como a PRV12d:
  função nova fora da lista falha. Sem isso a tabela da seção 6.3 envelhece calada.

### Riscos aceitos e o que o autor não provou

- PEND-509 (coordenador de outro grupo), a lista das `definer` (com C17), a edição de nota já avisada, o
  artigo citado só no caso de uso e o prefixo "Solução: " são aceitáveis como registrados.
- **Pedido de decisão (não bloqueia a A1):** um agente reabre um INC resolvido e o cancela sozinho
  (reproduzido), chegando ao encerramento sem o solicitante que a C8 quis impedir. A PEND-503 da spec fala em
  cancelar sem motivo, não em quem cancela um reaberto. Decidir se cancelar INC com reabertura fica só com o
  coordenador, como na C8, ou se entra como risco aceito com esse texto.
- Para a leva B: toda gravação de `impacto` ou `urgencia` pela sessão precisa mandar a `prioridade` junto, ou
  é recusada quando a matriz muda. Nenhum caminho atual do código faz essa gravação sozinha.
- Não provados e a conferir na revisão de código: `marcar_duplicado`, `ler_vinculos_do_registro`, o aviso da
  CHG causadora, o aviso da segunda reabertura, o piso gravado pelo SLA e pela correlação reais, o original
  sensível, a concorrência (não repetida aqui), as Provas e toda a A2. O `provar-regressao.sh` não rodou.
