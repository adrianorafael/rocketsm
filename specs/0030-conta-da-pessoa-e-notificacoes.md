# Spec 0030: conta da pessoa e notificações

| | |
| --- | --- |
| **Spec** | `specs/0030-conta-da-pessoa-e-notificacoes.md` |
| **Status** | Proposta. Aguarda o G1 e as decisões do PO (seção 15) |
| **Autor** | Analista de produto e arquiteto (IA) |
| **Data** | 2026-12-22 |
| **Versão alvo** | 0.32.0 (fase A), 0.33.0 (fase B) e 0.34.0 (fase C) |
| **Stack** | Next.js 16.5.0, React 19.3.1, Tailwind 4.3.5, @supabase/ssr 0.12.7, @supabase/supabase-js 2.120.0 (auth-js 2.120.0), zod 4.6.7 |
| **Nível de segurança (R7)** | N3 (P-001): dados pessoais e segurança da própria conta |
| **Squad** | Os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |
| **Depende de** | Specs 0003, 0005, 0008, 0017, 0018, 0019, 0021, 0022, 0023 e 0028, já integradas |

## 1. Objetivo

Dar a toda pessoa com conta, em qualquer papel:

- o próprio perfil (TELA-024, `/meu-perfil`);
- as preferências (TELA-025, `/meu-perfil/preferencias`);
- a segurança da conta (TELA-026, `/meu-perfil/seguranca`);
- os próprios dados (TELA-041, `/meu-perfil/meus-dados`);
- o sino com o painel de notificações (TELA-114);
- um menu de conta no cabeçalho, com "Meu perfil" e "Sair" (o portal hoje não tem "Sair").

Três fases, cada uma com revisão própria: **A** (perfil, preferências, meus dados, menu de conta), **B** (segurança da conta) e **C** (notificações no app). B e C dependem só da moldura da fase A.

## 2. O que já existe (conferido no código e nas migrações)

| Peça | Origem | Situação |
| --- | --- | --- |
| `public.perfis` com `nome`, `nome_exibicao`, `telefone`, `cargo`, `departamento`, `localidade`, `departamento_id`, `localizacao_id`, `gestor_id`, `foto_caminho`, `pagina_inicial`, `painel_inicial`, `portal_inicial_id`, `tema`, `densidade`, `fuso` | 20261205120100, 20261211100000 | A sessão tem `update` direto em nove colunas (20261205120900), com `perfis_update_proprio`. Nenhum código em `lib/` usa. `fuso`, `portal_inicial_id` e `foto_caminho` não têm conferência |
| `public.notificacoes_app` (`destinatario_id`, `tarefa_id`, `titulo`, `texto`, `lida_em`, `criado_em`) | 20261205120300 | Gravada pelo despacho e por várias RPCs; a sessão lê as próprias e atualiza `lida_em`. **Nenhuma tela lê**. Retenção de 180 dias e limpeza na anonimização já existem |
| `public.regras_notificacao`, `modelos_mensagem`, `fila_envios`, `privado.reservar_eventos` (cópia vigente em 20261217100100) | Specs 0005, 0014, 0017 | O despacho decide os canais; **não há preferência pessoal** |
| Tabela de preferências de notificação | Não existe | Nova nesta spec |
| `sairDosOutrosDispositivos` (ação e caso de uso, com trilha `sessoes_encerradas_outros`) | Spec 0003 | Sem tela |
| Telas `/trocar-senha` (só troca obrigatória), `/configurar-segundo-fator`, `/confirmar-segundo-fator` | Specs 0018, 0019, 0021 | A troca comum de senha com a senha atual foi prometida pela spec 0003 para `/meu-perfil/seguranca` |
| Aviso por e-mail e no app de troca de senha e de mudança de fatores (gatilhos e etapa `fatores` do tique) | Spec 0021 | Reaproveitado sem mudança |
| `public.exportar_meus_dados` (3 por 24 h, MFA, trilha) e as ações `exportar`, `pedirCorrecao`, `pedirEliminacao` em `app/_acoes/meus-dados.ts` | Spec 0008 | Sem tela |
| Cookie `feedsm-tema` lido em `app/layout.tsx`; CSS `[data-densidade="compacta"]` em `app/globals.css` | Specs 0015 e design | **Nada grava o cookie** e nada põe `data-densidade` |
| `perfis.fuso` | Spec 0015 | Lido nas telas do portal e da central de aprovações |
| Redirecionamentos `/perfil/*`, `/minha-conta/*` e `/meus-dados` para `/meu-perfil/*` | `next.config.ts` | Prontos; as rotas de destino não existem |
| Cabeçalho do portal (avatar sem menu), `MolduraDoConsole`, moldura de `/aprovacoes` | Specs 0015, 0023, 0028 | Sem sino e sem link de perfil |
| `/aprovacoes` (TELA-022, TELA-042, TELA-111) | Spec 0028 | Feita: fora desta spec |

Nas telas de `app/` e `components/` não há perfil, preferências, segurança, meus dados nem sino.

## 3. Fora de escopo

