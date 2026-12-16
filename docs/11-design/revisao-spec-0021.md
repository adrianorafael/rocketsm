# Revisão da spec 0021 (telas de pessoas da administração), antes do código

- Papel: revisor independente da squad, como Designer de produto e de segurança. Não escrevi nenhuma linha da spec nem do código que ela pede; pela R19, quem escreve não aprova. Não alterei a spec, o código nem `docs/00-controle`.
- Data da revisão: 12/12/2026.
- Objeto: `specs/0021-telas-de-pessoas-da-administracao.md` no ramo `claude/vigilant-faraday-fp30fl`, ponta `142c0f8` (status "aguardando aprovação (G1)"): moldura reduzida da administração, TELA-202, TELA-203, TELA-204, o modo `?reconfirmar=1` da TELA-002, a ação nova `salvarFichaDoUsuario` e as três leituras novas.
- Nível de segurança: N3 (P-001).
- Referências de design:
  - `docs/11-design/telas-administracao-e-relatorios.md` (linhas 47 a 49 e 109), `heuristicas-administracao-e-relatorios.md` (H1 a H10 e as seções das TELA-202 a 204 e 239), `mapa-de-telas.md` (linhas 97 a 99 e 134), `componentes.md` (`Selo`, `NavLateral`) e `docs/06-acessos-e-administracao/painel-de-administracao.md` (RN-533, seção 3.1).
  - Arquivo Figma `8BWZwPyLpRqwpVbzWirW8K`, só leitura, pelo MCP do Figma (captura de tela, sem `get_design_context` nem `use_figma`): `72:17855` (TELA-202, 1280), `72:19282` (TELA-203, 1280), `72:19900` (encerrar sessões), `73:13771` (TELA-204, e-mail repetido) e `33:362` (TELA-002). Não capturei `72:18313`, `72:18589`, `72:18807`, `72:19063`, `72:19659`, `73:13359`, `73:13629`, `88:18108` e `88:18293`: o parecer sobre a pilha de cartões de 360 e sobre os três estados da lista se apoia só na descrição dos documentos de telas e fica a verificar contra os quadros na revisão do código.
  - `prototipo-html/` não tem as TELA-202 a 204 (desta área só há `tela-200-painel-de-administracao.html` e as de integrações); não houve o que comparar ali.
- Método: leitura da spec contra o servidor existente (`app/_acoes/administracao.ts`, `app/_acoes/autenticacao.ts`, `lib/sessao.ts`, `lib/casos-de-uso/administracao/`, `lib/dados/administracao.ts`, `lib/dominio/administracao/`, `lib/dominio/autenticacao.ts`, `lib/supabase/servidor.ts`, `app/(acesso)/confirmar-segundo-fator/page.tsx`), as migrações `20261205120100`, `20261211100100`, `20261212100000`, `20261217101300` e `20261218100800`, `qa/banco/stubs.sql` e `qa/banco/provar-regressao.sh`. Nada foi executado contra Supabase ou Vercel reais; não rodei testes (não há código novo).

## 1. Parecer

**Reprovada**, para correção da spec antes do G1. São quatro achados altos, todos corrigíveis no texto da spec e baratos no código, mas três deles mudam o desenho da reautenticação e do "Salvar alterações", que são o coração da TELA-203. O recorte, a moldura reduzida e a maior parte das divergências de design estão bons e eu os aceito (seção 3).

Condição para aprovar:

- R0021-01 a R0021-04 (alta) corrigidos na spec, cada um com caso de teste que falha sem a correção.
- R0021-05 a R0021-10 (média) corrigidos na spec ou registrados como pendência com dono antes do código da parte afetada.
- Os baixos entram como pendência ou ajuste de texto.

| Gravidade | Quantidade |
| --- | --- |
| Crítica | 0 |
| Alta | 4 |
| Média | 6 |
| Baixa | 7 |

## 2. Achados

### R0021-01 (alta): a reautenticação fica só na Server Action e é contornável pela Data API; a justificativa da PEND-274 não se sustenta

A RF-D20 confere o `totp` recente no `amr` só na Server Action, e a seção 9 a lista entre as "barreiras". Mas:

- Os cookies de sessão do `@supabase/ssr` não são `HttpOnly` aqui (`lib/supabase/servidor.ts` não passa opção de cookie; o mesmo fato sustentou o achado 1 de `revisao-telas-0019.md`). Quem senta num navegador com a sessão aberta de uma administradora, ou qualquer XSS futuro, lê o token e chama `definir_papeis_usuario(p_usuario, '{administrador}', true, ...)`, `redefinir_mfa_usuario` e `desbloquear_segundo_fator_usuario` direto pela Data API, sem a confirmação recente. É exatamente o cenário que a reautenticação (CTRL-028, RN-533 d) existe para fechar.
- A spec adia a conferência no banco (PEND-274) "porque recriar `definir_papeis_usuario`, `redefinir_mfa_usuario` ou `desbloquear_segundo_fator_usuario` mexe em funções que as Provas 25, 30 e 38 removem ou sabotam". O AGENTS.md já documenta a receita para isso (Provas 29 e 30): a prova antiga passa a remover as duas migrações, e a correção nova ganha prova própria que remove só a sua. O custo é conhecido e pequeno.

Correção proposta para a spec (escolher uma):

1. Preferida: levar a exigência ao banco nesta versão. Uma função `privado.reautenticacao_recente()` lê `auth.jwt() -> 'amr'` (o método `totp` com `timestamp` em até 600 s, 60 s de folga à frente, falha fechada sem horário), com as mesmas fixtures da porta TypeScript `reautenticacaoRecente` (paridade como nas outras regras de duas portas). Novas cópias inteiras de `definir_papeis_usuario` (partindo de `20261217101300`, só quando `administrador` entra ou sai), `redefinir_mfa_usuario`, `desbloquear_segundo_fator_usuario`, `convidar_usuario` e `importar_usuarios` (com `administrador` nos papéis, ver R0021-02) chamam a função. As Provas 25, 30 e 38 passam a remover também a migração nova; uma prova nova tira só a chamada e espera as verificações novas.
2. Mínima: manter na Server Action, mas trocar "barreira" por "fricção de interface" na seção 9, registrar a PEND-274 como risco aceito pelo revisor humano (D-008) com prazo, e dizer em CTRL-028 que o controle ainda não vale contra quem tem o token.

Sem uma das duas, a spec promete um controle que um atacante com o cookie contorna em uma chamada.

### R0021-02 (alta): a lista das ações que pedem reautenticação tem furos na mesma camada

A RF-D20 enumera cinco Server Actions. Ficaram de fora caminhos que concedem ou tomam o papel de administrador:

- `importarUsuarios` (`app/_acoes/administracao.ts`, exportada, chamável por POST sem tela): `public.importar_usuarios` (`20261212100000`) grava convite com `administrador` nos papéis só com `p_confirmacao`. É o mesmo efeito do `convidarUsuario` com Administrador marcado, sem a reautenticação.
- `trocarEmailUsuario` e o passo de e-mail do `salvarFichaDoUsuario` quando a pessoa administrada tem `administrador`: trocar o e-mail de outra administradora por um endereço controlado e depois pedir "Esqueci minha senha" é tomada de conta privilegiada (o segundo fator dela ainda segura, mas com `mfa_obrigatorio_papeis` vazio, o padrão desde `20261205120100`, não há segundo fator a vencer).

Correção: a RF-D20 e o CT-D05 incluem `importarUsuarios` (qualquer linha com `administrador`) e a troca de e-mail de quem tem `administrador`; se o R0021-01 for pela opção 1, as mesmas RPCs no banco.

### R0021-03 (alta): o modo reconfirmar não funciona no caso padrão e não tem saída se a PEND-275 der negativo

- `app/(acesso)/confirmar-segundo-fator/page.tsx:25` manda à volta quando `!sessao.autorizacao.mfaExigido || sessao.aal === 'aal2'`. A RF-D21 só abre a exceção para aal2. Mas `instalacao.mfa_obrigatorio_papeis` nasce `'{}'` (`20261205120100`, linha 30): enquanto a instalação não exigir MFA do papel administrador (o checklist de go-live confere `mfa_administradores`), a administradora com fator verificado está em aal1 com `mfaExigido` falso. A ação pede "Confirme o código", a TELA-002 devolve à ficha sem desenhar o formulário, e a pessoa fica num laço sem saída. É o primeiro uso da tela (convidar e dar papéis antes do go-live).
- Se o `challengeAndVerify` numa sessão já em aal2 não renovar o horário do `totp` no `amr` (PEND-275, a verificar), nenhum caminho satisfaz a RF-D20, e conceder administrador, redefinir e desbloquear ficam impossíveis pela tela. O Auth falso do e2e faz como a spec espera, então o e2e não pega isso.

Correção:

- RF-D21: com `reconfirmar=1`, a página desenha o formulário para qualquer sessão com fator TOTP verificado, em aal1 ou aal2, com ou sem `mfaExigido`; sem fator, vai ao cadastro com a volta (como hoje). CT-D11 ganha o caso aal1 sem MFA exigido.
- CT-D13 deixa de ser "a verificar" solto e vira portão de release desta parte, com o plano B escrito na spec: se o real não renovar o `totp`, a reconfirmação passa a ser `signOut` local seguido do login com senha e código, com a volta (o `amr` da sessão nova traz o `totp` novo), e o texto da RF-D20 muda junto.
- O Auth falso ganha também a sonda inversa: a renovação do token (refresh) não renova o horário do `totp`. Sem ela, um falso que renovasse no refresh esconderia uma reautenticação permanente.

### R0021-04 (alta): o "Salvar alterações" pode desfazer em silêncio a troca de papéis feita por outra pessoa

`salvarFichaDoUsuario` grava os papéis "se mudaram" (RF-D12), mas a spec não diz mudaram em relação a quê, e `definir_papeis_usuario` não tem trava: só os dados têm `atualizado_em`. O gatilho `trg_perfis_atualizado_em` só sobe a trava quando algo em `perfis` muda; trocar papéis sem mexer em `administrador` não toca `perfis` (`cortar_sessoes` só roda quando o administrador entra ou sai, `20261217101300`). Cenário:

1. Renata abre a ficha de Juliana (Agente marcado).
2. Marcos retira Agente de Juliana, que está saindo da equipe.
3. Renata troca só o cargo e salva. Os dados passam (a trava não mudou); se a ação compara o formulário com os papéis lidos no servidor na hora de salvar, eles "mudaram", e Agente volta, sem conflito nem aviso.

Um papel retirado por segurança volta sem que ninguém perceba; com o Administrador, a confirmação e a reautenticação apareceriam para uma mudança que Renata não fez.

Correção para a RF-D12 e o CT-D04:

- O formulário leva os papéis como foram carregados (`papeisCarregados`), e a ação só chama `definirPapeis` quando o pedido difere deles.
- Antes de gravar papéis, a ação relê os papéis atuais; se diferem dos carregados, recusa com `M.conflitoDeVersao` e nada é gravado (antes até dos dados, para não deixar estado parcial). A janela entre a releitura e o RPC fica registrada como aceita.
- A mesma regra para o e-mail: só pede a troca quando o campo difere do carregado.
- Cada RPC só roda se a parte dela mudou: salvar só os papéis não grava linha de auditoria de dados vazia.

### R0021-05 (média): a trava vence pelas ações do próprio cartão e por uma falha parcial

- Encerrar sessões, redefinir o segundo fator e dar ou tirar `administrador` chamam `privado.cortar_sessoes`, que faz `update public.perfis` e sobe `atualizado_em`. A RF-D14 relê a ficha depois da ação, mas, se o formulário dos cartões Dados e Papéis estiver com edição não salva, ou a releitura descarta a edição, ou mantém a trava velha e o próximo "Salvar" dá 40001 ("O cadastro mudou desde que você abriu"), culpando outra pessoa por algo que a própria administradora fez.
- Na falha parcial ("Os dados foram salvos. Os papéis não: ..."), o formulário fica com a trava velha; corrigir os papéis e salvar de novo dá 40001 nos dados, que já estavam gravados.

Correção: a ação devolve a trava nova (`Gravado.atualizado_em`) e quais partes gravou, e o formulário a adota e marca as partes salvas; as ações do cartão "Acesso e sessões", com edição não salva na página, pedem confirmação ("Há alterações não salvas nos dados ou nos papéis. Salve antes ou descarte.") ou desabilitam até o salvamento. CT-D04 ganha os dois casos.

### R0021-06 (média): o critério de aceite da reconfirmação não se cumpre como escrito, e a TELA-002 é a forma mais cara de reconfirmar

O critério "Quando confirma o código pela TELA-002, Então volta à ficha e o papel é gravado" não acontece: a volta é um GET, o formulário com a caixa Administrador marcada se perdeu, e nada regrava o papel. A administradora volta à ficha limpa e precisa refazer tudo, sem aviso.

Parecer de Designer (PEND-271, reconfirmação): proponho a reconfirmação num diálogo dentro da própria ficha, no padrão de diálogo aprovado (`72:19900`) e com os textos do quadro `33:362` ("Confirme que é você", "Digite o código de 6 dígitos que aparece agora no seu aplicativo autenticador.", campo "Código de verificação", "Confirmar" e "Voltar"). Uma Server Action nova verifica o código com os mesmos limites de `verificarSegundoFator` (`segundo_fator` e `segundo_fator_dia`) e, no acerto, o cliente reenvia o pedido pendente sem perder o que foi digitado. A TELA-002 com `reconfirmar=1` fica como caminho sem JavaScript e para o convite. Nela, em modo reconfirmar, "Voltar para o login" do quadro vira "Voltar sem confirmar", com a volta conferida (o login não faz sentido para quem já entrou). Se o Product Owner preferir manter só a TELA-002, o critério passa a dizer "volta à ficha com a faixa 'Código confirmado. Refaça a alteração.'" e o formulário avisa antes de sair.

### R0021-07 (média): "Desbloquear segundo fator" (PEND-270): aceito com alteração

O quadro `72:19282` tem três botões empilhados no cartão "Acesso e sessões": "Encerrar todas as sessões", "Redefinir segundo fator" (ícone `refresh-cw`) e "Desativar acesso" (crítico, cheio). A spec põe o desbloqueio como quarto botão, também secundário e com o mesmo ícone `refresh-cw` do vizinho. Dois botões lado a lado, com rótulos que começam igual ("... segundo fator") e o mesmo ícone, um que só libera tentativas e outro que apaga o aplicativo da pessoa e derruba as sessões, convidam ao clique errado no mais destrutivo.

Parecer: aceito o desbloqueio nesta tela, sem quadro novo, desde que:

- O bloqueio apareça como estado do próprio campo "Segundo fator": o valor fica "Aplicativo autenticador, desde dd/mm/aaaa" e, abaixo, um `Selo` de tom alerta "Bloqueado por tentativas" (H1: situação com ícone e texto).
- A ação more dentro de uma `Faixa` de tom alerta logo abaixo do campo, no próprio cartão, com o texto da spec ("A verificação em duas etapas desta pessoa está bloqueada por muitas tentativas de código nas últimas 24 horas.") e o botão secundário "Desbloquear segundo fator" com ícone próprio: `lock-open` (entra no mapa de `components/ui/icone.tsx`, `LockOpen` do mesmo pacote; não é token) ou, se o mapa não puder crescer, `key-round`, que já existe. Nunca `refresh-cw`.
- Os três botões do quadro ficam como estão e na mesma ordem.
- Sem diálogo (não tira acesso), com a reautenticação; o sucesso some com a faixa e anuncia "Segundo fator desbloqueado." no `role="status"` do topo.

### R0021-08 (média): a caixa VIP em campo oculto é recusada; a tela mostra a caixa

`docs/06-acessos-e-administracao/painel-de-administracao.md`, seção 3.1, lista VIP como campo da tela de um usuário ("Sim ou não; destaca o solicitante na fila"). O quadro não a desenha, e a spec leva o valor atual num campo oculto. Não é furo de autorização (a administradora pode gravar VIP de qualquer forma, e a trava pega a corrida), mas é estado escondido que o formulário regrava sem a pessoa ver, e o campo oculto é desnecessário.

Parecer: a ficha mostra a caixa "VIP" no cartão Dados, abaixo de "Fuso horário", em largura total, com a legenda "Destaca a pessoa como solicitante na fila do atendimento." ligada por `aria-describedby` (mesmo padrão das caixas de papel). Com a caixa visível, ausente vale `false` com razão. Corrigir também a citação: a divergência 17 e a RF-D05 citam a RN-534, que é "usuário nunca é apagado"; o VIP está na tabela da seção 3.1.

### R0021-09 (média): a moldura reduzida não tem como sair

A RF-D03 tira o menu do perfil e deixa só as iniciais no pé da `NavLateral`, "sem menu". O portal também não tem o menu (PEND-129), e "Sair" hoje só existe nas telas de entrada (`components/acesso/comum.tsx`). Uma sessão de administradora, a mais privilegiada da instalação, fica sem um jeito visível de encerrar; num computador compartilhado, isso é o que alimenta o R0021-01.

Correção: a moldura reduzida mantém um "Sair" (formulário POST para a ação `sair` de `app/_acoes/autenticacao.ts`), no pé da `NavLateral` junto das iniciais, como botão com ícone e nome acessível "Sair do FeedSM", e o e2e o exercita. É coerente com a P-301 (só aparece o que funciona).

### R0021-10 (média): a lista não tem de onde tirar "Convite enviado em dd/mm" e esquece os vazios do quadro

- A coluna Último acesso do quadro (`72:17855`) mostra "Convite enviado em 03/12" no convidado. `listar_usuarios` (`20261211100100`) não devolve data nenhuma por linha, e a leitura nova `ultimos_acessos_de_usuarios(p_usuarios uuid[])` só recebe ids de perfil: o convite sem conta (`id` nulo) não tem fonte. Correção: a leitura nova recebe também os `convite_id` da página e devolve `enviado_em` (ou `criado_em`, se ainda não saiu) do convite, ou a tela mostra "Convite pendente", sem data, e a divergência entra na seção 8.
- O quadro mostra "Solicitante" na coluna Papéis de quem não tem outro papel e "Nenhum" em Grupos; `listar_usuarios` exclui `solicitante`. A RF-D06 precisa dizer os dois textos de vazio.

### R0021-11 (baixa): filtros

- Faltam "Anonimizados" na Situação (o esquema `ESTADOS_DE_PESSOA` e o painel, seção 3.1, têm) e o filtro de Origem (painel 3.1 e `EsquemaListarUsuarios`). O quadro não tem Origem; aceito ficar fora, mas registrar como divergência. "Anonimizados" eu peço que entre na seleção: o `Selo` "Anonimizado" já existe na RF-D06, e sem o filtro o titular anonimizado só se acha pela busca, que não acha (o nome some).
- A URL usa `grupo` e `situacao`; o esquema usa `grupoId` e `estado`, e `EsquemaListarUsuarios.safeParse` recusa o objeto inteiro se um campo for inválido. "Valor inválido vale como todos" exige sanear campo a campo antes do esquema; a RF-D05 deve dizer isso, e o CT-D03 já cobre o efeito.
- "Página além do total volta à última": diga se por redirecionamento (a URL muda) ou por nova leitura sem mudar a URL; prefiro o redirecionamento, para o "Mostrando" e a URL concordarem.

### R0021-12 (baixa): diálogos e estados sem quadro (PEND-271)

Parecer sobre a divergência 8 e os textos da seção 10:

- Aceito o padrão de `72:19900` para desativar, cancelar convite, redefinir o segundo fator, adicionar a um grupo e confirmar administrador e auditor, e os textos propostos, com dois ajustes: o quadro tem o botão "Fechar" (X) no canto do título, que a RF-D15 omite (entra, com nome acessível "Fechar"); e a H5 pede que encerrar sessões "diga quantas sessões caem": o texto ganha "<n> sessões abertas serão encerradas." quando `sessoes_abertas` for maior que zero (o número já vem da leitura nova).
- Retirar administrador: acrescentar "A pessoa perde o acesso à administração." antes de "As sessões da pessoa são encerradas.".
- Menu da linha, ficha de convidado, desativado e anonimizado e modo cadastro: aceitos como descritos, com o `Selo` por situação.
- A faixa informativa da TELA-204 tem "Fechar" no quadro `73:13771`; a RF-D17 pode mantê-la fixa (é informação de validade, curta), mas registre a escolha.

