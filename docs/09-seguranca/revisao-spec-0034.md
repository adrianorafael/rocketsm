# Revisão de segurança e arquitetura: portão G1 da spec 0034

Revisor: agente de segurança e arquitetura do squad, sem participação na escrita da spec (R19). Data: 2026-12-23. Nível do projeto: N3 (P-001). Objeto: `specs/0034-administracao-go-live-notificacoes-e-lgpd.md` no commit `4a41ca6`, portão de aprovação da spec (R3), antes de qualquer código. As decisões D-1 e D-3 a D-7 foram tomadas como dadas (recomendação da spec); a D-2 é julgada aqui.

Nenhum comando foi rodado contra Supabase ou Vercel reais. A leitura foi contra `supabase/migrations/`, `app/`, `lib/`, `qa/banco/` e `docs/`. As sondas rodaram num Postgres 16 local montado por `qa/banco/rodar.sh` com as migrações deste ramo (3264 de 3264 verificações antes das sondas). A regressão, os testes unitários e o e2e não foram rodados. Evidências na seção 4.

## 1. Resumo

**Veredito: aprovada com condições.** As guardas pensadas para as RPCs novas são as certas (predicado igual ao da política, filtro só por coluna, exportação sem carga, reautenticação, checklist sem parâmetro de quem chama, anonimização sem recriar a função). Três pontos anulam parte do que a spec promete: o `select` direto na trilha continua aberto ao lado das RPCs (G0034-01), o registro de acesso depende do cursor que o chamador manda (G0034-02) e a máscara não cobre todas as tabelas que guardam nome (G0034-03). A TELA-244 ainda põe numa tela o nome de quem recebeu aviso de registro sensível (G0034-04).

| Severidade | Quantidade |
| --- | --- |
| Crítica | 0 |
| Alta | 0 |
| Média | 6 |
| Baixa | 6 |

## 2. Achados

