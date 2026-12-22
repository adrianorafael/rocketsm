# Spec 0027: problemas no atendimento e configuração de mudanças

| Campo | Valor |
| --- | --- |
| **Spec** | 0027 |
| **Status** | Proposta, aguardando o portão (R3) e as decisões da seção 14 |
| **Autor** | Analista de produto e arquiteto (squad) |
| **Data** | 2026-12-22 |
| **Versão alvo** | a definir pelo PO, depois da 0026 |
| **Depende de** | 0004 (registros e vínculos), 0009 (regras de problema e mudança), 0010 (conhecimento), 0023 (console do atendimento), 0026 (mudanças no atendimento) |
| **Stack** | Next.js 16.5, React 19.3, Tailwind 4.3, Supabase |
| **Nível** | N3 (P-001) |
| **Squad (R19)** | oito papéis mais revisor humano (D-008; risco aceito R-004) |

A 0023 e a 0026 ainda não estão neste ramo. Tudo o que esta spec toma delas (moldura `app/(atendimento)/`, `sessaoDoAtendimento()`, `ler_registro_do_atendimento`, `ler_atividade_do_registro`, abas, `?problema=` da TELA-117, restrição de `problemas_select` da RF-MU38) é **a verificar** contra o código que entrar.

## 1. Objetivo

Dar tela ao problema, que hoje só existe no servidor (spec 0009): registrar, analisar, registrar o erro conhecido, resolver, fechar e ligar o problema aos incidentes e às mudanças. Abrir a configuração de mudanças ao gestor de mudanças e ao administrador.

| Tela | O que é (mapa de telas) | Rota |
| --- | --- | --- |
| TELA-107 | Detalhe do problema | `/problemas/[numero]` |
| TELA-116 | Registrar problema | `/problemas/registrar-problema` |
| TELA-122 | Criar problema a partir de incidentes | menu "Mais ações" do incidente (ver recorte) |
| TELA-129 | Configuração de mudanças | `/mudancas/configuracao` |

Também entra o vínculo "mudança que causou o problema" (`causado_por`), que a 0026 deixou para cá.

**Recorte.** A TELA-122 tem dois caminhos no design: a ação em lote da fila "Do meu grupo" e o menu do incidente. A fila da 0023 não tem seleção, e nenhuma spec escrita a entrega. Esta spec faz o menu do incidente e a TELA-116 com vários incidentes; a ação em lote fica com a spec que der a seleção à fila (PEND-520). A 0026 (seção 15) chama a TELA-122 de "Mudar estado em lote": o mapa de telas diz outra coisa, e vale o mapa (divergência 1).

## 2. O que já existe

- Tabela `problemas` e o grafo do PRB, com guardas de avanço no banco (serviço, causa raiz de 30 caracteres, contorno e artigo publicado, solução e evidência, PTASK abertas, 10 dias úteis).
- RPCs `registrar_problema`, `registrar_analise_problema`, `vincular_erro_conhecido`, `resolver_problema`, `fechar_problema`, `contexto_de_problema`, `gerar_erro_conhecido`, `publicar_artigo`, `vincular_registros`, `cancelar_registro`.
- Server Actions em `app/_acoes/problemas.ts` (com `exigirPapel` dos três papéis de atendimento) e o domínio em `lib/dominio/problemas/`.
- Mudanças: `salvar_modelo_mudanca`, `definir_situacao_modelo` (só gestor) e `criar_congelamento` (gestor ou administrador).

**Achados no servidor atual**, todos conferidos nas migrações deste ramo:

1. `contexto_de_problema` lista `id`, número e estado de **todos** os INC vinculados, inclusive os que a pessoa não vê (PEND-409 da 0026).
2. `resolver_problema`, sem lista de incidentes, devolve em `pendentes` os ids de INC que a pessoa não vê; com lista, o motivo distingue um INC oculto vinculado de um não vinculado.
3. `registrar_problema` copia título, descrição, serviço e categoria do primeiro INC sem recusar o sensível (PEND-404): o texto de um INC sensível vira um PRB não sensível. A categoria copiada é de incidente, e nada no banco confere o tipo dela no PRB (a verificar).
4. "Só o coordenador" (erro conhecido, fechar, cancelar, reabrir) mora só em `lib/dominio/registros/maquina.ts`. O banco confere o grafo e as guardas de dado, não quem age: um agente do grupo fecha o PRB pela Data API (RN-203).
5. `modelos_mudanca` e `congelamentos_mudanca` **não têm gatilho de auditoria**, e o design diz que a pré-aprovação "fica na auditoria".
6. `criar_congelamento`, `salvar_modelo_mudanca` e `definir_situacao_modelo` não recusam o perfil de demonstração isolado: por serem `security definer`, passam pela restritiva `_demo_isolado` e gravam configuração que vale para a instalação real.
7. Não há RPC para alterar nem remover congelamento.
8. As políticas de leitura de modelos e congelamentos pedem atendente: o administrador sem papel de atendimento lê zero linhas.
9. `gerar_erro_conhecido` não confere rascunho existente: cada chamada cria outro artigo.