| Item | Motivo |
| --- | --- |
| Feed pessoal (TELA-023, `/feed`, RF-187 a RF-189) | É a linha do tempo de atividade, com filtros, marcação própria e tempo real; `public.meu_feed` não cobre o RF. Spec própria (DA-02) |
| Foto do perfil (parte do RF-423) | Exige bucket, política de Storage, verificação do arquivo e redimensionamento (DA-03) |
| Integrações pessoais e vínculo do Slack (TELA-039, TELA-040, RF-382) | O app do Slack não tem servidor (só as tabelas). A aba "Integrações" não aparece até existir |
| Colunas Slack e Teams na grade de preferências | Sem mensagem direta a pessoa (o despacho conta `sem_destino`) |
| Atalhos de teclado no perfil (RF-431, Fase 2) | Fase 2 |
| "Seguir automaticamente registros que eu comentar" (parte do RF-427) | Muda quem participa do registro; pendência |
| Tempo real no sino (Realtime) | DA-04 |
| Páginas iniciais "Meu feed" e "Painéis" (parte do RF-424) | As telas não existem |
| Fuso pessoal nas datas do console e da administração (parte do RF-430) | Varre muitas telas; pendência |
| Pedidos de correção e eliminação na tela de dados | A TELA-041 não os desenha (DA-07) |
| Sino na moldura da administração | Moldura reduzida (spec 0021); pendência |
| Menções, incidente grave e trecho de nota privada no sino | Não existem eventos de menção nem de incidente grave no banco |

## 4. Requisitos funcionais

### 4.1 Guardas e moldura (fase A)

- **RF-CP01** Rotas em `app/(conta)/meu-perfil/`. Toda página e ação começa por `exigirSessao` (troca de senha pendente e segundo fator pendente seguem o desvio de hoje). Sem papel exigido: toda conta ativa tem o próprio perfil. A moldura segue a P-037: console para quem atende, portal para os demais, pela mesma regra de `app/(conta)/aprovacoes/_sessao.ts`, extraída para `app/(conta)/_sessao.ts`. Sem portal alcançável, um cabeçalho mínimo com a marca, o menu de conta e o sino (nunca uma página sem "Sair").
- **RF-CP02** As seções (Perfil, Preferências, Segurança, Meus dados) são links com `aria-current="page"` em 768 px ou mais; abaixo, a seleção "Seção do perfil". "Integrações" não aparece.
- **RF-CP03** Menu de conta por `<details>`, sem script próprio, no avatar do portal: nome, "Meu perfil" e "Sair" (POST para `sair`). No console, o bloco `Pe` ganha o link "Meu perfil" no nome e nas iniciais. Na administração, o mesmo link no rodapé da moldura.

### 4.2 Perfil (TELA-024, RF-423, RN-769)

- **RF-CP04** Leitura por `public.ler_meu_perfil()`: nome, e-mail, nome de exibição, telefone, cargo, departamento, localização, nome do gestor, papéis e grupos. Só o nome do gestor sai, nunca o id, o e-mail nem o telefone dele.
- **RF-CP05** Só "Nome de exibição" e "Telefone" são editáveis. Os demais são leitura com "Alterado pela administração" (RN-610, RF-423). Papéis e grupos só leitura.
- **RF-CP06** Telefone: vazio (apaga) ou de 8 a 30 caracteres entre dígitos, espaço, `+`, `(`, `)` e `-`, com ao menos 8 dígitos. O erro mostra um exemplo de formato. Nome de exibição: vazio (volta a valer o nome) ou de 2 a 60 caracteres, sem `@`, sem caractere de controle nem de formatação bidirecional ou de largura zero, sem espaços nas pontas.
- **RF-CP07** As duas regras têm duas portas, `lib/dominio/conta/perfil.ts` e `privado.perfil_invalido`, com as fixtures `tests/fixtures/conta-casos.json`. O banco recusa pela RPC; a sessão perde o `update` direto dessas colunas (6.1).
- **RF-CP08** "Descartar" volta aos valores carregados. O envio preserva o que foi digitado quando o servidor recusa (`onSubmit` com `startTransition`).

### 4.3 Preferências (TELA-025, RF-424 a RF-427, RF-430, RF-256, RN-765 a RN-770)

- **RF-CP09** **Página inicial:** "Padrão do seu papel" ou "Portal" (com a escolha entre os portais que a pessoa alcança). `/` passa a honrar `pagina_inicial = 'portal'`; portal que deixou de ser alcançável vale o padrão e a tela avisa "Sua página inicial foi redefinida". "Padrão" grava o valor de hoje (`feed`, que `/` trata como sem escolha) e não muda o destino atual de ninguém.
- **RF-CP10** **Tema** (claro, escuro, seguir o sistema) e **densidade** (confortável, compacta) valem na hora: a ação grava no perfil e nos cookies `feedsm-tema` e `feedsm-densidade` (sem dado pessoal; `Secure`, `SameSite=Lax`, `HttpOnly`, 1 ano; valor padrão apaga o cookie). `app/layout.tsx` põe `data-tema` e `data-densidade`. A ação de entrar lê `public.ler_minha_aparencia()` e grava ou apaga os dois cookies, para outro navegador (RN-766) e para não herdar a escolha de quem usou antes.
- **RF-CP11** **Fuso:** lista fechada de `Intl.supportedValuesOf('timeZone')` mais "Da instalação" (vazio). O banco confere contra `pg_timezone_names`. Vale onde o app já lê `perfis.fuso`; a tela diz isso no texto de apoio.
- **RF-CP12** **Grade de notificações:** uma linha por evento, colunas "No FeedSM" (sempre marcada e desabilitada, "Obrigatória no app", RN-453) e "E-mail". Eventos: registro criado, mudança de estado, atribuído a mim ou ao meu grupo, nota pública, aprovação pedida, aprovação decidida, SLA em risco, SLA violado. Os dois de SLA só aparecem para quem atende. Nota privada não tem linha (nunca vai por e-mail, RN-580). Avisos de conta e de segurança não são configuráveis, e a tela diz isso.
- **RF-CP13** Obrigatórios (RN-453, RF-256): o e-mail de "Aprovação pedida" é desabilitado e marcado; para o solicitante do registro, o e-mail de criação e o de mudança para `resolvido` (incidente), `concluido` ou `nao_concluido` (item) ou `concluida` (requisição) saem sempre, mesmo com a caixa desmarcada (texto de apoio na linha). "Incidente grave" não tem evento no banco (fora de escopo).
- **RF-CP14** A preferência só tira canal que a regra da instalação ligou, nunca acrescenta. Vale para o que o despacho ainda não enfileirou; o que já está na fila sai.
- **RF-CP15** Salvar responde com aviso em região viva ("Preferências salvas") e não recarrega a página.

