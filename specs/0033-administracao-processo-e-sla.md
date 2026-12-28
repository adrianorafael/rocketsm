# Spec 0033: administração de processo, SLA, parâmetros e autenticação

- **Situação:** proposta, aprovação pendente (seção 14). Base conferida: 0.32.1.
- **Telas:** TELA-218 SLA, TELA-219 Definição de SLA, TELA-220 Calendário de expediente, TELA-221 Matriz de prioridade, TELA-222 Estados e motivos de espera, TELA-237 Parâmetros gerais, TELA-234 Autenticação.
- **Requisitos de produto:** RF-222, RF-224, RF-226, RF-337, RF-339, RF-344 a RF-347, RF-350 (todos em parte, ver a seção 3).
- **Prefixos:** RF-PS, CT-PS, ensaio APS, fixtures `c3300000`, provas 440 a 459, migrações a partir de `20270112100000`.

## 1. Objetivo

Dar ao administrador as telas que faltam para a instalação operar nesta semana. Sem elas, três coisas não acontecem:

1. **Não há SLA.** Nenhuma migração nem o seed carregam o calendário "Expediente padrão" ou as definições de RN-303 (só as fixtures do ensaio inserem). Numa instalação nova, `privado.definicao_sla_aplicavel` não acha nada e nenhum relógio nasce. Também não há RPC para criar definição ou calendário, e a sessão não tem grant de escrita nas tabelas.
2. **O go-live não conclui.** O item automático `mfa_administradores` lê `instalacao.mfa_obrigatorio_papeis`, e nada no produto grava essa coluna.
3. **Matriz, motivos de espera e parâmetros** têm servidor (spec 0013), mas não têm tela.

## 2. O que já existe (conferido nas migrações e no código)

| Peça | Situação |
|---|---|
| Parâmetros e fuso | `ler_parametros`, `salvar_parametro`, `salvar_fuso_padrao`; regra em `privado.parametro_invalido` e na porta TypeScript |
| Matriz | `ler_matriz_prioridade`, `definir_matriz_prioridade` (trava por hash, versões) |
| Estados e motivos | `ler_estados_e_motivos`, `salvar_rotulo_estado`, `salvar_motivo_espera`, códigos de resolução e motivos de cancelamento |
| TypeScript | `lib/dados/configuracao.ts`, `lib/casos-de-uso/administracao/configuracao.ts`, `app/_acoes/configuracao.ts` (todas com `exigirAdministracao`) |
| SLA | Tabelas `definicoes_sla`, `calendarios`, `horarios_expediente`, `feriados`, `regras_escalonamento`; relógio em SQL e em `lib/dominio/sla/`; gatilhos de recálculo em feriados e horários; o tique recalcula em lotes |
| Autenticação | Colunas em `instalacao`; `privado.mfa_satisfeito()` e `minha_autorizacao()` já aplicam `mfa_obrigatorio_papeis`; reautenticação (spec 0021) pronta |
| Telas | Moldura, `sessaoDaAdministracao()`, 404 pelo proxy em todo `/administracao`, diálogo "Confirme que é você" |

**Sem consumidor no produto**, apesar de existirem no banco:

- `login_senha_ativo`, `login_google_ativo`, `login_microsoft_ativo`, `login_saml_ativo`, `dominios_sso`, `provisionamento_jit`: nada no código lê (não há `signInWithOAuth`).
- Parâmetros `anexo_tamanho_maximo_mb`, `anexo_tipos_permitidos`, `carrinho_validade_dias`, `itens_por_pagina`: só a carga inicial os cita.
- `estados_por_tipo.rotulo`: as telas usam rótulos fixos em TypeScript (`lib/dominio/portal/apresentacao.ts` e afins).

## 3. Fora de escopo

- SSO (Google, Entra ID, SAML), política de senha, proteção contra senha vazada, validade de sessão e provedores: dependem do painel do Supabase, **a verificar** (R4), e não aparecem na tela.
- Condições de SLA por serviço, grupo e categoria, ordem de avaliação (RN-306, RN-307): o esquema não as tem. A condição por item de catálogo é preservada como está, sem edição.
- Regras de escalonamento por definição, duplicar definição, feriado recorrente e exceções de calendário.
- Rótulos de estado editáveis, códigos de resolução e motivos de cancelamento na tela (sem quadro no design; as RPCs ficam como estão).
- TELA-201 (checklist), identidade visual e privacidade.
- Qualquer mudança no cálculo do relógio (`somar_minutos_uteis`, `minutos_uteis_entre`, `aplicar_evento_relogio`) ou nas fixtures de paridade.