## 3. Fora de escopo

- Ação em lote da fila (PEND-520) e painel "Aplicar contorno e resolver" no incidente (RN-206, PEND-521).
- Editor e telas da base de conhecimento (TELA-126 a TELA-128).
- Visão de mês do calendário e janelas de manutenção (PEND-406 da 0026): não são tela de problema (questão 7).
- Aba Histórico do PRB (PEND-522), prazo de PTASK (RF-115, PEND-523), sintomas, fatores contribuintes e evidências como campos próprios (RF-113, PEND-524).
- Desfazer vínculo: não há política de delete em `vinculos_tarefas` (PEND-407 da 0026).

## 4. Requisitos funcionais

### 4.1 Guardas comuns

- **RF-PB01** As páginas de problema moram em `app/(atendimento)/problemas/` e substituem a "página em construção" da 0023. Toda página começa por `sessaoDoAtendimento()` antes de ler `params` e `searchParams`; número inválido ou invisível é 404.
- **RF-PB02** `/registros/PRB...` leva à TELA-107 pelo resolvedor da 0023.
- **RF-PB03** Quem vê o PRB sem ler o interno recebe só número, título e estado, com "Você pode ver este problema, mas não o atendimento interno." (como o G0023-06). Com a RF-MU38, o caso se reduz ao administrador que vê o registro.

### 4.2 TELA-116, registrar problema

- **RF-PB04** Campos: título (5 a 160), descrição (até 20.000), serviço afetado, categoria de problema, sistemas afetados, impacto, urgência, grupo e responsável. A prioridade calculada aparece antes de gravar, pela matriz lida do servidor. Grupo, impacto e urgência são obrigatórios.
- **RF-PB05** Entrada com `?incidentes=INC...,INC...` (números, até 50). A leitura nova `preparar_problema` devolve, por número, se a pessoa vê, o estado e se o INC já tem problema (RN-021); do primeiro, título, descrição e serviço **só quando ele não é sensível**. INC invisível aparece como "Incidente não encontrado", igual ao inexistente.
- **RF-PB06** Primeiro INC sensível: nada é pré-preenchido, e a faixa diz "O INC é restrito: escreva o título e a descrição sem copiar dados dele." O servidor não copia texto de INC sensível e recusa categoria sensível.
- **RF-PB07** A lista lateral mostra os incidentes, com "Remover" e "Vincular incidente" por número. Sem nenhum, o registro é permitido (título obrigatório).
- **RF-PB08** "Registrar problema" chama a ação existente; no sucesso vai à TELA-107 com "PRB... registrado". "Cancelar" volta ao primeiro INC ou, sem ele, à fila. Erro mantém o digitado (`onSubmit` com `startTransition`) e resume "Revise N campos antes de registrar o problema."

### 4.3 TELA-122, criar problema a partir do incidente

- **RF-PB09** O menu "Mais ações" do incidente ganha "Criar problema" para quem pode atendê-lo, com o INC aberto ou resolvido e sem problema vinculado. Com problema, o menu não mostra o item, e a aba Vínculos já o lista.
- **RF-PB10** Diálogo (fora de qualquer `<form>` da tela): o incidente, título, serviço, grupo, impacto e urgência (estes dois vindos do INC), os botões "Abrir formulário completo" (vai à TELA-116 com o INC) e "Criar problema". No sucesso, faixa com o número e o link; a pessoa continua no incidente.

### 4.4 TELA-107, detalhe do problema