### 4.4 Meus dados (TELA-041, RF-428, RN-771, RN-753)

- **RF-CP16** Texto do que vem e do que não vem no arquivo (notas privadas ficam fora, P-028). O contador usa `public.minhas_exportacoes()`: "Exportações nas últimas 24 horas: 1 de 3" (o banco conta 24 horas corridas; o design diz "hoje"). No limite, botão desabilitado e a hora em que libera.
- **RF-CP17** "Exportar meus dados" chama a ação existente, mostra "gerando" e, pronto, um link de download de um `Blob` com o nome devolvido. O conteúdo não vai à URL, ao `localStorage` nem ao log. Erro não conta no limite.
- **RF-CP18** O arquivo passa a trazer as preferências de notificação: o caso de uso junta ao JSON a resposta de `minhas_preferencias_de_notificacao()` na chave `preferencias_de_notificacao`. `exportar_meus_dados` não é recriada (R10: o esquema da exportação é estrito no código anterior).

### 4.5 Segurança da conta (TELA-026, RF-429, RF-347, RN-504, RN-510, P-042)

- **RF-CP19** Três blocos: senha, verificação em duas etapas, sessões e acessos. Cada um tem uma ação principal.
- **RF-CP20** **Trocar senha** (no próprio bloco, não pela `/trocar-senha`, que é só a troca obrigatória): senha atual, nova e confirmação, com a política de hoje (mínimo 12, teto de 72 bytes, sem `maxLength`). Ordem na ação: (1) troca pendente vai à tela dela; (2) com fator verificado, `aal2` e `totp` do `amr` há até 540 s, senão o diálogo "Confirme que é você" (sem a condição de fator estabelecido há 24 h, que é das ações privilegiadas); (3) limite `senha_atual:<pessoa>`, 5 em 15 minutos, zerado no acerto, falha fechada; (4) conferência da senha atual no servidor com um cliente descartável, sem cookies (`signInWithPassword` e `signOut` local nele), e `current_password` também no `updateUser`; (5) `updateUser`, `refreshSession`, `signOut({ scope: 'others' })`; (6) `public.registrar_troca_de_senha_propria`. O aviso à pessoa sai pelo gatilho em `auth.users` e pela etapa `fatores` do tique, que já existem: `privado.avisar_trocas_de_senha` lê só `privado.senhas_trocadas` e não consulta `senhas_conhecidas`, então o registro pela RPC nova não o suprime. Senha atual errada: uma mensagem só, sem dizer mais nada.
- **RF-CP21** **Verificação em duas etapas:** sem fator, a recomendação e o botão "Ativar", que leva a `/configurar-segundo-fator` com a volta. Com fator, a data de ativação, "Trocar de aplicativo" e, **só quando nenhum papel da pessoa exige MFA**, "Remover verificação" (conferido na ação, não só na tela). Conta com MFA exigido nunca vê "Remover".
- **RF-CP22** **Trocar de aplicativo**, em passos, todos por POST: (a) código do fator atual (mesma regra de `totp` recente); (b) "Começar" cadastra um fator novo não verificado e mostra QR e chave, depois de avisar quem tem papel privilegiado que as ações sensíveis ficam bloqueadas por 24 horas (spec 0021); (c) o código do aplicativo novo verifica o fator; (d) só então o antigo é removido; (e) `registrar_segundo_fator_cadastrado`. Os limites `segundo_fator` e `segundo_fator_dia` valem. O fator é sempre escolhido no servidor. Abandono antes de (c): o não verificado é removido pelo próximo "Começar" ou por "Descartar", visível enquanto ele existir (com ele, `motivoDoFator` dá `mais_de_um`). Falha em (d): a tela mostra os dois fatores, pede "Remover o antigo" e não diz que a troca terminou.
- **RF-CP23** **Remover verificação:** `totp` recente, diálogo de perigo com foco em "Voltar", remove e encerra as outras sessões.
- **RF-CP24** **Sair dos outros dispositivos:** diálogo de perigo com foco em "Voltar", usa a ação existente. O texto diz que a sessão atual continua e que um aparelho já conectado pode levar até o fim da validade do acesso dele para sair (DA-05).
- **RF-CP25** **Sessões e acessos** (últimos 30 dias), do mais recente para o mais antigo, até 50: data e hora (no fuso da pessoa), navegador, sistema, rede aproximada (DA-01) e a situação "Esta sessão", "Aberta" ou "Encerrada". Sessão aberta sem registro do FeedSM aparece como "Acesso sem detalhe": pode ter sido feita fora das telas. Abaixo, "Não reconhece um acesso? Saia dos outros dispositivos e troque a senha". Abaixo de 768 px, cartões.
- **RF-CP26** O registro do acesso é gravado pelo servidor, pela conexão direta, depois do login com senha e da confirmação de link (`entrar` e `confirmarAcesso`), com o `session_id` do token validado. Falha ao gravar não impede o login e vai ao log sem dado pessoal.

### 4.6 Notificações no app (TELA-114, RF-252, RF-182, RF-231, RN-457, RN-620)