### R0021-13 (baixa): o link "Abrir o cadastro de <nome>" do e-mail repetido

- `listar_usuarios` busca com `like '%termo%'`, e `_` e `%` são curingas: "e-mail exato" precisa de comparação exata no TypeScript sobre os itens devolvidos.
- O 23505 de `convidar_usuario` pode vir de um convite pendente sem conta, que não tem ficha. Nesse caso, sem link e com o texto "Já há um convite pendente para este e-mail. Reenvie ou cancele pela lista de usuários.".
- Enumeração: aceito o argumento da seção 9 (só a administradora vê, e ela já lista todos).

### R0021-14 (baixa): provas e ensaio

- Só a guarda do papel tem prova de regressão (CT-D09). Falta uma prova que tire `or not privado.mfa_satisfeito()` das três leituras e espere exatamente as TAD02 (mantendo a forma de linha, como a spec já faz para o papel).
- `qa/banco/stubs.sql` tem `auth.sessions` só com `id`, `user_id` e `created_at`; a spec diz "o stub já existe" mas lê `not_after` e `refreshed_at`. O stub precisa das colunas novas, e o critério de "sessão ainda válida" precisa estar escrito (a linha de `auth.sessions` existe até o fim da sessão ou a limpeza do Auth; a verificar, PEND-275).
- A regra do bloqueio (seção 6) diz "50 tentativas ... e nenhum desbloqueio depois da primeira delas". Os dois desbloqueios (o do administrador e o do operador, `20261219100400`) apagam as tentativas; a segunda condição é redundante e, se olhar só a ação do administrador, diverge do operador. Basta a contagem na janela, igual à do limitador (`privado.reservar_tentativa_de_limite`), que é o que de fato barra a pessoa; a paridade (TAD03) deve ser contra o limitador, não contra `registrar_teto_do_segundo_fator`.
- A armadilha das restritivas `<tabela>_mfa` e `<tabela>_demo_isolado` não se aplica: não há tabela nova; as leituras são `security definer` com guarda própria, como as da spec 0011.

### R0021-15 (baixa): o teto do dia da vítima pode ser esgotado por sessão roubada em aal2

Com a reconfirmação, a TELA-002 passa a aceitar envio de código em aal2. Quem tem a sessão (sem o aplicativo) pode gastar as 50 tentativas do dia e bloquear o segundo fator da dona; se ela for a única administradora, só o operador desbloqueia (RB-15). A ação `verificarSegundoFator` já aceita aal2 hoje por POST direto (`app/_acoes/autenticacao.ts:174`, `aceitaAal1`), então o risco não é novo, mas a spec o torna caminho de tela. Correção: um caso no CT-D11 que conta a reconfirmação no teto, e uma linha no RB-15.

### R0021-16 (baixa): a ausência de `loading.tsx` é barreira sem teste estático

Conferi: hoje só existem `app/(publico)/portais/[portal]/loading.tsx` e o da lista de Minhas solicitações; nenhum acima de `app/administracao/`. Mas a RF-D02 depende disso para o 404 sair com status 404, e só o e2e pega a regressão. Correção: o CT-D12 recusa qualquer `loading.tsx` em `app/`, `app/administracao/` e abaixo dela (ou em grupo que os envolva).

### R0021-17 (baixa): divergências de design não declaradas

- `telas-administracao-e-relatorios.md`, linha 48, e a H5 dizem "Mudar papel pede reautenticação"; a spec exige só para `administrador`. A RN-533 d e a RF-328 só pedem para o administrador e para "Redefinir MFA", então aceito o recorte, mas ele precisa entrar como divergência 18 na seção 8.
- A RN-533 d aceita "senha ou MFA"; a spec só aceita o `totp` (divergência 15). Aceito (questão 2), desde que a mensagem "cadastre a verificação em duas etapas" leve ao cadastro com a volta, como escrito.

## 3. Parecer de Designer sobre as divergências da seção 8

| Divergência | Parecer |
| --- | --- |
| 1. Moldura reduzida | Aceita, com o "Sair" do R0021-09. A `BarraSuperior` vazia pode sair inteira em vez de ficar como faixa sem conteúdo; a decisão é da implementação, desde que o título da página continue sendo o primeiro foco. |
| 2. "Salvar alterações" não atômico | Aceito o botão único do quadro (questão 3), com as correções R0021-04 e R0021-05. Não peço um botão por cartão: o quadro aprovado tem um só, e a H8 fala de cartões curtos, não de um salvar por cartão. |
| 3. Auditor fora | Aceita (P-302). |
| 4. "Importar CSV" oculto | Aceito: melhor do que desabilitado sem motivo ou link para 404. |
| 5. Filtros por GET com "Filtrar" | Aceito (WCAG 3.2.2). O "Filtrar" fica à direita da linha de filtros, secundário, para não competir com "Convidar usuário". |
| 6. Sem setas entre linhas | Aceito: tabela de leitura com um link por linha; o documento de telas pede `grid` sem necessidade. |
| 7. Sessões só pelo número | Aceito (P-310). |
| 8. Diálogos e estados sem quadro | Aceitos com os ajustes do R0021-12. |
| 9. 20 por página contra 25 | Aceito 20. O banco aceita de 1 a 100 (`listar_usuarios`), e o 20 é uma constante do caso de uso, então não é limite do servidor como a spec dá a entender; corrija o texto. Mesmo assim fico com 20: na pilha de cartões de 360, 25 cartões é rolagem demais, e o quadro só ilustra o número. |
| 10. Confirmação de administrador e auditor | Aceita, com o texto de retirar do R0021-12. |
| 11. Sem gênero | Aceito (P-311). |
| 12. Desbloquear (PEND-270) | Aceito com alteração: R0021-07. |
| 13. Modo cadastro | Aceito. |
| 14. TELA-239 pela raiz | Aceito (P-312): o quadro desenha a 404 dentro da área de atendimento, que não existe; o essencial da RN-532 (não revelar) se mantém. |
| 15. Reautenticação estrita | Aceita, com R0021-01 a R0021-03. |
| 16. Sem caminho de entrada | Aceito como pendência (PEND-273). |
| 17. VIP oculto | Recusado: R0021-08. |
| PEND-271, reconfirmação na TELA-002 | Proposta alternativa: R0021-06. |

## 4. Segurança: o que está certo

- Autorização: `sessaoDaAdministracao` com `React.cache`, chamada no layout e na página, e toda Server Action com `exigirAdministracao` própria; o banco exige de novo administrador ativo com MFA satisfeito (`privado.entrar_na_administracao`). O auditor recebe 404 nas páginas, mesmo com as consultas o aceitando; correto para o mapa.
- 404 da RN-532: o `notFound()` do layout sobe à raiz (armadilha do AGENTS.md), sem `loading.tsx` acima (conferido, R0021-16 para o teste); o caso sem sessão distingue a rota, aceito (P-312).
- As três leituras novas: `security definer`, `search_path = ''`, só administrador ativo com MFA satisfeito e sem o auditor, execução só de `authenticated`, nenhuma chave nova em `ler_usuario` ou `listar_usuarios` (R10, esquemas estritos). Não vazam nada a quem não é administrador. `ultimos_acessos_de_usuarios` limitado aos ids pedidos e a 20.
- CSRF: gravações só por Server Action com a conferência de Origin (CTRL-023); diálogo nunca grava em GET; o formulário de filtros é GET de leitura.
- CSP: `<dialog>` com `showModal()` em Client Component, sem atributo `style`, sem script inline; a regra do Zod fora do Client Component está escrita (RNF).
- Log: nome e e-mail da pessoa administrada nunca no log.

## 5. Consistência com o servidor

- As Server Actions citadas na seção 2 da spec existem em `app/_acoes/administracao.ts` com essas assinaturas (`(estadoAnterior, formulario)`); `listarUsuarios`, `lerUsuario`, `listarGrupos` e `listarEstrutura` aceitam o auditor; `incluirMembroGrupo` e `retirarMembroGrupo` usam `exigirPapel(['coordenador', 'administrador'])`, que responde 403 e não 404 (sem efeito nesta tela, porque a página já barrou).
- `EsquemaConvidarUsuario` tem `coordenadorDe`, `confirmacao` e `grupos` até `LIMITES_DA_ADMINISTRACAO.gruposPorPedido` (50); `EsquemaSalvarUsuario` lê `vip` ausente como `false` (o que motiva a divergência 17).
- `ler_usuario` não traz `criado_em` (por isso `cadastrado_em` vem da leitura nova) e traz `convite.id`; `listar_usuarios` traz `convite_id` e nenhuma data (R0021-10).
- `privado.entrar_na_administracao` e `privado.exigir_consulta_de_pessoas` existem em `20261211100100` com a forma descrita; `desbloquear_segundo_fator_usuario` e `redefinir_mfa_usuario` exigem aal2 (`privado.exigir_administrador_aal2`).
- `lib/dominio/autenticacao.ts` já tem `horarioDoMetodo` e `TOLERANCIA_DO_RELOGIO_SEGUNDOS`: `reautenticacaoRecente` e o campo `segundoFatorEm` cabem sem inventar API.
- Casos de teste: CT-D01 a CT-D13 e TAD01 a TAD06 cobrem a autorização, a lista, os diálogos e as leituras; faltam os casos dos achados R0021-02 (importação e troca de e-mail de administrador), R0021-03 (aal1 sem MFA exigido; refresh não renova), R0021-04 (papéis trocados por outra pessoa), R0021-05 (trava depois de ação do cartão e de falha parcial), R0021-14 (prova da guarda de MFA) e R0021-16 (teste estático de `loading.tsx`).

## 6. Respostas às questões da seção 14

1. Desbloquear: aceito sem quadro novo, com a forma do R0021-07.
2. Reautenticação estrita: aceita, com R0021-01 a R0021-03.
3. "Salvar alterações" não atômico: aceito, com R0021-04 e R0021-05.
4. Recorte sem a TELA-200: aceito.

## Reconferência da spec corrigida