- **RF-PB11** Cabeçalho: migalha, número, título, estado, prioridade e as ações que o estado e o papel permitem (RF-PB17). Resumo lateral: SLA de resposta, serviço, grupo, responsável, impacto, urgência, "N incidentes, sendo M abertos", aberto em.
- **RF-PB12** Aba **Detalhes**: descrição; análise de causa raiz (causa, método pela lista `cinco_porques`, `ishikawa`, `linha_do_tempo`, `outro`, e "Causa identificada em data por pessoa", lida da trilha da transição); solução de contorno; correção definitiva (mudança que resolve, ou justificativa sem mudança). Edição pela ação `registrarAnalise`, com versão; 40001 mostra o conflito e recarrega sem perder o texto.
- **RF-PB13** Aba **Atividade**: a mesma do contrato da 0023 (notas privadas do PRB).
- **RF-PB14** Aba **Tarefas**: PTASK que a pessoa vê, com estado, grupo e responsável; "Criar tarefa" pela ação `criarTarefaFilha`.
- **RF-PB15** Aba **Vínculos**: incidentes (`causado_por`), "Mudança que causou o problema", "Mudança que resolve o problema" e erro conhecido, só os que a pessoa vê, mais a contagem dos incidentes que ela não vê (número só, sem id, estado ou título; premissa P-521). "Vincular incidentes" e "Vincular mudança causadora" pedem o número e usam `vincular_registros`; o primeiro exige atender o INC (origem). "Vincular mudança que resolve" exige atender a CHG; "Criar mudança" leva à TELA-117 com `?problema=` (RF-116).
- **RF-PB16** Aba **SLA**: relógios, como na 0023.
- **RF-PB17** Ações, todas com versão e pelas Server Actions existentes:

| Ação | Estado | Quem |
| --- | --- | --- |
| Iniciar análise | `novo` | quem atende o PRB |
| Marcar causa identificada | `em_analise` | quem atende |
| Voltar para análise (com nota) | `causa_identificada` | quem atende |
| Registrar erro conhecido | `causa_identificada` | coordenador do grupo |
| Resolver problema | `causa_identificada`, `erro_conhecido` | quem atende (ver divergência 6) |
| Reabrir (com nota) | `resolvido` | coordenador |
| Fechar | `resolvido` | coordenador; justificativa antes dos 10 dias úteis |
| Cancelar (com motivo) | `novo` a `erro_conhecido` | coordenador |

PRB `fechado` ou `cancelado` não aceita mudança na análise (gatilho `conferir_dados_problema`): a tela fica em leitura.

A guarda que falta aparece como texto junto do botão (mensagens de `lib/dominio/problemas/mensagens.ts`), não como botão escondido.

- **RF-PB18** Resolver: diálogo com solução (30 caracteres ou mais), justificativa quando não há mudança fechada com sucesso, a lista dos INC abertos que a pessoa vê com caixa de seleção e o texto para eles (20 a 5.000, preenchido com "Resolvido pela correção do PRB...", RF-117). O resultado mostra quantos foram resolvidos e, por INC pendente, o motivo.
- **RF-PB19** CHG `resolve` fechada com sucesso e PRB não resolvido: faixa "A mudança CHG... foi concluída. Resolver o problema?" (RN-216).
- **RF-PB20** Erro conhecido (questão 3): sem artigo, "Gerar artigo de erro conhecido"; com rascunho, o título, o número, os três trechos (sintomas, causa, contorno) em leitura e, para o coordenador do grupo ou o administrador, "Publicar", depois "Registrar erro conhecido" (`vincular_erro_conhecido` e a transição). O botão de gerar some quando há rascunho ou publicado (PEND-525: o banco continua aceitando repetir).

### 4.5 Vínculo `causado_por` de problema para mudança

- **RF-PB21** `causado_por` passa a aceitar origem `problema` e destino `mudanca`, no gatilho `privado.conferir_vinculo` (cópia inteira) e em `lib/dominio/registros/vinculos.ts`, no mesmo commit (questão 1). O sentido é o mesmo de sempre: a origem é causada pelo destino. Lido no código: os consumidores atuais (`campos_faltando_mudanca`, `incidentes_causados`, `avisar_mudanca_causadora`, `incidentes_do_problema`) filtram origem `incidente` e não passam a contar o PRB.

### 4.6 TELA-129, configuração de mudanças