- **RF-CP27** Sino no cabeçalho do portal, na `MolduraDoConsole` (atendimento, consulta, mudanças) e na central de aprovações, com o contador de não lidas (até "99+") e nome acessível "Notificações, 3 não lidas". A contagem vem em `Suspense`, sem atrasar a moldura; falha na leitura mostra o sino sem número e registra no log.
- **RF-CP28** Painel sem rota própria: as 50 mais recentes, ancorado no sino (400 px) em 768 px ou mais e em tela cheia abaixo. Cada item: título, texto, tempo relativo (data depois de 7 dias) e, não lida, fundo, negrito, ponto e a palavra "Nova". Vazio explica que avisos aparecem ali; erro oferece tentar de novo sem fechar. "Preferências" leva à TELA-025.
- **RF-CP29** Abrir o item é um POST que marca como lida e navega: atendimento, administrador e auditor vão a `/registros/[numero]`; o solicitante, ao pedido ou incidente dele no portal (RITM abre a REQ), sempre no portal em que o pedido foi feito (`tarefas.portal_id`); portal que a pessoa deixou de alcançar não vira link: o item é marcado como lido e o painel diz que o pedido foi feito num portal que ela não alcança mais. Quem só é aprovador vai a `/aprovacoes`. O destino sai do servidor por `rota()`; item sem registro só marca como lida. Nada é marcado por GET.
- **RF-CP30** "Marcar todas como lidas" marca até o maior id que o painel mostrou (o que chegou depois continua não lido).
- **RF-CP31** O banco reconfere a visibilidade na leitura: aviso de registro que a pessoa deixou de ver (saiu do grupo, registro virou sensível, outro lote) não aparece, não conta e não informa que existe.
- **RF-CP32** Atualização: ao navegar, ao abrir o painel e a cada 60 s com a aba visível. Contagem que aumentou é anunciada em região viva educada, sem mover o foco.

## 5. Requisitos não funcionais e acessibilidade

- WCAG 2.2 AA: rótulo em todo campo, `fieldset` e `legend` nos grupos de opção, grade de preferências como tabela com cabeçalhos (abaixo de 768 px as caixas empilham sob o evento, com rótulo próprio), erro em resumo com `role=alert` e foco no primeiro campo, mensagens pelo padrão de regiões vivas sempre montadas.
- Painel: foco no título ao abrir, `Esc` fecha e devolve o foco ao sino, clicar fora fecha, sem prender o foco (telas-atendimento). Diálogos de perigo prendem o foco e o padrão é "Voltar".
- Sem atributo `style`, sem `next/image`, sem script inline (CSP); claro e escuro; 320 px sem transbordo; alvos de 24 px ou mais também em compacta.
- Compacta: medir no e2e o ganho de linhas na fila em 1280 por 800 (meta de 30% do RF-425); se não alcançar, registrar, sem mudar token do handoff.
- Desempenho: `contar_minhas_notificacoes` examina no máximo as 200 não lidas mais recentes da pessoa (índice `idx_notificacoes_app_dest` já existe).
- Textos em pt-BR, sem travessão (R17). Log só por `lib/observabilidade`, sem nome, telefone, e-mail, texto de aviso nem user agent.

## 6. Modelo de dados e contratos

Migrações a partir de `20270105100000`, todas idempotentes e compatíveis com o código 0.31 (R10).

| Migração | Conteúdo |
| --- | --- |
| `20270105100000_cria_perfil_e_preferencias_da_pessoa.sql` | `privado.perfil_invalido`, `ler_meu_perfil`, `ler_minha_aparencia`, `salvar_meu_perfil`, `salvar_minhas_preferencias`, `minhas_exportacoes`, `revoke` das colunas |
| `20270105100100_cria_preferencias_de_notificacao.sql` | Tabela, RPCs de leitura e escrita, gatilho de limpeza na anonimização |
| `20270105100200_aplica_preferencias_no_despacho.sql` | Cópia inteira de `privado.reservar_eventos` (20261217100100) com o filtro |
| `20270105100300_cria_acessos_e_troca_de_senha_propria.sql` | `privado.acessos_da_conta`, `registrar_acesso`, `listar_meus_acessos`, `registrar_troca_de_senha_propria` |
| `20270105100400_cria_leituras_de_notificacoes.sql` | As quatro RPCs do sino |
| `20270105100500_restringe_leitura_de_notificacoes.sql` | Políticas `notificacoes_app_select` e `_update` com sessão ativa e visibilidade do registro |

### 6.1 Colunas de `perfis`

`revoke update (telefone, nome_exibicao, foto_caminho, fuso, pagina_inicial, painel_inicial, portal_inicial_id) on public.perfis from authenticated`. `tema` e `densidade` mantêm o `grant` (já têm `check`, e a `bateria.sql` p9 o prova). Nenhum código usa o `update` direto; conferir na implementação os testes de `tests/rls/` e o ensaio. O dono e as RPCs `security definer` não mudam.

### 6.2 Tabelas novas

```
privado.preferencias_notificacao (
  usuario_id uuid not null references public.perfis on delete cascade,
  evento text not null check (evento in ('criado','estado_alterado','atribuido','nota_publica',
                                         'aprovacao_decidida','sla_alerta','sla_violado')),
  canal text not null check (canal = 'email'),
  criado_em timestamptz not null default now(),
  primary key (usuario_id, evento, canal))        -- a linha quer dizer "desligado"

privado.acessos_da_conta (
  id bigint identity, usuario_id uuid not null references public.perfis on delete cascade,
  sessao_id uuid not null,
  navegador text not null check (navegador in (...lista fechada...)),
  sistema text not null check (sistema in (...lista fechada...)),
  rede cidr,                                      -- /24 ou /48 (DA-01); nulo sem IP
  criado_em timestamptz not null default now(),
  unique (usuario_id, sessao_id))
```