- Papel: o mesmo revisor independente (Designer de produto e de segurança). Não escrevi a spec nem a correção (R19). Não alterei a spec, o código nem `docs/00-controle`.
- Data: 12/12/2026.
- Objeto: `specs/0021-telas-de-pessoas-da-administracao.md` no ramo `claude/vigilant-faraday-fp30fl`, ponta `4d59b8c`, com a seção "Resposta à revisão".
- Método: cada achado R0021-01 a R0021-17 conferido no texto corrigido e, onde a spec cita código, migração, prova ou API, no repositório: `supabase/migrations/` (20261205120500, 20261205120800, 20261206120000, 20261208100200, 20261211100000, 20261211100100, 20261212100000, 20261212100300, 20261216100200, 20261217101300, 20261218100800, 20261219100500), `qa/banco/provar-regressao.sh` (Provas 25, 30, 37, 38, 43, 46, 47 e 48 e as funções `provar_sem`, `remover` e `sem_guarda`), `qa/banco/helpers.sql` (`teste.erro`, `teste.como`), `qa/banco/entrada.sql` (ENT05 e ENT06), `app/_acoes/autenticacao.ts`, `app/_acoes/privacidade.ts`, `app/(acesso)/confirmar-segundo-fator/page.tsx`, `lib/supabase/servidor.ts`, `docs/08-processos/operacao-e-runbooks.md` (RB-15) e, no `node_modules` do checkout principal, `@supabase/auth-js` 2.120.0 (`dist/module/lib/types.d.ts`), `@supabase/ssr` 0.12.7 (`dist/main/createServerClient.js`) e `next/dist/docs/app/api-reference/functions/cookies.md`. Nada foi executado contra Supabase ou Vercel reais; não rodei o ensaio (não há migração nova).

### 1. Veredito

**Aprovada com ressalvas, condicionada.** A correção é séria: a reautenticação desceu ao banco com paridade, prova própria e a receita das cópias; a trava dos papéis, o modo reconfirmar, o diálogo, a moldura com "Sair", o VIP visível e os vazios da lista ficaram como pedi. Os achados novos são todos corrigíveis no texto, sem mudar o desenho. Mas dois deles (R0021-18 e R0021-19) mostram que a barreira do banco ainda tem caminho em volta, e a spec diz que a lista é fechada; por isso o G1 fica condicionado e **não abre enquanto a emenda de R0021-18 e R0021-19 não for conferida por mim**:

- R0021-18 e R0021-19 (alta) e R0021-20, R0021-21, R0021-22, R0021-23 e R0021-27 (média) entram no texto da spec antes do G1, como emenda curta. Eu confiro a emenda, sem nova revisão completa.
- Os baixos (R0021-24, R0021-25, R0021-26, R0021-28 e R0021-29) entram como ajuste de texto ou pendência com dono antes do código da parte afetada.

| Gravidade | Quantidade |
| --- | --- |
| Crítica | 0 |
| Alta | 2 |
| Média | 5 |
| Baixa | 5 |

### 2. Situação de cada achado da primeira revisão

| Achado | Situação | Conferência |
| --- | --- | --- |
| R0021-01 | tratado, com furo novo (R0021-18) | `privado.reautenticacao_recente_em`, `reautenticacao_recente` e `exigir_reautenticacao` (28R01) nas nove RPCs, depois da guarda do administrador. O `amr` vem do JWT assinado: o PostgREST só grava `request.jwt.claims` depois de conferir a assinatura; o gancho `public.gancho_token_acesso` (20261205120500) só mexe em `app_metadata`; e as duas funções que trocam os claims dentro da transação (`privado.chat_preparar`, 20261205120800, e `privado.destinatario_pode`, 20261206120000) gravam só `sub` e `role`, sem `amr`, então falham fechado e não chamam essas RPCs. Pela sessão, o claim não é forjável. O que a sessão consegue é obter um `totp` novo sem o aplicativo da dona (R0021-18). |
| R0021-02 | em parte | A tabela do RF-D20 cobre importação, liberação, troca de e-mail, reativar e desativar. Ficaram de fora `anonimizar_titular` e `reenviar_convite` (R0021-19). Os demais caminhos que gravam `papeis_usuario`, `convites_usuario` ou `pendencias_contas` e que conferi (`privado.concluir_convite`, `reservar_convites`, `falhar_convite`, `provisionar_primeiro_administrador`) são do tique ou do dono, sem sessão. A reautenticação da configuração (`mfa_obrigatorio_papeis`) ficou na PEND-282, recorte que aceito. |
| R0021-03 | em parte | O modo reconfirmar vale para aal1 e aal2 com fator verificado (hoje `page.tsx:25` ainda manda à volta, e a RF-D21 manda mudar). CT-D13 virou portão com plano B e a sonda inversa do refresh entrou no Auth falso. O plano B não fecha no caso padrão (R0021-22). |
| R0021-04 | tratado | `papeisCarregados`, `emailCarregado`, releitura dos papéis antes de gravar qualquer parte, cada RPC só se a parte mudou; janela aceita na P-318 com a PEND-283. A ordem dos passos merece um ajuste (R0021-29). |
| R0021-05 | em parte | O aviso de edição não salva e a volta limpa depois das ações do cartão estão certos. A origem da "trava nova" do "Salvar" ainda gera o falso conflito num caso e abre perda de atualização noutro (R0021-21). |
| R0021-06 | tratado | Diálogo com `reconfirmarSegundoFator`, sem redirecionar. Conferi: `challengeAndVerify` devolve `AuthMFAVerifyResponse` (auth-js 2.120.0, `types.d.ts:1721`); o `createServerClient` do `@supabase/ssr` 0.12.7 chama o `setAll` no evento `MFA_CHALLENGE_VERIFIED` (`createServerClient.js:64`); `lib/supabase/servidor.ts` grava pelo `cookies().set`, que a doc do Next 16.5.0 permite em Server Function (`cookies.md`, linhas 6 e 75). O cookie novo é gravado. Pela mesma doc (linha 88), gravar cookie numa Server Action devolve a rota renderizada de novo no mesmo retorno: o formulário não pode depender de `key` ou de valor inicial vindos do servidor, senão a releitura apaga o que foi digitado antes do reenvio (nota para o código). O reenvio tem dois ajustes (R0021-23). |
| R0021-07 | tratado | Selo no campo, `Faixa` de alerta abaixo dele, `lock-open` (nunca `refresh-cw`), os três botões do quadro intactos, sem diálogo e com a reautenticação. Bate com o que aceitei. |
| R0021-08 | tratado | Caixa VIP visível abaixo do fuso, com legenda por `aria-describedby`; citação corrigida para a seção 3.1 do painel. |
| R0021-09 | tratado | "Sair do FeedSM" no pé da `NavLateral`, POST para `sair`, no e2e. |
| R0021-10 | em parte | "Solicitante" e "Nenhum" escritos. A data do convite enviado continua sem fonte: o `enviado_em` só existe no convite que já tem conta, e essa linha da lista é a do perfil (R0021-27). |
| R0021-11 | tratado | "Anonimizados" na Situação, Origem como divergência 19 (PEND-281), saneamento campo a campo antes do esquema, página além do total por redirecionamento. |
| R0021-12 | tratado | "Fechar" no canto, número de sessões com singular, texto de retirar administrador, faixa da TELA-204 fixa como divergência 20. Faltou o texto de retirar o auditor (R0021-28). |
| R0021-13 | tratado | Comparação exata no TypeScript; convite pendente sem conta com texto próprio e sem link. |
| R0021-14 | tratado | Prova da guarda de MFA (TAD02a a TAD02c); stub de `auth.sessions` com `not_after` e `refreshed_at`; bloqueio pela contagem do limitador, paridade contra `privado.reservar_tentativa_de_limite`; restritivas registradas como não aplicáveis. |
| R0021-15 | tratado | A reconfirmação conta nos dois limites, CT-D11 com a 50ª tentativa e linha no RB-15. |
| R0021-16 | tratado | CT-D12 recusa `loading.tsx` em `app/`, `app/administracao/` e grupos que os envolvam. |
| R0021-17 | tratado | Divergência 18 declarada; divergência 15 com o link ao cadastro com a volta. |

Separação das migrações por causa do `sed` (pergunta da coordenação): confere. A linha `  v_uid uuid := privado.exigir_administrador_aal2();` aparece, com essa forma exata, em 20261212100000 (linha 237, `redefinir_mfa_usuario`), 20261218100800 (linha 91) e 20261219100500 (linha 108). O `sed` da Prova 38 troca toda linha com essa forma no arquivo que recebe; se o desbloqueio e o redefinir morassem no mesmo arquivo, a prova tiraria as duas guardas, e o motivo da spec vale. Há um segundo motivo, que a spec não viu: as Provas 47 e 48 removem a migração do desbloqueio e vão precisar remover a cópia nova sem levar as outras RPCs junto (R0021-20). A RPC `public.anonimizar_titular` (R0021-19) usa a forma `  v_uid := privado.exigir_administrador_aal2();` (sem `uuid`), fora do alcance do `sed` da Prova 38, e pode ir na migração 4.

Efeito R10 na janela entre a migração e o código: aceitável. O código 0.19.x não tem tela de pessoas; as Server Actions da lista só são chamadas por POST direto, e o único chamador real é o RB-15 pela Data API, que precisa de ajuste de texto (R0021-26). A falha é fechada e só nas ações privilegiadas.

### 3. Achados novos

#### R0021-18 (alta): a sessão roubada consegue um `totp` novo cadastrando o próprio fator

A RF-D23 confere que o `amr` assinado tem `totp` recente. Mas o `amr` diz que algum fator TOTP da conta foi verificado há pouco, não que foi o aplicativo da dona. Quem tem o cookie (que não é `HttpOnly`, a premissa do R0021-01) tem o token de acesso e fala com o Auth direto, sem passar pelas regras da TELA-007:

1. `POST /auth/v1/factors` cadastra um fator TOTP com o segredo do atacante (`mfa.enroll`, "creates a new `unverified` factor", `types.d.ts:1376`);
2. `challenge` e `verify` com o código do aplicativo do atacante: "Upon verifying a factor (...) the current session's authenticator level is promoted to `aal2`" (`types.d.ts:1382`), e o `amr` da sessão ganha o `totp` com o horário de agora;
3. as nove RPCs da lista passam, inclusive `definir_papeis_usuario` dando `administrador` a uma conta do atacante.

