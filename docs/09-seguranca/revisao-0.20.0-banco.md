# Revisão de segurança e banco: fase A da 0.20.0 (spec 0021)

Revisor: agente de segurança e banco do squad, sem participação na escrita da spec nem da implementação (R19). Data: 2026-12-17. Nível do projeto: N3 (P-001). Base revisada: `git diff 5c0a9bd 14a435a` (fase A da 0.20.0: só o banco), confrontado com a spec aprovada `specs/0021-telas-de-pessoas-da-administracao.md` (seções 4, 6 e 9, tabela de ataques, Provas 50 a 60, "Desvios na implementação") e com as conferências de `docs/11-design/revisao-spec-0021.md`.

Nenhum comando foi rodado contra Supabase ou Vercel reais. Tudo abaixo foi reproduzido num Postgres 16 local, pelo `qa/banco/rodar.sh` e pelas funções de `qa/banco/provar-regressao.sh`, com os stubs de `qa/banco/stubs.sql`.

## 1. Resumo

Lidos por inteiro: as cinco migrações `supabase/migrations/20261220100000` a `20261220100400`, `qa/banco/administracao-telas.sql`, os ajustes em `qa/banco/{administracao,contas,entrada,limites-e-regras,helpers,stubs}.sql`, `qa/banco/rodar.sh`, as Provas 50 a 60 e as listas novas das Provas 25, 30, 47 e 48 em `qa/banco/provar-regressao.sh`, `lib/dominio/reautenticacao.ts`, `tests/fixtures/reautenticacao-casos.json`, `tests/unit/reautenticacao-paridade.test.ts` e `tests/unit/segundo-fator-teto.test.ts`.

**Veredito: aprovada com ressalvas.** Nenhum achado dá a quem tem só o cookie de uma administradora uma ação privilegiada sem a reautenticação, nem faz um gatilho recusar ou esperar uma operação do Auth no caminho normal. As três partes da guarda (fator estabelecido, sessão viva, `amr`) estão no banco como a spec pede, na ordem certa (`28R02` antes de `28R01`), depois da guarda antiga do administrador em todas as onze RPCs, e cada cópia partiu da última cópia vigente sem perder guarda. As ressalvas são todas baixas: uma espera que os gatilhos ainda podem sofrer (trava de relação, não de linha), três pontos da implementação que nenhuma verificação prova (a carga inicial, a condição da importação, o filtro do método na sessão viva), um `id_evento` que depende do fuso da conexão e um desvio de módulo não registrado.

| Severidade | Quantidade |
| --- | --- |
| Alta | 0 |
| Média | 0 |
| Baixa | 6 |

## 2. O que foi rodado

| O quê | Resultado |
| --- | --- |
| `npm run db:ensaio` (`qa/banco/rodar.sh`) | `TOTAL=2431 PASSOU=2431 FALHOU=0`; `administracao_telas: 116 de 116`; as 90 migrações aplicadas duas vezes |
| Provas 50 a 60 (`provar_sem` de `qa/banco/provar-regressao.sh`, uma a uma) | as onze passam, cada uma com exatamente a lista esperada |
| Provas 25, 30, 38, 47 e 48 (as que mudaram de lista ou de arquivos) | as cinco passam com exatamente a lista esperada |
| `vitest` de `reautenticacao-paridade.test.ts` e `segundo-fator-teto.test.ts` | 43 de 43 |
| Sabotagens próprias (migrações copiadas e alteradas, ensaio inteiro) | seis; resultado na seção 4 |
| Travessão (R17) nos arquivos do diff | nenhum |

A prova de regressão inteira (sessenta provas) não foi rodada em sequência; rodaram as dezesseis que a fase A cria ou muda.

## 3. O que foi conferido e está correto