| ID | Sev. | Onde | Descrição e cenário | Evidência | Correção |
| --- | --- | --- | --- | --- | --- |
| G0034-01 | média | D-2, seção 2, seção 8 | **A D-2 confere: a trilha é lida pela Data API sem máscara.** `authenticated` tem `select` em `public.auditoria` (20261205120900) e a política `auditoria_select` dá tudo ao auditor e o não sensível ao administrador. Ninguém fora desses dois papéis lê (as restritivas de MFA e do lote valem). Os dois leem o nome, o e-mail e o telefone anteriores de titular anonimizado, que a ADR 0033 manda mascarar. O mesmo `select` contorna o registro de acesso da RN-627 (filtro por `ator_id` ou `registro_id` sem linha), os tetos de período, linhas e frequência, a reautenticação e a linha `auditoria.exportar`: os casos ADG03 a ADG08 provariam controles que um GET no PostgREST dispensa. Média, e não alta, porque exige papel privilegiado, que já alcança a trilha por desenho. Vira condição, e não risco aceito, porque o custo de R10 é nulo (nada em `lib/`, `app/` ou `scripts/` lê a tabela, e toda função que lê é `security definer`) e é esta entrega que cria o caminho substituto. | E1, E2 | Revogar numa migração própria, com prova e verificação (C1). |
| G0034-02 | média | RF-AD19, seção 7 | **O registro de acesso depende do cursor.** "Só na primeira página (cursor nulo)": o cursor é entrada de quem chama. Um cursor inventado no futuro, mandado pela Data API, devolve a primeira página da trilha de uma pessoa sem linha em `acessos_dado_pessoal`. O filtro por número de registro sensível, que é a leitura do histórico dele, também não grava nada. | Leitura da spec; a regra do repositório é que fato que decide segurança nunca vem de parâmetro | Gravar em toda chamada com o filtro por pessoa (deduplicação, se houver, por janela de tempo no banco, nunca pelo cursor); gravar `registro_sensivel` também no filtro por número de registro sensível (C5). |
| G0034-03 | média | RF-AD18, seção 8 ("Dado de titular anonimizado"), ADG06 | **A máscara não cobre tudo.** `privado.mascarar_carga_auditoria` trata só a tabela `perfis` e tarefa anonimizada. As linhas de `convites_usuario` guardam `nome`, `cargo` e `gestor_id` (o gatilho omite só e-mail, telefone e dois campos de controle), e a anonimização apaga o convite, o que grava mais uma linha com o nome em `antes`. A RPC nova mostraria o nome de quem foi anonimizado, e o ADG06 passaria conferindo só `perfis`. Menor: a máscara de `perfis` não zera `departamento_id`, `localizacao_id` nem `vip`; a ação `lgpd.anonimizar_titular` guarda o `motivo` digitado, que pode citar o nome. | E3; gatilho em 20261211100000 | Função nova que embrulha a máscara (sem recriá-la) e trata `convites_usuario`; ADG06 por tabela, com controle positivo (C6). |
| G0034-04 | média | TELA-244, RF-AD13, pendência da seção 12 | **Entregas mostra quem participa de registro sensível.** `ler_registro_de_entregas` devolve `numero` e `destinatario` de toda linha. O administrador, que não lê o registro sensível (RN-030) e pelo resumo vê só número, tipo, estado e grupo, passa a ver o nome de quem foi avisado: numa denúncia, o solicitante. A RPC já existe e responde pela Data API, mas a TELA-244 é a primeira tela que a consome. A pendência proposta na spec cita só o número, que não é o problema. | E4 | Devolver `destinatario` nulo quando o registro é sensível e a pessoa não o vê. O esquema Zod estrito já aceita nulo, então é compatível (C9). |
| G0034-05 | média | RF-AD08, seção 7, seção 8 | **A identificação tem a guarda mais fraca da aba.** `privado.entrar_na_administracao` aceita `aal1` enquanto a lista de MFA está vazia, que é o estado anterior ao go-live. `dpo_email` é publicado a `anon` (é para onde o titular escreve), e as outras ações da mesma tela exigem `aal2` (RF-AD24). Não há regra de formato nem de caractere de controle para os três textos, em porta nenhuma, e a spec permite apagar o encarregado depois do go-live, o que desfaz o item declarado. | `entrar_na_administracao` (20261211100100); grant de `instalacao` a `anon` (20261205120900) | `privado.exigir_administrador_aal2` na gravação, formato nas duas portas, sem apagar o encarregado depois de concluído (C2). |
| G0034-06 | média | D-7, RF-AD09, seção 4 | **Não há regra de fábrica.** Nenhuma migração insere em `regras_notificacao` (spec 0014, divergência 9). "As regras e modelos de fábrica já funcionam sem tela" vale só para os modelos. Com "criar regra" fora de escopo, a TELA-224 abre vazia numa instalação nova e não há como ligar o aviso de registro pela aplicação. É achado de funcionamento, não de ataque, mas muda a base da D-7. | `grep` por `insert into public.regras_notificacao`: só a RPC | Corrigir a premissa; o Product Owner escolhe entre criar regra na tela (a RPC já aceita `p_id` nulo) e conjunto de fábrica por migração (C10). |
| G0034-07 | baixa | RF-AD24, go-live | **`finalidades_tratamento.confirmada_por` é legível sem login.** A tabela inteira tem `select` a `anon`, inclusive o `uuid` de quem confirmou. O go-live obriga a confirmar todas as bases, então a coluna passa a ser preenchida. | E5 | `anon` recebe `select` por coluna, sem `confirmada_por` (C3). |
| G0034-08 | baixa | Seção 7, RPCs da trilha | A spec não diz que `total` e `proximo` são calculados depois do predicado sensível (antes, a diferença revelaria a contagem de linhas escondidas). Linha de `vinculos_tarefas` cujo destino é sensível mostra ao administrador o `destino_id`. A contagem de 92 dias chama `tarefa_sensivel` por linha, sem orçamento de tempo. | Leitura; `ler_historico_de_mudanca` já omite o vínculo invisível | C7. |
| G0034-09 | baixa | Seção 7, seção 9, provas | A "recusa do perfil isolado" das RPCs novas é linha morta, como no G0032-07: `privado.entrar_na_administracao` já a barra (por `tem_papel`), e `papeis_atuais` tira `administrador` e `auditor` do perfil isolado. A prova 462 sabotaria a linha e passaria no vazio, em qualquer das cinco RPCs. Faltam ainda provas para a guarda de papel da exportação, para a linha `registro_sensivel` e para os pontos deste parecer. Com 476 a 479 não há faixa para todas. | `entrar_na_administracao` (20261211100100), `papeis_atuais` (20261205120500) | C11. |
| G0034-10 | baixa | RF-AD20 | O escape do CSV não exige aspas em toda célula; o limite de 5 por hora não diz o mecanismo (contar e inserir deixa passar rajada); a ordem entre reautenticação, validação, contagem e limite não está fixada. | Leitura | C8. |
| G0034-11 | baixa | RF-AD22 a RF-AD24 | Anonimizar administrador ou auditor pede a reautenticação do RF-D20, e o texto não cita o diálogo. Nada diz que o e-mail de confirmação nunca vem preenchido. Reduzir prazo de retenção apaga dado no tique seguinte, sem confirmação que diga isso. | `anonimizar_titular` (20261225100300) | C4. |
| G0034-12 | baixa | RF-AD03, RF-AD07 | Com o layout aceitando o auditor, a barreira de cada página passa a ser só dela, e as specs 0031 e 0033 acrescentam páginas: o teste de fonte precisa varrer a pasta, não uma lista. Depois de concluído, o checklist deve mostrar a situação atual dos itens (MFA ou encarregado podem regredir). | `app/administracao/layout.tsx` | C12. |