A regra de que "quem já tem fator verificado não cadastra outro pela TELA-007" é do FeedSM, não do Auth. Se o Auth exige aal2 para cadastrar quando já há fator verificado (a documentação do auth-js não diz; só o `unenroll` de fator verificado está escrito como exigindo aal2, `types.d.ts:1618`), o ataque precisa de sessão em aal2, que é o caso de toda administradora numa instalação com MFA exigido e, pela RF-D21 e pela RF-D22, de toda sessão que já reconfirmou uma vez, até o fim dela. O atacante pode ainda remover o fator da dona (aal2) e ficar com um fator só, o dele.

Correção proposta:

- A regra do banco passa a recusar também quando o fator TOTP verificado de quem chama não é o "fator estabelecido": mais de um fator TOTP verificado (o FeedSM nunca cria dois) ou fator verificado criado há menos de um prazo (proponho 24 horas; o horário sai de `auth.mfa_factors`, `created_at` e `updated_at`, a mesma leitura da 20261218100700, PEND-230). `privado.reautenticacao_recente()` faz as duas conferências pela sessão, e a porta TypeScript igual, com fixtures novas no CT-D14.
- A administradora que acabou de cadastrar o fator espera o prazo para as ações da lista; o texto da recusa diz isso ("O segundo fator foi cadastrado há pouco. As ações que dão ou tiram acesso de administração ficam liberadas em <data e hora>."). O primeiro administrador recém-provisionado, que quer dar papel a outra pessoa no mesmo dia, também espera o prazo: hoje não há caminho do operador para conceder um segundo administrador, e a spec não deve prometer um; o `docs/provisionamento.md` avisa.
- O CT-D13 ganha: o Auth real exige aal2 para cadastrar fator com outro já verificado; o fator novo do atacante dá `totp` no `amr`; a leitura de `auth.mfa_factors` pelo dono.
- TAD novos: com dois fatores verificados e `totp` recente, recusa; com o fator criado há 1 hora e `totp` recente, recusa; com o fator de 25 horas, grava. A prova nova da reautenticação passa a esperar também esses, ou uma prova própria tira só a conferência do fator.
- A seção 9 diz o resíduo: nos 600 s depois de uma reconfirmação legítima, quem tem o cookie faz as ações da lista.

#### R0021-19 (alta): a lista fechada deixa dois caminhos de tomar conta privilegiada

- **`anonimizarTitular`** (`app/_acoes/privacidade.ts`, `public.anonimizar_titular`, 20261208100200): o administrador em aal2 anonimiza qualquer outra pessoa sem registro aberto, e `privado.anonimizar_titular` (20261212100300, linha 55) faz `delete from public.papeis_usuario` na mesma transação, sem volta e sem guarda de último administrador; a conta no Auth (e-mail, banimento, fatores e sessões) vai à fila `pendencias_lgpd_externas` para o tique (linha 89). A confirmação pedida é o e-mail da pessoa, que a sessão roubada lê na lista. É o mesmo argumento que a spec usou para pôr `desativar_usuario` na lista ("desativar as outras administradoras é tomar a instalação"), com efeito pior, porque não se reativa. Não está na tabela, nem na PEND-282, nem nas exclusões com motivo.
- **`reenviarConvite`** (`public.reenviar_convite`, cópia de 20261212100000): faz `set estado = 'pendente', ..., envio_liberado = true`. No convite guardado por uma importação anterior à 0.20.0 com `administrador`, reenviar é o mesmo efeito de `liberar_convites`, que a spec pôs na lista exatamente por causa desse convite. O motivo da exclusão ("manda o mesmo link ao mesmo endereço, que já passou pela concessão") não vale para o guardado.

Correção: a tabela do RF-D20 ganha `anonimizarTitular` (quando a pessoa tem `administrador` ou `auditor`) e `reenviarConvite` (quando o convite tem `administrador` ou `auditor` e `envio_liberado` é falso; ou, mais simples, sempre que o convite tem um dos dois). As cópias inteiras vão na migração 4: de `anonimizar_titular`, só o invólucro `public` de 20261208100200 (o `privado` mora em 20261212100300, que a Prova 14 remove, e não pode ser recriado); nenhuma prova remove ou sabota 20261208100200 ou a cópia de `reenviar_convite` em 20261212100000; com TAD09 novos no padrão do bloco que desfaz e na lista da prova nova. A P-315 e a divergência 18 mudam junto. A frase "a lista é fechada" só fica se a spec disser como foi fechada: o `grep` das RPCs de `public` que gravam em `papeis_usuario`, `convites_usuario`, `pendencias_contas`, `perfis.email`, `perfis.ativo` ou `anonimizado_em`, com o resultado na seção 6.

#### R0021-20 (média): as Provas 47 e 48 removem a migração de onde sai a cópia do desbloqueio

A seção 6 trata as Provas 25, 30, 37 e 38 e diz que as demais não alcançam as origens da migração 4, mas não olha a migração 5. As Provas 47 (`remover ... 20261219100400 20261219100500`) e 48 (`remover ... 20261219100500`) tiram 20261219100500, a cópia vigente de `public.desbloquear_segundo_fator_usuario`, e esperam ENT06a a ENT06c (o desbloqueio pelo administrador não avisa). A migração 5 recria a função a partir dessa cópia, com o aviso: sem 20261219100500, ENT06a a ENT06c passam, e as duas provas deixam de falhar exatamente o esperado. É a armadilha do AGENTS.md ("Migração nova que recria uma função de uma migração que uma prova remove..."). A suíte acusaria, mas o plano da spec está errado, e o conserto fácil (mexer na lista esperada) seria o errado.

Correção: as Provas 47 e 48 passam a remover também a migração 5, e a lista de cada uma ganha TAD09b (sem a migração 5, o desbloqueio de 20261218100800 não tem a reautenticação; TAD09k, sob `\if`, e TAD03c continuam passando): 47 espera `ENT06a ENT06b ENT06c PRV09g PRV09h TAD09b` e 48 espera `ENT06a ENT06b ENT06c PRV09h TAD09b`. A spec diz também que a migração 5 copia só `public.desbloquear_segundo_fator_usuario`, nunca `privado.desbloquear_segundo_fator_pelo_operador`, senão as Provas 43 e 46 (que tiram guardas desta em 20261219100500) passam a ter o mesmo problema. O texto "hoje 20261218100800, mas a 0.19.2 em andamento a recria" está velho: 20261219100500 já está na ponta, e a Prova 38 já a trata.

#### R0021-21 (média): a "trava nova" do "Salvar" ainda dá falso conflito num caso e perde atualização noutro

A RF-D12 manda adotar o `atualizado_em` de `Gravado` quando os dados gravaram, ou o da releitura quando só os papéis ou o e-mail gravaram.

- Dados e papéis mudam, e `administrador` entra ou sai: `salvarUsuario` devolve a trava T1; em seguida `definir_papeis_usuario` chama `privado.cortar_sessoes` (20261217101300), que faz `update public.perfis` e sobe a trava para T2. O formulário adota T1, e o próximo "Salvar" dá 40001, a mensagem que culpa outra pessoa pelo que a própria administradora fez. É o caso do R0021-05 que continua aberto.
- Só os papéis mudam: o formulário adota a trava da releitura, mas mantém os dados que carregou. Se outra pessoa gravou os dados entre a carga e a releitura, a trava nova "absolve" o formulário velho, e o próximo "Salvar" com qualquer mudança de dados sobrescreve a edição da outra pessoa sem conflito.

Correção: depois da última gravação, a ação sempre relê a ficha. Adota a trava da releitura só se os dados relidos forem iguais aos que o formulário tem como base (os gravados, quando os dados gravaram; os carregados, quando não); se forem diferentes, devolve a trava antiga, e o próximo "Salvar" dá o conflito, que agora é verdadeiro. O CT-D04 ganha os dois casos.

#### R0021-22 (média): o plano B (RF-D24) entra no mesmo laço do R0021-03

O plano B troca a reconfirmação por sair e entrar de novo, porque "o login com senha e código cria uma sessão nova, cujo `amr` traz o `totp` novo". No caso padrão (`instalacao.mfa_obrigatorio_papeis` vazio desde 20261205120100), o login não pede código: `entrar` (`app/_acoes/autenticacao.ts:61`) redireciona à volta, e a TELA-002 manda embora quem não tem `mfaExigido`. A sessão nova nasce em aal1 só com `password`, e a ação pede de novo a reconfirmação. E `sair` (linha 71) sempre termina em `/entrar` sem a volta.

Correção: o plano B é sair, entrar e passar pela TELA-002 em `reconfirmar=1` com a volta encadeada (`/entrar?voltar=/confirmar-segundo-fator?reconfirmar=1&voltar=<tela>`, conferida por `destinoDeVolta` nos dois níveis). A subida de aal1 para aal2 pelo `challengeAndVerify` é o caminho comum do Auth e traz o `totp`; o que o CT-D13 põe em dúvida é só a renovação numa sessão já em aal2. A ação `sair` ganha a volta, ou o plano B usa uma ação própria. O e2e do plano B roda com o Auth falso configurado para não renovar o `totp` em aal2.

#### R0021-23 (média): o reenvio automático do diálogo e a fronteira dos 600 s

- A Server Action e o banco usam a mesma janela de 600 s. Uma ação que confere aos 599 s e chega ao banco aos 601 s grava os dados e recebe 28R01 nos papéis ou no e-mail. A resposta é parcial, o diálogo abre, e o reenvio usa "o mesmo `FormData` guardado em memória", com `papeisCarregados` e trava velhos: os papéis, que já gravaram, parecem trocados por outra pessoa, e a ação recusa com o conflito. Correção: a porta TypeScript usa uma margem (proponho 540 s na Server Action, 600 s no banco; a paridade do CT-D14 continua sobre a função de 600 s, e a margem é um parâmetro da porta), e o reenvio é montado do estado atual do formulário, depois de adotar o que a resposta parcial devolveu, nunca do `FormData` congelado.
- O reenvio é automático. Para não virar laço nem envio duplo: no máximo um reenvio por reconfirmação; "Confirmar" desabilitado enquanto a ação roda; se o reenvio volta `reautenticacao_exigida` de novo, o diálogo mostra o erro ("Não foi possível confirmar agora. Entre de novo para continuar.") e não reabre sozinho, porque esse é o sintoma do CT-D13 negativo. A intenção da pessoa está no clique que motivou o pedido e no código que ela digitou; a Server Action continua com a conferência de Origin do Next, então o reenvio não abre CSRF novo.