- **Cópias de função.** Cada RPC das migrações 3 a 5 foi comparada por `diff` com a última definição anterior em `supabase/migrations/`: `definir_papeis_usuario` (20261217101300), `redefinir_mfa_usuario`, `trocar_email_usuario`, `importar_usuarios`, `liberar_convites` e `reenviar_convite` (20261212100000), `convidar_usuario` e `reativar_usuario` (20261211100100), `desativar_usuario` (20261216100200), o invólucro `public.anonimizar_titular` (20261208100200) e `desbloquear_segundo_fator_usuario` (20261219100500). A única diferença em cada uma é o bloco da reautenticação (e, em `reativar_usuario`, o `cortar_sessoes` do desvio 1). Nenhuma guarda antiga caiu; `privado.anonimizar_titular`, `privado.importar_linha` e `privado.desbloquear_segundo_fator_pelo_operador` não foram recriadas.
- **Posição da guarda.** Sempre depois de `privado.entrar_na_administracao` ou `privado.exigir_administrador_aal2` (o não administrador continua recebendo 42501, e a ENT05 o prova com o atacante reautenticado). Em `anonimizar_titular`, dentro do `if exists` da forma pedida, depois de todas as recusas de entrada e antes de `privado.anonimizar_titular`. Em `definir_papeis_usuario`, depois de `perfil_para_gravar`, que trava o perfil (`for update`): os papéis atuais são lidos já com a linha travada, e duas trocas concorrentes da mesma pessoa se serializam.
- **Condições.** As de `liberar_convites` (o mesmo `where` do `update`), `reenviar_convite` (sem olhar `envio_liberado`, R0021-19), `convidar_usuario` (depois de `papeis_validos`) e `importar_usuarios` conferem com o que cada função grava. Na importação, `privado.importar_linha` só cria convite a partir de `jsonb_array_elements_text(p_l -> 'papeis')` sem normalizar o texto, e `papeis_validos` recusa qualquer valor fora da lista exata; papel fora de array dá erro antes do convite. Não há forma de linha que crie convite privilegiado sem passar pela condição.
- **Funções puras e paridade.** `privado.reautenticacao_recente_em` e `motivo_do_fator_em` batem com `reautenticacaoRecente` e `motivoDoFator` nas 38 fixtures (TAD07 e Vitest), nas bordas de 600 s, 60 s à frente e 24 horas, e nos formatos inesperados (falha fechada).
- **Sessão viva.** `privado.sessao_reautenticada` exige o claim `session_id` com forma de UUID, a linha de `auth.sessions` da própria pessoa, não vencida, em `aal2`, com `factor_id` de um TOTP verificado dela (junção também por `user_id`) e a linha `totp` de `auth.mfa_amr_claims` entre 600 s atrás e 60 s à frente. Sem o claim, falso; leitura que falha aborta a RPC.
- **Relógio.** Impressão divergente ou ausente dá relógio nulo, que dá `recente` e `28R02` (TAD13, sabotagem K da seção 4). `public.meu_relogio_de_fatores` só lê a própria sessão e só é executável por `authenticated`.
- **Grants e RLS.** As quatro tabelas novas de `privado` têm RLS ligada, nenhuma política e `revoke all` de `public`, `anon`, `authenticated` e `service_role`; as dezesseis funções novas de `privado` (quinze da migração 2 e `privado.segundo_fator_bloqueado` da migração 1) têm `revoke execute` dos mesmos papéis (TAD14h confere as da migração 2). As três leituras e `meu_relogio_de_fatores` só são executáveis por `authenticated`. Toda função `security definer` nova ou recriada tem `set search_path = ''`. Não há SQL dinâmico novo.
- **Gatilhos.** Os dois só marcam: trava só por `pg_try_advisory_xact_lock(21021, ...)` (forma de duas chaves, espaço que não se mistura com as travas de uma chave do FeedSM), nenhum `for update`, nenhum insert em `fila_envios`, cada gravação num bloco `exception when others`. Todo escritor de `privado.fatores_conhecidos` e `privado.senhas_trocadas` toma a trava da pessoa antes de gravar (os dois gatilhos, as duas funções do tique e a carga), e as funções do tique só usam `for update skip locked` depois dela (TAD14m). O `when` do gatilho da senha e o `update of status` do de fatores evitam marcas sem mudança (TAD14b, TAD16b).
- **Aviso de texto fixo.** Nenhum modelo de `modelos_mensagem` participa; a conta é identificada por `perfis.email`, nunca pelo nome (TAD14j); `conta.seguranca` nasce `pendente` mesmo com 20 e-mails na hora (TAD14k); a janela vem só de `privado.janelas_de_aviso`, que só o aviso grava, e o reenvio não a move (TAD14n, Prova 60, sabotagem T).
- **Formas fixas de linha.** Cada linha que as Provas 50 a 60 procuram aparece exatamente onde deve (uma vez; a da trava, duas, só nos gatilhos; a reautenticação, uma, nove e uma vez nas migrações 3, 4 e 5; as duas guardas das leituras, três vezes cada), e nenhum cabeçalho as repete.
- **Provas que não passam no vazio.** As verificações de ataque (TAD08a a TAD09m, TAD15) conferem o sqlstate e o estado da linha alvo com `count(*) > 0` na mesma verificação; as de efeito (TAD14l, TAD16e) medem o fim do insert com `statement_timeout`, não com `lock_timeout` (que `exception when others` pegaria), como a revisão da spec pediu.
- **R10.** As migrações 1 e 2 só criam objetos; as 3 a 5 mantêm assinatura, parâmetros e resposta. O ensaio antigo passa inteiro com as migrações novas; as verificações antigas mudaram só para chamar `teste.como_reautenticado` onde a ação é privilegiada. Os `28R01` e `28R02` que o código 0.19.x recebe na janela entre a migração e o código novo, e a falta de aviso até a etapa `fatores` em TypeScript (fase B), são os da seção 6 da spec.
- **Desvio 1 (PEND-300).** `reativar_usuario` corta as sessões sempre que reativa de fato (dentro do `if not v.ativo`, depois do `update`), para qualquer pessoa. `privado.cortar_sessoes` grava `sessoes_encerradas_em` e apaga as linhas de `auth.sessions` da pessoa; a sessão aberta antes da reativação deixa de valer em `privado.usuario_ativo()`. Correto e mais simples que a alternativa.