## 3. Respostas aos pontos pedidos

1. **Identificação.** Sem coluna nova em `instalacao`, então o x014p não muda. A leitura pode devolver `atualizado_em` sem `uuid`. A trilha sai do gatilho `trg_auditoria_instalacao`. Gravar com `for update` antes de comparar `atualizado_em`. Reautenticação não é exigida (não concede nem toma conta), mas `aal2` sim (G0034-05).
2. **Go-live.** Guardas certas: só administrador, `for update` na instalação, `privado.avaliar_go_live` sobre fatos do banco, e `p_permite_demo` sem efeito desde 20261213100400. As duas portas não mudam. Sem reautenticação é aceitável: `go_live_concluido_em` é só registro (quem lê é a conferência da instalação) e nada se abre por ele. O valor de ambiente que o código ainda manda não tem efeito (observação, sem condição).
3. **Trilha.** G0034-01, 02, 03, 08 e 10. A paginação por `(criado_em, id)` com o texto lido está certa; o filtro só por coluna fecha o oráculo sobre valor mascarado.
4. **LGPD.** As quatro RPCs exigem `aal2`, a anonimização confere o e-mail no banco, trava os administradores antes da guarda e pede reautenticação para titular privilegiado. `privado.anonimizar_titular` não é recriada (Prova 14 intacta). A retenção não muda. A RN-543 pede reautenticação em toda anonimização e o banco só a exige para titular privilegiado: divergência já decidida na spec 0021, não reaberta aqui.
5. **Notificações.** As guardas das RPCs e os gatilhos das Provas 17, 18 e 20 ficam onde estão; a tela não os duplica. `reenviar_envio` reconfere o destinatário e o limite. A pré-visualização sai como texto, nunca por `dangerouslySetInnerHTML`. Falta G0034-04 e G0034-06.
6. **Telas.** A regra por caminho exato falha fechada (barra final ou subcaminho dá 404 ao auditor). O proxy continua sem ser barreira. A guarda de cada página e de cada ação é a barreira (G0034-12). O comportamento do 404 pelo proxy no Next fica a verificar no CT-AD25.

## 4. Evidências

Postgres 16 local, depois do ensaio, sobre as fixtures dele (dados fictícios), com as sondas em transação desfeita.

**E1. Leitura direta.** Como administrador em `aal2`, um `select` em `public.auditoria` juntado aos perfis já anonimizados devolveu 22 linhas de `perfis` com o e-mail anterior.

**E2. Custo da revogação.** Com uma migração a mais revogando o `select` inteiro, o ensaio parou na primeira falha em `bateria.sql`, linha 202. Com `grant` por coluna sem `antes`, `depois` e `ip`, parou na linha 1363 (REV-018, leitura de `depois`). O tamanho do retrabalho não foi medido. As buscas em `provar-regressao.sh` não acharam prova que espere as verificações v018 pelo nome.

**E3. Convites.** Duas linhas de `convites_usuario` na trilha, de pessoas já anonimizadas, ainda têm `nome`.

**E4. Entregas.** Com um envio inserido para o solicitante de um registro sensível, o administrador lia zero tarefas sensíveis por `public.tarefas` e, por `ler_registro_de_entregas`, o número do RITM e o nome do destinatário.

**E5. Sem login.** Como `anon`, `confirmada_por` foi lida em `finalidades_tratamento`.

## 5. Condições para a implementação

A spec é aprovada para implementação quando uma emenda, antes do primeiro commit de código da entrega correspondente, trouxer:

**Entrega A**