- **RF-PB22** Grupo de rotas próprio, `app/(configuracao-de-mudancas)/mudancas/configuracao/`, porque o layout do atendimento barra quem não é atendente. O layout escolhe a moldura (a do atendimento para atendente; a reduzida, sem leitura de fila, para o administrador sem esses papéis). A página faz a própria guarda (os layouts não se redesenham na navegação do cliente, `node_modules/next/dist/docs/app/guides/authentication.md`). Sem nenhum dos quatro papéis: 403.
- **RF-PB23** Agente e coordenador sem o papel de gestor ou administrador veem o estado "Só o gestor de mudanças configura os modelos", com "Registrar mudança", sem citar o nome de ninguém (divergência 9).
- **RF-PB24** Aba "Modelos padrão": grupo, nome, serviço, situação, janela máxima, usos (contagem de CHG com o modelo), pré-aprovado em; busca por nome, serviço ou grupo. Cartões abaixo de 768 px.
- **RF-PB25** Gestor: "Novo modelo" e "Editar modelo", com nome, descrição, serviço, grupo, janela máxima, tempo de reversão, planos de implementação, teste e reversão (três campos), tarefas (título, fase, grupo), situação e justificativa quando reativa um suspenso. Gravação conferida por `atualizado_em`: quem gravou depois de outra pessoa recebe o conflito. Administrador: os mesmos dados em leitura (questão 4). O aviso de pré-aprovação diz o que o servidor faz: a CHG padrão nasce em rascunho e é agendada sem aprovação (divergência 7).
- **RF-PB26** Aba "Janelas e regras" (questão 5): lista de congelamentos (nome, início, fim, serviços, motivo, quem criou), "Novo congelamento", "Alterar" e "Remover" para gestor e administrador. Janela encerrada não se altera nem se remove. Remover pede confirmação com o nome.

### 4.7 Servidor

- **RF-PB27** `public.ler_problema_do_atendimento(p_numero)`, `security definer`, `stable`, `search_path` vazio: `null` para inexistente ou invisível; `{pode_ler_interno:false, ...}` sem o interno; senão a análise, as permissões (`pode_atender`, `coordena`), os vinculados visíveis, a contagem dos ocultos, as PTASK visíveis, os artigos do PRB e a data e o autor da causa identificada. Cabeçalho, resumo e relógios vêm de `ler_registro_do_atendimento` (0023; se a 0023 não devolver o que a TELA-107 usa num PRB, os campos entram aqui, nunca como chave nova numa leitura de esquema estrito).
- **RF-PB28** `public.preparar_problema(p_numeros text[])` (RF-PB05), mesmas regras.
- **RF-PB29** Cópias de `contexto_de_problema` e `resolver_problema` com o filtro de `privado.pode_ver_tarefa`, mesma forma de resposta (R10). Na resolução, INC oculto pedido pelo id responde `nao_vinculado`; na lista implícita, não aparece (a sugestão de resolução ao grupo dele continua).
- **RF-PB30** Cópia de `registrar_problema`: não copia título nem descrição de INC sensível (exige os digitados), nunca copia a categoria do INC, recusa categoria sensível (22023).
- **RF-PB31** Gatilho `privado.conferir_decisao_do_problema`, `before update of estado` em `tarefas` para PRB: com sessão, `erro_conhecido`, `fechado`, `cancelado` e a volta de `resolvido` para `em_analise` exigem `privado.coordena_grupo` do grupo (42501). Sistema e dono passam (questão 2).
- **RF-PB32** Configuração: `public.ler_configuracao_de_mudancas()` (gestor ou administrador), `public.salvar_modelo_conferido` (compara `atualizado_em` sob trava, 40001, e delega), `public.alterar_congelamento`, `public.remover_congelamento`; cópias de `criar_congelamento`, `salvar_modelo_mudanca` e `definir_situacao_modelo` que recusam o perfil isolado; gatilhos de auditoria em `modelos_mudanca` e `congelamentos_mudanca`, chamando `privado.registrar_auditoria` sem recriá-la.

## 5. Requisitos não funcionais

- **Acessibilidade** WCAG 2.2 AA: foco no `h1` na troca de rota, foco preso e devolvido nos diálogos, abas navegáveis por teclado, estado nunca só por cor, sem rolagem lateral a 320 px.
- **CSP**: sem `style`, `next/image` ou script inline.
- **Desempenho**: uma leitura por bloco; listas limitadas (50 incidentes por página, 100 modelos, 200 congelamentos).

| Tela | Carregando | Vazio | Erro | Sem permissão |
| --- | --- | --- | --- | --- |
| 107 | `Esqueleto` após 300 ms | por aba ("Sem tarefas", "Sem vínculos") | por bloco, com tentar de novo | 404 ou leitura reduzida (RF-PB03) |
| 116 | botão ocupado | "Nenhum incidente vinculado ainda." | resumo e por campo | 403 |
| 122 | botão ocupado | não se aplica | faixa no diálogo, texto mantido | item ausente |
| 129 | `Esqueleto` | "Nenhum modelo", "Nenhum congelamento" | por aba | RF-PB23 ou 403 |