As duas ficam em `privado` (RLS ligada, sem política, sem `grant` à sessão). `aprovacao_solicitada` não entra no `check`: o obrigatório é recusado também para o dono. Anonimização: gatilho `after update of anonimizado_em on public.perfis` apaga as linhas das duas (sem recriar `anonimizar_titular`, Prova 14). Retenção dos acessos: `registrar_acesso` apaga, a cada chamada, as linhas com mais de 30 dias da pessoa e até 100 vencidas de outras.

### 6.3 Guardas comuns

RPC pública desta spec: `security definer`, `set search_path = ''`, `revoke` de `public`, `anon` e `service_role`, `grant` a `authenticated`, e na primeira instrução `auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()` com `42501` (exceção: `ler_minha_aparencia`, sem MFA, que devolve só tema e densidade próprios). Nenhuma recebe id de pessoa. Escrita reserva o limite por `privado.reservar_tentativa_de_limite` e responde `54000`. Entrada inválida: `22023`. Toda resposta é `jsonb` de forma fixa, lida por `z.strictObject` em `lib/dados/minha-conta.ts` (nome que não se confunde com `contas.ts`) e `lib/dados/notificacoes-do-app.ts`. Nenhuma exige `exigir_reautenticacao` (nada aqui concede nem toma conta privilegiada; a tabela do RF-D20 não muda). Nenhuma recebe parâmetro de IP (spec 0022).

| RPC | Entrada | Resposta ou efeito | Limite |
| --- | --- | --- | --- |
| `ler_meu_perfil()` | nada | perfil (RF-CP04), preferências e portais alcançáveis | não |
| `ler_minha_aparencia()` | nada | `{tema, densidade}` | não |
| `salvar_meu_perfil(p_nome_exibicao, p_telefone)` | textos ou nulo | grava; trilha pelo gatilho de `perfis` | 10/min |
| `salvar_minhas_preferencias(p_pagina, p_portal, p_tema, p_densidade, p_fuso, p_email_desligado text[])` | listas fechadas; portal alcançável | grava o perfil e substitui as linhas de preferência numa transação | 30/min |
| `minhas_preferencias_de_notificacao()` | nada | `{email_desligado: []}` | não |
| `minhas_exportacoes()` | nada | `{usadas, limite: 3, libera_em}` | não |
| `registrar_troca_de_senha_propria(p_id_correlacao)` | correlação | recusa se o resumo da senha é igual ao guardado (sem linha guardada, grava); atualiza `privado.senhas_conhecidas`; trilha `senha_definida`, motivo `troca`, IP nulo (nenhum leitor em `lib/` ou `app/` lê o motivo) | 10/h |
| `listar_meus_acessos()` | nada | até 50: `{quando, navegador, sistema, rede, situacao}`. Une `auth.sessions` vivas da pessoa (depois do corte) e os registros de 30 dias. Nunca devolve `sessao_id`, `user_agent` nem `ip` de `auth.sessions` | não |
| `contar_minhas_notificacoes()` | nada | `{nao_lidas}` (0 a 100) | não |
| `listar_minhas_notificacoes()` | nada | `{nao_lidas, ate, itens: [{id, titulo, texto, criado_em, lida, tem_destino}]}` | não |
| `abrir_notificacao(p_id)` | id | marca lida e devolve `{destino: {numero, tipo, numero_da_requisicao, meu, portal} \| null}` (`portal` é o slug de `portais`, ou nulo se não alcançável); aviso alheio, invisível ou inexistente: a mesma resposta `P0002` | 60/min |
| `marcar_notificacoes_lidas(p_ate)` | id | marca as próprias, visíveis, até `p_ate` | 30/min |

`privado.registrar_acesso(p_usuario, p_sessao, p_navegador, p_sistema, p_rede)` roda só pela conexão direta (entra em `FUNCOES_DA_CONEXAO_DIRETA`, CT-H07), com `revoke` de `public`, `anon`, `authenticated` e `service_role`.

Lote de demonstração, para o perfil isolado (`privado.perfil_demo_isolado()`): `ler_meu_perfil` devolve o nome do gestor só se ele for do mesmo lote (senão nulo), os grupos do lote e os portais alcançáveis pela regra do portal (`privado.alcanca_portal` e o filtro de demonstração da spec 0029); `listar_meus_acessos` devolve só as sessões da própria pessoa, sem dado de terceiro; preferências, senha e exportações são só da própria pessoa; o sino filtra pelo lote do registro (abaixo).

Visibilidade das notificações, igual nas quatro RPCs e na política: `destinatario_id = auth.uid()` e (`tarefa_id` nulo, ou `privado.pode_ver_tarefa(tarefa_id)` e, para o perfil isolado, registro do lote).

### 6.4 Despacho

A cópia de `reservar_eventos` acrescenta uma condição, numa linha de forma fixa, depois da retirada do e-mail da nota privada: se a pessoa desligou o par (evento, `email`), tira `email` de `v_canais`, salvo quando ela é a solicitante e o evento é `criado`, ou `estado_alterado` com `dados ->> 'para'` em `resolvido` (INC), `concluido` ou `nao_concluido` (RITM) ou `concluida` (REQ). A forma do retorno não muda. Avisos que não passam por `reservar_eventos` (conta, segurança, repasse, lembretes, resumos) não mudam. Mudar esta função passa a exigir partir desta cópia (`AGENTS.md`).

## 7. Telas e rotas