## 4. Requisitos

### Comuns

- **RF-PS01** Toda página começa por `sessaoDaAdministracao()`, antes de ler `params`; sem `loading.tsx`; 404 para quem não administra. A moldura ganha as seções "Processo e SLA" e "Instalação"; `SecaoEstreita` passa a listar todas.
- **RF-PS02** Gravação por Server Action, com `onSubmit` e `preventDefault` (o que foi digitado fica quando o servidor recusa), trava otimista (conflito: "Atualize a página") e `MensagemDaAcao`. Nenhum atributo `style`.

### TELA-218 SLA

- **RF-PS03** Tabela das definições (nome, tipo, métrica, prioridade, meta escrita como "8 h úteis" ou "4 h corridas", calendário, situação, selo "Padrão FeedSM"), com filtro por tipo e situação (padrão: ativas). Versões substituídas não aparecem. Abaixo, a lista de calendários (leva à TELA-220) e o cartão fixo dos avisos.
- **RF-PS04** Sem nenhuma definição, o estado vazio oferece "Carregar padrão FeedSM": cria o calendário "Expediente padrão" (segunda a sexta, 08:00 a 18:00, fuso da instalação), o "24x7", os feriados nacionais (25/12/2026 e os de 2027) e as 28 definições de RN-303 com `padrao_itil`. Só roda com a tabela vazia. Registros criados antes **não** ganham relógio. A tela diz isso.
- **RF-PS05** Feriados carregados: os nove fixos em lei (01/01, 21/04, 01/05, 07/09, 12/10, 02/11, 15/11, 20/11, 25/12). A lista é revisada pelo administrador (a verificar com a empresa: Sexta-feira Santa e pontos facultativos).

### TELA-219 Definição de SLA

- **RF-PS06** Campos: nome, tipo, nível, métrica, prioridade (ou "todas"), meta (número e unidade), calendário, estados que pausam, avisos (percentuais de 1 a 99), reatribuir ao coordenador em 100%, ativa. Tipo, nível e métrica não mudam na edição. Desativar no lugar de apagar. `/administracao/sla/nova` cria.
- **RF-PS07** Exemplo calculado: para um início informado, o vencimento pela porta TypeScript (`somarMinutosUteis`), com o calendário escolhido. Só leitura.
- **RF-PS08 (efeito em registros abertos, RN-308)** Editar meta, calendário, prioridade, pausas, avisos ou reatribuição de uma definição **que já tem relógio** cria uma definição nova e marca a anterior como inativa e substituída. A nova leva as regras de escalonamento e passa a ser o padrão dos grupos que apontavam para a anterior. Os relógios existentes continuam na anterior, inclusive na reabertura. Mudar só o nome, ou só ativar e desativar, grava na própria linha. Exceção já vigente (RN-321): registro que muda de prioridade é reavaliado pela definição ativa. A lateral diz quantos relógios em curso ficam na versão antiga.

### TELA-220 Calendário de expediente

- **RF-PS09** `/administracao/calendarios/<id>` e `/novo`: nome, fuso, 24x7, sete dias com uma ou duas faixas, feriados (adicionar, remover, importar CSV `AAAA-MM-DD;nome`, até 200 linhas, lido no navegador e conferido no servidor).
- **RF-PS10** O banco recusa calendário sem 24x7 e sem faixa (faria a abertura de registro falhar), faixas sobrepostas ou com fim antes do início, fuso desconhecido e desativação de calendário usado por definição ativa.
- **RF-PS11 (efeito em registros abertos, RN-319)** Mudar faixas, feriados, fuso ou 24x7 marca os relógios em curso do calendário; o tique recalcula em lotes, com a mesma meta. O vencimento pode antecipar e virar violação no tique seguinte; relógio já violado continua violado; relógio pausado recalcula ao retomar. A tela mostra a quantidade antes de salvar e pede confirmação quando for maior que zero.