Mensagens por `MensagemDaAcao`, sem região viva duplicada. Nenhuma mensagem do banco chega à tela.

## 6. Modelo de dados

Nenhuma tabela nem coluna nova.

| Migração | Conteúdo |
| --- | --- |
| `20261230100000_cria_leituras_de_problema_do_atendimento.sql` | RF-PB27, RF-PB28 |
| `20261230100100_filtra_incidentes_ocultos_do_problema.sql` | RF-PB29 |
| `20261230100200_recusa_sensivel_no_registro_de_problema.sql` | RF-PB30 |
| `20261230100300_liga_problema_a_mudanca_causadora.sql` | RF-PB21 |
| `20261230100400_protege_decisoes_do_coordenador_de_problema.sql` | RF-PB31 |
| `20261230100500_cria_configuracao_de_mudancas.sql` | RF-PB32 |

Todas compatíveis com o código anterior (R10): leituras e RPCs novas; cópias com a mesma assinatura e forma de resposta; as recusas novas já eram recusadas pela tela ou caem em erro que o código traduz (a conferir na implementação).

**Linhas de forma fixa** (as provas trocam ou tiram):

- guarda das leituras de problema, igual à da 0026: `  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then`;
- visibilidade, interno, filtro de INC e filtro de PTASK e CHG, cada um numa linha própria chamando `privado.pode_ver_tarefa` ou `privado.pode_ler_interno`; não há linha separada de demonstração, que `pode_ver_tarefa` já cobre (desvio 2 da 0026);
- na configuração, o papel e `privado.perfil_demo_isolado()` em linhas separadas.

**Ensaio** `qa/banco/problemas-atendimento.sql` (APB, prefixo `c2800000`), depois do ensaio da 0026 e antes do `configuracao.sql`, só quando a migração 20261230100000 está na pasta.

| Caso | O que confere |
| --- | --- |
| APB01 | leituras: solicitante, sem MFA, perfil isolado e PRB invisível |
| APB02 | sem o interno, só o cabeçalho |
| APB03 | INC sensível e de outro grupo fora de `ler_problema_do_atendimento`, `preparar_problema` e `contexto_de_problema`, com a contagem certa e ao menos um visível (`count(*) > 0`) |
| APB04 | resolução: oculto não aparece; pedido pelo id responde `nao_vinculado` |
| APB05 | registro a partir de INC sensível não copia texto; categoria sensível recusada |
| APB06 | PRB causado por CHG aceito; CHG causada por PRB recusado; `incidentes_causados` não muda |
| APB07 | agente comum não fecha, cancela, registra erro conhecido nem reabre; coordenador sim; sistema sim |
| APB08 | configuração: papel, perfil isolado, leitura do administrador |
| APB09 | congelamento: alterar e remover; encerrado recusado |
| APB10 | modelo conferido: segundo gravador recebe 40001; trilha de modelo e congelamento |

| Prova | Sabotagem | Espera |
| --- | --- | --- |
| 190 | tira a guarda de `ler_problema_do_atendimento` | APB01 |
| 191 | tira o `pode_ver_tarefa` do PRB na leitura nova | APB01 |
| 192 | tira o `pode_ler_interno` | APB02 |
| 193 | tira o filtro de INC da leitura nova | APB03 |
| 194 | tira o filtro de PTASK e CHG | APB03 |
| 195 | `contexto_de_problema` sem o filtro | APB03 |
| 196 | `preparar_problema` copia o sensível | APB03 |
| 197 | `resolver_problema` sem o filtro | APB04 |
| 198 | `registrar_problema` copia texto do sensível | APB05 |
| 199 | aceita categoria sensível | APB05 |
| 200 | `causado_por` aceita origem `mudanca` | APB06 |
| 201 | sem o gatilho do coordenador | APB07 |
| 202 | leitura da configuração sem o papel | APB08 |
| 203 | leitura sem a recusa do perfil isolado | APB08 |
| 204 | escrita de congelamento sem o papel | APB09 |
| 205 | escritas sem a recusa do perfil isolado | APB08 |
| 206 | altera congelamento encerrado | APB09 |
| 207 | modelo sem comparar `atualizado_em` | APB10 |
| 208 | sem os gatilhos de auditoria | APB10 |

A 209 fica reservada. As verificações exatas de cada prova se fecham na implementação.