- **C1** (G0034-01): migração própria que impede a sessão de ler `antes`, `depois`, `ip`, `ator_id` e `registro_id` de `public.auditoria` pela Data API. A condição é revogar o `select` inteiro; o `grant` por coluna sem essas cinco só é aceito se a emenda declarar o resíduo (a lista de eventos de um registro sensível continua legível por `tarefa_id`, sem linha `registro_sensivel` e sem tetos). Vale também para as partições (hoje sem grant: conferir). As verificações do ensaio que provam a política passam a ler o conteúdo como dono e contar por `id` como a sessão, ou pelas RPCs. Prova que retira a migração e verificação com controle positivo. Pode sair na entrega A, porque nada lê a tabela hoje. A emenda troca a D-2 e a última pendência correspondente.
- **C2** (G0034-05): gravação da identificação com `privado.exigir_administrador_aal2()` numa linha própria e `for update` na instalação antes de comparar `atualizado_em`; a tela trata `aal1` como no RF-AD24. Nas duas portas: sem caractere de controle ou de direção nos três textos, e-mail com formato conferido. Depois de `go_live_concluido_em`, o encarregado muda, mas não se apaga (`23514`). O diálogo diz que nome e e-mail do encarregado são públicos.
- **C3** (G0034-07): `anon` e `authenticated` sem `confirmada_por` (a política é `using (true)` para os dois), por `grant` de coluna, com verificação. A leitura da TELA-236 pede as colunas pelo nome.
- **C4** (G0034-11): diálogo "Confirme que é você" na anonimização de conta privilegiada (`28R01` e `28R02`); o campo do e-mail nunca vem preenchido nem o endereço aparece no diálogo; redução de prazo pede confirmação que diz que o dado vencido é apagado ou anonimizado no próximo ciclo; o texto do motivo pede para não citar nome nem e-mail.

**Entrega B**

- **C5** (G0034-02): o registro de acesso não depende do cursor nem de parâmetro que o desligue, inclusive no filtro por número de registro sensível; verificação com cursor inventado.
- **C6** (G0034-03): função nova em `privado`, sem grant para a sessão, que aplica a máscara e mascara inteira a linha de `convites_usuario` cujo convite não existe mais ou cuja pessoa está anonimizada; lista, detalhe e nome de autor e alvo nunca saem da carga; ADG06 com perfil, registro e convite, cada um com controle positivo.
- **C7** (G0034-08): predicado antes do `total` e do cursor; vínculo com destino sensível omitido de quem não é auditor; orçamento de tempo com número e a medição na entrega.
- **C8** (G0034-10): toda célula entre aspas, escape de fórmula mesmo entre aspas; ordem guarda, reautenticação, validação, contagem, `privado.reservar_tentativa_de_limite`, gravação; exportação só por Server Action (nunca GET).
- **C12** (G0034-12): teste de fonte que varre `app/administracao/**/page.tsx` e exige a guarda certa em cada página; checklist com a situação atual mesmo depois de concluído.

**Entrega C**

- **C9** (G0034-04): cópia nova de `ler_registro_de_entregas` com `destinatario` nulo quando o registro é sensível e a pessoa não o vê, mesmas chaves; verificação com controle positivo (registro comum mostra o nome). A `SAI02d` e a `SAI09a` continuam.
- **C10** (G0034-06): a premissa corrigida e a escolha do Product Owner sobre como nasce a primeira regra. A pré-visualização do modelo sai como texto, sem `dangerouslySetInnerHTML`.

**Todas**

- **C11** (G0034-09): as RPCs novas não levam linha própria de `privado.perfil_demo_isolado()` (a guarda de papel já recusa; a seção 7 diz isso em vez de prometer uma recusa à parte), e a prova 462 como escrita sai. A ADG02 continua provando o comportamento, com o perfil isolado que tem o papel `administrador` ou `auditor` em instalação mista e, como controle, o mesmo perfil aceito com `demo_dedicada`. Somar provas para: a revogação (C1), o acesso independente do cursor (C5), a linha `registro_sensivel`, a guarda de papel da exportação, a máscara do convite (C6), o `aal2` da identificação (C2), `confirmada_por` (C3) e o destinatário sensível (C9). Sugestão: 462 (vaga) e 476 a 479 para as cinco primeiras, e 480 a 482 para as outras três, faixa que o orquestrador precisa confirmar. Fixtures `c3100000`, migrações a partir de `20270113100000`, cada prova com linha de forma fixa e verificação esperada.

Não há conferência separada da emenda: a revisão de código de cada entrega (R19) confere as condições no código, no ensaio e na saída das provas.

## 6. Pendências propostas

Números pelo orquestrador.

| Texto proposto | Origem |
| --- | --- |
| A anonimização não alcança a cópia física da trilha: o valor antigo fica até a partição vencer, legível pelo dono do banco (ADR 0033, ainda proposta). | G0034-01 |
| A leitura direta de registro sensível por `public.tarefas` pela Data API não gera linha em `acessos_dado_pessoal` (RN-627). | G0034-01 |
| Trocar o e-mail do encarregado não avisa os outros administradores. | G0034-05 |
| `ler_registro_de_entregas` sem período nem cursor (já proposta na spec, sem o ponto do destinatário, que vira C9). | G0034-04 |