| Rota | Arquivo | Nome em `lib/rotas.ts` |
| --- | --- | --- |
| `/meu-perfil` | `app/(conta)/meu-perfil/page.tsx` | `perfil` |
| `/meu-perfil/preferencias` | `.../preferencias/page.tsx` | `perfil.preferencias` |
| `/meu-perfil/seguranca` | `.../seguranca/page.tsx` | `perfil.seguranca` |
| `/meu-perfil/meus-dados` | `.../meus-dados/page.tsx` | `perfil.meus-dados` |

Sem `loading.tsx` acima da guarda. O painel é componente de cliente (`components/conta/sino.tsx` e `painel-de-notificacoes.tsx`), carregado ao abrir; não importa valor de módulo com Zod. Regras puras em `lib/dominio/conta/`. `/perfil`, `/minha-conta` e `/meus-dados` passam a chegar a uma página.

## 8. Divergências do design e das regras

| # | Divergência | Proposta |
| --- | --- | --- |
| 1 | Abas com "Integrações" e foto | Omitidas até existirem |
| 2 | Preferências com três canais, "Meu feed" e "Painéis" | Só app e e-mail; "Padrão do seu papel" e "Portal" |
| 3 | Sino no portal não tem quadro (só TELA-114, do atendimento) | Mesmo componente; o texto do painel é o do atendimento |
| 4 | TELA-114 prevê trecho de nota privada | O despacho não grava trecho; o painel mostra o texto gravado |
| 5 | RF-252 pede tempo real | Consulta a cada 60 s (DA-04) |
| 6 | TELA-041 "hoje: 1 de 3" | "Nas últimas 24 horas", como o banco conta |
| 7 | TELA-026 e P-042: cidade aproximada | Sem cidade (DA-01) |
| 8 | TELA-026 desenha "Trocar senha" levando à TELA-008 | Formulário no bloco, com a senha atual (spec 0003, RN-508) |
| 9 | RN-453 cita incidente grave obrigatório | Sem evento no banco; pendência |
| 10 | TELA-025 com botão de salvar do desenho; RN-770 sem recarregar | Salvar explícito, aplicado na hora |

## 9. Segurança

### Análise de ameaça

| Ameaça | Tratamento |
| --- | --- |
| Ler perfil, preferência, acesso ou aviso de outra pessoa | Nenhuma RPC recebe id de pessoa; tudo por `auth.uid()`; tabelas novas sem `grant`; aviso alheio e inexistente respondem igual |
| Ver nome, título ou número de registro que perdeu o direito de ver | Visibilidade reconferida na leitura e na política (RF-CP31), antes da contagem. O texto foi gravado no despacho, por isso a conferência não pode ser só no despacho |
| Ids internos | O sino devolve só o id do próprio aviso (inteiro, inútil a outros); gestor sem id; acessos sem `session_id` |
| Sessão cortada ainda lendo avisos pela Data API | A política nova exige `usuario_ativo()` (hoje não exige) |
| Personificação pelo nome de exibição (aparece a quem pede) | Sem `@` nem caracteres invisíveis ou bidirecionais, 60 caracteres, regra no banco, trilha. O risco de nome enganoso continua e é da auditoria (DA-06) |
| Gravar valor arbitrário pela Data API | `revoke` das colunas; RPC com a mesma regra da tela |
| `foto_caminho` livre: a anonimização enfileira a remoção do caminho gravado | `revoke` fecha antes de existir o bucket |
| Sessão roubada trocando senha, fator ou encerrando sessões | As operações são do Auth e quem tem o token fala direto com ele: **a tela não é a barreira**. Na tela: senha atual, `totp` recente e limite. Fora dela: exigência de senha atual ou reautenticação no projeto (a verificar), aviso de troca de senha e de fatores que já existe, bloqueio de 24 h das ações privilegiadas após mudança de fator |
| Quem exige MFA remover o fator direto no Auth | O banco continua exigindo `aal2` (`mfa_satisfeito`): perde acesso até cadastrar de novo |
| Força bruta da senha atual | Limite por pessoa, falha fechada, mensagem única |
| Acesso feito direto no Auth, sem passar pelo FeedSM | Aparece como "Acesso sem detalhe" |
| IP e user agent | O login é uma Server Action e o cliente do servidor não repassa o navegador ao Auth (`lib/supabase/servidor.ts`), então o que `auth.sessions` guardar descreve provavelmente o servidor do FeedSM (a verificar); por isso o registro próprio. Spec 0022 mantida: nada vem de RPC da sessão; o IP sai de `lib/seguranca/ip.ts`, é truncado antes de gravar, vai só pela conexão direta, só a própria pessoa vê, dura 30 dias e nunca vai à auditoria nem ao log. O user agent vira duas categorias de lista fechada e o texto é descartado |
| Silenciar os próprios avisos importantes com sessão roubada | Avisos de segurança e obrigatórios não desligam |
| CSRF e abrir aviso por link | Só Server Actions (POST com conferência de Origin); nada muda por GET |
| Arquivo de exportação | Só em memória no navegador; limite e trilha do banco |

Riscos a aceitar no G1: o custo do sino (até 200 chamadas de `pode_ver_tarefa` por contagem, em toda moldura e a cada 60 s; mitigação se medido alto: pré-filtro igual à função ou teto menor, como na busca da spec 0029); a janela do token depois de "Sair dos outros dispositivos" e da troca de senha (DA-05); quem já tem a sessão opera o Auth por fora das conferências da tela.

## 10. Critérios de aceite