## 4. Sabotagens próprias

Cada uma numa cópia das migrações, com o ensaio inteiro:

| | Sabotagem | Falharam |
| --- | --- | --- |
| A | sem o limite de 600 s atrás em `mfa_amr_claims` (`sessao_reautenticada`) | TAD12c |
| B | sem o filtro `authentication_method = 'totp'` em `sessao_reautenticada` | **nenhuma** (R020A-04) |
| C | `importar_usuarios` exige a reautenticação sempre | **nenhuma** (R020A-03) |
| I | a carga inicial grava impressão inválida, `mudou_em = now()` e `avisado_em` nulo | **nenhuma** (R020A-02) |
| K | `relogio_dos_fatores` sem a conferência da impressão | TAD13c, TAD13d, TAD14l |
| T | o aviso de texto fixo sem a janela | TAD14i (duas), TAD14n, TAD16d |

## 5. Achados

### R020A-01 (baixa): os gatilhos ainda podem esperar trava de relação

**Evidência.** `supabase/migrations/20261220100100_cria_reautenticacao_e_relogio_dos_fatores.sql:551-569` e `:581-595`. A spec (RF-D25, R0021-38) promete que o gatilho "não faz nada que possa esperar", e a revisão da spec aceitou o insert em `public.auditoria` porque ela "só tem gatilho de update e delete" e chave por identidade. Isso cobre as travas de linha e de chave única, não as de relação: o insert em `public.auditoria` (tabela particionada, `20261205120400`) e o upsert em `privado.fatores_conhecidos` e `privado.senhas_trocadas` tomam `RowExclusiveLock` na tabela (e nas partições), e esperam qualquer DDL que segure trava forte nelas: a migração futura que crie a partição de 2029 ou altere `auditoria`, um `alter table` nas tabelas novas. Essa espera, dentro da transação do Auth, chega ao `statement_timeout` do papel do Auth, cancela com `57014`, que `exception when others` não pega, e o cadastro, a confirmação ou a remoção do fator (ou a troca de senha) falha. O caso exige DDL concorrente com operação de fator ou de senha, por isso baixa; mas é o modo de falha que o R0021-38 quis fechar.