### TELA-221 Matriz de prioridade

- **RF-PS12** Abre em leitura; "Editar" mostra os nove seletores. Histórico com autor e data. Aviso: vale para cálculos feitos depois; registros existentes mantêm a prioridade. Usa as RPCs atuais, sem migração.

### TELA-222 Estados e motivos de espera

- **RF-PS13** Abas por tipo com os estados **só em leitura** (nome técnico e rótulo), com o aviso de que a edição de rótulo entra depois. Motivos de espera: rótulo, "Pausa o SLA" e ativo, pela RPC atual.
- **RF-PS14 (defeito a corrigir)** Hoje, desligar a pausa de um motivo com registros em espera deixa o relógio pausado para sempre: o gatilho decide retomar pelo valor **atual** do motivo. `privado.sla_ao_alterar_tarefa` passa a retomar quando o estado ou o motivo mudou, o novo não pausa e o relógio tem `pausado_desde`. A mudança da opção vale para esperas novas; a espera em curso segue até o registro sair dela.

### TELA-237 Parâmetros gerais

- **RF-PS15** Editáveis: fuso, fechamento automático do incidente (dias úteis) e janela de edição de nota (minutos). Os outros quatro aparecem em leitura com "Ainda sem efeito nesta versão". Formato do número de registro em leitura. Sem migração.

### TELA-234 Autenticação

- **RF-PS16** Cartão "E-mail e senha": em leitura (ativo), e o modo de cadastro (`ler_modo_de_cadastro`), em leitura.
- **RF-PS17** Cartão "Verificação em duas etapas": caixas por papel para `mfa_obrigatorio_papeis`, com a recomendação da RF-347 e o aviso persistente enquanto `administrador` estiver desligado. Ligar ou desligar exige administrador em aal2 e reautenticação (PEND-282). Antes de salvar, confirmação: quem não tem fator será levado ao cadastro no próximo acesso.
- **RF-PS18** O cartão de SSO não é desenhado.

## 5. Telas e rotas

| Tela | Rota | Leitura | Gravação |
|---|---|---|---|
| TELA-218 | `/administracao/sla` | `ler_sla_da_administracao` | `carregar_sla_padrao` |
| TELA-219 | `/administracao/sla/[definicao]`, `/administracao/sla/nova` | idem | `salvar_definicao_sla` |
| TELA-220 | `/administracao/calendarios/[calendario]`, `/administracao/calendarios/novo` | idem | `salvar_calendario` |
| TELA-221 | `/administracao/prioridade` | existente | existente |
| TELA-222 | `/administracao/estados-e-motivos` | existente | `salvar_motivo_espera` |
| TELA-237 | `/administracao/parametros` | existente | existentes |
| TELA-234 | `/administracao/autenticacao` | `ler_autenticacao_da_administracao` | `definir_mfa_obrigatorio` |

Todas em `lib/rotas.ts`. Nenhum arquivo novo em `public/`: o `matcher` do proxy não muda.

## 6. Contratos novos

Todos `security definer`, `set search_path = ''`, primeira instrução `privado.entrar_na_administracao(...)`, `revoke` de `public` e `anon`, `grant` a `authenticated`, resposta lida por esquema Zod estrito.

| Função | Entrada | Resposta |
|---|---|---|
| `ler_sla_da_administracao()` | nada | `{definicoes: [...campos, atualizado_em, relogios_em_curso, tem_relogios], calendarios: [{id, nome, fuso, vinte_quatro_sete, ativo, atualizado_em, horarios, feriados, relogios_em_curso, definicoes_ativas}]}`; sem as substituídas |
| `carregar_sla_padrao(p_id_correlacao)` | nada | `{definicoes, feriados}`; `23505` se já há definição ou calendário |
| `salvar_definicao_sla(p_id, p_atualizado_em, p_dados jsonb, p_id_correlacao)` | chaves em lista fechada; `p_id` nulo cria | `{id, nova_versao, atualizado_em}` |
| `salvar_calendario(p_id, p_atualizado_em, p_dados jsonb, p_id_correlacao)` | nome, fuso, 24x7, ativo, horários e feriados inteiros | `{id, relogios_marcados, atualizado_em}` |
| `ler_autenticacao_da_administracao()` | nada | `{mfa_obrigatorio_papeis, login_senha_ativo, atualizado_em}` |
| `definir_mfa_obrigatorio(p_papeis text[], p_atualizado_em, p_id_correlacao)` | papéis da lista fechada, sem repetição | `{mfa_obrigatorio_papeis, atualizado_em}` |

