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