1. Carla vê os próprios dados, edita telefone e nome de exibição, e o departamento aparece em leitura com "Alterado pela administração". Pela Data API, o `update` de `nome_exibicao` é recusado.
2. Juliana escolhe tema escuro e, noutro navegador, a primeira página depois do login já vem escura.
3. Rafael desliga o e-mail de "Atribuído a mim": o INC atribuído gera aviso no app e nenhuma linha de e-mail. "Aprovação pedida" não pode ser desligada, nem chamando a RPC.
4. Carla, solicitante, com "Mudança de estado" desligado, ainda recebe o e-mail de resolução.
5. Carla troca a senha no notebook informando a atual; a sessão do celular é encerrada (na renovação) e a do notebook continua; chega o aviso de troca de senha.
6. Agente com MFA exigido vê "Trocar de aplicativo" e não vê "Remover"; a troca termina com um fator só.
7. Juliana com 3 avisos não lidos abre o primeiro: vai ao registro e o contador mostra 2. Um agente retirado do grupo deixa de ver e de contar os avisos daquele registro.
8. Carla exporta os dados, sem nota privada; a quarta exportação em 24 horas é recusada com a hora da liberação.

## 11. Casos de teste

### Unitários (`tests/unit/`)

- **CT-CP01** Telefone e nome de exibição por `conta-casos.json` (paridade com o ensaio).
- **CT-CP02** Navegador e sistema a partir do user agent: lista fechada, desconhecido e texto hostil viram "Outro".
- **CT-CP03** Truncamento da rede: IPv4, IPv6, zona, ausente.
- **CT-CP04** Cookies de aparência: valores, padrão apaga, valor de fora ignorado.
- **CT-CP05** Grade: eventos por papel, obrigatórios, envio só de chaves conhecidas.
- **CT-CP06** `/` honra o portal escolhido e cai no padrão quando ele não é alcançável.
- **CT-CP07** Destino do aviso por papel e tipo, sempre por `rota()`.
- **CT-CP08** Trocar senha: ordem das conferências, limite, erro do Auth, `others`, registro.
- **CT-CP09** Troca de aplicativo e remoção: cada falha, abandono, MFA exigido.
- **CT-CP10** Falha ao registrar o acesso não impede o login e não loga dado pessoal.
- **CT-CP11** Teste de fonte: guarda antes de ler parâmetros, sem `loading.tsx` acima, sem `style`.

### Ensaio (`qa/banco/conta-da-pessoa.sql`, prefixo `c2c00000`, antes do `configuracao.sql`)

- **CT-CP12** (CDP01 a CDP05) Perfil: forma fixa, regras, `update` direto recusado, outra pessoa inalcançável, sem MFA e sessão cortada recusadas.
- **CT-CP13** (CDP06 a CDP10) Preferências: fuso e portal inválidos, obrigatório recusado também ao dono, despacho sem o e-mail, app mantido, as três exceções do solicitante, anonimização limpa.
- **CT-CP14** (CDP11 a CDP14) Acessos: só os próprios, 30 dias, sem ids, sessão sem registro, função de gravação não executável pela sessão, limpeza.
- **CT-CP15** (CDP15 a CDP16) Troca de senha própria: recusa sem mudança de resumo, trilha sem IP.
- **CT-CP16** (CDP17 a CDP22) Sino: alheio, invisível (saiu do grupo, sensível, lote), contagem igual à lista, marcar até `p_ate`, política pela Data API, limite.

Provas na faixa **350 a 369**: 350 sem o `revoke`; 351 sem a regra do perfil; 352 sem o filtro do despacho; 353 sem a exceção do solicitante; 354 sem a visibilidade na leitura do sino; 355 sem a política restrita; 356 sem a guarda do MFA; 357 sem o dono da linha em `abrir_notificacao`; 358 sem a conferência do resumo; 359 com `grant` indevido em `registrar_acesso`. As funções novas `security definer` executáveis por `authenticated` ficam em `public`; nada entra nas listas PRV12.

### E2E (`tests/e2e/conta.e2e.mjs` e `conta-falso.mjs`, `E2E_SO_CONTA=1`)

- **CT-CP17** Menu de conta e "Sair" no portal e no console; pessoa sem portal.
- **CT-CP18** Perfil com erro de validação e gravação.
- **CT-CP19** Preferências: tema e densidade aplicados sem recarregar e no novo login; grade a 320 px.
- **CT-CP20** Segurança: trocar senha, trocar aplicativo, remover, encerrar sessões, lista.
- **CT-CP21** Meus dados: baixar e limite.
- **CT-CP22** Sino: contar, abrir, marcar todas, `Esc` e foco, vazio e erro.
- **CT-CP23** Sem violação de CSP e axe nas quatro páginas e no painel, claro e escuro.

O falso começa com zero avisos, para não mudar as outras levas.

### No primeiro projeto (manual)

- **CT-CP24** Itens da seção 13.

## 12. Impacto em documentação e release

- `AGENTS.md`: armadilhas (cópia vigente de `reservar_eventos`, colunas de `perfis` sem `grant`, acessos pela conexão direta, visibilidade do sino) e comandos (`E2E_SO_CONTA`, contagem de verificações e provas).
- README, CHANGELOG, `package.json`, `docs/provisionamento.md` (configuração de troca de senha do Auth, depois de conferida).
- Proposto para `docs/00-controle` e `docs/11-design` (só com pedido explícito): P-042 sem cidade e com rede truncada; TELA-025 com dois canais; abas sem "Integrações"; TELA-041 "nas últimas 24 horas"; sino no portal; TELA-026 com o formulário de senha no bloco; rota da TELA-114 continua sem existir.
- Nenhuma variável de ambiente nova.

## 13. A verificar (R4)

