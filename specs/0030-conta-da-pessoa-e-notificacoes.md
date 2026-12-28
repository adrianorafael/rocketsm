# Spec 0030: conta da pessoa e notificações

| | |
| --- | --- |
| **Spec** | `specs/0030-conta-da-pessoa-e-notificacoes.md` |
| **Status** | Aprovada com condições no G1 (`docs/09-seguranca/revisao-spec-0030.md`). Condições respondidas na seção "Emenda do G1 (2026-12-22)", no fim; o texto de C1 e C2 volta ao revisor. A conferência da emenda (2026-12-23) está respondida em E11 |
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
- **RF-CP03** Menu de conta por `<details>` (abre sem script), no avatar do portal: nome, "Meu perfil" e "Sair" (POST para `sair`). No console, o bloco `Pe` ganha o link "Meu perfil" no nome e nas iniciais. Na administração, o mesmo link no rodapé da moldura. O menu fecha na troca de rota e com `Esc`, por um componente de cliente pequeno (Emenda do G1, E9 e E11).

### 4.2 Perfil (TELA-024, RF-423, RN-769)

- **RF-CP04** Leitura por `public.ler_meu_perfil()`: nome, e-mail, nome de exibição, telefone, cargo, departamento, localização, nome do gestor, papéis e grupos. Só o nome do gestor sai, nunca o id, o e-mail nem o telefone dele.
- **RF-CP05** Só "Nome de exibição" e "Telefone" são editáveis. Os demais são leitura com "Alterado pela administração" (RN-610, RF-423). Papéis e grupos só leitura.
- **RF-CP06** Telefone: vazio (apaga) ou de 8 a 30 caracteres entre dígitos, espaço, `+`, `(`, `)` e `-`, com ao menos 8 dígitos. O erro mostra um exemplo de formato. Nome de exibição: vazio (volta a valer o nome) ou de 2 a 60 caracteres, sem `@`, sem caractere de controle nem de formatação bidirecional ou de largura zero, sem espaços nas pontas.
- **RF-CP07** As duas regras têm duas portas, `lib/dominio/conta/perfil.ts` e `privado.perfil_invalido`, com as fixtures `tests/fixtures/conta-casos.json`. O banco recusa pela RPC; a sessão perde o `update` direto dessas colunas (6.1).
- **RF-CP08** "Descartar" volta aos valores carregados. O envio preserva o que foi digitado quando o servidor recusa (`onSubmit` com `startTransition`).

### 4.3 Preferências (TELA-025, RF-424 a RF-427, RF-430, RF-256, RN-765 a RN-770)

- **RF-CP09** **Página inicial:** "Padrão do seu papel" ou "Portal" (com a escolha entre os portais que a pessoa alcança). `/` passa a honrar `pagina_inicial = 'portal'`; portal que deixou de ser alcançável vale o padrão e a tela avisa "Sua página inicial foi redefinida". "Padrão" grava o valor de hoje (`feed`, que `/` trata como sem escolha) e não muda o destino atual de ninguém.
- **RF-CP10** **Tema** (claro, escuro, seguir o sistema) e **densidade** (confortável, compacta) valem na hora: a ação grava no perfil e nos cookies `feedsm-tema` e `feedsm-densidade` (sem dado pessoal; `Secure`, `SameSite=Lax`, `HttpOnly`, 1 ano; valor padrão apaga o cookie). `app/layout.tsx` põe `data-tema` e `data-densidade`. A ação de entrar lê `public.ler_minha_aparencia()` e grava ou apaga os dois cookies, para outro navegador (RN-766) e para não herdar a escolha de quem usou antes. A mesma sincronização roda em `confirmarAcesso` (Emenda do G1, E9).
- **RF-CP11** **Fuso:** "Da instalação" (vazio) mais os nomes que o banco aceita (`public.listar_fusos()`, de `pg_timezone_names`) e que o `Intl.DateTimeFormat` do servidor também aceita. Um valor gravado fora da lista aparece como opção própria e não é apagado ao salvar outra preferência. Vale onde o app já lê `perfis.fuso`; a tela diz isso no texto de apoio (Emenda do G1, E6).
- **RF-CP12** **Grade de notificações:** uma linha por evento, colunas "No FeedSM" (sempre marcada e desabilitada, "Obrigatória no app", RN-453) e "E-mail". Eventos: registro criado, mudança de estado, atribuído a mim ou ao meu grupo, nota pública, aprovação pedida, aprovação decidida, SLA em risco, SLA violado. Os dois de SLA só aparecem para quem atende. Nota privada não tem linha (nunca vai por e-mail, RN-580). Avisos de conta e de segurança não são configuráveis, e a tela diz isso. Todas as linhas aparecem, haja ou não regra ativa na instalação, e o texto de apoio da grade diz: "Você só recebe e-mail quando a instalação tem um aviso ativo para o evento" (Emenda do G1, E4).
- **RF-CP13** O que a preferência **não desliga** (RN-453, RF-256): o e-mail de "Aprovação pedida" (caixa marcada e desabilitada); e, para o solicitante do registro, o e-mail de criação (quando outra pessoa abriu o registro) e o de mudança para `resolvido` (incidente), `concluido` ou `nao_concluido` (item) ou `concluida` (requisição). Isso não quer dizer que o e-mail sai sempre: ele só existe quando a instalação tem a regra ativa, e, desde a 0.43.4, quem abriu o próprio registro pelo portal ou por e-mail recebe a confirmação de criação (exceção da RN-454, PEND-597; pelos outros canais, o autor continua sem aviso, RN-599). Texto de apoio nas linhas: "Desligar aqui não vale para os seus próprios pedidos" (Emenda do G1, E4). "Incidente grave" não tem evento no banco (fora de escopo).
- **RF-CP14** A preferência só tira canal que a regra da instalação ligou, nunca acrescenta. Vale para o que o despacho ainda não enfileirou; o que já está na fila sai.
- **RF-CP15** Salvar responde com aviso em região viva ("Preferências salvas") e não recarrega a página.

### 4.4 Meus dados (TELA-041, RF-428, RN-771, RN-753)

- **RF-CP16** Texto do que vem e do que não vem no arquivo (notas privadas ficam fora, P-028). O contador usa `public.minhas_exportacoes()`: "Exportações nas últimas 24 horas: 1 de 3" (o banco conta 24 horas corridas; o design diz "hoje"). No limite, botão desabilitado e a hora em que libera. A partir da fase B, o texto cita também os acessos dos últimos 30 dias (E7 e E11); na fase A não.
- **RF-CP17** "Exportar meus dados" chama a ação existente, mostra "gerando" e, pronto, um link de download de um `Blob` com o nome devolvido. O conteúdo não vai à URL, ao `localStorage` nem ao log. Erro não conta no limite.
- **RF-CP18** O arquivo passa a trazer as preferências de notificação: o caso de uso junta ao JSON a resposta de `minhas_preferencias_de_notificacao()` na chave `preferencias_de_notificacao`. `exportar_meus_dados` não é recriada (R10: o esquema da exportação é estrito no código anterior). A partir da fase B, o arquivo também traz os acessos dos últimos 30 dias, na chave `acessos`, pela resposta de `exportar_meus_acessos()`; na fase A sai sem essa chave, porque a função ainda não existe. As leituras extras rodam ANTES de `exportar_meus_dados`, para a falha delas não gastar o limite (Emenda do G1, E7 e E11).

### 4.5 Segurança da conta (TELA-026, RF-429, RF-347, RN-504, RN-510, P-042)