- Erros: `42501`, `P0002`, `40001` (trava), `22023` (entrada), `23514` (regra), `23505` (duplicado), `28R01` e `28R02` (só no MFA). `lib/dados` traduz para as mensagens do domínio; a do banco nunca sai.
- `salvar_calendario` só regrava faixas e feriados quando o conjunto mudou; fuso ou 24x7 alterados marcam `precisa_recalculo` na própria função (os gatilhos atuais não cobrem `calendarios`). Trava a linha do calendário com `for no key update`.
- `salvar_definicao_sla` trava a definição com `for update` antes de decidir se versiona; o insert de relógio (chave estrangeira) espera.
- `definir_mfa_obrigatorio` chama `perform privado.exigir_reautenticacao();` numa linha só, depois da guarda. Entra na tabela do RF-D20.

### Migrações

1. `20270112100000_amplia_sla_para_a_administracao.sql`: `calendarios.atualizado_em` (com o gatilho), `definicoes_sla.substituida_por`, trilha em `horarios_expediente` e `regras_escalonamento`.
2. `20270112100100_cria_rpcs_de_sla_da_administracao.sql`: as quatro RPCs de SLA.
3. `20270112100200_retoma_relogio_pausado.sql`: cópia de `privado.sla_ao_alterar_tarefa` (RF-PS14).
4. `20270112100300_cria_rpcs_de_autenticacao_da_administracao.sql`: as duas RPCs de autenticação.

Compatíveis com a versão anterior do código (R10): só colunas com padrão, funções novas e uma correção de gatilho.

## 7. Segurança e ameaças

| Ameaça | Controle |
|---|---|
| Chamada direta pela Data API | Guarda no banco em toda função; tabelas sem grant de escrita |
| Sessão roubada desliga o MFA | aal2 quando exigido e reautenticação sempre |
| Ligar MFA e trancar a administração | A reautenticação exige fator TOTP estabelecido de quem age; desbloqueio pelo operador (RB-15) |
| Perfil isolado de demonstração muda configuração da instalação | As funções de gravação novas recusam `privado.perfil_demo_isolado()` (`42501`). Configuração não tem lote |
| Calendário sem expediente derruba a abertura de registro | RF-PS10 no banco |
| Edição retroativa de prazo | RF-PS08; contagens sem ids (não revelam registro sensível) |
| CSV hostil | Lido como texto, limite de linhas, data e nome conferidos no Zod e no banco; a tela escapa |
| Recálculo em massa | Lote do tique (500); confirmação na tela |

## 8. Casos de teste

**Unitários** (`tests/unit/`): CT-PS01 formato da meta; CT-PS02 leitura do CSV; CT-PS03 entradas do Zod e tradução dos erros; CT-PS04 exemplo de vencimento (Natal: 4 h a partir de 24/12/2026 16:00 vence em 28/12 às 10:00); CT-PS05 Server Actions recusam quem não administra; CT-PS06 telas sem `loading.tsx`, rotas e moldura; CT-PS07 a lista do padrão tem 28 definições iguais à RN-303.

**Ensaio** (`qa/banco/administracao-processo.sql`, APS, prefixo `c3300000`, antes do `configuracao.sql`; o prefixo `c3000000` pedido já é do `conhecimento-atendimento.sql`):

- APS01 quem não administra, sem MFA satisfeito e perfil isolado recebem `42501` em cada função.
- APS02 carga do padrão: contagens; segunda carga recusada.
- APS03 definição com relógio versiona, o relógio antigo mantém meta e calendário, o registro novo usa a nova; sem relógio, grava no lugar; só o nome não versiona.
- APS04 calendário: recusas do RF-PS10; fuso ou feriado marcam os relógios em curso; gravação igual não marca.
- APS05 motivo com pausa desligada durante a espera: ao sair, o relógio retoma.
- APS06 MFA: sem reautenticação recente `28R01`; fator novo `28R02`; papel inválido `22023`; com tudo certo, grava e audita.
- APS07 trava otimista (`40001`).