#### R0021-24 (baixa): a regra das fixtures antigas e a conferência da Prova 38

A regra da spec é que toda fixture que chama "com efeito privilegiado" uma RPC da lista passa a usar `teste.como_reautenticado`. Nas RPCs incondicionais (redefinir e desbloquear), a linha fica logo depois da guarda, então toda recusa posterior (a própria conta, `P0002`) também passa a depender do `totp`: a recusa esperada viraria 28R01 numa sessão sem o auxiliar. No caso que conferi, ENT05d (`qa/banco/entrada.sql:255`, 42501 da própria conta) roda na mesma sessão da chamada de ENT05e (linha 257), que a spec já leva ao auxiliar, então passa; mas a regra escrita não cobre o caso geral. Correção: a regra vira "toda chamada a uma RPC da lista cujo caso seja privilegiado e cuja recusa esperada venha depois da reautenticação", e o CT-D15 lista os arquivos e os nomes conferidos (o "total antigo passa igual" já pega o que escapar). Na Prova 38, a conferência "a chamada da reautenticação ficou" só vale para a migração 5: 20261218100800 e 20261219100500 não têm a linha, e o `sem_guarda` com um único padrão de "ficou" para todos os arquivos falharia no preparo; a prova confere por arquivo.

#### R0021-25 (baixa): TAD10a pode quebrar a lista da prova nova

TAD10a recusa o `amr` só com nomes, o de 601 s e o de 61 s à frente "pela sessão, não só pela função pura". Se a verificação passar por uma RPC da lista, a prova nova (que tira a linha das cópias) faz TAD10a falhar, e a lista esperada (TAD08a a TAD08c e TAD09a a TAD09h) não fecha. Correção: TAD10a chama `privado.exigir_reautenticacao()` direto, como dono com os claims montados, ou entra na lista esperada da prova nova.

#### R0021-26 (baixa): o RB-15 pela Data API muda com a migração 5

O RB-15 manda chamar `desbloquear_segundo_fator_usuario` pela Data API com o token da sessão do administrador em aal2. Depois da migração 5, o token precisa de `totp` de até 600 s; um token de uma sessão aberta há mais tempo recebe 28R01 (403 pelo PostgREST, a verificar na PEND-275). A seção 12 só leva ao RB-15 a linha do teto. Correção: o RB-15 diz para entrar de novo, ou reconfirmar o código, e usar o token nos 10 minutos seguintes, e que 28R01 é "confirme o código de novo"; com a TELA-203 no ar, o caminho do runbook passa a ser a tela.

#### R0021-27 (média): "Convite enviado em dd/mm" continua sem fonte

`privado.concluir_convite` (20261212100000, linhas 145 a 147) grava, no mesmo `update`, `estado = 'enviado'`, `usuario_id` e `enviado_em`. Então:

- o convite sem conta, a linha que a lista mostra com `convite_id` (`listar_usuarios`, 20261211100100, linha 761: `usuario_id is null and estado in ('pendente', 'falhou')`), nunca tem `enviado_em`: a leitura nova sempre devolveria nulo, e a tela sempre diria "Convite ainda não enviado", também para o convite que falhou;
- o convite enviado, o "Convite enviado em 03/12" do quadro `72:17855`, já tem conta e aparece na lista como linha de perfil, com `convite_id` nulo (como a própria RF-D07 diz) e estado convidado; a leitura nova o trata como perfil e devolve `last_sign_in_at` nulo, e a tela mostraria "Nunca entrou".

Correção: para o perfil em estado convidado, a leitura devolve o `enviado_em` do convite mais recente com `usuario_id` igual ao perfil, e a tela mostra "Convite enviado em dd/mm"; para o convite sem conta, devolve o estado, e a tela mostra "Convite ainda não enviado" (`pendente`) ou "O envio do convite falhou. Reenvie pelo menu." (`falhou`). O TAD04, o CT-D03 e a P-321 mudam junto; a contagem por estado já segue `listar_usuarios` (TAD06).

#### R0021-28 (baixa, design): textos dos diálogos

- "Descartar e continuar" no lugar do botão de confirmação tira o nome da ação de um botão destrutivo ("Desativar acesso", "Redefinir", "Encerrar sessões"), contra a H5 (efeito escrito). Proponho manter o rótulo da ação e pôr o descarte na frase: "Há alterações não salvas nos dados ou nos papéis. Se continuar, elas são descartadas." No desbloqueio, que só ganha o diálogo nesse caso, o botão é "Descartar e desbloquear".
- Com a P-315, retirar o auditor pede a reautenticação, mas a seção 10 não tem o texto. Ou entra "Retirar o papel de auditor de <nome>?" com "A pessoa deixa de ler a trilha de auditoria e a privacidade.", ou a spec diz que retirar o auditor não tem diálogo, só a reconfirmação.
- O apoio da TELA-002 em modo reconfirmar ("Para continuar, digite o código de 6 dígitos que aparece agora...") e o do diálogo ("Digite o código de 6 dígitos que aparece agora...") são duas versões do mesmo texto do quadro `33:362`. Use a do diálogo nas duas.

#### R0021-29 (baixa): a ordem dos passos da RF-D12

O passo 2 (confirmação e reautenticação) vem antes do passo 3 (conflito dos papéis). Quem teve os papéis trocados por outra pessoa digita o código e só depois descobre que precisa recarregar. A conferência do conflito só lê; ela pode vir antes da reautenticação, sem perda de segurança (a reautenticação continua antes de qualquer gravação, e o banco a exige de novo).

### 4. Parecer sobre o auditor como conta privilegiada (P-315)

Favorável. O auditor lê a trilha de auditoria e a privacidade de todas as pessoas, num sistema N3 (P-001): dar o papel a uma conta controlada por quem roubou a sessão é exfiltração de dado pessoal de terceiros, o mesmo peso, para a confidencialidade, que o administrador tem para a integridade. A extensão reusa o predicado que `decidirPapeis` e `privado.importar_linha` já usam para a `confirmacao` (`array['administrador', 'auditor']`, RN-517), então não há regra nova para manter em duas portas. Duas notas para o Product Owner na questão 1:

- Pedir a reautenticação para retirar o auditor e para desativar quem tem o papel é mais estrito do que a confirmação de hoje, que só vale para conceder. O ganho é pequeno (retirar não exfiltra), mas é barato e deixa a regra simétrica e fácil de explicar; aceito.
- Com o R0021-19, a anonimização de um auditor também pede a reautenticação, pelo mesmo predicado.

### 5. O que confere e não muda

- A guarda do administrador vem antes da reautenticação em todas as cópias, e a 42501 de quem não é administrador continua sendo a recusa das provas antigas; a regra "ataque que muda estado vai num bloco que desfaz" com `teste.erro(..., '28R01')` funciona como descrita: `teste.erro` (`helpers.sql:15`) compara o `sqlstate`, e o `raise ... 'P0001'` desfaz o efeito quando a prova tira a linha.
- As Provas 25 e 30 com a migração 3 removida e TAD08a a TAD08c na lista estão certas: sem 20261217101300, a cópia nova chamaria `privado.avisar_seguranca_da_conta`, que só existe ali, e a cópia anterior grava o papel sem a reautenticação. TAD08e passa sem a migração 3.
- A Prova 38 com as fixtures do ataque reautenticadas está certa: sem isso, com a guarda tirada, ENT05a e ENT05b receberiam 28R01 em vez de 42501 (ainda falhariam), mas ENT05c passaria, e a lista deixaria de ser exatamente ENT05a a ENT05c.
- As provas novas das guardas das leituras usam a forma de linha de `privado.entrar_na_administracao` (20261211100100, linhas 33 e 34), e os `sed` produzem SQL válido.
- O 28R01 é um SQLSTATE válido (classe 28 com subclasse própria); o status HTTP que o PostgREST dá à classe 28 fica a verificar, como a spec já diz.
- As decisões de design R0021-07 a R0021-12 batem com o que aceitei na primeira revisão e com `telas-administracao-e-relatorios.md` (linhas 47 a 49) e `heuristicas-administracao-e-relatorios.md` (TELA-203, H2, H5 e H6); a divergência 18 cobre o "Mudar papel pede reautenticação" da H5.

## Conferência da emenda

- Papel: revisor independente de segurança e design (R19). Não escrevi a spec, a correção nem a emenda. Não alterei a spec, o código nem `docs/00-controle`.
- Data: 16/12/2026.
- Objeto: a emenda do commit `51800ca` em `specs/0021-telas-de-pessoas-da-administracao.md` (achados R0021-18 a R0021-29 da reconferência) e o registro do controle em `3f6aa5f`.
- Método: cada achado conferido no texto emendado e, onde a spec cita migração, prova, fixture ou API, no repositório: `supabase/migrations/` (levantamento refeito por script sobre a última definição de cada função de `public` e de `privado`, com o alcance transitivo das chamadas a `privado`), `qa/banco/provar-regressao.sh` (todos os nomes de migração citados no script, inclusive as Provas 1 a 20 fora de `provar_sem`), `qa/banco/entrada.sql`, `contas.sql`, `lgpd.sql`, `administracao.sql`, `limites-e-regras.sql`, `canais.sql`, `stubs.sql`, `supabase/config.jsonc`, `lib/dados/autenticacao.ts`, `lib/casos-de-uso/autenticacao/cadastrar-segundo-fator.ts`, `lib/dados/lgpd.ts` e, no `node_modules` do checkout principal, `@supabase/auth-js` 2.120.0 (`dist/module/lib/types.d.ts`). `python3 scripts/docs/gerar-matriz-de-rastreabilidade.py` rodou sem mudar nada (256 requisitos). Nada foi executado contra Supabase ou Vercel reais; não rodei o ensaio (não há migração nova).

### 1. Veredito