Pela busca em `qa/banco/provar-regressao.sh`, nenhuma prova atual sabota `registrar_problema`, `resolver_problema`, `contexto_de_problema`, `conferir_vinculo` nem as RPCs de mudança recriadas (a conferir de novo depois da 0023 e da 0026, cujas migrações não podem passar a recriar as mesmas funções sem acordo). Função `security definer` nova em `privado` com grant à sessão entraria na lista da PRV12d; a do gatilho não recebe grant. O `qa/banco/problemas-e-mudancas.sql` precisa ser conferido contra o gatilho do coordenador: fixture que fecha PRB com sessão de agente muda para coordenador.

## 7. Telas e rotas

`/problemas/[numero]`, `/problemas/registrar-problema` e `/mudancas/configuracao`, só por `rota()` (`lib/rotas.ts`). O segmento estático `configuracao` vence o dinâmico `[numero]` da 0026 (a conferir no build). A navegação ganha "Configuração de mudanças" para gestor e administrador. Camadas: `lib/dados/problemas.ts` e `mudancas.ts` (esquemas Zod estritos), `lib/casos-de-uso/`, `app/_acoes/`, componentes em `components/problemas/`.

## 8. Regras e divergências do design

1. A 0026 chama a TELA-122 de mudança de estado em lote; o mapa diz "Criar problema a partir de incidentes". Vale o mapa.
2. Título: o quadro de erro pede 10 caracteres; o servidor, 5 (RF-P01). Vale o servidor.
3. Descrição: o quadro diz 4.000; o limite é 20.000. Vale o servidor.
4. O quadro da TELA-116 não desenha categoria; a nota de texto do design pede. Entra o campo.
5. "Como chegamos nela" é texto livre no quadro; o banco guarda o método numa lista. Vale a lista; o raciocínio vai no texto da causa raiz.
6. RF-117 diz que o coordenador resolve; o grafo (spec 0004) deixa o agente. Fica o grafo (PEND-526).
7. O texto da TELA-129 diz que a CHG do modelo ativo "vai direto a agendada"; ela nasce em rascunho e é agendada sem aprovação (RN-252).
8. O design tem um campo "Plano de teste e de reversão" e não desenha descrição, tempo de reversão, fase da tarefa nem a justificativa de reativação. Valem os campos do banco.
9. O estado "sem permissão" cita a gestora pelo nome. A tela não lê quem tem o papel.
10. O design permite desfazer vínculo; não há política de delete.
11. O diálogo da TELA-122 não tem impacto nem urgência, que o servidor exige (questão 6).
12. A TELA-107 tem abas Aprovações e Histórico. PRB não tem aprovação (a aba não entra); o Histórico fica para depois.
13. Não há quadro da aba "Janelas e regras" nem protótipo HTML das quatro telas (PEND-527).
14. RF-114 leva o PRB a `erro_conhecido` ao publicar o artigo; o servidor faz a transição à parte (spec 0009). A tela faz os dois passos na mesma ação, e a falha do segundo deixa o artigo publicado e o botão "Registrar erro conhecido".

## 9. Segurança

- **Autorização** em três portas: página e Server Action (`sessaoDoAtendimento`, `exigirPapel`), RPC com guarda própria e RLS. Administrador não ganha nada de problema.
- **MFA** em toda leitura e escrita nova (`mfa_satisfeito` na guarda ou `exigir_sessao_ativa`). Reautenticação não se aplica: nada concede nem toma conta (RF-D20 da 0021). Ativar modelo é pré-aprovação; pedir código ali é a PEND-528.
- **Ids ocultos** não saem por nenhum caminho (correção do G1 da 0026): leituras novas, `contexto_de_problema` e `resolver_problema`. A única informação sobre o oculto é a contagem (P-521).
- **Sensível**: nada do INC sensível é copiado para o PRB pelo sistema. O que a pessoa digita é responsabilidade dela, com o aviso na tela.
- **Demonstração**: perfil isolado não lê nem grava configuração de mudanças; nomes de fora do lote saem nulos.
- **Entrada**: Zod com lista fechada, número de registro por padrão antes de ir ao banco, `p_ip` não existe em nenhuma RPC nova.
- **Log** só com a lista fechada da SD-080; sem título, descrição nem nome.
- **Risco residual**: a sessão continua podendo editar a análise do PRB direto pela Data API dentro da RLS e das guardas; textos de PRB novos não são anulados pela anonimização (residual da 0009, PEND-529).

## 10. Critérios de aceite