A carga do padrão roda dentro de transação desfeita, para não mudar a definição escolhida nos arquivos seguintes.

**Provas** (440 a 459, `provar_sem` ou linha de forma fixa): 440 sem a guarda da leitura de SLA; 441 sem a guarda das gravações; 442 sem a recusa do perfil isolado; 443 sem o versionamento; 444 sem a recusa de calendário sem faixa; 445 sem a marca de recálculo por fuso; 446 sem a migração 3 (APS05); 447 sem a reautenticação do MFA; 448 sem a recusa da segunda carga. 449 a 459 livres para a revisão.

**E2E** (`E2E_SO_ADM_PROCESSO=1`): falso em `tests/e2e/administracao-falso.mjs`; 404 de quem não administra; carregar o padrão; editar definição com relógios; salvar calendário com CSV e confirmação; editar matriz; desligar pausa de motivo; mudar parâmetro; ligar MFA passando pelo diálogo; axe, 320 px e zero violação de CSP.

## 9. A verificar

- CT-D13 e PEND-275: o `totp` do `amr` renovado num projeto real (a reautenticação depende disso).
- Se `privado.registrar_auditoria` grava `registro_id` legível em `horarios_expediente` (sem `id`; o esperado é `?`).
- Lista de feriados e a Sexta-feira Santa com a empresa.
- Fusos aceitos: conferir contra `pg_timezone_names` no projeto.
- SSO e política de senha no painel do Supabase (fora desta spec).

## 10. Decisões abertas

| | Decisão | Recomendação |
|---|---|---|
| D-1 | Padrão de SLA por botão (RF-PS04) ou por migração | **Botão.** Carregar por migração muda a definição escolhida nas fixtures do ensaio e cria um segundo "Expediente padrão" na bateria. Registrar o passo no runbook, antes do primeiro chamado |
| D-2 | Versionar a definição (RF-PS08) ou copiar todos os campos para o relógio | **Versionar.** Não toca o relógio nem a paridade |
| D-3 | Nome da empresa e encarregado não têm escritor no produto (nesta base), e são itens do go-live | **Incluir** na TELA-237 um cartão "Identificação" com a RPC `salvar_identificacao_da_instalacao` (mesma guarda, trava por `atualizado_em`, em `20270112100400`), se nenhuma outra spec desta semana cobrir |
| D-4 | Parâmetros sem efeito | **Leitura com aviso**, como no RF-PS15 |
| D-5 | Rótulos de estado | **Leitura** nesta versão; editar sem as telas lerem engana |
| D-6 | Ordem de corte se o dia não bastar | Primeiro: TELA-234, 218 a 220 e RF-PS14. Depois 221 e 237. Por último 222 |

**Nota de decisões (PO delegado, 2026-12-23).** D-1 a D-6 seguem a recomendação da tabela, com uma mudança na D-3: a spec 0034 (commit `4a41ca6`) assumiu o nome da empresa e o encarregado, com `salvar_identificacao_da_instalacao`. Esta spec **não** cria o cartão "Identificação", essa RPC nem a migração `20270112100400`; o go-live depende das duas specs. Revisão G1 com as condições em `docs/09-seguranca/revisao-spec-0033.md`.

**Prazo do go-live:** ligar o MFA exige fator TOTP estabelecido há 24 horas (`28R02`). Os administradores precisam cadastrar o fator **um dia antes** do go-live.

## 11. Pendências propostas (sem número)

- Ligar ao produto os parâmetros sem efeito (anexos, carrinho, itens por página).
- Telas e catálogo de ações lerem os rótulos de estado do banco (RF-339).
- Condições de SLA por serviço, grupo, categoria e item, com ordem de avaliação (RF-224, RF-225).
- Códigos de resolução e motivos de cancelamento na tela.
- SSO (RF-346) e o que dele depende do painel.
- Atualizar RF-223 (fala em 20 definições; RN-303 tem 28) e a RF-353 (go-live) quanto ao SLA carregado.
- Item de go-live "há SLA ativo".

## 12. Documentação a atualizar na entrega (R13)