**Correção proposta.** Pôr `set lock_timeout = '200ms'` como atributo das duas funções de gatilho (`create or replace function ... set search_path = '' set lock_timeout = '200ms'`): vale só durante a execução da função, e o erro `55P03` é pego pelo `exception when others` (no de fatores, nada gravado, impressão divergente, falha fechada; no da senha, a marca vai para as pendentes). Isso enfraquece a Prova 59 como está (a trava que espera passaria a cair em `55P03` dentro do prazo, e a TAD14l continuaria passando, como a revisão da spec já observou): ajustar a TAD14l e a TAD16e para exigir também que o insert termine bem antes do `lock_timeout` (por exemplo, `clock_timestamp()` antes e depois, menos de 100 ms) ou que a segunda conexão não veja espera em `pg_locks` do tipo `advisory`. Registrar no AGENTS.md junto com a armadilha dos gatilhos.

### R020A-02 (baixa): a carga inicial da migração 2 nunca roda com dados no ensaio

**Evidência.** `20261220100100_...sql:626-641`. O ensaio aplica as migrações (duas vezes) antes de qualquer fixture, com `auth.mfa_factors` vazia: o laço da carga nunca executa. A sabotagem I (impressão inválida, `mudou_em = now()`, `avisado_em` nulo) passa o ensaio inteiro. A carga decide o estado de cada administradora no dia da implantação: um erro nela bloqueia todas por 24 horas (`recente`) ou manda o e-mail "fatores mudaram" a todas na primeira passada; um erro na outra direção (impressão certa com `mudou_em` antigo para um conjunto que mudou ontem) abriria a guarda do fator mais cedo. O desvio 3 (a carga com `pg_advisory_xact_lock`, que espera) também não é exercitado.

**Correção proposta.** Uma verificação (TAD17, por exemplo) que aplique a migração 2 sobre fatores existentes: num banco do ensaio, `drop trigger` e `truncate` de `privado.fatores_conhecidos`, inserir fatores com `created_at` e `updated_at` conhecidos (um verificado, um verificado e um não verificado, uma linha já gravada pelo "gatilho"), rodar o bloco da carga (extraído para `privado.carregar_fatores_conhecidos()` chamada pela migração, ou relendo o arquivo com `\i` numa transação desfeita) e conferir impressão igual à de agora, `mudou_em` igual ao maior `created_at`/`updated_at`, `avisado_em = mudou_em`, a linha existente intacta e nenhum e-mail na passada seguinte.

### R020A-03 (baixa): a condição de `importar_usuarios` não é provada

**Evidência.** `20261220100300_...sql` (bloco depois de `importação inválida`); `qa/banco/administracao-telas.sql:499-516`. A TAD09i prova que convidar, trocar e-mail, desativar, reativar e liberar sem papel privilegiado passam sem `totp` recente; a TAD09n, anonimizar e reenviar; a TAD08d, os papéis. A importação sem linha privilegiada não aparece, e todas as chamadas de `importar_usuarios` do `contas.sql` (CNT07) passaram a usar `teste.como_reautenticado`. A sabotagem C (exigir sempre) passa o ensaio inteiro. Não é furo de segurança (falharia fechado), mas a promessa do RF-D20 de que a ação sem efeito privilegiado não muda fica sem prova numa das onze, e é a única cuja condição lê uma estrutura (`p_linhas`) em vez de uma coluna.

**Correção proposta.** Acrescentar à TAD09i uma importação com uma linha só de `agente` (e outra sem `papeis`), com `teste.como_reautenticado(:'adm', 'aal2', 7200)`, conferindo `ok` e o convite criado.

### R020A-04 (baixa): o método `totp` da sessão viva não tem verificação própria