- **RF-CP19** Três blocos: senha, verificação em duas etapas, sessões e acessos. Cada um tem uma ação principal.
- **RF-CP20** **Trocar senha** (no próprio bloco, não pela `/trocar-senha`, que é só a troca obrigatória): senha atual, nova e confirmação, com a política de hoje (mínimo 12, teto de 72 bytes, sem `maxLength`). Ordem na ação: (1) troca pendente vai à tela dela; (2) a **guarda da conta** (Emenda do G1, E3): lista de fatores que falha fechada e, com fator verificado, `aal2` e `totp` do `amr` há até 540 s, senão o diálogo "Confirme que é você"; (3) limite `senha_atual:<pessoa>`, 5 em 15 minutos, zerado no acerto, falha fechada; (4) conferência da senha atual no servidor com um cliente descartável, sem cookies (`signInWithPassword` e `signOut` local nele), e `current_password` também no `updateUser`; (5) `updateUser`, `refreshSession`, `signOut({ scope: 'others' })`; (6) `public.registrar_troca_de_senha_propria`. O aviso à pessoa sai pelo gatilho em `auth.users` e pela etapa `fatores` do tique, que já existem: `privado.avisar_trocas_de_senha` lê só `privado.senhas_trocadas` e não consulta `senhas_conhecidas`, então o registro pela RPC nova não o suprime. Senha atual errada: uma mensagem só, sem dizer mais nada.
- **RF-CP21** **Verificação em duas etapas:** sem fator, a recomendação e o botão "Ativar", que leva a `/configurar-segundo-fator` com a volta. Com fator, a data de ativação, "Trocar de aplicativo" e, **só quando nenhum papel da pessoa exige MFA**, "Remover verificação" (conferido na ação, não só na tela). Conta com MFA exigido nunca vê "Remover". A ação de remover usa a guarda da conta, que exige `aal2` também de quem não tem MFA exigido e entrou em `aal1` (o `unenroll` de fator verificado exige `aal2`). Ao ativar, a tela avisa que confirmar o aplicativo pode encerrar as sessões em outros aparelhos (Emenda do G1, E3).
- **RF-CP22** **Trocar de aplicativo**, em passos, todos por POST: (a) a guarda da conta (código recente do fator atual); (b) "Começar" cadastra um fator novo não verificado e mostra QR e chave, depois de avisar quem tem papel privilegiado que as ações sensíveis ficam bloqueadas por 24 horas (spec 0021) e que confirmar o aplicativo novo pode encerrar as sessões em outros aparelhos; (c) o código do aplicativo novo verifica o fator; (d) só então o antigo é removido; (e) `registrar_segundo_fator_cadastrado`, sem prometer trilha própria (Emenda do G1, E9). Os limites `segundo_fator` e `segundo_fator_dia` valem. O fator é sempre escolhido no servidor. Abandono antes de (c): o não verificado é removido pelo próximo "Começar" ou por "Descartar", visível enquanto ele existir. **Com dois fatores verificados** (falha em (d), aba fechada depois de (c), ou qualquer outra origem), o login, a reconfirmação e a conta aceitam o código de qualquer um deles, e a TELA-026 mostra o estado "Há dois aplicativos" (Emenda do G1, E2), sem dizer que a troca terminou.
- **RF-CP23** **Remover verificação:** `totp` recente, diálogo de perigo com foco em "Voltar", remove e encerra as outras sessões. A remoção passa pela guarda da conta, inclusive em `aal1` (Emenda do G1, E3).
- **RF-CP24** **Sair dos outros dispositivos:** diálogo de perigo com foco em "Voltar", usa a ação existente. O texto diz que a sessão atual continua e que um aparelho já conectado pode levar até o fim da validade do acesso dele para sair (DA-05).
- **RF-CP25** **Sessões e acessos** (últimos 30 dias), do mais recente para o mais antigo, até 50: data e hora (no fuso da pessoa), navegador, sistema, rede aproximada (DA-01) e a situação "Esta sessão", "Aberta" ou "Encerrada". Sessão aberta sem registro do FeedSM aparece como "Acesso sem detalhe": pode ter sido feita fora das telas. Abaixo, "Não reconhece um acesso? Saia dos outros dispositivos e troque a senha". Abaixo de 768 px, cartões.
- **RF-CP26** O registro do acesso é gravado pelo servidor, pela conexão direta, depois do login com senha e da confirmação de link (`entrar` e `confirmarAcesso`), com o `session_id` do token validado. Falha ao gravar não impede o login e vai ao log sem dado pessoal.

### 4.6 Notificações no app (TELA-114, RF-252, RF-182, RF-231, RN-457, RN-620)

- **RF-CP27** Sino no cabeçalho do portal, na `MolduraDoConsole` (atendimento, consulta, mudanças) e na central de aprovações, com o contador de não lidas (até "99+") e nome acessível "Notificações, 3 não lidas". **Nenhuma moldura calcula o contador no servidor:** o sino é componente de cliente, desenhado sem número, que busca a contagem depois de montado, por `GET` (Emenda do G1, E1). Falha na leitura mantém o sino sem número; a rota registra no log.
- **RF-CP28** Painel sem rota própria: até 50 avisos visíveis entre os 200 mais recentes da pessoa, ancorado no sino (400 px) em 768 px ou mais e em tela cheia abaixo. Cada item: título, texto, tempo relativo (data depois de 7 dias) e, não lida, fundo, negrito, ponto e a palavra "Nova". Vazio explica que avisos aparecem ali; erro oferece tentar de novo sem fechar. "Preferências" leva à TELA-025.
- **RF-CP29** Abrir o item é um POST que marca como lida e, quando a pessoa tem uma tela para aquele registro, navega. O destino segue a tabela fechada da Emenda do G1, E5; o que não está nela fica **sem link** (o item é marcado como lido e o painel diz por quê). O destino sai do servidor por `rota()`. Nada é marcado por GET.
- **RF-CP30** "Marcar todas como lidas" marca as próprias até o maior id que o painel mostrou (o que chegou depois continua não lido), no máximo 5.000 por chamada, as mais novas primeiro, sem conferir visibilidade e sem devolver contagem (Emenda do G1, E1).
- **RF-CP31** O banco reconfere na leitura, para o aviso que tem `tarefa_id`: a pessoa continua vendo o registro (saiu do grupo, registro virou sensível, outro lote) e, no aviso que exige leitura interna, continua lendo o interno. O que não passa não aparece, não conta e não informa que existe. Aviso sem `tarefa_id` e o segundo registro citado no texto não são reconferidos (resíduo declarado, PEND-599; Emenda do G1, E5). "Outro lote" inclui, para o perfil isolado, a restritiva de demonstração de `tarefas` (E11).
- **RF-CP32** Atualização: ao montar, ao navegar (no máximo uma busca a cada 10 s), ao abrir o painel e a cada 60 s com a aba visível. Depois de 15 minutos sem interação da pessoa (ponteiro, teclado ou a aba voltar a ficar visível), a consulta periódica para; volta na primeira interação. Resposta 401 ou 403 também para. Contagem que aumentou é anunciada em região viva educada, sem mover o foco.

## 5. Requisitos não funcionais e acessibilidade

- WCAG 2.2 AA: rótulo em todo campo, `fieldset` e `legend` nos grupos de opção, grade de preferências como tabela com cabeçalhos (abaixo de 768 px as caixas empilham sob o evento, com rótulo próprio), erro em resumo com `role=alert` e foco no primeiro campo, mensagens pelo padrão de regiões vivas sempre montadas.
- Painel: foco no título ao abrir, `Esc` fecha e devolve o foco ao sino, clicar fora fecha, sem prender o foco (telas-atendimento). Diálogos de perigo prendem o foco e o padrão é "Voltar".
- Sem atributo `style`, sem `next/image`, sem script inline (CSP); claro e escuro; 320 px sem transbordo; alvos de 24 px ou mais também em compacta.
- Compacta: medir no e2e o ganho de linhas na fila em 1280 por 800 (meta de 30% do RF-425); se não alcançar, registrar, sem mudar token do handoff.
- Desempenho: contagem e lista examinam os 200 avisos mais recentes da pessoa, com uma conferência de visibilidade por registro distinto, numa consulta só. Orçamento, no banco do ensaio (mediana de 7 medições): contagem até 100 ms, lista até 150 ms, "Marcar todas" (5.000 linhas) até 500 ms (Emenda do G1, E1).
- Textos em pt-BR, sem travessão (R17). Log só por `lib/observabilidade`, sem nome, telefone, e-mail, texto de aviso nem user agent.

## 6. Modelo de dados e contratos

Migrações a partir de `20270105100000`, todas idempotentes e compatíveis com o código 0.31 (R10).

| Migração | Conteúdo |
| --- | --- |
| `20270105100000_cria_perfil_e_preferencias_da_pessoa.sql` | `privado.perfil_invalido`, `ler_meu_perfil`, `ler_minha_aparencia`, `listar_fusos`, `salvar_meu_perfil`, `salvar_minhas_preferencias`, `minhas_exportacoes`, `revoke` das colunas, `perfis_update_proprio` com `usuario_ativo()` e a limpeza dos valores antigos (E6) |
| `20270105100100_cria_preferencias_de_notificacao.sql` | Tabela, RPCs de leitura e escrita, gatilho de limpeza na anonimização |
| `20270105100200_aplica_preferencias_no_despacho.sql` | Cópia inteira de `privado.reservar_eventos` (20261217100100) com o filtro |
| `20270105100300_cria_acessos_e_troca_de_senha_propria.sql` | `privado.acessos_da_conta`, `registrar_acesso`, `limpar_acessos_vencidos`, `listar_meus_acessos`, `exportar_meus_acessos`, `registrar_troca_de_senha_propria` |
| `20270105100400_cria_leituras_de_notificacoes.sql` | Coluna `interna`, cópia de `privado.gravar_despacho` (20261206120000), índice, `privado.visibilidade_dos_registros` e as quatro RPCs do sino (E1, E5) |
| `20270105100500_restringe_leitura_de_notificacoes.sql` | Políticas `notificacoes_app_select` e `_update` com sessão ativa, visibilidade do registro e leitura interna |

### 6.1 Colunas de `perfis`