**Reprovada. O G1 não abre.** A emenda resolve de verdade R0021-19 a R0021-29 (R0021-24 em parte, com ajuste de texto), e o levantamento das funções que tocam conta bate com as migrações. Mas o achado alto R0021-18 continua aberto por outro caminho: a conferência do fator e a do `totp` olham coisas diferentes (o fator vem do estado vivo de `auth.mfa_factors`, o `totp` vem do JWT), e nada amarra uma à outra. Quem tem o cookie cadastra e verifica um fator próprio, remove esse fator logo em seguida e usa o JWT recém-emitido nos 600 s seguintes: o único fator verificado que sobra é o da dona, com mais de 24 horas, e as duas partes passam (R0021-30). E as 24 horas são atraso sem detecção, e a seção 9 apoia o resíduo num efeito do Auth (a dona perde a sessão) que a documentação do auth-js não confirma (R0021-31).

As duas correções são de texto e locais (uma conferência a mais em `privado.reautenticacao_recente`, um registro da mudança dos fatores e o aviso), sem mudar o desenho das telas. Eu confiro a próxima emenda só nesses pontos e nos baixos abaixo, sem nova revisão completa.

| Gravidade | Achados novos |
| --- | --- |
| Crítica | 0 |
| Alta | 1 (R0021-30) |
| Média | 1 (R0021-31) |
| Baixa | 5 (R0021-32 a R0021-36) |

### 2. Situação de cada achado da reconferência

| Achado | Situação | Conferência |
| --- | --- | --- |
| R0021-18 | resolvido em parte | O fator estabelecido entrou nas duas portas, com paridade pelas fixtures (bloco `fatores` do CT-D14, TAD07), `28R02` antes de `28R01`, falha fechada no formato inesperado e na leitura que falha (o erro de permissão aborta a RPC; a leitura vazia dá `sem_fator`), e a Prova 53 tira as duas linhas com `sed`, confere por `grep` e espera TAD11a, b, c e f, que não passam no vazio (são recusas e um "falso"). Os dois fatores verificados e o fator novo do atacante ficam barrados. Fator redefinido por outra administradora: sem contorno (`redefinir_mfa_usuario` recusa a própria conta com 42501 e corta as sessões da pessoa, 20261212100000, linhas 241 e 245; o fator cadastrado depois é recente e espera as 24 horas). Condição de corrida: sem contorno próprio, porque a conferência e a gravação correm na mesma transação da RPC; o que importa é que a conferência olha estados diferentes, no R0021-30. A paridade tem uma ressalva no filtro dos fatores (R0021-36). Fica aberto: o `totp` do JWT não precisa vir do fator estabelecido (R0021-30), e as 24 horas não detectam nada nem fecham o caminho de remover o fator da dona depois da espera (R0021-31). A frase "Upon verifying a factor, all other sessions are logged out" existe em `types.d.ts:1382`, na documentação de `enroll`; se vale para a sessão em aal2 da dona e para o `verify` de uma reconfirmação, a documentação não confirma: fica a verificar no CT-D13, e não pode contar como detecção |
| R0021-19 | resolvido | O levantamento confere: as dezesseis funções de `public` que gravam, direto ou por `privado` em qualquer profundidade, em `papeis_usuario`, `convites_usuario`, `pendencias_contas`, `pendencias_lgpd_externas` ou `perfis` são exatamente as da tabela da seção 6, com a mesma última definição; nenhuma função de gatilho do `public` grava nelas; `git diff 75f3d20 HEAD -- supabase/migrations` está vazio. A classificação está certa (`cancelar_convite` recusa com `23514` a conta que já definiu a senha, 20261211100100; `trocar_email_usuario` só grava `pendencias_contas`). As concessões de escrita da sessão são as descritas (20261205120900, linha 84; 20261211100000, linha 330). `public.anonimizar_titular` só existe em 20261208100200, nenhuma prova cita essa migração, e as duas versões de `privado.anonimizar_titular` têm a mesma assinatura (`uuid, timestamptz, text, bigint, text`) e as duas apagam `papeis_usuario` e preenchem `anonimizado_em`: a Prova 14 continua com CNT14a a CNT14f. Ajustes de texto em R0021-32 e R0021-34 |
| R0021-20 | resolvido | As Provas 47 e 48 removem também a migração 5 e ganham TAD09b; a migração 5 não copia `privado.desbloquear_segundo_fator_pelo_operador` (as Provas 43 e 46 fazem `sed` em 20261219100500, linhas 143 e 149, que são da função do operador). O cruzamento de todos os nomes de migração do script com as origens das cópias (20261208100200, 20261211100100, 20261212100000, 20261216100200, 20261217101300, 20261218100800, 20261219100500) só acha as Provas 25, 30, 37, 38, 43, 46, 47 e 48, todas tratadas. A outra cópia de `desativar_usuario` (20261212100100) e a de `reenviar_convite` em 20261211100100 não são citadas por prova |
| R0021-21 | resolvido | Passo 5 do RF-D12: releitura depois da última gravação e a trava relida só quando os dados relidos são a base do formulário; os dois casos estão no CT-D04 e nos critérios de aceite |
| R0021-22 | resolvido | O plano B não encadeia a volta pela tela de entrada (que `destinoDeVolta` recusa): `entrarDeNovoParaConfirmar` leva a `/entrar?reconfirmar=1&voltar=<tela>`, e `entrar` com o campo leva à TELA-002 em modo reconfirmar; `sair` não muda. CT-D11 cobre com e sem MFA exigido e com o Auth falso sem renovar o `totp` |
| R0021-23 | resolvido | 540 s na Server Action, 600 s no banco, paridade sobre a função de 600 s; reenvio montado do estado atual, um só por reconfirmação, botões desabilitados, sem reabrir no segundo `reautenticacao_exigida` |
| R0021-24 | resolvido em parte | A regra das fixtures ficou certa na forma ("recusa posterior à reautenticação") e a Prova 38 confere por arquivo. A lista de arquivos e nomes tem erros (R0021-32) |
| R0021-25 | resolvido | TAD10a chama `privado.exigir_reautenticacao()` direto, como dono, fora das listas das provas |
| R0021-26 | resolvido | Seção 12 leva ao RB-15 o token com `totp` de até 10 minutos, o fator de 24 horas e o sentido de `28R01` e `28R02` |
| R0021-27 | resolvido | Confere com o banco: `privado.concluir_convite` grava `estado`, `usuario_id` e `enviado_em` no mesmo `update` (20261212100000, linha 141), o estado convidado do perfil é `troca_de_senha_pendente` com origem `convite`, `manual` ou `csv` (20261211100100, linha 731), e o convite sem conta entra na lista como `convidado` (linha 757). TAD04, CT-D03 e P-321 mudaram junto |
| R0021-28 | resolvido | Botão com o nome da ação, "Descartar e desbloquear", texto de retirar o auditor e o mesmo apoio no diálogo e na TELA-002 |
| R0021-29 | resolvido | O conflito dos papéis vem antes do código (passo 2), só lendo; a reautenticação continua antes de qualquer gravação |

Consistência interna conferida: Provas 50 a 53 com as mesmas listas na seção 6, no CT-D09 e no CT-D15; onze RPCs recriadas em três migrações (1 na 3, 9 na 4, 1 na 5) e cinco funções de `privado`; TAD08a a TAD08c e TAD09a a TAD09h, l e m são exatamente os ataques em bloco que desfaz; P-325 a P-329 e PEND-291 a PEND-293 têm o mesmo conteúdo na spec e em `docs/00-controle` (com os problemas de texto do R0021-35).

### 3. Achados novos

#### R0021-30 (alta): o `totp` do JWT não precisa ser do fator estabelecido

Evidência: a condição tem duas partes independentes (spec, linhas 138 e 139; RF-D23, linhas 155 a 161). `privado.motivo_do_fator()` lê o estado de agora de `auth.mfa_factors`; `privado.reautenticacao_recente_em` lê `auth.jwt() -> 'amr'`, que é o que o Auth assinou quando emitiu o token. Nada no banco consulta o estado vivo da sessão: `privado.mfa_satisfeito()` só olha o `aal` do JWT (20261205120500, linha 489) e `privado.usuario_ativo()` só o corte de sessões (20261211100200, linha 42). O token vale até expirar (`jwt_expiry` 3600, `supabase/config.jsonc`, linha 200).

Sequência, com o cookie de uma administradora com fator estabelecido F1 e sessão em aal2 (o caso de toda administradora numa instalação com MFA exigido e, pelo RF-D21 e pelo RF-D22, de toda sessão que já reconfirmou):

1. `mfa.enroll` cria F2 com o segredo do atacante; `challenge` e `verify` com o código dele devolvem um JWT novo com `totp` de agora (`types.d.ts:1382`);
2. `mfa.unenroll(F2)`: a sessão está em aal2, que é o que o Auth pede para remover fator verificado (`types.d.ts:1618`);
3. em até 600 s, a RPC da lista com esse JWT: `motivo_do_fator()` vê só F1, com 24 horas ou mais, e dá `estabelecido`; o `amr` tem `totp` recente. As duas partes passam, sem espera e sem nenhum sinal para a dona (F1 continua lá, e o aviso de fator está adiado, PEND-292).

As TAD11 e a Prova 53 não pegam esse caminho, porque todas montam o `amr` e os fatores como estado parado. Se o Auth recusar o `unenroll` logo depois do `verify`, ou encerrar a sessão no `unenroll`, o ataque continua, porque o JWT já emitido vale até expirar; isso está a verificar e não pode ser a barreira.

Correção proposta: a verificação recente tem de ser **do fator estabelecido**, por estado vivo, e não só um `totp` qualquer no JWT. Duas formas, a escolher pelo que o CT-D13 confirmar (as colunas são do esquema interno do Auth, a verificar, R4):

- `auth.mfa_challenges` com `factor_id` igual ao id do fator estabelecido e `verified_at` nos últimos 600 s (com a tolerância de 60 s à frente): só quem tem o aplicativo da dona produz essa linha. O `challenge` sem `verify`, que qualquer sessão faz, não conta;
- ou `auth.sessions` da sessão do claim `session_id`, com `aal` igual a `aal2` e `factor_id` igual ao fator estabelecido (a sessão que subiu de nível pelo fator do atacante tem o `factor_id` dele).