`CHANGELOG.md`, versão no `package.json`, `README.md`, `docs/provisionamento.md` (carregar o padrão, cadastrar o fator na véspera, ligar o MFA), runbook de SLA, `AGENTS.md` (armadilhas: versionamento e linhas de forma fixa).

## 13. Estimativa

Um dia de agente, sem folga: banco e ensaio 2 h; dados, casos de uso e ações 1 h; sete telas 3 h 30 min; e2e, provas e documentação 2 h. A revisão por outra pessoa (R19) e o portão de release ficam fora da conta. Com o dia apertado, vale a ordem de corte da D-6.

## 14. Aprovação

- [ ] Product Owner: escopo, D-1 a D-6.
- [ ] Revisão de segurança: RF-PS08, RF-PS14, RF-PS17 e seção 7.

Aprovação: **pendente**.

## 15. Emendas das condições do G1 (implementação)

As condições C1 a C12 de `docs/09-seguranca/revisao-spec-0033.md` valem sobre o texto acima. Cada emenda entra antes do código da sua parte.

### Emenda 1: correção do relógio (C1, C3; G0033-01, 04 e 05)

- **RF-PS14** passa a decidir pelo relógio, não pelo motivo antigo. Só quando estado ou motivo de espera muda (mudança só de prioridade não mexe na espera em curso): pausa se o estado e o motivo novos pausam e `pausado_desde` é nulo; retoma se não pausam e `pausado_desde` não é nulo. Cobre os dois sentidos (desligar e ligar "Pausa o SLA" durante a espera). Não há projeto hospedado com relógio preso, então não há correção de dado.
- **RN-303 (problema):** o relógio de resposta de `problema` é cumprido (ou cancelado, se o destino é cancelamento) ao sair de `novo`.
- **RF-PS11:** `privado.avaliar_slas` não avalia marco de relógio com `precisa_recalculo`; o relógio que o lote não recalculou espera o tique seguinte.
- Migrações: `20270112100200_retoma_relogio_pausado.sql` (cópia de `privado.sla_ao_alterar_tarefa`) e `20270112100500_nao_avalia_relogio_marcado.sql` (cópia de `privado.avaliar_slas`, sem mudar as chaves da resposta). Nenhuma função de C12 é recriada e `tests/fixtures/sla-casos.json` não muda: a decisão de pausar não tem porta TypeScript.
- As metades de C1 (remarcar todos os relógios, G0033-02) e de C2 (prova de capacidade, G0033-03) moram em `salvar_calendario` e `salvar_definicao_sla` e entram na parte 3, com as RPCs.
- Ensaio: APS05a, APS05b, APS08 e APS09. Provas 446 (retomada), 449 (pausa), 450 (resposta do problema) e 451 (marco de relógio marcado), por linha trocada.

### Emenda 2: TELA-234 (C10; G0033-12; RF-D20 da spec 0021)

- **Lista fechada** de papéis em `definir_mfa_obrigatorio`: `solicitante`, `agente`, `coordenador`, `gestor_de_mudancas`, `administrador`, `auditor`. Nulo, repetido ou fora dela: `22023`. Lista vazia é aceita.
- **Efeito imediato:** a mudança vale na próxima requisição de quem está em `aal1` (não no próximo login). A confirmação diz isso, e há texto próprio para `solicitante`, porque todo mundo tem esse papel.
- **Sem trancar a administração:** não há regra própria. A reautenticação (RF-D20) só passa com sessão `aal2` e um fator TOTP verificado e estabelecido há 24 horas, então quem liga continua entrando; os demais sem fator são levados ao cadastro, que funciona em `aal1` (desbloqueio: RB-15).
- A função nova entra na tabela do RF-D20 da spec 0021. O perfil isolado de demonstração já é recusado pela guarda (`papeis_atuais` tira `administrador` dele), por isso não há recusa nem prova próprias (G0033-10).
- Ensaio: APS01 (partes de autenticação) e APS06. Provas 442 (guardas), 447 (reautenticação) e 457 (lista de papéis).

### Emenda 3: SLA e calendários (C2, C4 a C8, C11; G0033-02, 03, 06 a 09, 13 e 15)