- **Dado** três INC do grupo, um sensível, **quando** a agente cria o problema a partir deles com o sensível em primeiro, **então** nada vem preenchido, e o PRB não tem texto do INC sensível.
- **Dado** um PRB com INC de outro grupo que a pessoa não vê, **quando** abre a TELA-107 ou resolve, **então** não recebe número nem id dele, só a contagem.
- **Dado** um agente comum, **quando** tenta fechar o PRB pela tela ou pela Data API, **então** é recusado; o coordenador fecha.
- **Dado** um PRB, **quando** vinculo a CHG0000398 como causadora, **então** ela aparece em "Mudança que causou o problema", e a CHG não passa a contar o PRB como incidente causado.
- **Dado** um administrador sem papel de atendimento, **quando** abre `/mudancas/configuracao`, **então** vê os modelos e gerencia congelamentos; em qualquer outra rota do atendimento recebe 403.
- **Dado** dois gestores editando o mesmo modelo, **quando** o segundo salva, **então** recebe o conflito e nada é sobrescrito.

## 11. Casos de teste

| Caso | O que confere | Nível | Onde |
| --- | --- | --- | --- |
| CT-PB01 | mensagens e disponibilidade das ações por estado e papel (RF-PB17) | Unitário | `tests/unit/problema-telas.test.ts` |
| CT-PB02 | esquemas estritos das leituras novas e SQLSTATE | Unitário | `tests/unit/problema-dados.test.ts` |
| CT-PB03 | `causado_por` de PRB para CHG no domínio; o inverso recusado | Unitário | `tests/unit/registros-vinculos.test.ts` |
| CT-PB04 | guardas das páginas antes de `params`; ações com `exigirPapel`; sem `loading.tsx` acima de página que decide 404 | Estático | `tests/unit/problema-telas.test.ts` |
| CT-PB05 | TELA-116: a partir de INC, sensível sem prefill, erros com texto mantido | e2e | `tests/e2e/problemas.e2e.mjs` |
| CT-PB06 | TELA-122: menu, diálogo, sucesso com link; item ausente com problema | e2e | idem |
| CT-PB07 | TELA-107: abas, análise, conflito de versão, vínculos sem ocultos | e2e | idem |
| CT-PB08 | resolver, fechar e cancelar; agente sem os botões do coordenador | e2e | idem |
| CT-PB09 | erro conhecido: gerar, publicar, registrar | e2e | idem |
| CT-PB10 | TELA-129 por gestor, administrador, agente (sem permissão) e solicitante (403) | e2e | idem |
| CT-PB11 | modelo e congelamento: criar, editar, conflito, remover | e2e | idem |
| CT-PB12 | axe sem violação, zero violação de CSP, 320 e 360 px | e2e | idem |
| APB01 a APB10 | seção 6 | Banco | `qa/banco/problemas-atendimento.sql` |

**O Supabase falso ganha** (`tests/e2e/problemas-falso.mjs`, sobre o `atendimento-falso.mjs` da 0023): PRB em cada estado, INC visíveis, oculto e sensível, as RPCs novas e as existentes com os formatos dos esquemas, um administrador sem papel de atendimento, modelos e congelamentos.

## 12. Documentação e release

README (telas novas e contagem do ensaio), CHANGELOG, `package.json`, `AGENTS.md` (armadilhas, comandos), `docs/manutencao.md`. Sem variável de ambiente nova. Textos **propostos** para pastas que só mudam a pedido:

- `docs/03-regras-de-negocio/regras-gerais.md`, RN-020: "`causado_por`: incidente causado por mudança ou problema; problema causado por mudança."
- `docs/11-design` (mapa e telas do atendimento): campo de categoria na TELA-116; impacto e urgência no diálogo da TELA-122; três planos e a aba "Janelas e regras" na TELA-129.

## 13. Evidências

A preencher na implementação.

## 14. Questões abertas para o PO

1. **Sentido do vínculo da mudança causadora.** Recomendo origem = PRB, destino = CHG: quem atende o problema vincula uma mudança que só precisa enxergar, e o sentido é o mesmo do incidente. A 0026 escreveu "CHG para PRB"; ao contrário, o vínculo exigiria atender a mudança e diria que ela foi causada pelo problema.
2. **"Só o coordenador" no banco.** Recomendo sim (RF-PB31, +0,25 d). Sem isso, a RN-203 vale só na tela.
3. **Erro conhecido sem as telas de conhecimento.** Recomendo gerar e publicar pela TELA-107, sem editor (RF-PB20). Alternativa: só mostrar o artigo já publicado; o estado `erro_conhecido` fica inalcançável pela tela até a base ter tela.
4. **O que o administrador faz na TELA-129.** A abertura já está decidida. Recomendo ler os modelos e gerenciar os congelamentos, como o servidor de hoje; criar e ativar modelo continua do gestor.
5. **Aba "Janelas e regras" sem quadro.** Recomendo entregar lista e diálogo de congelamento com os componentes existentes e registrar a pendência de design. Deixar para depois tira 0,5 d e a alteração e remoção (provas 204 e 206).
6. **Impacto e urgência no diálogo da TELA-122.** Recomendo dois campos preenchidos com os do incidente, em vez de o servidor herdar calado.
7. **Visão de mês (PEND-406).** Recomendo ficar fora e ir com as janelas de manutenção numa spec do calendário (cerca de 0,5 d).