`revoke update (telefone, nome_exibicao, foto_caminho, fuso, pagina_inicial, painel_inicial, portal_inicial_id) on public.perfis from authenticated`. `tema` e `densidade` mantêm o `grant` (já têm `check`, e a `bateria.sql` p9 o prova). Nenhum código usa o `update` direto; conferir na implementação os testes de `tests/rls/` e o ensaio. O dono e as RPCs `security definer` não mudam. A política `perfis_update_proprio` ganha `(select privado.usuario_ativo())` no `using` e no `with check`, na mesma migração (Emenda do G1, E9).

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
  rede cidr,                                      -- /24 ou /48 (DA-01); nulo sem IP; check de máscara (E7)
  criado_em timestamptz not null default now(),
  unique (usuario_id, sessao_id))
```

As duas ficam em `privado` (RLS ligada, sem política, sem `grant` à sessão). `aprovacao_solicitada` não entra no `check`: o obrigatório é recusado também para o dono. Anonimização: gatilho `after update of anonimizado_em on public.perfis` apaga as linhas das duas (sem recriar `anonimizar_titular`, Prova 14). Retenção dos acessos: 30 dias, pela etapa `retencao` do tique (`privado.limpar_acessos_vencidos()`, Emenda do G1, E7).

### 6.3 Guardas comuns

RPC pública desta spec: `security definer`, `set search_path = ''`, `revoke` de `public`, `anon` e `service_role`, `grant` a `authenticated`, e na primeira instrução `auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()` com `42501` (exceção: `ler_minha_aparencia`, sem MFA, que devolve só tema e densidade próprios). Nenhuma recebe id de pessoa. Escrita reserva o limite por `privado.reservar_tentativa_de_limite` e responde `54000`. Entrada inválida: `22023`. Toda resposta é `jsonb` de forma fixa, lida por `z.strictObject` em `lib/dados/minha-conta.ts` (nome que não se confunde com `contas.ts`) e `lib/dados/notificacoes-do-app.ts`. Nenhuma exige `exigir_reautenticacao` (nada aqui concede nem toma conta privilegiada; a tabela do RF-D20 não muda). Nenhuma recebe parâmetro de IP (spec 0022).

| RPC | Entrada | Resposta ou efeito | Limite |
| --- | --- | --- | --- |
| `ler_meu_perfil()` | nada | perfil (RF-CP04), preferências e portais alcançáveis | não |
| `listar_fusos()` | nada | nomes de `pg_timezone_names` por região, mais `UTC` | não |
| `ler_minha_aparencia()` | nada | `{tema, densidade}` | não |
| `salvar_meu_perfil(p_nome_exibicao, p_telefone)` | textos ou nulo | grava; trilha pelo gatilho de `perfis` | 10/min |
| `salvar_minhas_preferencias(p_pagina, p_portal, p_tema, p_densidade, p_fuso, p_email_desligado text[])` | listas fechadas; portal alcançável | grava o perfil e substitui as linhas de preferência numa transação | 30/min |
| `minhas_preferencias_de_notificacao()` | nada | `{email_desligado: []}` | não |
| `minhas_exportacoes()` | nada | `{usadas, limite: 3, libera_em}` | não |
| `registrar_troca_de_senha_propria(p_id_correlacao)` | correlação | `42501` com `troca_de_senha_pendente`; recusa se o resumo da senha é igual ao guardado; com linha guardada, atualiza e grava a trilha `senha_definida`, motivo `troca`, IP nulo; sem linha, grava o resumo sem trilha (E9) | 10/h |
| `listar_meus_acessos()` | nada | até 50: `{quando, navegador, sistema, rede, situacao}`. Une `auth.sessions` vivas da pessoa (depois do corte) e os registros de 30 dias (filtro na leitura). Nunca devolve `sessao_id`, `user_agent` nem `ip` de `auth.sessions` | não |
| `exportar_meus_acessos()` | nada | todos os registros próprios de 30 dias (teto de 1.000): `{quando, navegador, sistema, rede}` | não |
| `contar_minhas_notificacoes()` | nada | `{nao_lidas}` (0 a 100), sobre os 200 avisos mais recentes | não |
| `listar_minhas_notificacoes()` | nada | `{nao_lidas, ate, itens: [{id, titulo, texto, criado_em, lida}]}`; `ate` é o maior id dos itens, ou nulo | não |
| `abrir_notificacao(p_id)` | id | marca lida e devolve `{destino: {tela, numero, portal} \| null, motivo: "sem_tela" \| "portal_inalcancavel" \| null}` pela tabela da E5; aviso alheio, invisível ou inexistente: a mesma resposta `P0002` | 60/min |
| `marcar_notificacoes_lidas(p_ate)` | id | marca as próprias não lidas até `p_ate`, no máximo 5.000, as mais novas primeiro; resposta `{}` | 30/min |

`privado.registrar_acesso(p_usuario, p_sessao, p_navegador, p_sistema, p_rede)` e `privado.limpar_acessos_vencidos()` rodam só pela conexão direta (entram em `FUNCOES_DA_CONEXAO_DIRETA`, CT-H07), com `revoke` de `public`, `anon`, `authenticated` e `service_role`.

Lote de demonstração, para o perfil isolado (`privado.perfil_demo_isolado()`): `ler_meu_perfil` devolve o nome do gestor só se ele for do mesmo lote (senão nulo), os grupos do lote e os portais alcançáveis pela regra do portal (`privado.alcanca_portal` e o filtro de demonstração da spec 0029); `listar_meus_acessos` devolve só as sessões da própria pessoa, sem dado de terceiro; preferências, senha e exportações são só da própria pessoa; o sino aplica ao registro a restritiva de demonstração de `tarefas` (abaixo, E11).

Visibilidade das notificações, igual em `contar`, `listar`, `abrir` e na política: `destinatario_id = auth.uid()` e (`tarefa_id` nulo, ou a pessoa vê o registro **como a RLS de `public.tarefas` o mostra** (`privado.pode_ver_tarefa` **e**, para o perfil isolado, a restritiva `tarefas_demo_isolado`) e, com `interna`, lê o interno (`privado.pode_ler_interno`)). Nas RPCs a conferência é em conjunto (E1); na política, pela própria RLS de `tarefas` mais `pode_ler_interno`, e com sessão ativa (E11). `marcar` confere só o dono.

### 6.4 Despacho

A cópia de `reservar_eventos` acrescenta uma condição, numa linha de forma fixa, depois da retirada do e-mail da nota privada: se a pessoa desligou o par (evento, `email`), tira `email` de `v_canais`, salvo quando ela é a solicitante e o evento é `criado`, ou `estado_alterado` com `dados ->> 'para'` em `resolvido` (INC), `concluido` ou `nao_concluido` (RITM) ou `concluida` (REQ). A forma do retorno não muda. Avisos que não passam por `reservar_eventos` (conta, segurança, repasse, lembretes, resumos) não mudam. Mudar esta função passa a exigir partir desta cópia (`AGENTS.md`). (Ver E4: sem regra de e-mail ativa não há e-mail, e o autor continua fora.)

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
| Ver nome, título ou número de registro que perdeu o direito de ver | Visibilidade e leitura interna reconferidas na leitura e na política (RF-CP31), antes da contagem. Resíduo: aviso sem `tarefa_id` e segundo registro citado no texto (PEND-599) |
| Ids internos | O sino devolve só o id do próprio aviso (inteiro, inútil a outros); gestor sem id; acessos sem `session_id` |
| Sessão cortada ainda lendo avisos pela Data API | A política nova exige `usuario_ativo()` (hoje não exige) |
| Personificação pelo nome de exibição (aparece a quem pede) | Sem `@` nem caracteres invisíveis ou bidirecionais, 60 caracteres, regra no banco, trilha. O risco de nome enganoso continua e é da auditoria (DA-06) |
| Gravar valor arbitrário pela Data API | `revoke` das colunas; RPC com a mesma regra da tela |
| `foto_caminho` livre: a anonimização enfileira a remoção do caminho gravado | `revoke` fecha antes de existir o bucket |
| Sessão roubada trocando senha, fator ou encerrando sessões | As operações são do Auth e quem tem o token fala direto com ele: **a tela não é a barreira**. Na tela: senha atual, guarda da conta que falha fechada e limite. Fora dela: exigência de senha atual ou reautenticação no projeto (a verificar), aviso de troca de senha e de fatores que já existe, bloqueio de 24 h das ações privilegiadas após mudança de fator. A "Secure password change" só pede reautenticação a quem não entrou nas últimas 24 horas (TSDoc de `updateUser` e `reauthenticate`): mesmo ligada, não protege de sessão roubada recente |
| Consulta periódica renovando a sessão de uma aba esquecida (RN-510) | A consulta para depois de 15 minutos sem interação (RF-CP32) |
| Segundo fator posto por quem roubou a sessão | A tela mostra os dois aplicativos, o aviso de mudança de fatores sai pelo gatilho, e aceitar o código de qualquer fator não dá ao atacante nada que o Auth já não dê |
| Quem exige MFA remover o fator direto no Auth | O banco continua exigindo `aal2` (`mfa_satisfeito`): perde acesso até cadastrar de novo |
| Força bruta da senha atual | Limite por pessoa, falha fechada, mensagem única |
| Acesso feito direto no Auth, sem passar pelo FeedSM | Aparece como "Acesso sem detalhe" |
| IP e user agent | O login é uma Server Action e o cliente do servidor não repassa o navegador ao Auth (`lib/supabase/servidor.ts`), então o que `auth.sessions` guardar descreve provavelmente o servidor do FeedSM (a verificar); por isso o registro próprio. Spec 0022 mantida: nada vem de RPC da sessão; o IP sai de `lib/seguranca/ip.ts`, é truncado antes de gravar, vai só pela conexão direta, só a própria pessoa vê, dura 30 dias e nunca vai à auditoria nem ao log. O user agent vira duas categorias de lista fechada e o texto é descartado |
| Silenciar os próprios avisos importantes com sessão roubada | Avisos de segurança e obrigatórios não desligam |
| CSRF e abrir aviso por link | Só Server Actions (POST com conferência de Origin); nada muda por GET |
| Arquivo de exportação | Só em memória no navegador; limite e trilha do banco |

Riscos aceitos: a janela do token depois de "Sair dos outros dispositivos" e da troca de senha (DA-05); quem já tem a sessão opera o Auth por fora das conferências da tela; os resíduos da E1 (contador limitado aos 200 mais recentes) e da E5 (PEND-599). O custo do sino deixou de ser risco a aceitar: tem orçamento e medição (E1).

## 10. Critérios de aceite

1. Carla vê os próprios dados, edita telefone e nome de exibição, e o departamento aparece em leitura com "Alterado pela administração". Pela Data API, o `update` de `nome_exibicao` é recusado.
2. Juliana escolhe tema escuro e, noutro navegador, a primeira página depois do login já vem escura.
3. Rafael desliga o e-mail de "Atribuído a mim", com a regra de e-mail de `atribuido` ativa: o INC atribuído a ele gera aviso no app e nenhuma linha de e-mail, e o INC atribuído a outra pessoa, sem a preferência, gera a linha (controle). "Aprovação pedida" não pode ser desligada, nem chamando a RPC.
4. Com a regra de e-mail de "Mudança de estado" do incidente ativa e o solicitante entre os destinatários, Carla desliga a caixa: a mudança para "em atendimento" não gera e-mail a ela (e gera a outra destinatária da mesma regra, controle), e a mudança para "resolvido", feita por outra pessoa, gera.
5. Carla troca a senha no notebook informando a atual; a sessão do celular é encerrada (na renovação) e a do notebook continua; chega o aviso de troca de senha.
6. Agente com MFA exigido vê "Trocar de aplicativo" e não vê "Remover"; a troca termina com um fator só. Com a remoção do antigo falhando, o próximo login aceita o código do aplicativo novo e a TELA-026 oferece remover o antigo.
7. Juliana com 3 avisos não lidos abre o primeiro: vai à tela do registro (ou o painel diz que não há tela) e o contador mostra 2. Um agente retirado do grupo deixa de ver e de contar os avisos daquele registro; quem perde só o interno deixa de ver o aviso de nota privada.
8. Carla exporta os dados, com as preferências e, a partir da fase B, os acessos de 30 dias, sem nota privada; a quarta exportação em 24 horas é recusada com a hora da liberação.

## 11. Casos de teste

### Unitários (`tests/unit/`)

- **CT-CP01** Telefone e nome de exibição por `conta-casos.json` (paridade com o ensaio).
- **CT-CP02** Navegador e sistema a partir do user agent: lista fechada, desconhecido e texto hostil viram "Outro".
- **CT-CP03** Truncamento da rede: IPv4, IPv6, zona, ausente.
- **CT-CP04** Cookies de aparência: valores, padrão apaga, valor de fora ignorado.
- **CT-CP05** Grade: eventos por papel, obrigatórios, envio só de chaves conhecidas.
- **CT-CP06** `/` honra o portal escolhido e cai no padrão quando ele não é alcançável.
- **CT-CP07** Destino do aviso: cada linha da tabela da E5, inclusive as sem link, sempre por `rota()`.
- **CT-CP08** Guarda da conta e trocar senha: lista de fatores falhando (nada muda, mensagem de indisponível), `aal1` com fator, `totp` velho, ordem das conferências, limite, erro do Auth, `others`, registro. Código conferido com um e com dois fatores (E2).
- **CT-CP09** Troca de aplicativo e remoção: cada falha, abandono, MFA exigido, lista de fatores falhando, remoção em `aal1`. **CT-CP09b:** (d) falha; novo login aceita o código do novo e o do antigo. **CT-CP09c:** aba fechada depois de (c); a TELA-026 abre com "Há dois aplicativos", remover o antigo exige o código do novo, e remover o novo exige o do antigo.
- **CT-CP10** Falha ao registrar o acesso não impede o login e não loga dado pessoal.
- **CT-CP11** Teste de fonte: guarda antes de ler parâmetros, sem `loading.tsx` acima, sem `style`.

### Ensaio (`qa/banco/conta-da-pessoa.sql`, prefixo `c2c00000`, antes do `configuracao.sql`)

- **CT-CP12** (CDP01 a CDP05) Guarda de cada função (sem sessão, sem MFA, sessão cortada: uma verificação por função); perfil: forma fixa, regras, `update` direto recusado, conta cortada sem gravar tema, salvar só o campo que mudou com o outro fora da regra, outra pessoa inalcançável.
- **CT-CP13** (CDP06 a CDP10) Preferências: fuso recusado (nome de fora de `pg_timezone_names`) e portal inválido, obrigatório recusado também ao dono, despacho sem o e-mail com o controle de quem não desligou, app mantido, as três exceções do solicitante com a regra criada na verificação, anonimização limpa (havendo linhas antes).
- **CT-CP14** (CDP11 a CDP14) Acessos: só os próprios (havendo de outra pessoa), 30 dias, limpeza, sem ids, sessão sem registro, função de gravação não executável pela sessão, `check` da máscara.
- **CT-CP15** (CDP15 e CDP16) Troca de senha própria: recusa sem mudança de resumo, trilha sem IP, recusa com troca pendente, sem linha guardada não escreve trilha.
- **CT-CP16** (CDP17 a CDP23) Sino: dono em `contar`, `listar`, `abrir` e `marcar`; invisível (saiu do grupo, sensível) em `contar`, `listar` e `abrir`; interno; lote; contagem igual à lista; marcar até `p_ate`; política pela Data API; limite; paridade de `visibilidade_dos_registros` com a RLS de `tarefas` e `pode_ler_interno`. (CDP24 a CDP26, E11) Destinos, um por linha da tabela da E5; sessão ativa e leitura interna na política. Toda verificação negativa tem o controle positivo ao lado.

Provas **350 a 362** (fases A e B) e **390 a 399** e **480** (fase C, E11), todas com linha de forma fixa e verificações esperadas (Emenda do G1, E8 e E11). As funções novas `security definer` executáveis por `authenticated` ficam em `public`; as de `privado` não têm `grant`: nada entra nas listas PRV12.

### E2E (`tests/e2e/conta.e2e.mjs` e `conta-falso.mjs`, `E2E_SO_CONTA=1`)

- **CT-CP17** Menu de conta e "Sair" no portal e no console; pessoa sem portal.
- **CT-CP18** Perfil com erro de validação e gravação.
- **CT-CP19** Preferências: tema e densidade aplicados sem recarregar e no novo login; grade a 320 px.
- **CT-CP20** Segurança: trocar senha, trocar aplicativo, remover, encerrar sessões, lista.
- **CT-CP21** Meus dados: baixar e limite.
- **CT-CP22** Sino: contar pela rota, abrir, sem tela, marcar todas, `Esc` e foco, vazio e erro, parada depois de 15 minutos sem interação, e nenhuma contagem pedida no render da moldura.
- **CT-CP23** Sem violação de CSP e axe nas quatro páginas e no painel, claro e escuro.

O falso começa com zero avisos, para não mudar as outras levas.

### No primeiro projeto (manual)

- **CT-CP24** Itens da seção 13.

## 12. Impacto em documentação e release

- `AGENTS.md`: armadilhas (cópias vigentes de `reservar_eventos` e `gravar_despacho`, colunas de `perfis` sem `grant`, acessos pela conexão direta, `visibilidade_dos_registros` como terceira porta de `pode_ver_tarefa` e `pode_ler_interno`, escolha do fator) e comandos (`E2E_SO_CONTA`, contagem de verificações e provas).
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
8. Quais nomes de `pg_timezone_names` o projeto tem (depende do `tzdata`) e se o `Intl.DateTimeFormat` do Node das versões aceitas os aceita.
9. A leitura de `auth.sessions` pelo dono das migrações (já pendente para a spec 0021).
10. A ordem de `listFactors().all` e o carimbo `created_at` dos fatores no Auth (o código ordena por `created_at` no servidor e não depende da ordem da resposta).
11. Que sessões o Auth encerra ao verificar um fator: o TSDoc fala em todas as outras num trecho e, noutro, nas de `aal1`.
12. O limite do Auth para `challengeAndVerify` quando o login tenta dois fatores.

## 14. Evidências esperadas

- `npm run teste:entrega` e `PROVAS_DESDE=<commit de partida>` por fase; `E2E_SO_CONTA=1` por fase; `npm run scan`.
- Provas 350 a 362, 390 a 399 e 480 falhando sem a correção de cada uma.
- Medição do sino no banco do ensaio, com o volume da E1, dentro do orçamento.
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

## 16. Pendências

- Spec do feed pessoal (TELA-023) e da página inicial "Meu feed" e "Painéis".
- Foto do perfil com bucket, política e verificação.
- Integrações pessoais e vínculo do Slack (TELA-039, TELA-040), depois do app do Slack.
- Seguir automaticamente registros comentados.
- Evento de incidente grave e de menção, com o obrigatório da RN-453.
- Fuso pessoal nas datas do console e da administração.
- Sino na moldura da administração.
- Pedidos de correção e eliminação na tela de dados.
- PEND-597: confirmação de criação a quem abriu o próprio registro (RN-454).
- PEND-598: a administração não altera nem limpa o nome de exibição.
- PEND-599: avisos sem `tarefa_id` ou que citam um segundo registro não são reconferidos na leitura.
- PEND-603: o despacho de notificações não aplica a restritiva de demonstração de `tarefas` ao destinatário do lote (E11).
- Sem número: telas de requisição e de tarefa de catálogo, de problema e de mudança, hoje "em construção", para os avisos delas terem destino (E5).
- Exportação do titular com as preferências dentro da RPC, numa versão seguinte (R10).

## 17. Estimativa

Trabalho de agente, a calibrar pelas specs 0029 e 0028, com as condições do G1: fase A 1,75 dia, fase B 2 dias (o que mais depende da seção 13), fase C 1,75 dia: **5,5 dias** (eram 4), com as voltas de revisão. Não inclui a revisão humana nem a conferência num projeto real.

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
| G1 (arquitetura e segurança) | Agente revisor | Aprovada com condições em 2026-12-22 (C1 a C9). Emenda do G1 escrita; C1 e C2 aguardam a conferência do texto |
| Revisor humano | | Pendente |

## Emenda do G1 (2026-12-22)

Responde às condições C1 a C9 e aos achados G0030-01 a G0030-14 de `docs/09-seguranca/revisao-spec-0030.md`. Onde o corpo da spec ficou falso, ele foi corrigido e aponta para cá. As decisões DA-01 a DA-08 não mudam.

| Condição | Achado | Onde | Fase |
| --- | --- | --- | --- |
| C1 | G0030-01 | E1 | C |
| C2 | G0030-02 | E2 | B |
| C3 | G0030-03 | E3 | B |
| C4 | G0030-04 | E4 | A |
| C5 | G0030-05, G0030-06 | E5 | C |
| C6 | G0030-07, G0030-08 | E6 | A |
| C7 | G0030-09 | E7 | A e B |
| C8 | G0030-10 | E8 | todas |
| C9 | G0030-11 a G0030-14 | E9 | A, B e C |

### E1. O sino: algoritmo, tetos, orçamento e transporte (C1, G0030-01)

**Conjunto de candidatos.** Contagem e lista partem do mesmo conjunto: os **200 avisos mais recentes** da pessoa (lidos ou não), por `criado_em desc, id desc`, com o índice novo `(destinatario_id, criado_em desc, id desc)`.

**Visibilidade em conjunto, uma vez por registro distinto.** `privado.visibilidade_dos_registros(p_ids bigint[])` devolve `(id, ve, interno)` numa consulta só, para quem está na sessão. É o pré-filtro de `public.buscar_global` (cópia vigente em 20270102100000, spec 0029) escrito como função, **igual** ao que a RLS de `public.tarefas` mostra à pessoa (`privado.pode_ver_tarefa`, com a trava de `passa_trava_sensivel`, **e** a restritiva `tarefas_demo_isolado`; E11) e, na coluna `interno`, a `privado.pode_ler_interno`; nunca um superconjunto. Recebe só os `tarefa_id` distintos e não nulos dos candidatos, nunca roda uma função por aviso. É `security definer`, sem `grant` (só as RPCs, pelo dono, a chamam).

**Contagem:** não lidas visíveis do conjunto, parando em 100. **Lista:** até 50 visíveis do conjunto. As duas não chamam `pode_ver_tarefa`.

**Marcar todas:** `update` das próprias não lidas com `id <= p_ate`, no máximo 5.000 por chamada, as mais novas primeiro, sem conferir visibilidade e sem contagem na resposta (marcar o próprio aviso invisível não revela nada). Se sobrar, a contagem seguinte mostra e a pessoa marca de novo.

**Abrir** confere dono e visibilidade do único registro e não depende da janela de 200.

**Resíduos declarados:** com muitos invisíveis, o contador e o painel mostram menos do que há; não lida visível mais antiga que os 200 avisos mais recentes não é contada (mas "Marcar todas" a alcança); o aviso invisível marcado como lido continua lido se o acesso voltar. A política de RLS, usada só por quem vai à Data API por conta própria, chama as funções por linha: o custo é da própria consulta, limitado pelo `statement_timeout` (valor no projeto, a verificar), e não foi medido.

**Manutenção.** `visibilidade_dos_registros` é mais uma porta da regra: mudar `pode_ver_tarefa`, `pode_ler_interno`, `passa_trava_sensivel` ou a restritiva `tarefas_demo_isolado` exige mudar a função e o pré-filtro da busca. A paridade é verificação do ensaio (CDP23).

**Orçamento** (banco do ensaio, mediana de 7 medições depois de uma de aquecimento): contagem até **100 ms**, lista até **150 ms**, "Marcar todas" com 5.000 linhas até **500 ms**. Não entra na CI; a entrega da fase C traz a medição.

**Medido em 2026-12-22** com um protótipo da função e das duas RPCs, em transação desfeita (protótipo sem a restritiva de demonstração, e com a contagem sobre os 200 mais recentes não lidos; ver E11), no Postgres 16 local montado por `qa/banco/rodar.sh --manter` (3197 de 3197; 4 núcleos, sem concorrência), com o volume da sonda do revisor: 6.480 registros e 5.000 avisos não lidos por pessoa, um terço deles marcados como internos (o protótipo não tinha o índice novo). Janela de 200:

| Pessoa | Avisos sobre | Contagem (mediana / pior) | Lista (mediana / pior) |
| --- | --- | --- | --- |
| Agente | registros ao acaso | 18,6 / 25,8 ms | 39,6 / 43,7 ms |
| Agente | só invisíveis (sensíveis primeiro) | 22,6 / 43,0 ms | 45,3 / 47,5 ms |
| Agente | só visíveis | 10,3 / 14,2 ms | 14,7 / 14,8 ms |
| Auditor | ao acaso | 13,4 / 24,3 ms | 16,4 / 21,4 ms |
| Auditor | visíveis | 9,2 / 13,3 ms | 15,1 / 21,3 ms |
| Solicitante | ao acaso | 10,2 / 27,1 ms | 10,2 / 10,9 ms |
| Solicitante | só invisíveis | 7,2 / 15,1 ms | 6,5 / 6,8 ms |
| Solicitante | só visíveis | 10,7 / 17,9 ms | 9,3 / 11,7 ms |

Na tabela, "agente, só visíveis" são 14 registros distintos repetidos, e "agente, ao acaso" deu 0 visíveis na janela; os casos com cerca de 200 registros distintos visíveis são os do auditor e do solicitante.

A referência anterior era de 0,4 a 1,6 s por 200 chamadas de `pode_ver_tarefa` (E2 e E2b do parecer). Com janela de 500, o pior caso do agente subiu para 233 ms de mediana na contagem e 258 ms na lista; com 1.000, para 359 e 346 ms: por isso a janela fica em 200. O salto de 200 para 500 não é linear, o que sugere mudança de plano: a medição da fase C traz o `EXPLAIN (ANALYZE)` das duas leituras. "Marcar todas" de 5.000 linhas, com 20.000 não lidas: 145 ms. Paridade do protótipo com `pode_ver_tarefa` e `pode_ler_interno`: nenhuma diferença em 16 pessoas sobre uma amostra de até 1.400 registros (sensíveis, filhas e sorteados) e em 10 pessoas (lote de demonstração, gestor de mudanças e aprovadores) sobre 488 registros. Foi por amostra (a rodada com todos os registros não coube no tempo): a paridade que vale é a da CDP23.

**Transporte.** A consulta periódica **não** é Server Action (o Next 16.5 despacha as ações do cliente uma por vez: `node_modules/next/dist/docs/app/guides/server-actions.md`, "Sequential dispatch on the client"; Route Handler não tem cache por padrão: `getting-started/route-handlers.md`) e **não** roda no render de moldura nenhuma, então nenhuma página paga por ela:

| Rota (`lib/rotas.ts`) | Método | Resposta |
| --- | --- | --- |
| `/api/conta/notificacoes/contagem` (`api.conta.notificacoes-contagem`) | GET | `{nao_lidas}` |
| `/api/conta/notificacoes` (`api.conta.notificacoes`) | GET | a resposta de `listar_minhas_notificacoes` |

Só leitura, `Cache-Control: private, no-store`, sem redirecionamento (401 sem sessão válida, 403 nas demais recusas, corpo vazio; a RPC é a barreira). Abrir e marcar continuam Server Actions. As RPCs de leitura não têm limite de taxa: gravar uma linha de limite por consulta custaria mais que a leitura, e quem tem sessão já chama a Data API direto. A frequência e a parada são as do RF-CP32. Sem permissão de tempo real (DA-04).

### E2. Dois fatores TOTP verificados (C2, G0030-02)

**Qual se usa para conferir.** Todos os TOTP verificados, um por vez, **do mais novo para o mais antigo** por `created_at`, ordenados no servidor, no máximo 3; o primeiro que aceitar o código vence. Vale para o login (TELA-002), a reconfirmação (diálogo "Confirme que é você") e a conta, que passam pelo mesmo caso de uso. **Cada fator tentado conta uma tentativa** em `segundo_fator` e em `segundo_fator_dia`, contada antes da chamada ao Auth; se o limite barra, o laço para. Assim a chance de acertar um código por tentativa é a mesma de hoje (com um fator nada muda; com dois, quem digita o código do mais antigo gasta duas). A lista é `listFactors().all` filtrada por `factor_type = 'totp'` e `status = 'verified'`; com a lista falhando, nada é conferido. A ordem da resposta do Auth fica a verificar (seção 13, item 10) e o código não depende dela. Hoje `verificarCodigoTotp` usa `data.totp[0]`: na fase B o laço vai para o caso de uso, que chama `verificarCodigoDoFator`.

Por que todos, e não só o mais novo: os dois já são fatores verificados, que o próprio Auth aceita; e não fica de fora quem apagou a entrada antiga nem quem não terminou de configurar a nova.

**A TELA-026 com dois fatores**, em qualquer abertura (não só logo depois de uma falha): título "Há dois aplicativos", as duas datas, marcados "Mais antigo" e "Mais novo" (o antigo é o de `created_at` menor, escolhido no servidor), e duas ações, cada uma com um campo de código:

- **Remover o aplicativo antigo** (principal): pede o código do **novo**.
- **Remover o aplicativo novo** (secundária): pede o código do **antigo**.

O código é conferido **só contra o fator que fica** (`challengeAndVerify` nele), o que prova que a pessoa ainda o tem, deixa a sessão em `aal2` por ele e então remove o outro. O formulário diz qual ação, nunca o id do fator. Assim ninguém fica sem aplicativo por remover o que ainda funcionava. Essa conferência é a guarda das duas ações e usa os mesmos limites. Para quem tem MFA exigido, as duas continuam valendo (sobra um fator). "Trocar de aplicativo" e "Remover verificação" não aparecem enquanto houver dois.

Com mais de um fator, as ações privilegiadas continuam recusadas (`mais_de_um`, spec 0021), e a tela da administração já diz isso.

**Casos:** CT-CP09b (a remoção do antigo falha e a pessoa entra de novo, com o código do novo e, noutra vez, com o do antigo) e CT-CP09c (aba fechada depois de verificar o novo). O Auth falso do e2e passa a aceitar dois fatores, cada um com a própria chave.

### E3. Guarda da conta (C3, G0030-03)

Uma função só, usada por trocar senha (RF-CP20), começar e concluir a troca de aplicativo e descartar (RF-CP22) e remover (RF-CP23):

1. lê os fatores por `listarFatores`, que **falha fechada** (nunca `temFatorVerificado`, que devolve `false` na falha e continua servindo só para escolher a tela de login). Falha: "Não foi possível conferir agora", nada muda, log sem dado pessoal;
2. sem fator verificado: segue;
3. com fator verificado: exige `aal2` **e** `totp` do `amr` há até 540 s, com ou sem MFA exigido. Senão, responde `codigo`, e a tela abre o diálogo.

A regra de "código recente" é do domínio da conta (`lib/dominio/conta/guarda.ts`, sem Zod): `reautenticacaoRecente` com `PRAZO_DA_REAUTENTICACAO_SEGUNDOS - MARGEM_DA_ACAO_SEGUNDOS`, **sem** a condição de fator estabelecido há 24 horas. `conferirReautenticacao`, da administração, não é usada.

**Remover em `aal1`.** Quem não tem MFA exigido e entrou só com a senha passa pelo mesmo passo 3: o diálogo confere o código (`reconfirmarSegundoFator`, que já aceita `aal1`), a sessão sobe para `aal2` e o pedido é reenviado. Sem o código, não remove.

**Diálogo.** `app/(conta)/meu-perfil/layout.tsx` monta o `ProvedorDeReautenticacao` (um por tela), fora de qualquer formulário. O componente deixa de ser exclusivo da moldura da administração; `useAcaoReautenticada` e o plano B (`entrarDeNovoParaConfirmar`, que volta à tela de origem) valem sem mudança de contrato.

**Sessões.** O TSDoc do auth-js 2.120.0 diz que verificar um fator encerra outras sessões: a tela avisa ao ativar e ao trocar; o efeito exato fica a verificar (seção 13, item 11).

**Casos:** CT-CP08 e CT-CP09 com a lista falhando e com `aal1`.

### E4. E-mails obrigatórios (C4, G0030-04)

- "Obrigatório" passa a querer dizer **"a preferência não desliga"** (RF-CP13). Não promete envio.
- O despacho exclui o autor (`a.uid is distinct from e.ator_id`, RN-599), então quem abre o próprio incidente ou pedido não recebe a confirmação de criação (RN-453 e RN-454). Ficou **divergência declarada** (PEND-597), corrigida depois na 0.43.4 (20270114100800: só o evento `criado`, só o solicitante, só os canais portal e email; o aviso sai no app e, com regra ativa, por e-mail; os webhooks de saída não passam pelo despacho e não mudam). O texto original: a exceção muda quem recebe o quê, também no app e nos webhooks de quem atende, e precisa de regra própria. A exceção `criado` do filtro continua: vale quando outra pessoa abre o registro em nome do solicitante.
- Nenhuma migração semeia `regras_notificacao`. A grade mostra todos os eventos, com o texto de apoio do RF-CP12; não consulta as regras.
- O critério 4 (e o 3) cria a regra na própria verificação e tem controle positivo (CT-CP13, CDP09).

### E5. Aviso interno e destinos (C5, G0030-05 e G0030-06)

**Aviso interno: coluna.** `public.notificacoes_app.interna boolean not null`, com o sentido "exige leitura interna".

- A cópia de `privado.gravar_despacho` (de 20261206120000, que não muda) grava `interna` verdadeiro quando o evento é interno **e** o destinatário lê o interno no despacho (`privado.destinatario_pode(..., true)`). Assim o aviso ao administrador por falta de coordenador (RN-326), que não lê o interno, continua aparecendo para ele.
- As linhas que já existem nascem `true` (falha fechada: a coluna é criada com padrão `true`, que depois passa a `false`; a migração reexecutada não as reescreve). Não há projeto hospedado, então nenhum aviso real se perde.
- Os outros gravadores (vínculo, reabertura, conhecimento, saída bloqueada de 20261205120300 e "assumido por outra pessoa" de 20270104100200) ficam com `false`, pelo valor padrão: conferem só a visibilidade.
- A Prova 4 sabota `reservar_envios` no arquivo original e não é afetada pela cópia.

**Resíduos declarados (PEND-599):** aviso com `tarefa_id` nulo (repasse de aprovação, avisos de conta e de papéis), que cita números de APR e de RITM; e o segundo registro citado no título ("CHG causou o INC", erro conhecido). O texto foi gravado para quem podia ler na hora e não é reconferido.

**Destinos (RF-CP29).** "Atende" é ter um dos `PAPEIS_DO_ATENDIMENTO` (agente, coordenador, gestor de mudanças). Vale a primeira linha que casar; o resto é sem link.

| # | Quem | Registro | Destino |
| --- | --- | --- | --- |
| 1 | qualquer um | aviso sem `tarefa_id` | sem link |
| 2 | atende e lê o interno do registro | incidente, tarefa de incidente, item de requisição, problema, mudança | `/registros/[numero]` |
| 3 | atende e não é o solicitante | incidente ou mudança (a tela abre sem o interno) | `/registros/[numero]` |
| 4 | participante `aprovador` do registro | qualquer tipo | `/aprovacoes` |
| 5 | solicitante do incidente | incidente | `/portais/[portal]/minhas-solicitacoes/[numero]`, no portal do registro se alcançável; com `portal_id` nulo, no portal de entrada (a tela do incidente não filtra por portal) |
| 6 | solicitante do pedido | requisição, ou item de requisição (abre a requisição pai) | a mesma tela, no `portal_id` da requisição, se alcançável |
| 7 | os casos 5 e 6 sem portal alcançável, ou o caso 6 com `portal_id` nulo | | sem link: "Este pedido não está em nenhum portal que você alcança" |
| 8 | qualquer outro (observador, participante, beneficiário que não é o solicitante, administrador ou auditor sem papel de atendimento, as demais tarefas filhas) | | sem link: "Não há uma tela para este aviso no seu perfil" |

Sem portal nenhum, a linha 5 cai na 7. Conferido nas páginas e leituras de hoje:

- `/incidentes/[numero]` e `/mudancas/[numero]` desenham o cabeçalho para quem vê o registro sem ler o interno; `/problemas/[numero]` depende de uma leitura que pode recusar (spec 0026), e o item de requisição exige o interno (spec 0028).
- `/tarefas/[numero]` só tem tela para a tarefa de incidente, e só com o interno; `/requisicoes/[numero]` só para o item. A requisição e as tarefas de catálogo, de problema e de mudança caem em "em construção", por isso ficam fora das linhas 2 e 3 (pendência da seção 16).
- A beneficiária que não é a solicitante não lê a linha da requisição pela RLS ("A REQ inteira só para quem a pediu", `pode_ver_tarefa`), e a TELA-018 lê por ela: fica sem link, mesmo o caso de uso aceitando beneficiária.

O CT-CP07 cobre a tabela e o e2e abre cada destino.

### E6. Fusos e valores já gravados (C6, G0030-07 e G0030-08)

- **Lista:** `public.listar_fusos()` devolve os nomes de `pg_timezone_names` por região geográfica, mais `UTC`; a tela filtra os que o `Intl.DateTimeFormat` do servidor não aceita. Nada de `Intl.supportedValuesOf` como fonte. No projeto, o conteúdo depende do `tzdata` dele.
- **Só o que mudou:** `salvar_meu_perfil` e `salvar_minhas_preferencias` conferem um campo apenas quando o valor enviado é diferente do gravado (`is distinct from`). Telefone antigo "ramal 1234" não impede salvar o nome, e um fuso ou portal antigo não impede salvar o tema. A recusa diz qual campo (`22023` com o nome do campo no `detail`).
- **Valores antigos:** a migração 20270105100000 zera `nome_exibicao` que viola a regra (volta a valer o `nome`) e `fuso` fora de `pg_timezone_names` (vale o da instalação); são dados derivados, e a trilha do gatilho de `perfis` registra. `telefone` não é apagado (dado cadastrado pela administração); só é conferido quando mudar. A administração continua gravando `telefone` e `fuso` como hoje (R10).
- A administração não altera nem limpa o `nome_exibicao`: PEND-598. Até lá, o remédio para um nome enganoso é do dono do banco.
- Ensaio: um nome recusado pelo banco (CDP06) e um salvar com o outro campo fora da regra (CDP04).

### E7. Acessos e LGPD (C7, G0030-09)

- **Exportação:** chave `acessos` no arquivo, por `exportar_meus_acessos()` (RF-CP18), sem recriar `exportar_meus_dados` (R10). Entra na fase B, com a tabela; o texto da TELA-041 (RF-CP16) passa a citar os acessos.
- **Máscara no banco:** `check (rede is null or (family(rede) = 4 and masklen(rede) = 24) or (family(rede) = 6 and masklen(rede) = 48 and not rede <<= '2002::/16' and rede <> '::/48' and rede <> '64:ff9b::/48'))`. A aplicação trata como IPv4 o IPv6 que embute IPv4 (`::ffff:0:0/96`, `::/96`, `64:ff9b::/96` e `2002::/16`) antes de truncar (CT-CP03, CDP14).
- **30 dias:** `listar_meus_acessos` e `exportar_meus_acessos` filtram por `criado_em`, e a etapa `retencao` do tique, uma vez por dia, chama `privado.limpar_acessos_vencidos()` (apaga por lote; a resposta é o número de linhas e entra no esquema da etapa). `privado.executar_retencao` não é recriada. Sem a limpeza oportunista no login. A documentação de retenção (runbook) diz: até 31 dias no banco, 30 à vista.

### E8. Provas e verificações (C8, G0030-10)

A numeração das Provas 363 a 369 e a lista das verificações do sino foram trocadas pela E11: a fase C usa **390 a 399** (e, se precisar, 480 a 489). Faixa **350 a 362** (fases A e B), prefixo `c2c00000`, migrações a partir de `20270105100000`. Linhas de forma fixa, sem repeti-las no cabeçalho das migrações: a guarda comum é `  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta`; no sino, as condições de dono, visibilidade e interno ficam cada uma numa linha própria, terminada em `-- dono`, `-- visivel` e `-- interno`.

| Prova | Sem | Falham |
| --- | --- | --- |
| 350 | o `revoke` das colunas | CDP03a |
| 351 | a regra do perfil | CDP02 |
| 352 | o "só o que mudou" | CDP04 |
| 353 | `usuario_ativo()` em `perfis_update_proprio` | CDP03b |
| 354 | o filtro do despacho | CDP07b |
| 355 | a exceção do solicitante | CDP09 |
| 356 | a guarda comum (todas as funções; exige o número exato de trocas) | CDP01, uma por função |
| 357 | a conferência do resumo da senha | CDP15 |
| 358 | a recusa com troca pendente | CDP16 |
| 359 | o `revoke` de `registrar_acesso` | CDP13 |
| 360 | o `check` da máscara | CDP14 |
| 361 | o `check` sem `aprovacao_solicitada` | CDP08 |
| 362 | o gatilho da anonimização | CDP10 |
| 390 a 399 e 480 | a fase C: ver a tabela da E11 | |

As verificações de sessão cortada e conta inativa também falham sob as Provas 13 e 77: entram nas listas esperadas delas no mesmo commit. Toda verificação negativa tem o controle positivo (há aviso, há e-mail sem a preferência, há acesso de outra pessoa, há linha antes da anonimização). Se uma prova passar no vazio na implementação, a verificação muda, não a lista.

### E9. Achados baixos (C9): todos corrigidos

| Achado | Tratamento |
| --- | --- |
| G0030-11 | `perfis_update_proprio` exige `usuario_ativo()` (6.1; CDP03b, Prova 353). |
| G0030-12 (a) | Sem linha em `senhas_conhecidas`, a RPC grava o resumo e **não** escreve `senha_definida`. A ação trata como sucesso. |
| G0030-12 (b) | A RPC recusa com `42501` quem tem `troca_de_senha_pendente` (CDP16). |
| G0030-12 (c) | A trilha e o aviso da troca e da remoção de fator são os da etapa `fatores` do tique, pelo gatilho. O passo (e) do RF-CP22 só grava quando a sessão ainda não registrou um fator, e a spec não promete mais que isso. A remoção não tem RPC. |
| G0030-13 | A consulta periódica para depois de 15 minutos sem interação (RF-CP32) e está na análise de ameaça. O prazo de inatividade da RN-510 continua sendo do projeto, a verificar. |
| G0030-14 (a) | `salvar_minhas_preferencias` faz primeiro o `update` da linha de `perfis` (mesmo sem mudança), que serializa, e só depois apaga e insere as preferências. |
| G0030-14 (b) | Os cookies de aparência são sincronizados em `entrar` e em `confirmarAcesso`. |
| G0030-14 (c) | O menu de conta fecha na troca de rota e com `Esc`, devolvendo o foco (RF-CP03). |

### E10. A verificar e estimativa

Itens novos na seção 13 (10 a 12). Conferido nos `.d.ts` do auth-js 2.120.0, além do que a seção 13 já dizia: o TSDoc de `updateUser` e `reauthenticate` sobre as 24 horas (`GoTrueClient.d.ts`), o de MFA sobre encerrar sessões e `Factor.created_at` (`lib/types.d.ts`). Estimativa: **5,5 dias** (seção 17); o acréscimo é a função em conjunto com a paridade e as rotas (C1), a troca e a guarda (C2 e C3), a tabela de destinos (C5) e as vinte provas (C8; vinte e quatro depois da E11).

### E11. Resposta à conferência (2026-12-23)

Responde à seção "Conferência da emenda (2026-12-23)" de `docs/09-seguranca/revisao-spec-0030.md`. Só texto; nenhuma decisão do PO muda. O corpo foi corrigido onde ficou falso e aponta para cá.

| Achado | Onde | Fase |
| --- | --- | --- |
| G0030-15 | 6.3, E1, RF-CP31, CDP20, CDP23, Provas 393 e 394 | C |
| G0030-16 | CDP24, Provas 399 e 480 | C |
| G0030-17 | CDP23, CDP25, CDP26, Provas 390 a 399 | C |
| G0030-19 | RF-CP03, E1, E5 | A e C |
| G0030-20 | RF-CP16, RF-CP18, critério 8 | A e B |

O G0030-18 (tela com três fatores e parada do laço) não entra aqui: fica para a revisão de código da fase B, como o revisor indicou.

#### G0030-15: a restritiva de demonstração

`public.tarefas` tem a restritiva `tarefas_demo_isolado` (definida em 20261205120900 e não redefinida depois): para o perfil isolado, o registro precisa ter `lote_demo_id` **e** grupo atribuído, solicitante e responsável do lote (ou nulos). É mais dura que `pode_ver_tarefa`, e nem a função da E1 nem a política a repetiam.

- **`visibilidade_dos_registros`**: a condição entra na consulta, numa linha de forma fixa terminada em `-- demonstracao`, igual à de `buscar_global` (a mesma de `privado.passa_restritiva_do_lote`, 20270106100100), e só vale quando `perfil_demo_isolado()`. É a única condição de lote da função. Vale em `contar`, `listar` e em `abrir_notificacao`, que confere o registro por `visibilidade_dos_registros(array[tarefa_id])` (`ve` e, com `interna`, `interno`).
- **Política de `notificacoes_app`** (select e update): em vez de `pode_ver_tarefa`, `tarefa_id is null or exists (select 1 from public.tarefas t where t.id = notificacoes_app.tarefa_id)`. A RLS de `tarefas` aplica a regra e a restritiva, sem função nova em `privado`. O nome da tabela na referência é obrigatório, para a coluna não ser lida de `tarefas`.
- **CDP20** passa a ter três casos, para o perfil isolado, em `contar`, `listar`, `abrir` e pela Data API: **CDP20a** registro fora do lote (não aparece), **CDP20b** registro do lote com responsável de fora (não aparece) e **CDP20c** o controle, registro do lote com responsável do lote (aparece).

#### G0030-16: destinos verificados no ensaio

**CDP24** chama `abrir_notificacao` com a pessoa de cada linha da tabela da E5 e compara `destino` e `motivo` por inteiro:

| Verificação | Linha | Caso |
| --- | --- | --- |
| CDP24a | 1 | aviso sem `tarefa_id` |
| CDP24b | 2 | atende e lê o interno: `/registros/[numero]` |
| CDP24c | 3 | atende, não é o solicitante e não lê o interno, em INC ou CHG |
| CDP24d | 4 | participante `aprovador` |
| CDP24e | 5 | solicitante de INC, no portal do registro e, com `portal_id` nulo, no de entrada |
| CDP24f | 6 | solicitante de REQ e de RITM (abre a REQ) |
| CDP24g | 7 | portal fora do alcance e, na linha 6, `portal_id` nulo |
| CDP24h | 8 | observador, auditor **sem** papel de atendimento (lê o interno) e administrador **sem** papel de atendimento (não lê o interno): sem link |

As linhas 2 e 3 contra a 8 têm prova: a condição "atende" de cada uma fica numa linha própria, terminada em `-- atende 2` e `-- atende 3`. Sem a da linha 2, o auditor de CDP24h ganha link (Prova 399); sem a da linha 3, o administrador (Prova 480), que o "lê o interno" da linha 2 já barra. O CT-CP07 continua unitário e o e2e continua abrindo cada destino.

#### G0030-17: política, paridade e faixa

- **CDP25 (sessão ativa).** Pela Data API, com o papel `authenticated`: sessão cortada (`sessoes_encerradas_em`) e conta inativa não leem nem marcam o próprio aviso **com `tarefa_id` nulo** (com registro, a RLS de `tarefas` já esconderia e a verificação passaria no vazio). Controle: a sessão ativa lê e marca.
- **CDP26 (interno).** Quem vê o registro e não lê o interno não recebe pela Data API o aviso `interna` desse registro (inserido pelo dono). Controle: o aviso não interno do mesmo registro aparece, e quem lê o interno vê os dois.
- **CDP23 (paridade)** constrói as próprias fixtures, sem depender das que o ensaio deixou: cada ramo da trava do sensível (auditor, responsável, grupo restrito, grupo atribuído, participante, `grupos_sensiveis_tarefa`, filha com grupo ou responsável próprio, filha de pai atendido), `ler_todos`, gestor de mudanças, aprovador, auditor, solicitante e perfil isolado (lote, fora do lote, e do lote com grupo, solicitante ou responsável de fora). Para cada pessoa, `ve` é igual ao conjunto que um `select` de `public.tarefas` devolve sob `set role authenticated`, e `interno` é igual a `ve` com `privado.pode_ler_interno`. Cada pessoa tem controle positivo (vê algum registro) e negativo (não vê algum).

**Provas da fase C** (faixa **390 a 399** e a 480, da reserva 480 a 489). Os números 363 a 369 da E8 saem; a Prova 356 (guarda comum) continua valendo também para as funções do sino. As linhas de forma fixa do sino são `-- dono`, `-- visivel`, `-- interno`, `-- demonstracao`, `-- atende 2` e `-- atende 3` nas funções (20270105100400) e `-- sessao`, `-- visivel` e `-- interno` nas duas políticas (20270105100500), nenhuma repetida em cabeçalho.

| Prova | Sem | Falham |
| --- | --- | --- |
| 390 | as linhas `-- visivel` de `contar`, `listar` e `abrir` | CDP18a a CDP18c, CDP20a, CDP20b |
| 391 | as linhas `-- interno` das três | CDP19a |
| 392 | as linhas `-- dono` de `contar`, `listar`, `abrir` e `marcar` | CDP17a a CDP17d |
| 393 | a linha `-- demonstracao` de `visibilidade_dos_registros` | CDP20a, CDP20b, CDP23 |
| 394 | a linha `-- visivel` das políticas | CDP20a, CDP20b, CDP21 |
| 395 | a trava do sensível em `visibilidade_dos_registros` | CDP23 (e as CDP18 cuja fixture for de registro sensível) |
| 396 | a gravação de `interna` no despacho | CDP19b |
| 397 | a linha `-- sessao` das políticas | CDP25 |
| 398 | a linha `-- interno` das políticas | CDP26 |
| 399 | a linha `-- atende 2` de `abrir_notificacao` | CDP24h |
| 480 | a linha `-- atende 3` de `abrir_notificacao` | CDP24h |

As listas "falham" são o esperado pelo texto; a implementação as fecha pelo conjunto exato observado e, se uma prova passar no vazio, muda a verificação, não a lista. As CDP25 entram também nas listas das Provas 13 e 77 (E8).

#### G0030-19 e G0030-20: texto

- **RF-CP03:** o menu é um `<details>`, que abre sem script; um componente de cliente pequeno o fecha na troca de rota e com `Esc`.
- **Conjunto do sino:** vale a E1 (os 200 mais recentes, **lidos ou não**). O protótipo da medição contou os 200 mais recentes não lidos: o custo não muda, a resposta sim, e a implementação segue a E1. A medição da fase C é feita sobre o conjunto da E1 e com a restritiva.
- **E5:** os gravadores com `interna` falso incluem a saída bloqueada (20261205120300) e "assumido por outra pessoa" (20270104100200), pelo valor padrão.
- **Exportação por fase:** na fase A o arquivo sai sem `acessos` e o texto não os cita; a chave, a citação e o critério 8 por inteiro entram na fase B.

#### Pendência proposta pelo revisor

**PEND-603:** o despacho de notificações decide o destinatário com `pode_ver_tarefa` (`privado.destinatario_pode`), sem a restritiva de demonstração: em instalação mista, um perfil isolado pode receber, no app e por e-mail, aviso de um registro que a RLS esconde dele. É anterior a esta spec e não é corrigida por ela. No sino, o aviso deixa de aparecer na fase C; o e-mail continua.

## Desvios da implementação da fase A

- A sprint reservou as Provas 350 a 359 à fase A e 360 a 369 à fase B. Na fase A, o `check` sem `aprovacao_solicitada` ficou na Prova 357 (na E8, 361) e o gatilho da anonimização na Prova 358 (na E8, 362); a 359 ficou livre.
- `salvar_minhas_preferencias` está na migração `20270105100100`, junto da tabela que grava, e não na `20270105100000`.
- A exportação sai sem a chave `acessos`, e a TELA-041 não os cita (G0030-20): entram com a fase B.

## Desvios da implementação da fase C

- As migrações 20270105100400 e seguintes da spec viraram 20270105300000 e 20270105300100, para não colidir com as fases A e B.
- As verificações do ensaio do sino usam o prefixo `CSN` (`qa/banco/sino.sql`), porque `CDP` é da fase A e `CSG` da fase B.
- A PEND-603 fica fechada só na leitura: o sino e a Data API escondem o aviso de registro que a restritiva de demonstração esconde, mas o despacho ainda escolhe o destinatário do e-mail sem ela.

## Acréscimo da 0.48.3 (PEND-603, 2026-12-28)

O despacho também aplica a restritiva de demonstração ao escolher quem recebe o aviso, no app e por e-mail.

- `privado.destinatario_pode` ganha cópia em `20270114101600`, com a condição de `privado.passa_restritiva_do_lote` para o perfil isolado, avaliada com os claims do destinatário.
- A assinatura e o retorno ficam iguais (R10).
- Evidências: CSN28a (o isolado não recebe o aviso de registro do lote com pessoa ou grupo de fora), CSN28b (controle) e a Prova 526.