**Evidência.** `20261220100100_...sql:225`. Sem o filtro `c.authentication_method::text = 'totp'` (sabotagem B), nenhuma verificação falha: as TAD12 montam a sessão com a linha `password` recente (`teste.como_reautenticado` grava `password` com `now()`), mas toda fixture em que só a linha `totp` é antiga também tem o `amr` do JWT antigo, e a parte 3 recusa no lugar da parte 2. A parte 3 cobre o caso hoje, porque o `amr` sai das mesmas linhas de `mfa_amr_claims`; a parte 2 existe justamente para não depender só dele (P-330, R0021-30), e uma regressão no filtro passaria sem aviso.

**Correção proposta.** Uma TAD12j com sessão em `aal2`, `factor_id` do fator estabelecido, linha `password` de agora, linha `totp` de 2 horas atrás e o `amr` do JWT com `totp` de agora (o estado em que só a parte 2 decide), esperando `28R01`; e incluí-la na lista da Prova 54.

### R020A-05 (baixa): o `id_evento` do aviso depende do fuso da conexão

**Evidência.** `20261220100100_...sql:325`: `md5(p_aviso || ':' || p_afetado::text || ':' || coalesce(v_marca, p_desde, now())::text)`. O texto de um `timestamptz` sai no `TimeZone` da sessão; a mesma marca gera `id_evento` diferente em conexões com fusos diferentes, e o `on conflict (id_evento, canal, destino) do nothing` deixa de deduplicar entre elas. Hoje a idempotência se sustenta pelo `avisado_em` gravado na mesma transação (uma passada repetida não reenvia), então o efeito é só a perda da segunda barreira; a spec descreve o `id_evento` como determinístico pela marca.

**Correção proposta.** Usar uma forma independente do fuso, por exemplo `extract(epoch from v_marca)::text` ou `to_char(v_marca at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US')`, numa migração nova (a 2 já está versionada), ou registrar a dependência como premissa (a conexão dos jobs em UTC).

### R020A-06 (baixa): a porta TypeScript mora fora do módulo que a spec nomeia, sem registro no desvio

**Evidência.** A spec (RF-D20, seção 4) põe `reautenticacaoRecente` em `lib/dominio/autenticacao.ts`, "ao lado de `recuperacaoRecente`, e num módulo sem Zod quando a tela precisar delas"; a implementação criou `lib/dominio/reautenticacao.ts` (sem Zod), com as duas funções e as constantes. A escolha é melhor (a tela vai importar o valor, e `autenticacao.ts` importa o Zod), mas não está na lista de "Desvios na implementação", e a fase B pode procurar a função no lugar errado ou duplicá-la.

**Correção proposta.** Acrescentar o item aos desvios da spec e citar o módulo na linha do AGENTS.md sobre a reautenticação.

## 6. Observações sem achado

- **Fase A sozinha não vai para produção.** Sem a etapa `fatores` em TypeScript (fase B), nada chama `privado.conferir_fatores_conhecidos` nem `privado.avisar_trocas_de_senha`: nenhum aviso de fatores ou de senha sai, e as marcas de `privado.trocas_de_senha_pendentes` não são consolidadas. A spec aceita isso só para a janela entre a migração e o código novo; as duas funções ainda precisam entrar em `FUNCOES_DA_CONEXAO_DIRETA` (CT-H07) na fase B.
- **O "desde" do primeiro aviso depois da carga.** Com `avisado_em = mudou_em` da carga, o primeiro e-mail de fatores depois da implantação diz "mudaram desde <data do cadastro antigo do fator>", que pode ser de meses atrás. É o que a spec define (`p_desde` é o `avisado_em` anterior) e é verdadeiro ("desde"), mas pode confundir quem lê; vale a Designer conferir o texto (PEND-271).
- **Criação dos gatilhos no projeto hospedado** (em `auth.mfa_factors` e `auth.users`, pelo dono das migrações) e o `set local lock_timeout` no `db push` continuam a verificar no CT-D13, como a spec diz; são portão de release.

## 7. Recomendação

Nenhum achado bloqueia a fase B. Corrigir R020A-02, R020A-03 e R020A-04 junto com a fase B (só verificações novas) e decidir R020A-01 e R020A-05 antes do release da 0.20.0, porque mudam funções já versionadas (exigem migração nova e ajuste da Prova 59). R020A-06 é só documentação.