Conferido em `node_modules/@supabase/auth-js` 2.120.0: `UserAttributes.current_password` e `nonce`; `reauthenticate()`; `SignOut.scope` com `others`; a documentação do tipo diz que o access token não pode ser revogado antes de vencer; `mfa.unenroll` de fator verificado exige `aal2`.

A verificar num projeto ou na documentação oficial (inclusive as colunas `user_agent` e `ip` de `auth.sessions`):

1. Se a exigência de senha atual e a "Secure password change" existem no projeto hospedado, como se ligam e como se combinam com `current_password` e `nonce`.
2. Se `updateUser({ password })` pede `aal2` quando há fator.
3. O efeito de `signInWithPassword` num cliente sem persistência sobre limites do Auth, `last_sign_in_at` e uso de um usuário com MFA.
4. Se `signOut('others')` remove as linhas de `auth.sessions` e a validade do access token configurada.
5. `mfa.enroll` com fator verificado existente (nível exigido, `friendlyName` único) e o que `unenroll` do antigo faz com o `aal` e o `factor_id` da sessão.
6. O claim `session_id` depois do login, da renovação e do `verifyOtp`.
7. Se o Auth aceita repassar o navegador e o IP (não usado aqui).
8. Suporte a `Intl.supportedValuesOf('timeZone')` no Node das versões aceitas e a paridade dos nomes com `pg_timezone_names` do projeto.
9. A leitura de `auth.sessions` pelo dono das migrações (já pendente para a spec 0021).

## 14. Evidências esperadas

- `npm run teste:entrega` e `PROVAS_DESDE=<commit de partida>` por fase; `E2E_SO_CONTA=1` por fase; `npm run scan`.
- Provas 350 a 359 falhando sem a correção de cada uma.
- Capturas das quatro páginas e do painel, claro e escuro, em 1280 e 320 px.
- Revisão por quem não escreveu (R19).

## 15. Decisões abertas (PO)

| # | Decisão | Recomendação |
| --- | --- | --- |
| DA-01 | IP e cidade nos acessos (P-042, TELA-026) contra a spec 0022 | Guardar no servidor só a rede truncada (/24 ou /48), 30 dias, visível à própria pessoa; sem cidade (exigiria serviço de geolocalização ou cabeçalho do provedor). Alternativa mais restrita: não guardar IP (a coluna sai) |
| DA-02 | Feed (TELA-023) nesta entrega | Não: spec própria, junto da página inicial "Meu feed". `/feed` continua sem tela |
| DA-03 | Foto do perfil | Adiar; as iniciais bastam. Fechar o `grant` agora |
| DA-04 | Tempo real no sino | Consulta a cada 60 s agora; Realtime com o feed |
| DA-05 | Outras sessões valem até o token vencer | Aceitar e dizer na tela; o corte imediato continua com o administrador (RF-349). A alternativa recria `privado.usuario_ativo` (afeta as Provas 13 e 77, mais cerca de 1 dia) |
| DA-06 | Nome de exibição editável por quem atende | Editável por todos, com as restrições do RF-CP06 |
| DA-07 | Pedir correção e eliminação pela TELA-041 | Fora; pendência de design. As ações continuam prontas |
| DA-08 | Divergências 2, 6, 8 e 10 da seção 8 | Aceitar |

**Decididas em 2026-12-22** pelo orquestrador, como delegado do PO: as oito seguem a recomendação da coluna à direita (DA-01 com a rede truncada por 30 dias e sem cidade; DA-05 aceita com o aviso na tela). O PO pode rever antes do release.

## 16. Pendências propostas (sem número)

- Spec do feed pessoal (TELA-023) e da página inicial "Meu feed" e "Painéis".
- Foto do perfil com bucket, política e verificação.
- Integrações pessoais e vínculo do Slack (TELA-039, TELA-040), depois do app do Slack.
- Seguir automaticamente registros comentados.
- Evento de incidente grave e de menção, com o obrigatório da RN-453.
- Fuso pessoal nas datas do console e da administração.
- Sino na moldura da administração.
- Pedidos de correção e eliminação na tela de dados.
- Retenção dos acessos por etapa do tique, se a limpeza oportunista não bastar.
- Exportação do titular com as preferências dentro da RPC, numa versão seguinte (R10).

## 17. Estimativa

Trabalho de agente, a calibrar pelas specs 0029 e 0028: fase A 1,5 dia, fase B 1,5 dia (o que mais depende da seção 13), fase C 1 dia: **4 dias**, com as voltas de revisão. Não inclui a revisão humana nem a conferência num projeto real.

## 18. Rastreabilidade proposta

| Requisito | Situação depois desta spec | O que fica |
| --- | --- | --- |
| RF-252 (sino) | Parcial | Tempo real e sino na administração |
| RF-256, RF-427 (preferências) | Parcial | Slack, seguir registros comentados, incidente grave |
| RF-347 (segurança da conta) | Atendido na parte da própria pessoa (conferir o texto na revisão) | |
| RF-423 (perfil) | Parcial | Foto, vínculos de Slack e Teams |
| RF-424 (página inicial) | Parcial | Feed e painéis |
| RF-425, RF-426 (densidade e tema) | Atendido (RF-425 sujeito à medição da seção 5) | |
| RF-428 (exportação) | Atendido na tela | |
| RF-429 (segurança) | Atendido, com DA-01 e DA-05 | A 0003 marca "parcial (tela pendente)" |
| RF-430 (fuso) | Parcial | Datas do console e da administração |

## Aprovação

| Papel | Quem | Resultado |
| --- | --- | --- |
| Product Owner | Orquestrador, por delegação | DA-01 a DA-08 decididas pela recomendação em 2026-12-22 |
| G1 (arquitetura e segurança) | | Pendente |
| Revisor humano | | Pendente |