- **RPCs** em `20270112100100`: `ler_sla_da_administracao` (sem as definições substituídas, com `relogios_em_curso` e `tem_relogios` por definição e `relogios_em_curso` e `definicoes_ativas` por calendário), `carregar_sla_padrao`, `salvar_definicao_sla` e `salvar_calendario`, todas `security definer` com `privado.entrar_na_administracao`. A coluna `definicoes_sla.substituida_por` e o `calendarios.atualizado_em` vêm em `20270112100000`.
- **Versão (RF-PS08, C4):** definição com relógio que muda meta, calendário, prioridade, pausas, avisos ou reatribuição ganha uma linha nova; a antiga fica inativa com `substituida_por`. Gravar sobre a substituída é `40001`; chave ativa repetida (tipo, métrica, prioridade) é `23505`. A meta do relógio é lida com `for key share` (C5).
- **Capacidade (C2):** as duas gravações chamam `privado.somar_minutos_uteis` com a maior meta ativa do calendário (ou a da definição) e recusam com `23514`; calendário sem faixa e sem 24x7, inativo na definição ou desativado com definição ativa também. Tetos: 14 faixas (duas por dia) e 500 feriados.
- **Recálculo (C1, metade da parte 3):** mudar faixas, feriados, fuso ou 24x7 marca `precisa_recalculo` em todo relógio aberto do calendário, também nos já marcados; a resposta traz `relogios_marcados`. Faixas e feriados são gravados por diferença (C6).
- **Trava (C5):** as três gravações tomam `pg_advisory_xact_lock(21033, 1)` e recusam fora de READ COMMITTED; `40P01` e `55P03` voltam à tela como "tente de novo".
- **Padrão (C7):** só com a lista vazia (`23505` na segunda carga), as 28 definições da RN-303 (`tests/fixtures/sla-padrao.json`), o "Expediente padrão", o "24x7" e os feriados nacionais fixos do ano corrente e do seguinte.
- **Telas (C11):** guarda antes de `params` e `searchParams`, sem `loading.tsx`, CSV de feriados lido no navegador sem Zod (`lib/dominio/configuracao/sla.ts`) e conferido de novo no servidor, diálogos fora do formulário.
- Ensaio: APS01e a APS01i, APS02 a APS04, APS10 a APS14 e APS16. Provas 440, 441, 443 a 445, 448 e 452 a 456 e 458, por linha trocada.

### Desvios da implementação da parte 3

1. A meta é digitada como número e unidade (minutos, horas ou dias) e gravada em minutos; a lista mostra "8 h úteis" ou "15 min corridos" pelo calendário da definição.
2. A TELA-218 tem o filtro por tipo e situação por `searchParams` (GET), sem busca por texto.
3. A TELA-220 não mostra feriados de outros calendários nem o ano por abas: a lista é a do calendário, em ordem de data.
4. A medição de tempo da gravação por diferença (C6) não foi feita: fica a verificar num projeto.
5. O e2e roda contra o falso `tests/e2e/adm-sla-falso.mjs`, que repete só a forma das respostas; as regras do banco estão no ensaio.

### Desvios da implementação das partes 4 e 5

6. RF-PS07: o exemplo de vencimento usa o instante em que a tela abre como início, sem campo para informar outro.
7. TELA-221: o histórico lista versão, data e autor; as células de cada versão não são mostradas.
8. TELA-237: o fuso tem formulário próprio, separado dos parâmetros, cada um com a sua trava; os parâmetros sem efeito aparecem numa lista de leitura.
9. TELA-222: os motivos de espera são cartões (um formulário por motivo), não linhas de tabela, porque formulário dentro de `<tr>` é HTML inválido.

## 16. Correção da PEND-605 (0.42.1)

`privado.avaliar_slas` ganhou cópia em `20270114100000_isola_relogio_com_falha.sql` com cada relógio num bloco `begin ... exception when others`, no recálculo e no marco. A falha desfaz só o que aquele relógio fez e entra na lista `relogios_com_falha` da resposta (id do relógio e sqlstate); o tique registra `job.sla_relogio_falhou` só com o código. O relógio que falha no recálculo continua marcado, e o marco dele não é avaliado (falha fechada); o que falha no marco volta no tique seguinte. Ensaio APS17a a APS17c; Prova 493; a Prova 451 tira a guarda do marcado das duas cópias.