## 15. Estimativa

| Parte | Dias |
| --- | --- |
| Leituras novas e correções (migrações 100000 a 100200) | 0,75 |
| TELA-116 | 0,75 |
| TELA-107, com erro conhecido e vínculos | 1,5 |
| TELA-122 (menu do incidente) | 0,25 |
| `causado_por` e gatilho do coordenador | 0,5 |
| TELA-129 (servidor e tela) | 1,25 |
| Ensaio, provas, falso, e2e e documentação | 0,75 |
| **Total** | **5,75** |

A 0026 previa 4,25 d para a 0027. A diferença vem das correções dos achados da seção 2 (auditoria, perfil isolado, coordenador, ids ocultos) e da escrita de congelamento.

## Aprovação

| Papel | Situação |
| --- | --- |
| PO (questões 1 a 7) | pendente |
| Segurança | pendente |
| Arquitetura | pendente |
| Revisor humano (D-008) | pendente |

## Desvios na implementação

A preencher.

## Premissas e pendências propostas

| Id | Texto |
| --- | --- |
| P-520 | A 0023 e a 0026 entram antes, com o contrato citado no cabeçalho. |
| P-521 | A contagem de incidentes ocultos pode ser mostrada a quem lê o interno do PRB. |
| P-522 | O administrador da TELA-129 não precisa de nomes de quem atende nem de dados de fila. |
| P-523 | Congelamento alterado ou removido não recalcula mudança já agendada; vale na próxima conferência de janela. |
| P-524 | A data e o autor da causa identificada saem da trilha da transição do estado. |
| PEND-520 | TELA-122 em lote, depois da seleção na fila (RN-714). |
| PEND-521 | Painel de contorno no incidente (RN-206). |
| PEND-522 | Aba Histórico do PRB, como `ler_historico_de_mudanca`. |
| PEND-523 | Prazo de PTASK (RF-115). |
| PEND-524 | Sintomas, fatores contribuintes e evidências (RF-113). |
| PEND-525 | `gerar_erro_conhecido` cria rascunho repetido pela Data API. |
| PEND-526 | RF-117 contra o grafo: quem resolve. |
| PEND-527 | Quadro da aba "Janelas e regras" e protótipos HTML das TELA-107, 116, 122 e 129. |
| PEND-528 | Reautenticação para ativar modelo (pré-aprovação). |
| PEND-529 | Anonimização não limpa os textos novos do PRB. |
| PEND-530 | `descricao`, serviço e grupo do modelo não podem ser esvaziados (`coalesce` em `salvar_modelo_mudanca`). |
| PEND-531 | `privado.incidentes_do_problema` devolve ids ocultos a quem a chamar; hoje o schema não é exposto pela Data API (a verificar no projeto). |

## Rastreabilidade proposta

| RF local | RF do produto | Cobertura planejada |
| --- | --- | --- |
| RF-PB04 a RF-PB08 | RF-110 | total |
| RF-PB09, RF-PB10 | RF-090 | parcial (sem o lote) |
| RF-PB12, RF-PB17 | RF-111, RF-113 | RF-111 total; RF-113 parcial (sem sintomas, fatores e evidências) |
| RF-PB15 | RF-112 | parcial (sem prioridade na lista; desfazer vínculo não existe) |
| RF-PB18 | RF-117 | total, com a divergência 6 |
| RF-PB19 | RF-116 | parcial (faixa na tela; a notificação é do servidor, a verificar) |
| RF-PB20 | RF-114 | parcial (sem editor) |
| RF-PB14 | RF-115 | parcial (sem prazo) |
| RF-PB15, RF-PB21 | RF-116 | total para os vínculos; a criação da mudança é da 0026 |
| RF-PB24, RF-PB25 | RF-132 | total |
| RF-PB26 | RF-139 | parcial (sem exceção nem calendário) |