O `amr` continua como primeira conferência (a porta TypeScript e a mensagem), e a nova entra em `privado.reautenticacao_recente()` numa linha própria, com forma fixa para uma prova que a tire. O stub de `qa/banco/stubs.sql` ganha a tabela ou as colunas usadas; `teste.como_reautenticado` passa a gravar também a linha do desafio verificado (ou o `factor_id` da sessão); TAD nova: com F1 de 30 dias, `totp` de agora no `amr` e o último desafio verificado de F1 há 2 horas (o F2 do atacante já removido), recusa; uma prova própria tira só essa linha e espera exatamente essa TAD. O CT-D13 ganha: se o `verify` do `challengeAndVerify` grava `verified_at` em `auth.mfa_challenges` (ou o `factor_id` em `auth.sessions`) e a leitura pelo dono das migrações; sem a leitura, falha fechada, como a de `auth.mfa_factors`.

#### R0021-31 (média): as 24 horas atrasam, mas não detectam, e o resíduo escrito não confere

Evidência:

- Seção 9 (linha 318): "o próprio Auth encerra as outras sessões quando um fator é verificado (...): a dona perde a sessão". A frase de `types.d.ts:1382` está na documentação de `enroll` e não diz se alcança a sessão da dona em aal2 (a única outra frase do arquivo sobre o assunto, na linha 1244, é da verificação por código de recuperação, `@experimental`, e fala só das sessões aal1). O próprio CT-D13 (linha 369) põe a frase em dúvida, mas a seção 9 a usa como fato: fica a verificar, e não pode contar como detecção.
- A PEND-291 (`maior entre created_at e updated_at`) "fecha o resíduo", diz a spec. Não fecha o caminho mais simples: o atacante cadastra e verifica F2 já (dois verificados: a ação recusa com `mais_de_um`), espera 24 horas e então remove F1 da dona. F2 sobra sozinho, verificado há mais de 24 horas, e passa. A recusa com dois fatores só aparece para a dona se ela tentar uma ação da lista nessas 24 horas.
- Administradora sem fator (o caso padrão, com `instalacao.mfa_obrigatorio_papeis` vazio): o atacante cadastra o próprio fator em aal1, sem nada a remover, espera 24 horas e passa. A dona só descobre se abrir a TELA-007.
- A espera é viável: a sessão não tem limite (`sessions.timebox` e `inactivity_timeout` comentados em `supabase/config.jsonc`, linhas 336 a 340), e o atacante renova o token.
- A TAD11d aceita um fator não verificado ao lado do estabelecido, que é o caminho sem nenhum sinal; o fluxo legítimo nunca deixa um não verificado junto de um verificado: o "Começar" remove os não verificados antes de cadastrar, e quem tem fator verificado não cadastra outro (`lib/casos-de-uso/autenticacao/cadastrar-segundo-fator.ts`, linhas 58 a 67).
- O aviso que detectaria tudo isso, a PEND-292, está registrado para a "Fase 2" (`docs/00-controle/pendencias.md`, linha 230).

Correção proposta:

- O relógio das 24 horas passa a ser o da **última mudança no conjunto de fatores TOTP da pessoa** (fator criado, verificado ou removido), não o `created_at` do fator que sobrou. A remoção não deixa linha, então o horário precisa ser gravado: um gatilho em `auth.mfa_factors` (insert, update de `status`, delete) que grava a mudança numa tabela de `privado` (o precedente é `trg_auth_users_sincronizar_email` em `auth.users`, com a mesma ressalva do dono das migrações, a verificar); sem o gatilho no projeto, a etapa do tique compara o conjunto e grava a mudança, e a regra falha fechado enquanto o tique não rodou para a pessoa. Fixtures novas no bloco `fatores` (a remoção de outro fator há 1 hora recusa) e TAD própria.
- O aviso da PEND-292 vem para esta spec, antes do release: toda mudança no conjunto de fatores fora da TELA-007 sai por `privado.avisar_seguranca_da_conta` para a pessoa e para os outros administradores ativos, com trilha. É a única coisa que transforma as 24 horas em janela de reação.
- Fator não verificado ao lado do verificado recusa como `mais_de_um` (TAD11d muda para recusa) ou, se a Designer preferir não bloquear por isso, entra no aviso.
- A seção 9, a P-329, a PEND-291 e o CT-D13 deixam de afirmar que a dona perde a sessão; o resíduo escrito passa a ser "o atacante com a sessão viva por 24 horas, com a pessoa e os administradores avisados no começo". A sugestão de ligar `sessions.timebox` no projeto vai como pendência do RB ou da configuração, não como barreira desta spec.

#### R0021-32 (baixa): a lista de fixtures da regra do R0021-24 não confere com os arquivos

Evidência (spec, linha 247):

- `contas.sql` não chama `public.anonimizar_titular`: a linha 315 chama `privado.anonimizar_titular` como dono, fora da regra.
- Em `entrada.sql`, as chamadas da RPC da lista são as das linhas 256 (ENT05d) e 257 (ENT05e) e a da linha 300 (o segundo desbloqueio, que a ENT06c confere), mas a spec diz "ENT05d a ENT05f": a ENT05f chama `registrar_teto_do_segundo_fator`, que não está na lista, e a chamada da ENT06c ficou fora. Sem o auxiliar ali, a ENT06c falha no ensaio normal e muda a lista das Provas 38, 47 e 48.
- O lugar da reautenticação no invólucro de `public.anonimizar_titular` não está escrito. A condição depende dos papéis do titular, então a linha vem depois da leitura do perfil; se vier antes ou depois das recusas `22023` (confirmação errada, a si mesmo), `P0002` e `23514` (já anonimizado, registro aberto) muda o que as LGP09b a LGP09f esperam quando o titular for privilegiado. Hoje o titular delas (`saulo`) não é, e nada muda; a spec deve fixar a posição (proponho logo antes de `privado.anonimizar_titular`, depois de todas as recusas de entrada).

Correção: corrigir a lista (tirar `contas.sql`/`anonimizar_titular`, trocar "ENT05d a ENT05f" por "ENT05d, ENT05e e a chamada da ENT06c") e escrever a posição no invólucro.

#### R0021-33 (baixa): falta a recusa `28R02` por uma RPC no ensaio, e a falha de `listFactors` na Server Action

- Todas as TAD11 chamam `privado.exigir_reautenticacao()` direto. Nenhuma verificação prova que uma RPC da lista devolve `28R02` com o fator não estabelecido; a Prova 50 só pega isso pelas `28R01`. Proposta: uma TAD com uma RPC da migração 4 (por exemplo, `redefinir_mfa_usuario` de outra pessoa com dois fatores verificados e `totp` recente, em bloco que desfaz, `teste.erro(..., '28R02')`) nas listas das Provas 50 e 53. Não use `definir_papeis_usuario`: ela mora na migração 3, que as Provas 25 e 30 removem, e a TAD falharia nelas também.
- A spec não diz o que a Server Action faz quando `mfa.listFactors()` falha. Tratado como lista vazia, a pessoa recebe "cadastre a verificação em duas etapas", que é falso. Proposta: falha de `listFactors` dá `FalhaDeDependencia` e nada grava (o banco é a barreira; a mensagem é que fica errada), com caso no CT-D05.

#### R0021-34 (baixa): forma das linhas da Prova 53 e omissões do levantamento

- A Prova 53 apaga a linha que termina em `and privado.motivo_do_fator() = 'estabelecido'`. A spec precisa dizer que essa linha não leva `;` nem fecha parêntese (o fim do comando fica na linha seguinte), senão o `sed` não casa ou o SQL que sobra quebra. Com o R0021-30, a conferência nova também precisa de forma fixa.
- A lista das funções de `privado` "do tique, do gatilho do Auth ou do dono" (linha 201) omite `anonimizar_registro`, `concluir_pendencia_lgpd` e `reservar_pendencias_lgpd`, que gravam em `pendencias_lgpd_externas` (20261208100200) e que nenhuma função de `public` alcança. Não muda a classificação, só completa o texto que a implementação vai refazer.

#### R0021-35 (baixa, documentação): o estado do registro das premissas e o texto do controle

- A spec diz que P-325 em diante e PEND-291 em diante "vão propostas" e que "o registro fica com o controle" (linhas 387 e 418), mas `3f6aa5f` já as registrou em `docs/00-controle`. Trocar por "registradas pelo controle em 3f6aa5f".
- Em `docs/00-controle/registro-de-aprovacoes.md`, a linha do G5 ficou "Nenhum deploy feito Spec 0021: emenda..." sem ponto entre as frases; e, depois desta conferência, "aguarda a conferência" passa a "conferência reprovada, aguarda a emenda de R0021-30 e R0021-31".
- A P-329 e a PEND-291 mudam com o R0021-31.

#### R0021-36 (baixa): o filtro dos fatores fica fora da paridade

Evidência: `privado.motivo_do_fator_em` é definida "sobre o array dos fatores TOTP **verificados**" (linha 154), e o filtro de tipo e de situação mora na função que lê `auth.mfa_factors` (linha 155). Mas o bloco `fatores` do CT-D14 tem "um verificado e um não verificado", o CT-D05 tem "não verificado ignorado", e a porta TypeScript `motivoDoFator` recebe `listFactors().all`, com todos os tipos e situações (linha 141). Ou a fixture com o não verificado não serve à função SQL, ou cada porta filtra de um jeito, e o filtro (o que decide `mais_de_um` e o que o R0021-31 propõe mudar) fica fora da prova de paridade.

Correção: as duas funções puras recebem a lista crua, com `factor_type`, `status` e `created_at`, e filtram elas mesmas; `privado.motivo_do_fator()` passa todos os fatores da pessoa. As fixtures ganham um fator `phone` verificado e um TOTP com `status` desconhecido.

### 4. O que precisa entrar antes do G1

- R0021-30 e R0021-31 no texto da spec (RF-D20, RF-D23, seção 6, seção 9, CT-D13, CT-D14, TAD, provas, P-325, P-329, PEND-291 e PEND-292), em emenda curta que eu confiro.
- R0021-32 a R0021-36 como ajuste de texto na mesma emenda, ou como pendência com dono antes do código da parte afetada.
