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

## Conferência da segunda emenda

- Papel: revisor independente de segurança (R19). Não escrevi a spec, a correção, a emenda nem a segunda emenda, e não fiz as conferências anteriores. Não alterei a spec, o código nem `docs/00-controle`.
- Data: 16/12/2026.
- Objeto: a segunda emenda dos commits `d721dbf` e `c88a1ef` em `specs/0021-telas-de-pessoas-da-administracao.md` (`git diff 3716cab c88a1ef -- specs/`), que trata R0021-30 a R0021-36 e completa R0021-18 e R0021-24, e o registro do controle em `dff656a`.
- Método: a tabela de ataques da seção 9 refeita contra o código do GoTrue (`github.com/supabase/auth`, `master` no commit `9d6c7e7`, de 14/12/2026, lido por clone esparso de `internal/api`, `internal/models`, `internal/tokens` e `internal/conf`): `internal/models/amr.go` (`AddClaimToSession`), `sessions.go` (`CalculateAALAndAMR`, `UpdateAALAndAssociatedFactor`, `InvalidateSessionsWithAALLessThan`, `LogoutAllExceptMe`), `factor.go` (`DowngradeSessionsToAAL1`, `DeleteUnverifiedFactors`, `DeleteExpiredFactors`, `UpdateStatus`, `WriteChallengeToDatabase`), `user.go` (`UpdatePassword`), `internal/api/mfa.go` (`validateFactors`, `verifyTOTPFactor`, `UnenrollFactor`, `removeOrphanedRecoveryCodes`), `token.go` (`updateMFASessionAndClaims`), `user.go` (`UserUpdate`), `recovery_codes.go`, `admin.go` e `internal/tokens/service.go` (`RefreshTokenGrant`, `IssueRefreshToken`). Todas as chamadas a `AddClaimToSession`, `UpdateAALAndAssociatedFactor` e `DowngradeSessionsToAAL1` do repositório foram levantadas por `grep`. No FeedSM: `supabase/config.jsonc`, as migrações citadas abaixo, `qa/banco/provar-regressao.sh`, `entrada.sql`, `contas.sql`, `lgpd.sql`, `stubs.sql`, `app/` e `components/`. As Provas 53 a 56 foram simuladas linha a linha sobre o texto das funções da spec, verificação por verificação. `python3 scripts/docs/gerar-matriz-de-rastreabilidade.py` rodou sem mudar nada (256 requisitos). Nada foi executado contra Supabase ou Vercel reais; não rodei o ensaio (não há migração nova).

### 1. Veredito

**Aprovada com ressalvas, condicionada. O G1 ainda não abre**: abre com uma emenda curta de R0021-37 (alto) e R0021-38 e R0021-39 (médios), que eu confiro só nesses pontos, sem nova revisão completa. Os baixos R0021-40 a R0021-44 podem ir na mesma emenda ou como pendência com dono antes do código da parte afetada.

O principal: **não achei um quarto contorno da guarda**. A sessão viva prende a prova ao fator e à sessão, e o código do GoTrue confirma o que a emenda usa (seção 3 abaixo). O quarto contorno é **do sinal que sustenta o resíduo**: a própria sessão roubada, sem reautenticação, apaga o texto do e-mail de aviso trocando o modelo `aviso_conta_email`, e o aviso no app não tem tela. Com isso, na conta privilegiada sem fator (o caso padrão, linha 11 da tabela), o caminho de 24 horas fica silencioso, e o resíduo volta a ser o atraso sem detecção do R0021-31 (R0021-37). A reação escrita ao aviso também não tira quem tem o cookie, porque ele pode trocar a senha sem saber a atual (R0021-39), e o gatilho dentro da transação do Auth pode esperar trava e, por `statement_timeout`, recusar a operação do Auth, o contrário do que a spec promete (R0021-38).

| Gravidade | Achados novos |
| --- | --- |
| Crítica | 0 |
| Alta | 1 (R0021-37) |
| Média | 2 (R0021-38, R0021-39) |
| Baixa | 5 (R0021-40 a R0021-44) |

### 2. Situação de cada achado da conferência da emenda

| Achado | Situação | Conferência |
| --- | --- | --- |
| R0021-18 | resolvido | Completado por R0021-30 e R0021-31: o fator estabelecido passou a ser um fator só, pelo relógio do conjunto, e a prova do código passou a ser da sessão que chama. A regra conferida no código do GoTrue é a da seção 3 |
| R0021-24 | resolvido | Completado por R0021-32 (abaixo) |
| R0021-30 | resolvido | `privado.sessao_reautenticada()` lê `auth.sessions` pelo `session_id` do claim e exige `aal2`, `factor_id` de um TOTP verificado da pessoa e a linha `totp` de `auth.mfa_amr_claims` recente. No GoTrue, a linha do método só é gravada por `AddClaimToSession`, chamada só em `updateMFASessionAndClaims` (`token.go:391`, no `verify`) e em `IssueRefreshToken` (`tokens/service.go:939`, sessão nova, sempre `aal1` por `NewSession`); no `verify`, a linha do método e o `factor_id` da sessão são gravados na mesma transação (`token.go:391` e `:450`). O `refresh` não toca nenhuma das duas (`RefreshTokenGrant`). A remoção de um fator rebaixa as sessões com aquele `factor_id`, limpa o `factor_id` e apaga a linha do método (`factor.go:449` a `463`), também pela API de administração (`admin.go:683`) e pelos códigos de recuperação (`recovery_codes.go:498`). Com exatamente um fator, `factor_id` igual a ele e a linha `totp` recente só existem se a última verificação na própria sessão foi desse fator e recente (seção 3). Duas ressalvas de texto em R0021-41 e R0021-42 |
| R0021-31 | resolvido em parte | O relógio do conjunto (`privado.fatores_conhecidos`, gatilho, tique, falha fechada) está certo e as Provas 55 e 56 o provam. O aviso, que é o que transforma as 24 horas em detecção, é neutralizável pela própria sessão (R0021-37); o gatilho pode esperar trava e recusar a operação do Auth (R0021-38); a reação escrita não tira quem tem o cookie (R0021-39). A seção 9 não diz mais que a dona perde a sessão, como pedido: o `verify` apaga só as sessões abaixo de `aal2` (`mfa.go:799`) |
| R0021-32 | resolvido | Conferido: `contas.sql:315` chama `privado.anonimizar_titular` como dono; em `entrada.sql`, as chamadas das linhas 256 (ENT05d), 257 (ENT05e) e 300 (a da ENT06c) estão na lista, e a ENT05f (linha 292) chama `registrar_teto_do_segundo_fator`; em `lgpd.sql`, a chamada da linha 319 é da própria administradora e recusa com `22023` antes. A posição no invólucro (dentro do `if` dos papéis, logo antes de `v_res := privado.anonimizar_titular(`, 20261208100200, linha 846) fica depois de todas as recusas de entrada (linhas 821 a 843) e antes da `23514` do registro aberto (linha 848) |
| R0021-33 | resolvido | TAD15 por `redefinir_mfa_usuario` (migração 4), em bloco que desfaz, nas listas das Provas 50 e 53 e fora das 25 e 30; falha de `listFactors` ou do relógio vira `FalhaDeDependencia`, com critério de aceite e caso no CT-D05 |
| R0021-34 | resolvido | Forma das linhas fixada (sem `;`, `$$;` sozinho, texto único no arquivo e fora do cabeçalho); as três funções de `pendencias_lgpd_externas` na lista das sem sessão |
| R0021-35 | resolvido na spec, em parte no controle | A spec descreve o registro de `3f6aa5f`, e a linha do G5 ganhou o ponto. O controle não acompanhou todos os textos novos da segunda emenda (R0021-44) |
| R0021-36 | resolvido | As duas portas recebem a lista crua com `factor_type` e `status`; o bloco `fatores` tem o `phone`, a situação desconhecida, o item sem chave e o relógio |

Consistência interna conferida: as listas das Provas 50 e 53 a 56 são as mesmas na seção 6 e no CT-D09; CT-D08 cobre TAD01 a TAD15; as TAD em bloco que desfaz são exatamente os ataques por RPC (TAD08a a TAD08c, TAD09a a TAD09h, TAD09l, TAD09m, TAD15); P-330 a P-334 e PEND-294 e PEND-295 têm o mesmo conteúdo na spec e em `docs/00-controle` (`dff656a`), com as faltas do R0021-44.

### 3. A guarda contra a tabela de ataques

**Por que não há quarto contorno da guarda.** Para uma ação da lista passar na sessão S1, o banco exige, no mesmo comando (um instantâneo só, em `privado.reautenticacao_recente()`): exatamente um fator F na pessoa, TOTP verificado, com o conjunto parado há 24 horas; S1 em `aal2` com `factor_id = F`; a linha `totp` de S1 recente; e o `totp` recente no `amr`. No GoTrue, o `factor_id` de S1 só muda pelo `verify` (que grava junto a linha do método do fator verificado) ou pela remoção do fator (que o zera e apaga a linha). Então `factor_id = F` com a linha `totp` recente só acontece se o último `verify` em S1 foi de F e recente, o que pede o segredo de F. Se F é o fator da dona, quem tem o cookie não tem o segredo; se F é o dele, F é o único fator há 24 horas (linhas 9 e 11, o resíduo). Os sinais que quem tem o cookie produz sem o segredo (`challenge`, `refresh`, `enroll`, `verify` de outro fator, `unenroll`, `signOut`, `updateUser`) ou não mudam a sessão, ou a rebaixam, ou mudam o conjunto e zeram o relógio. Corridas: o `verify` concorrente na mesma sessão serializa na linha de `mfa_amr_claims` e na de `auth.sessions` (`FindSessionByID(..., true)`), e quem grava o método por último grava também o `factor_id`; a guarda lê fator, relógio e sessão num instantâneo só.

**Cada célula da tabela.** As linhas 1 a 9, 11, 12, 14, 15 e 17 conferem com o código. Ressalvas:

- Linha 10: o `verify` de qualquer fator apaga os fatores não verificados do mesmo tipo (`DeleteUnverifiedFactors`, `mfa.go:802`), e todo `enroll`, de qualquer pessoa, apaga os não verificados de todas as pessoas com mais de 5 minutos e sem desafio (`DeleteExpiredFactors`, `validateFactors`, `mfa.go:101`; `factor.go:500`). O F2 não verificado não fica "enquanto existir": sai no próximo código que a dona confirmar no login ou pela limpeza do Auth, e cada saída zera o relógio de novo. Quem tem o cookie repete o cadastro e mantém a dona bloqueada nas ações da lista enquanto a sessão viver (disponibilidade, com aviso a cada rajada). R0021-40.
- Linha 13: pelo código, o `verify` sobe o contador do token de renovação em 2 (`token.go:417`), e o token antigo de S1, usado fora dos 10 s de `refresh_token_reuse_interval`, encerra a sessão por reuso (`tokens/service.go`, "session is terminated due to refresh token reuse"). Quem tem só um token de acesso antigo de S1 (o XSS que levou o JWT uma vez) passa nas partes 1 e 2 depois da reconfirmação legítima da dona em S1 e é barrado **só pela parte 3** (o `amr` do JWT dele é antigo). A spec diz que a parte 3 "não prova nada sozinha" (linha 140) e nenhuma prova tira essa linha. R0021-41.
- Linha 16: incompleta. `updateUser` com senha nova, numa sessão em `aal2` (exigido quando a pessoa tem fator, `user.go:106`), não pede a senha atual (`require_current_password` comentado e `secure_password_change` falso em `supabase/config.jsonc`, linhas 268 a 271) e chama `UpdatePassword`, que **encerra todas as outras sessões da dona** (`LogoutAllExceptMe`, `models/user.go:519` a `525`), sem aviso do FeedSM (o `password_changed` do Auth está comentado). Quem tem o cookie fica com a senha. R0021-39.
- Linhas que faltam para a tabela ser fechada como a P-334 promete: token de renovação roubado sem o cookie (igual à linha 2, com a ressalva do reuso); sessão nova por senha vazada (nasce `aal1` por `NewSession`, sem `factor_id` nem linha `totp`; com fator verificado, o `enroll` pede `aal2`, `mfa.go:130`; sem fator, é a linha 11); `reauthenticate` (manda um código ao e-mail, não grava linha de método); link de recuperação (vai ao e-mail da dona); identidades (`enable_manual_linking` falso e nenhum provedor externo ligado, `config.jsonc:215` e `external`); fator `phone`, WebAuthn e códigos de recuperação (desligados no `config.jsonc`, linhas 357 a 381; os códigos são `false` por padrão em `internal/conf/configuration.go:179`; se ligados, o fator a mais recusa como `mais_de_um`, e o `verify` de um código põe o `factor_id` do fator de recuperação, que a sessão viva recusa); a remoção de fator pela API de administração (tique), que rebaixa as sessões e dispara o gatilho; e as operações da sessão **fora do Auth** que alcançam o sinal do resíduo (R0021-37). R0021-40.

**Renovação e `mfa_amr_claims.updated_at`.** O `refresh` não renova a linha: `RefreshTokenGrant` não chama `AddClaimToSession`, e o `amr` do JWT é calculado das linhas (`CalculateAALAndAMR`, `Timestamp: claim.UpdatedAt.Unix()`). Se uma versão futura do Auth renovasse a linha no `refresh`, a parte 2 passaria a aceitar qualquer sessão em `aal2` com `factor_id` do fator estabelecido depois de uma renovação, e o resíduo viraria permanente para a sessão roubada que a dona já subiu a `aal2`: é por isso que a sonda inversa do refresh no Auth falso e o item do CT-D13 são portão, e o RB precisa dizer que a conferência se refaz a cada versão do Auth (R0021-42). O horário da linha não é do banco, como diz a linha 167: é `time.Now()` do servidor do Auth (`amr.go:31`), gravado no banco; sem limite superior na guarda, um relógio do Auth adiantado alarga a janela (R0021-42).

### 4. O relógio do conjunto (RF-D25)

- Falha fechada sem o gatilho: certa. Sem linha ou com a impressão divergente, `privado.relogio_dos_fatores` dá nulo, `recente`, `28R02`. Sem o gatilho, a mudança de ida e volta entre duas passadas do tique deixa a impressão igual (ABA), e a barreira é a sessão viva, que, pelo código, rebaixa S1 na remoção (linha 7): confere.
- Carga inicial: certa no critério (o `updated_at` do TOTP só muda em `UpdateStatus`, `factor.go:427`; `UpdateFriendlyName` também grava `updated_at`, o que só deixa a carga mais estrita). A ordem não está escrita: se a carga roda antes do `create trigger` na mesma migração, uma operação do Auth que confirme entre a leitura e o gatilho fica sem registro; o efeito é a impressão divergente, falha fechada até o tique. Proponho escrever "gatilho antes da carga" (R0021-43).
- Corrida entre gatilho e guarda: sem contorno. O gatilho grava na transação do Auth, que confirma fator e relógio juntos; a guarda lê os dois num instantâneo. Duas operações concorrentes da mesma pessoa podem gravar a impressão de um instantâneo velho; o efeito é a divergência, falha fechada.
- Gatilho que nunca recusa: **não garantido** (R0021-38).
- Tique e gatilho divergentes: os dois gravam `mudou_em = now()` quando a impressão muda, então a divergência só atrasa (falha fechada), nunca adianta o relógio. O tique que regrava uma impressão de instantâneo velho por cima da do gatilho cria divergência até a passada seguinte; proponho `for update skip locked` na etapa, para ela não segurar a linha que o gatilho espera (R0021-38).

### 5. Provas 54 a 56 e TAD12 a TAD15

- Prova 53: sem as duas linhas, falham exatamente TAD11a, b, c (que passa a `28R01`, porque o `factor_id` é do não verificado), d, f, g, TAD13a a c e TAD15; TAD11e continua pelo `amr` e pela linha de 601 s; as TAD12 têm o fator estabelecido. Confere.
- Prova 54: sem a linha da sessão viva, as TAD12a a g (todas com o fator estabelecido e o `amr` de agora) passam a aceitar; nenhuma passa no vazio. TAD08 e TAD09 continuam pelo `amr` antigo das fixtures de ataque. Confere.
- Prova 55: com o relógio de 30 dias, falham TAD11b, TAD11f e TAD13a a c; as de mais de um fator e a sem verificado continuam recusando. A linha `           privado.relogio_dos_fatores(auth.uid()),` precisa ser casada com `^...$`, como os `sed` das Provas 38 a 49, porque `public.meu_relogio_de_fatores()` usa a mesma chamada no mesmo arquivo; com âncora, confere.
- Prova 56: sem o `create trigger`, TAD14a a f não acham os efeitos (todas com `count(*) > 0`), e TAD14g, do tique, continua. Confere.
- As provas antigas: Provas 25 e 30 não alcançam a migração 2 (o aviso novo não chama `avisar_seguranca_da_conta`); Provas 47 e 48 não alcançam o aviso novo, que só copia o modelo de 20261219100500; Prova 10 não alcança a trilha do gatilho (insere direto em `public.auditoria`); Prova 38 com ENT05a e ENT05b reautenticadas continua falhando exatamente ENT05a a ENT05c (simulado com `(select auth.uid())` no lugar da guarda, `provar-regressao.sh:871`). Confere.
- O ajuste de `entrada.sql:131`: necessário e certo. O insert está sob `\if :ent_tem_aviso`; com o gatilho, a dona ganharia um e-mail `conta.seguranca` `pendente` com `pessoa_afetada` dela (ENT03c conta exatamente um, linhas 164 a 167), e o e-mail novo ainda entraria na janela de `avisar_seguranca_da_conta`. Gravar com `session_replication_role` em `replica` e voltar a `origin` funciona como dono do ensaio (o stub não tem chave estrangeira que o `replica` desligaria).

### 6. Parecer sobre o resíduo aceito

O resíduo escrito é: quem tem o cookie, com a sessão viva, passa 24 horas depois de deixar o conjunto só com o fator dele (linha 9, verificar F2 e remover F1; linha 11, a conta sem fator), detectado pelo aviso à pessoa e aos administradores.

- **A detecção hoje não é confiável.** O e-mail sai pelo modelo `aviso_conta_email`, que a própria sessão roubada reescreve sem reautenticação (R0021-37); o aviso no app tem texto fixo, mas nenhuma tela mostra `notificacoes_app` (nenhum `.tsx` em `app/` ou `components/` as lê; o sino é da PEND-273) e a sessão da dona pode marcar as dela como lidas (`grant update (lida_em)`, `20261205120900`, linha 80). Na instalação com uma administradora só, ninguém mais recebe nada. A janela de 10 minutos, por outro lado, está certa: só conta e-mails deste aviso que não nasceram suprimidos, então o primeiro de cada rajada sempre sai, e quem tem o cookie não a consome antes (todo e-mail deste aviso é ele mesmo um aviso). O atacante não muda o endereço (`double_confirm_changes`).
- **A reação escrita não tira quem tem o cookie** (R0021-39): encerrar as sessões e redefinir o segundo fator deixa a senha que ele trocou; ele entra de novo em `aal1`, a conta sem fator aceita o cadastro dele, e o ciclo recomeça.
- **Parecer:** com R0021-37 e R0021-39 corrigidos (o e-mail de segurança com texto que a sessão não altera, e a reação completa no RB-15 com a senha), o resíduo é **aceitável para N3**: o caminho exige manter a sessão viva por mais de 24 horas, gera um e-mail que a pessoa e os outros administradores recebem no começo e que quem tem o cookie não suprime, e deixa trilha. Sem eles, **não é aceitável**: é o atraso sem detecção do R0021-31, agora silencioso também no caso padrão. Duas condições a mais, para antes do release e não do G1: a PEND-295 (limite de sessão) decidida, porque é ela que põe teto nas 24 horas para quem não troca a senha; e a PEND-294 decidida com a recomendação de MFA obrigatório para o administrador por padrão, porque a linha 11 (conta sem fator) é o caminho mais barato e o padrão de instalação.
- **A confirmação por link no e-mail antes de o conjunto novo valer** fecharia o resíduo de vez: quem tem o cookie não controla a caixa de correio (`double_confirm_changes`), e a impressão nova só passaria a contar depois do clique. O custo é um fluxo novo (token de confirmação por pessoa e impressão, tela de confirmação, expiração, e o cadastro legítimo pela TELA-007 passa a pedir o clique). Não a exijo para o G1 se R0021-37 e R0021-39 entrarem; recomendo registrá-la como alternativa na questão 4 da seção 14, para o Product Owner, se ele não quiser depender da leitura do e-mail.

### 7. Achados novos

#### R0021-37 (alta): o aviso que sustenta o resíduo é neutralizável pela própria sessão

Evidência:

- O e-mail do aviso novo sai pelo modelo `aviso_conta_email` (RF-D25, spec linha 183, "no modelo de `privado.avisar_desbloqueio_do_segundo_fator`", que lê o modelo em `20261219100500`, linhas 65 a 75, e só cai no texto de fábrica quando o assunto ou o corpo renderizados ficam vazios).
- `public.salvar_modelo_mensagem` (`20261214100100_cria_rpcs_de_notificacoes_e_saida.sql`, linhas 321 a 342; última definição) só exige `privado.entrar_na_administracao`: administrador ativo com MFA satisfeito, sem reautenticação, e MFA satisfeito em `aal1` quando a instalação não o exige do papel (o padrão). `privado.modelo_invalido` (`20261216100000`, linhas 52 a 95) não exige `{{aviso.titulo}}` nem `{{aviso.texto}}` em `aviso_conta_email` (só exige `link` nos `conta_*`). Assunto "FeedSM" e corpo "Mensagem automática do FeedSM." passam e esvaziam todos os avisos de segurança: este, o do desbloqueio e o de `avisar_seguranca_da_conta`.
- O aviso no app não tem tela (nenhum componente lê `notificacoes_app`) e a sessão marca `lida_em` das próprias.
- Caminho silencioso no padrão (conta privilegiada sem fator, `instalacao.mfa_obrigatorio_papeis` vazio): salvar o modelo neutro; cadastrar e verificar o próprio TOTP em `aal1` (permitido sem fator verificado, `mfa.go:130`); renovar o token por 24 horas; conceder `administrador` a uma conta própria; restaurar o modelo (`restaurar_modelo_mensagem`). Só fica a trilha, que ninguém é avisado de ler. Na linha 9, igual, com a dona perdendo o `aal2` quando F1 é removido.

Correção proposta: o e-mail dos avisos de segurança não depende de texto que a administração edita. Duas formas, a escolher na emenda:

- assunto e corpo fixos em `privado.avisar_mudanca_de_fatores` (como o aviso no app), sem ler `modelos_mensagem`; e a mesma regra registrada como pendência para `avisar_seguranca_da_conta` e para o aviso do desbloqueio (sem recriá-las nesta spec: as Provas 25, 30, 47 e 48 removem as migrações delas);
- ou `aviso_conta_email` passa a exigir `{{aviso.titulo}}` e `{{aviso.texto}}` nas duas portas da spec 0014 (`lib/dominio/notificacoes/modelos.ts` e `privado.modelo_invalido`, com fixture em `tests/fixtures/saida-casos.json`), o que vale também para o dono pelo gatilho `trg_modelos_mensagem_conferir`; R10: o modelo atual de fábrica já tem as duas, e a migração confere a linha gravada.

Nas duas, a tabela de ataques da seção 9 ganha as operações da sessão **fora do Auth** que alcançam o sinal (salvar e restaurar modelo, marcar como lida), com o resultado; TAD nova: com o modelo salvo pela administração sem as variáveis, o e-mail de `fatores_mudaram` sai com o texto do aviso; e o resíduo escrito na seção 9 e na P-329 deixa de contar o aviso no app como detecção enquanto não houver tela (PEND-273).

#### R0021-38 (média): o gatilho em `auth.mfa_factors` pode esperar trava e recusar a operação do Auth

Evidência:

- RF-D25 (spec linha 181): "O gatilho **nunca recusa a operação do Auth**", por blocos `exception when others`. Em PL/pgSQL, `others` não pega `query_canceled` (57014) nem `assert_failure`: um `statement_timeout` durante o gatilho cancela a operação do Auth (cadastro, `verify` do primeiro código, remoção).
- O aviso, "no modelo" do desbloqueio, trava a linha do perfil com `for update` para serializar duas chamadas (`20261219100500`, linha 55; spec linha 183: "ficam em série pela linha do perfil"). Dentro do gatilho, isso faz o `verify` e o `unenroll` do Auth **esperarem** qualquer transação que segure a linha de `public.perfis` da pessoa (uma RPC da administração sobre ela, a etapa do tique que avisa a mesma pessoa), com o `statement_timeout` do papel do Auth (a verificar) como único limite. O AGENTS.md já registra a regra para o limite de e-mail: trava no caminho de envio nunca espera (`pg_try_advisory_xact_lock` por até 1 s).
- A etapa `fatores` do tique grava a mesma linha de `privado.fatores_conhecidos` que o gatilho; sem `skip locked`, uma passada longa segura o `verify` do Auth.

Correção proposta: o gatilho só grava o relógio e a trilha (sem nenhuma trava além da própria linha de `privado.fatores_conhecidos`) e deixa `avisado_em` antes de `mudou_em`; o aviso sai pela etapa `fatores` do tique, que já é a rede escrita na spec (o atraso é de uma passada). Se o aviso continuar no gatilho, ele usa `for update nowait` ou `pg_try_advisory_xact_lock` sem espera, e, sem a trava, deixa para o tique. A etapa do tique lê com `for update skip locked`. A frase "nunca recusa" vira "não recusa por erro dele, e não espera trava", com o `statement_timeout` do papel do Auth no CT-D13. TAD14 ganha: com a linha do perfil travada por outra conexão (`dblink`, como LIM14 e PRV11, com `lock_timeout`), o insert em `auth.mfa_factors` termina e o aviso fica para o tique.

#### R0021-39 (média): quem tem o cookie troca a senha, derruba as outras sessões da dona e sobrevive à reação

Evidência:

- `supabase/config.jsonc`, linhas 268 a 271: `secure_password_change` falso e `require_current_password` comentado. No GoTrue, `UserUpdate` aceita a senha nova numa sessão em `aal2` sem a atual e sem código (`user.go:106`, `:154` a `:185`), e `UpdatePassword` chama `LogoutAllExceptMe` (`models/user.go:519` a `525`): as sessões da dona caem, a de quem tem o cookie fica. O FeedSM não avisa troca de senha (só há gatilho em `auth.users` para o e-mail, `trg_auth_users_sincronizar_email`), e o aviso do Auth (`password_changed`) está comentado.
- A tabela (linha 16) só diz que a senha nova dá login em `aal1`. O resíduo (spec linha 370) e o RB-15 (seção 12) mandam reagir com "encerrar as sessões e redefinir o segundo fator": depois disso, quem tem o cookie entra com a senha, a conta sem fator aceita o cadastro dele em `aal1`, e as 24 horas recomeçam, com a dona sem conseguir entrar (a senha dela não vale) e sem entender por quê.

Correção proposta: a linha 16 com o efeito real (as outras sessões caem; a senha fica com quem tem o cookie; sem aviso); a reação do resíduo e do RB-15 com a ordem completa: a dona redefine a senha pelo link do e-mail ("Esqueci minha senha"; a sessão de recuperação também chama `LogoutAllExceptMe`), outra administradora encerra as sessões e redefine o segundo fator, e a dona cadastra o fator antes de qualquer outra coisa. E uma pendência com dono, antes do release: ligar `require_current_password` (a sessão de recuperação fica isenta, `!session.IsRecovery()`), conferindo que `/trocar-senha` manda a senha atual e que o convite e o aceite não quebram (spec 0019), ou um aviso de troca de senha (gatilho em `auth.users` na coluna da senha, como o do e-mail, ou o `password_changed` do Auth).

#### R0021-40 (baixa): a tabela fechada tem células imprecisas e linhas faltando

Evidência: seção 3 acima. Linha 10 (spec linha 359): o F2 não verificado sai pelo próximo `verify` da dona (`DeleteUnverifiedFactors`, `mfa.go:802`) ou pela limpeza do Auth (`DeleteExpiredFactors`, em todo `enroll` de qualquer pessoa, 5 minutos sem desafio), não só pela redefinição; cada saída zera o relógio, e o cadastro repetido mantém a dona bloqueada. Faltam as linhas do token de renovação roubado, da sessão nova por senha vazada, de `reauthenticate`, do link de recuperação, das identidades, dos tipos de fator desligados (`phone`, WebAuthn, códigos de recuperação), da remoção pela API de administração e das operações fora do Auth (R0021-37).

Correção: corrigir a linha 10 (com o bloqueio repetido como efeito de disponibilidade aceito, sob o aviso) e acrescentar as linhas, cada uma com o resultado; o CT-D13 ganha a conferência de que os códigos de recuperação, o `phone` e o WebAuthn estão desligados no projeto.

#### R0021-41 (baixa): a parte 3 (o `amr`) é barreira e não tem prova

Evidência: spec linha 140 ("não prova nada sozinho") e seção 6 (nenhuma das Provas 50 a 56 tira a linha `select privado.reautenticacao_recente_em(auth.jwt() -> 'amr', now())`). Pela linha 13 da tabela, quem tem um token de acesso antigo de S1, sem o de renovação, passa nas partes 1 e 2 depois de a dona reconfirmar em S1, e só o `amr` antigo o barra. TAD10a só chama a função com a sessão viva válida, e uma sabotagem da linha passaria no ensaio.

Correção: reescrever a frase (a parte 3 barra o token de acesso antigo da mesma sessão); TAD nova com a sessão viva de agora e o `amr` de 2 horas atrás; Prova 57 que troca a primeira linha de `privado.reautenticacao_recente()` por `  select true` e espera exatamente TAD10a e a TAD nova; a linha da tabela fica com o resultado.

#### R0021-42 (baixa): o horário da linha `totp` vem do relógio do Auth e a guarda não tem limite superior

Evidência: `AddClaimToSession` grava `updated_at` com `time.Now()` do servidor do Auth (`internal/models/amr.go:31`); a spec diz "o horário é do banco do Auth, sem a tolerância à frente do JWT" (linha 167) e confere só `updated_at` depois de `now() - 600 s`.

Correção: `updated_at` entre `now() - 600 s` e `now() + 60 s` (fora disso, falso), a frase corrigida, uma fixture com a linha no futuro (TAD12h ou nova); e, no RB, que a sonda inversa do refresh e o comportamento de `AddClaimToSession` se conferem a cada versão do Auth.

#### R0021-43 (baixa): a ordem da carga inicial e do gatilho

Evidência: RF-D25 (spec linhas 181 e 185) não diz se o gatilho é criado antes ou depois da carga na migração 2. Com a carga antes, a operação do Auth que confirma entre a leitura e o `create trigger` não é registrada (falha fechada até o tique, sem aviso dessa mudança).

Correção: "o `create trigger` vem antes da carga inicial"; a carga usa `on conflict do nothing` para não sobrescrever a linha que o gatilho já gravou.

#### R0021-44 (baixa, documentação): o controle não acompanhou todos os textos novos

Evidência: a spec marca "(texto novo, segunda emenda)" em P-303, P-314, P-323, PEND-271, PEND-274, PEND-275 e PEND-293. Em `docs/00-controle/lacunas-e-premissas.md`, P-303, P-314 e P-323 (linhas 260, 271 e 280) só remetem à reconferência; em `pendencias.md`, PEND-271, 274 e 275 (linhas 235, 238 e 239) não falam da sessão viva, de `auth.mfa_amr_claims`, do gatilho nem das Provas 54 a 56, e a PEND-293 (linha 231) ainda diz "mais de um fator TOTP verificado", não "verificado ou não, de qualquer tipo" (P-333).

Correção (do controle): as mesmas remissões "texto revisto pela segunda emenda: vale a redação da spec 0021" nessas sete linhas, e a linha do G5 com esta conferência.

### 8. O que precisa entrar antes do G1

- R0021-37, R0021-38 e R0021-39 no texto da spec (RF-D25, seção 9: tabela, resíduos e reação; seção 12: RB-15; CT-D13; TAD14 e a TAD do modelo; P-329, P-332 e uma pendência da senha), em emenda curta que eu confiro só nesses pontos.
- R0021-40 a R0021-43 na mesma emenda ou como pendência com dono antes do código da migração 2; R0021-44 com o controle.

## Conferência da terceira emenda

- Papel: revisor independente de segurança (R19). Não escrevi a spec, nenhuma das emendas nem as conferências anteriores. Não alterei a spec, o código nem `docs/00-controle`.
- Data: 16/12/2026.
- Objeto: a terceira emenda dos commits `745085e` e `d38d05c` (`git diff 29adebb d38d05c -- specs/`), só nos pontos R0021-37 a R0021-43, e o registro do controle em `bdae009` (R0021-44) e `ecf6d74`.
- Método: cada afirmação nova da emenda conferida contra as migrações vigentes (`privado.email_conta_no_limite` de 20261217100100 e de 20261217100500, `privado.motivo_de_retencao_de_email` de 20261217100700, `privado.vigiar_limite_de_email` de 20261217100800, `privado.avisar_seguranca_da_conta` de 20261217101300, `public.reenviar_envio` de 20261217101200, `privado.cortar_sessoes` de 20261211100100, `privado.sincronizar_email_do_perfil` e `trg_auth_users_sincronizar_email` de 20261212100000 (seguem só `auth.users.email` já trocado, nunca a troca pendente), `privado.reservar_envios` de 20261206120000 e `lib/casos-de-uso/jobs/enviar.ts` (nenhum lê coluna que a sessão grava), `privado.canais_com_problema` (só marca o canal para a tela; o despacho não a lê), os grants de `perfis` (linhas 84 e 85: `telefone`, `nome_exibicao`, `foto_caminho`, `pagina_inicial`, `painel_inicial`, `portal_inicial_id`, `tema`, `densidade` e `fuso`, sem `email`) e de `notificacoes_app` de 20261205120900, os gatilhos de `public.auditoria` e de `public.fila_envios`, as travas consultivas de todas as migrações), contra `supabase/config.jsonc`, `qa/banco/provar-regressao.sh` (listas exatas das Provas 19 a 49), `lib/supabase/admin.ts` e `lib/casos-de-uso/jobs/`, e contra o mesmo clone do GoTrue da conferência anterior (`master`, `9d6c7e7`): `internal/api/user.go` (`UserUpdate`), `internal/api/token.go` (login por senha, `ReEncryptPassword`), `internal/api/auth.go`, `internal/models/user.go` (`Authenticate`, `ReEncryptPassword`, `HasMFAEnabled`, `ClearUnconfirmedPassword`) e `internal/models/factor.go`. As Provas 25, 54, 56, 57 e 58 foram simuladas sobre o texto da spec. `python3 scripts/docs/gerar-matriz-de-rastreabilidade.py` rodou sem mudar nada (256 requisitos). Nada foi executado contra Supabase ou Vercel reais; não rodei o ensaio (não há migração nova).

### 1. Veredito

**Aprovada com ressalvas, condicionada. O G1 da spec 0021 ainda não abre**: abre com uma correção de texto de R0021-45 e R0021-46 (médios), que eu confiro só nesses dois pontos. Os baixos R0021-47 a R0021-51 podem ir na mesma correção ou ficar como pendência com dono antes do código da migração 2 (o R0021-51 é do controle).

O principal: o que a conferência anterior pediu está no texto e confere com as migrações. O e-mail de texto fixo não lê `modelos_mensagem`; `conta.seguranca` é isento em `privado.email_conta_no_limite` (20261217100500, linha 33) e `privado.motivo_de_retencao_de_email` devolve nulo antes de `privado.travar_endereco_de_email` (20261217100700, linhas 26 a 31), então a linha nasce `pendente`; o destino é `perfis.email`, que a sessão não grava (o `grant update` de `perfis` não tem `email`) e que só muda pela troca confirmada nos dois endereços (`double_confirm_changes`; no GoTrue, usuário permanente sempre confirma a troca, `user.go:251` a `254`) ou por `trocar_email_usuario`, que está na lista quando a pessoa é privilegiada, também a própria; o nome saiu do texto. Os gatilhos só marcam e a trava é `pg_try_advisory_xact_lock` de duas partes, espaço que nenhuma trava do FeedSM usa (todas são de uma parte, `hashtextextended`). O `challenge` grava só `last_challenged_at` (`factor.go:401`) e não dispara o gatilho.

Os dois pontos que ainda seguram o G1 são da **reação** e da **janela**, os dois apoios do parecer sobre o resíduo:

- a ordem de reação escrita (a dona troca a senha pelo link primeiro) **não funciona nas linhas 9 e 11**, que são o resíduo: com um fator verificado na conta, o Auth exige `aal2` para trocar a senha, também na sessão de recuperação, e o fator verificado é o de quem tem o cookie (R0021-45);
- a janela conta `fila_envios.criado_em`, que `reenviar_envio` (administração, sem reautenticação) regrava para agora: com um destinatário cujo e-mail falha de forma persistente, a sessão roubada adia em laço o aviso de **todos** os destinatários da pessoa (R0021-46).

| Gravidade | Achados novos |
| --- | --- |
| Crítica | 0 |
| Alta | 0 |
| Média | 2 (R0021-45, R0021-46) |
| Baixa | 5 (R0021-47 a R0021-51) |

### 2. Situação de cada achado da conferência da segunda emenda

| Achado | Situação | Conferência |
| --- | --- | --- |
| R0021-37 | resolvido em parte | Texto fixo em `privado.avisar_seguranca_em_texto_fixo`, sem ler modelo (TAD14j); isenção e teto conferidos nas migrações (seção 1); destino e identificação da conta conferidos; marcar lida, regras, canais, alcance, limite por hora e nome de exibição não alcançam o e-mail (linhas 26 a 34 conferidas contra as migrações que gravam em `fila_envios`: a supressão só acontece por destinatário inativo, anonimizado ou de lote de demonstração, e `lote_demo_id` não tem grant para a sessão). Falta: a linha 31 diz que `reenviar_envio` não tem efeito, e ele adia a janela (R0021-46); o texto à pessoa manda usar "Esqueci minha senha" primeiro, o que falha nas linhas 9 e 11 (R0021-45) |
| R0021-38 | resolvido, com ressalvas baixas | Os gatilhos não travam `perfis`, não chamam aviso e não inserem em `fila_envios`; a trilha vai por insert direto em `public.auditoria`, que só tem gatilho de `update` e `delete` (`trg_auditoria_imutavel`) e chave por identidade (o insert não espera); o aviso saiu para o tique; idempotência por `id_evento` determinístico com `on conflict (id_evento, canal, destino)`, chave que já existe (usada por `avisar_seguranca_da_conta`), e o despacho usa a mesma tripla como chave de idempotência no provedor (`jobs/enviar.ts:61`). Ressalvas: a ordem entre o `for update skip locked` do tique e a trava consultiva não está escrita, e a TAD14l não pega uma implementação que espera (R0021-48); sem a trava, a marca da senha se perde, ao contrário da dos fatores (R0021-49) |
| R0021-39 | resolvido em parte | O gatilho em `auth.users` com `when (old.encrypted_password is distinct from new.encrypted_password)` está certo (o `update of` dispara mesmo sem mudança de valor). Aviso falso em login comum: pelo código, o login só regrava `encrypted_password` quando a cifragem do banco está ligada (`token.go:146` a `158`, `ReEncryptPassword`, uma vez por chave); a troca de custo do bcrypt fica só na memória (`models/user.go:557` a `565`, "don't bother"); `ClearUnconfirmedPassword` e `RemoveUnconfirmedIdentities` limpam a senha só de conta não confirmada. O "a verificar" do CT-D13 basta. A linha 16 está correta. A reação nova não é executável no resíduo (R0021-45) |
| R0021-40 | resolvido | Linha 10 corrigida e linhas 18 a 34 acrescentadas; conferidas contra o código (o `challenge` não dispara; o `refresh` com o token antigo encerra S1 por reuso). A reação citada na linha 10 herda o R0021-45 |
| R0021-41 | resolvido | Frase reescrita, TAD10c e Prova 57. Simulada: com `  select true` no lugar da primeira linha, a função fica `select true` seguida das duas linhas que começam por `and`, SQL válido; falham exatamente TAD10a (a sessão viva válida, só o `amr` fora) e TAD10c; TAD08 e TAD09 (sessão e `amr` antigos), TAD11e (601 s nos dois) e TAD12 (`amr` de agora) não mudam |
| R0021-42 | resolvido | Limite superior de 60 s, frase corrigida, TAD12i na Prova 54 (sem a linha da sessão viva, a TAD12i, com o fator estabelecido e o `amr` de agora, passa a aceitar: não passa no vazio; nas Provas 53 e 57 continua recusando pela sessão viva) |
| R0021-43 | resolvido | Gatilho antes da carga e `on conflict (usuario_id) do nothing`. Na mesma transação, o `create trigger` segura `ShareRowExclusiveLock` em `auth.mfa_factors` até o commit, então nenhuma operação do Auth confirma entre a carga e o gatilho: a ordem está certa. O efeito colateral da trava sobre o Auth está no R0021-50 |
| R0021-44 (controle) | feito em `bdae009`; repetido na terceira emenda | Ver R0021-51 |

Provas antigas: as Provas 10, 19, 30, 38, 47, 48, 50 e 53 a 56 não são mascaradas pela terceira emenda (o aviso novo não chama `avisar_seguranca_da_conta` nem o aviso do desbloqueio; a trilha não passa por `privado.registrar_auditoria`; sem o gatilho do limite, a TAD14k continua passando, então a Prova 19 não muda; as listas das Provas 54, 56, 57 e 58 conferem, salvo a TAD16d, R0021-47). A **Prova 25** muda: R0021-47.

### 3. Achados novos

#### R0021-45 (média): a reação do RB-15 não é executável nas linhas 9 e 11

Evidência:

- `internal/api/user.go:105` a `109`: `if user.HasMFAEnabled() && !session.IsAAL2()` recusa a troca de senha ("AAL2 session is required to update email or password when MFA is enabled"). `HasMFAEnabled` é "algum fator verificado" (`models/user.go:1067`). A sessão de recuperação só é isenta da senha atual (`!session.IsRecovery()`, `user.go:175`), **não** do `aal2`.
- Nas linhas 9 e 11 (o resíduo), o único fator verificado é o de quem tem o cookie. A dona abre o link de recuperação, a sessão nasce em `aal1`, e a troca de senha é recusada: ela não tem o código. O primeiro passo da reação escrita na linha 16, no resíduo (spec linha 401), na P-337, no RB-15 (seção 12) e nos textos fixos (spec linha 188: à pessoa, "use agora o 'Esqueci minha senha'"; aos administradores, "ela troca a senha pelo link do e-mail, e você encerra as sessões e redefine o segundo fator dela") falha justamente onde o resíduo foi aceito.
- Feita na outra ordem (outra administradora encerra as sessões e redefine o segundo fator, depois a dona troca a senha), ainda há corrida: se quem tem o cookie também trocou a senha (linha 16), ele entra de novo com ela em `aal1`, cadastra e verifica um fator (permitido sem fator verificado, `mfa.go:130`) antes da dona, e a recuperação dela volta a pedir `aal2`. `privado.cortar_sessoes` apaga `auth.sessions` (20261211100100, linha 102), mas não tira a senha.
- O que tira quem tem o cookie de fato é o banimento: com `banned_until`, o Auth recusa o token de acesso já emitido (`auth.go:64`, em `requireAuthentication`), o login (`token.go:120`) e a verificação de link (`verify.go:677`). `desativar_usuario` pede `banir` ao tique (`jobs/contas.ts:43`) e está na lista do RF-D20.

Correção proposta:

- Reação, na ordem, em todos os lugares citados (linhas 10 e 16, resíduo, P-337, RB-15, os dois textos fixos aos administradores e os dois à pessoa): (1) outra administradora **desativa** a conta (banimento e corte de sessões, pelo tique) e redefine o segundo fator (o tique remove os fatores); (2) reativa a conta e avisa a dona por outro canal; (3) a dona pede o link de recuperação logo em seguida, troca a senha (sem fator verificado, `aal1` basta) e cadastra o fator antes de qualquer outra coisa. Os textos à pessoa dizem "avise agora a administração", sem mandar trocar a senha antes; o da senha pode manter o "Esqueci minha senha" como segundo passo, com "se a tela pedir o código e você não tiver o aplicativo, avise a administração".
- A corrida entre (2) e (3) fica escrita como resíduo, com uma pendência para o release: uma ação "retomar a conta" que, com a conta banida, remove os fatores, troca a senha por uma aleatória pelo Auth Admin (`updateUserById` com `password`, a verificar no tipo do auth-js), corta as sessões, reativa e manda o link de recuperação, num pedido só do tique.
- CT-D13 ganha: a troca de senha na sessão de recuperação com fator verificado exige `aal2` no projeto; e o fluxo de recuperação da spec 0018 com fator verificado (a tela pede o código antes de gravar a senha?), a verificar.

#### R0021-46 (média): `reenviar_envio` regrava `criado_em` e adia a janela em laço

Evidência:

- A regra da janela (spec linha 187) conta "os e-mails desse aviso em `fila_envios` que não nasceram suprimidos" nos últimos 10 minutos, por `criado_em`, e, com **algum** destinatário na janela, não manda a nenhum deles e não marca a pessoa.
- `public.reenviar_envio` (20261217101200) só exige `privado.entrar_na_administracao` (sem reautenticação), aceita qualquer linha `falhou` ou `dead_letter`, de qualquer tipo (inclusive `conta.seguranca`), e grava `criado_em = now()` no e-mail ("conta como envio novo"). O conteúdo reenviado é o antigo.
- Com um destinatário da pessoa cujo e-mail falha de forma persistente (caixa extinta, endereço recusado pelo provedor, um administrador desligado e ainda ativo no FeedSM), a sessão roubada reenvia a linha `dead_letter` desse destinatário a cada menos de 10 minutos: ela volta a falhar, e a janela de todos os destinatários fica aberta. A dona e os outros administradores não recebem nada enquanto o laço durar. A linha 31 da tabela diz "nenhum" efeito, e a linha 32, que a primeira mudança depois de um aviso sempre sai: as duas deixam de valer.

Correção proposta: a janela não lê `fila_envios.criado_em`. O instante do último e-mail de cada aviso fica em `privado` (por exemplo, `ultimo_email_em` em `privado.fatores_conhecidos` e em `privado.senhas_trocadas`, gravado só pelo tique, na mesma transação do `avisado_em`), e a janela é "o último e-mail desta pessoa e deste aviso saiu há menos de 10 minutos". A sessão não alcança essas colunas. Linhas 31 e 32 corrigidas; TAD nova: com a linha anterior do aviso em `dead_letter` reenviada pelo administrador dentro da janela, a passada depois dos 10 minutos do e-mail anterior manda o aviso pendente.

#### R0021-47 (baixa): a Prova 25 passa a pegar a TAD14k, e a TAD16d não tem `count(*) > 0`

Evidência: a Prova 25 remove 20261217100500 (`provar-regressao.sh:819`); a definição que sobra de `privado.email_conta_no_limite` é a de 20261217100100 (linhas 17 a 26), que **não** isenta `conta.seguranca`. Com 20 e-mails não isentos na hora (a fixture da TAD14k), o aviso nasce `retida` e a TAD14k falha; a lista exata da Prova 25 (spec linha 283: LIM15a a LIM15c, LIM17a a LIM17c, TAD08a a TAD08c) não fecha, e a spec diz que as Provas 19, 25 e 30 não mudam as TAD14 (linha 268). A TAD16d está na lista da Prova 58, mas o texto não exige linha: "a segunda passada sem troca nova não avisa" e "um aviso de fatores não segura o de senha" passam no vazio sem o gatilho.

Correção: a lista da Prova 25 ganha pelo menos a TAD14k (é a prova de que o aviso novo depende da isenção; a migração 2 não recria `email_conta_no_limite`), e a implementação confere, sob a Prova 25, as outras TAD14 e TAD16 que esperam `pendente` (sem a 20261217100500, todo `conta.seguranca` volta a contar no limite da hora); a frase da linha 268 corrigida; a TAD16d com `count(*) > 0` na marca e no e-mail de senha que ela espera.

#### R0021-48 (baixa): o "nunca espera" não está fechado na ordem nem no teste

Evidência:

- Spec linha 184: "as linhas são lidas com `for update skip locked`, e cada pessoa passa antes pela mesma trava sem espera". Se o tique trava as linhas do lote com `for update` antes de tentar a trava consultiva de cada pessoa, um gatilho que pegou a trava consultiva espera a trava de linha no upsert até o fim da transação do lote: é a espera que o R0021-38 proíbe.
- A TAD14l mede o fim do insert pelo `lock_timeout` de 2 s. O erro do `lock_timeout` é `55P03` (`lock_not_available`), que `exception when others` **pega**: uma implementação com trava que espera chega ao `lock_timeout`, cai no bloco de exceção, não grava nada (a mesma divergência esperada) e o insert termina; a TAD14l passa. Só o `statement_timeout` (`57014`) reproduz o risco real. E a TAD14l segura a trava consultiva e a linha juntas, então não pega a ordem errada do item anterior.
- Nenhuma prova troca a trava sem espera por uma que espera (o precedente é a Prova 23 do limite de e-mail).

Correção: escrever que nenhuma função trava linha das duas tabelas sem segurar antes a trava consultiva da pessoa (o tique filtra por `pg_try_advisory_xact_lock` antes do `for update`, ou dispensa o `for update`); a TAD14l com `statement_timeout` curto na conexão que insere (sem `lock_timeout`), num caso com só a trava de linha presa e noutro com só a consultiva; Prova 59 que troca `pg_try_advisory_xact_lock` por `pg_advisory_xact_lock` na função do gatilho, com a linha em forma fixa, e espera exatamente a TAD14l.

#### R0021-49 (baixa): sem a trava, a troca de senha não deixa marca

Evidência: nos fatores, a falta da trava vira impressão divergente, e o tique a recupera. Na senha não há impressão: sem a trava, `privado.registrar_troca_de_senha` não grava nada, e a troca some. A trava da pessoa fica com o lote do tique enquanto a pessoa tem aviso pendente (o que a janela estende por até 10 minutos, com uma tomada por passada) ou com a transação do Auth de uma mudança de fator concorrente. Quem tem o cookie pode disparar as duas operações juntas. Não há caminho silencioso: quem segura a trava só existe quando há outro aviso da mesma pessoa a caminho; o que se perde é o e-mail de senha.

Correção: a marca da senha vira insert numa tabela só de acréscimo (`privado.trocas_de_senha`, chave por identidade, sem chave única por pessoa), que não espera e dispensa a trava; o tique consolida e avisa. TAD16 ganha o caso com a trava presa por outra conexão.

#### R0021-50 (baixa, para o código): a migração 2 trava `auth.users` e `auth.mfa_factors` até o commit

Evidência: `create trigger` toma `ShareRowExclusiveLock` na tabela e o segura até o fim da transação da migração; com a ordem da spec (linha 202: gatilhos, aviso, funções do tique e carga), todo login (que grava `auth.users`) e toda operação de fator esperam o resto da migração, e, se o `create trigger` esperar uma transação longa do Auth, as novas fazem fila atrás dele. O precedente (`trg_auth_users_sincronizar_email`, 20261212100000) tem o mesmo efeito, menor.

Correção: `set local lock_timeout` curto na migração 2 (falha e se repete em vez de enfileirar o Auth); o `create trigger` de `auth.users` por último, depois da carga; a ordem do R0021-43 (gatilho de fatores antes da carga) continua. Item no plano de implantação.

#### R0021-51 (baixa, documentação): o controle não acompanhou os textos novos da terceira emenda

Evidência: a spec marca "(texto novo, terceira emenda)" em P-329, P-331, P-332, P-334, PEND-271, PEND-274, PEND-275, PEND-292 e PEND-294. Em `docs/00-controle/lacunas-e-premissas.md`, as quatro premissas têm a remissão; em `pendencias.md`, nenhuma das cinco pendências tem (PEND-271 não fala dos textos fixos que a Designer confere; PEND-275 não tem os itens novos do CT-D13, o `statement_timeout`, o gatilho em `auth.users` e a regravação no login; PEND-292 ainda diz só "aviso quando o conjunto de fatores muda", sem o texto fixo, o tique e a janela que adia). A P-332 do controle cita `privado.avisar_mudanca_de_fatores`, nome que a emenda trocou. `ecf6d74` registrou P-335 a P-338 e PEND-296 a PEND-298 com o mesmo conteúdo da spec.

Correção (do controle): a remissão "texto revisto pela terceira emenda: vale a redação da spec 0021" nas cinco pendências e o nome da função na P-332.

### 4. O que precisa entrar antes do G1

- R0021-45 e R0021-46 no texto da spec (linhas 10, 16, 31 e 32 da tabela, resíduo, RF-D25 com a regra da janela e os textos fixos, RB-15, P-329, P-335, P-337, CT-D13, uma TAD da janela e a pendência da ação "retomar a conta"), conferidos por mim só nesses pontos.
- R0021-47 a R0021-50 na mesma correção ou como pendência com dono antes do código da migração 2; R0021-51 com o controle.

## Conferência da quarta emenda

- Papel: revisor independente de segurança (R19). Não escrevi a spec, nenhuma das emendas nem as conferências anteriores. Não alterei a spec, o código nem `docs/00-controle`.
- Data: 16/12/2026.
- Objeto: a quarta emenda dos commits `6ceed15` e `56968a4` (`git diff e6357b2 56968a4 -- specs/`), só nos pontos R0021-45 a R0021-50, e o registro do controle em `45f875d`.
- Método: a reação nova conferida contra as migrações vigentes (`public.desativar_usuario` de 20261216100200, `public.reativar_usuario` e `privado.cortar_sessoes` de 20261211100100, `public.redefinir_mfa_usuario`, `privado.reservar_pedidos_de_conta` e `privado.reservar_pendencias_contas` de 20261212100000, `privado.perfil_para_gravar`, a tabela e a política de leitura de `public.pendencias_contas` de 20261211100000), contra `lib/casos-de-uso/jobs/contas.ts` e `lib/supabase/admin.ts` (`banir`, `desbanir`, `removerFatores`), contra `lib/sessao.ts` e `decidirAcesso` (`lib/dominio/autenticacao.ts`) e `app/(acesso)/redefinir-senha/page.tsx`, e contra o mesmo clone do GoTrue (`master`, `9d6c7e7`): `internal/api/user.go` (linhas 105 a 109), `internal/api/mfa.go` (linhas 120 a 133), `internal/api/admin.go` (`adminUserUpdate`, linhas 196 a 399, com o banimento nas linhas 222 a 226 e 376 a 380, sem `Logout`, que só roda na remoção da conta, linha 643), `internal/models/user.go` (`Ban`, linhas 1049 a 1057) e `internal/tokens/service.go` (o `refresh` de usuário banido, linha 223). A janela conferida contra `public.reenviar_envio` (20261217101200), `app/api/interno/tique/route.ts` (só com o `CRON_SECRET`), `despacharAposCommit` (`lib/casos-de-uso/jobs/tique.ts`: só eventos e envios de uma tarefa, nunca a etapa `fatores`), os `execute format` de todas as migrações (só laços de criação de política e gatilho) e os privilégios padrão (`20261205120600`: só o schema `public`). O diff da emenda foi lido hunk a hunk (`git diff -U0 --word-diff`). As Provas 25, 59 e 60 e a TAD14n foram simuladas sobre o texto da spec; as listas e os preparos das Provas 21 a 30 conferidos em `qa/banco/provar-regressao.sh` (linhas 815 a 831 e 933 a 942), e as três cópias de `reenviar_envio` (20261217100100, 20261217100900 e 20261217101200) lidas para as Provas 22 e 29. `python3 scripts/docs/gerar-matriz-de-rastreabilidade.py` rodou sem mudar nada (256 requisitos). Nada foi executado contra Supabase ou Vercel reais; não rodei o ensaio (não há migração nova).

### 1. Veredito

**Aprovada com ressalvas. O G1 da spec 0021 abre: sim.** R0021-45 e R0021-46 estão resolvidos no texto e conferem com as migrações e com o GoTrue; R0021-47 a R0021-50 também. Os três achados novos são baixos e vão como pendências propostas para o código, sem condicionar o G1.

O principal:

- **A reação nova funciona nas linhas do resíduo.** `desativar_usuario` corta as sessões na hora (`privado.cortar_sessoes`: `perfis.sessoes_encerradas_em` e `delete from auth.sessions`) e grava `banir`; `redefinir_mfa_usuario` passa por `privado.perfil_para_gravar`, que só recusa perfil inexistente ou anonimizado, então aceita a conta desativada, corta de novo e grava `remover_fatores`; `privado.reservar_pedidos_de_conta` não filtra `perfis.ativo` (o `left join` só traz o e-mail), e `removerFatores` lista os fatores **na hora da entrega** e apaga todos, inclusive um que quem tem o cookie cadastrou depois da RPC; `reativar_usuario` grava `desbanir`. Com a conta banida, o GoTrue recusa o token já emitido (`auth.go:64`), o `refresh` (`tokens/service.go:223`), o login (`token.go:120`) e o link (`verify.go:677`). Sem fator verificado, a sessão de recuperação em `aal1` troca a senha (`user.go:105`: a recusa só vale com `HasMFAEnabled`) e cadastra fator (`mfa.go:130`: `aal2` só com fator verificado). Nas linhas 9 e 11 sem a linha 16, quem tem o cookie não conhece a senha e não volta: a reação fecha.
- **Nenhum passo pede reautenticação que a administradora que reage não tenha**: as três ações estão na lista do RF-D20 e pedem o fator estabelecido e o código recente **dela**, o que a spec diz; `redefinir_mfa_usuario` pede também `aal2` (`exigir_administrador_aal2`). Sem outra administradora nessas condições, o texto remete à PEND-293, cujo texto novo cobre a reação. A dona não usa a reautenticação: só o link de recuperação e o cadastro do fator, que não estão na lista.
- **A janela não pode ser movida por sessão.** `privado.janelas_de_aviso` é tabela nova em `privado`, sem grant; nenhuma função existente a conhece; nenhum `execute format` de migração recebe nome de tabela de quem chama; o tique só roda pela rota com o `CRON_SECRET`, e o despacho depois do commit (`despacharAposCommit`) não chama a etapa `fatores`. A única gravação é a do aviso, na mesma transação do e-mail: mover a janela exige mandar o e-mail, que é o sinal.
- **TAD14n e Prova 60 não passam no vazio**: sob a Prova 60, `reenviar_envio` grava `criado_em = now()` nas duas linhas (`canal = 'email'`, 20261217101200, linha 75), o `max(criado_em)` da troca fica em agora e a passada não manda a mudança pendente: a parte "um e-mail novo por destinatário, `count(*) > 0`" falha. Sem a prova, a janela recuada fecha e o e-mail sai. O reenvio só aceita destinatário ativo e com o mesmo e-mail (linhas 41 a 45), e a fixture usa dois administradores ativos: o reenvio não vira `suprimida`.

O que fica, baixo: o banimento não encerra sessões, e a sessão aberta com a senha antes de o tique entregar o `banir` sobrevive à reativação (R0021-52); nada prova que as quatro tabelas novas ficaram sem grant (R0021-53); o resumo da P-337 no controle ainda descreve a reação antiga (R0021-54).

| Gravidade | Achados novos |
| --- | --- |
| Crítica | 0 |
| Alta | 0 |
| Média | 0 |
| Baixa | 3 (R0021-52 a R0021-54) |

### 2. Situação de cada achado da conferência da terceira emenda

| Achado | Situação | Conferência |
| --- | --- | --- |
| R0021-45 (média) | resolvido | A ordem nova (desativar e redefinir, reativar quando o tique concluiu, a dona troca a senha pelo link e cadastra o fator) está nas linhas 10 e 16, no resíduo, na P-337, na PEND-293, nos textos fixos aos administradores e à pessoa (nenhum manda trocar a senha antes de avisar a administração; o de senha mantém o "Esqueci minha senha" como segundo passo, com "se a tela pedir o código, espere a administração") e no CT-D13 (a troca com fator verificado em `aal2` na sessão de recuperação, o fluxo da spec 0018 com fator e o banimento). Conferida nas migrações e no GoTrue (seção 1). A corrida residual está escrita (entre a reativação e a troca pela dona, com a senha que quem tem o cookie definiu na linha 16) e remetida à PEND-299, cuja ação faz a troca da senha por uma aleatória com a conta banida. Ressalva baixa: a corrida é maior do que a escrita, porque o banimento não encerra a sessão aberta antes dele (R0021-52) |
| R0021-46 (média) | resolvido | A janela lê `privado.janelas_de_aviso` pela linha fixa `  v_ultimo := privado.ultimo_email_de_aviso(p_afetado, p_aviso);`; a tabela é gravada só pelo aviso, que só o tique chama; as linhas 31 e 32 da tabela da seção 9 foram corrigidas e o efeito do reenvio na janela dos avisos antigos foi à PEND-296. TAD14n e Prova 60 conferidas (seção 1); a TAD14i e a TAD16d recuam as duas fontes e não mudam sob a Prova 60 |
| R0021-47 (baixa) | resolvido | A Prova 25 espera `LIM15a LIM15b LIM15c LIM17a LIM17b LIM17c TAD08a TAD08b TAD08c TAD14k`: sem 20261217100500, a cópia de `privado.email_conta_no_limite` que sobra (20261217100100) conta `conta.seguranca`, e a migração 2 não a recria. As outras TAD14 e TAD16 conferem `pendente` só no e-mail da pessoa afetada, com menos de 20 na hora, e contam os dos outros administradores em qualquer estado (a TAD14n não confere o estado depois do reenvio pelo mesmo motivo); a implementação confere rodando a prova. A TAD16d tem `count(*) > 0` na marca avisada, no e-mail da primeira passada e no de senha esperado |
| R0021-48 (baixa) | resolvido | Escrito que todo escritor das duas tabelas toma a trava da pessoa antes e que o tique a toma no `where` da leitura, antes do `for update skip locked` (TAD14m). A TAD14l usa `statement_timeout` de 2 s sem `lock_timeout` na conexão do teste, com a trava consultiva, a linha do relógio e a de `perfis` presas pela outra; a TAD16e faz o mesmo na senha. A Prova 59 troca a linha fixa dos dois gatilhos por `perform pg_advisory_xact_lock(...); v_trava := true;`, confere por `grep` que só as duas linhas mudaram e espera exatamente TAD14l e TAD16e, com o cancelamento pego por `exception when query_canceled` no bloco do teste (o PL/pgSQL aceita o nome explícito, que o `others` não pega), para não parar o ensaio |
| R0021-49 (baixa) | resolvido | Sem a trava, o gatilho da senha insere em `privado.trocas_de_senha_pendentes` (identidade, sem chave única nem estrangeira: o insert não espera); o tique consolida sob a trava da pessoa, apaga e avisa (TAD16e, P-340) |
| R0021-50 (baixa, código) | resolvido | `set local lock_timeout = '5s'` no início da migração 2, o gatilho de `auth.mfa_factors` antes da carga (R0021-43 mantido) e o de `auth.users` por último; o `--single-transaction` do ensaio confere, e o do `db push` ficou a verificar no CT-D13 |
| R0021-51 (controle) | feito em `5985c94` | Não reaberto |

Provas antigas, conferidas no que a emenda toca: a trilha nova não passa por `privado.registrar_auditoria` (Prova 10, que remove só a redação, 20261208100100); o aviso isento devolve nulo antes da trava do endereço (Provas 23, 24 e 28, que trocam só 20261217100600) e não depende do gatilho do limite (Prova 19); as Provas 21, 26 e 27 removem migrações (20261217100400, 20261217101100, 20261217101000) que a TAD14n e as TAD14 não chamam; sob as Provas 22 e 29 a TAD14n confere só o que as três cópias de `reenviar_envio` fazem (as três aceitam `falhou` e `dead_letter` e tiram a linha desses estados); a migração 2 não recria função de migração que uma prova remove; a Prova 25 ganhou só a TAD14k, que mora na migração 2, e a Prova 30 não muda. As listas das Provas 56 e 58 acompanharam a emenda (a 58 ganhou a TAD16e, que sem o gatilho não grava em `trocas_de_senha_pendentes`; a 56 deixa a TAD14l a TAD14n de fora, porque passam pelo tique), e o CT-D09 repete as listas das Provas 25, 58, 59 e 60. As Provas 38, 47 e 48 não são tocadas: a emenda não muda a relação do aviso novo com `avisar_desbloqueio_do_segundo_fator`.

### 3. Achados novos

#### R0021-52 (baixa, para o código e o RB-15): o banimento não encerra a sessão aberta antes dele

Evidência:

- `desativar_usuario` corta as sessões na transação da RPC e só grava `banir` em `pendencias_contas`; o banimento chega ao Auth na passada seguinte do tique.
- No GoTrue, o banimento só grava `banned_until` (`models/user.go:1049` a `1057`; `admin.go:376` a `380`, em `adminUserUpdate`, que não chama `Logout`); `models.Logout` só roda na remoção da conta (`admin.go:643`). O `refresh` recusa usuário banido só enquanto o banimento vale (`tokens/service.go:223`).
- Quem tem o cookie e conhece a senha (linha 16) entra de novo entre o corte e a entrega do `banir`. A sessão nova começou depois de `sessoes_encerradas_em` e passa por `privado.usuario_ativo()`; o `remover_fatores` a corta de novo só se a RPC vier depois do login. Ela sobrevive ao banimento, e `reativar_usuario` não corta sessões: depois da reativação, quem tem o cookie já está dentro, em `aal1`, sem fator verificado na conta, e cadastra o dele antes da dona, **sem precisar ganhar corrida nenhuma**.
- A spec diz que "o banimento fecha essa corrida enquanto os fatores são removidos": a frase está errada para a sessão aberta entre o corte e o banimento, e o controle decide se a corrige já no texto ou com o RB-15. A spec descreve o resíduo só entre a reativação e a troca pela dona. É a mesma classe de atacante (conhece a senha) cuja corrida já ficou aceita até a PEND-299, e um atacante automatizado já a venceria; por isso é baixa. Mas o RB-15 manual fica sem o passo que a fecha nesta parte.
- Também: o passo 2 diz "quando o tique concluiu os dois", e nenhuma tela desta spec mostra `pendencias_contas` (a administradora lê a tabela pela política `pendencias_contas_select`, mas não há leitura na TELA-203). Uma reativação antes de concluído o `remover_fatores` que falhou e voltou à fila deixa a conta ativa com o fator de quem tem o cookie (o `desbanir` pode ser entregue antes da nova tentativa).
- Observação, sem achado: no FeedSM, a conta com MFA exigido que abre o link de recuperação em `aal1` e sem fator vai antes ao cadastro do fator (`decidirAcesso`, `lib/dominio/autenticacao.ts:86`; `/redefinir-senha` não passa `aceitaAal1`), então o passo 3 sai na ordem "fator, depois senha". Se essa ordem também fecha (a volta a `/redefinir-senha` com o `recovery` do `amr` ainda dentro dos 15 minutos depois do `verify`, ou um link novo com a subida a `aal2` pelo fator recém-cadastrado) não foi percorrido aqui: a verificar no CT-D13, com o fluxo da spec 0018 que ele já lista.

Correção (pendência proposta, para o código da 0.20.0 e o RB-15): no passo 2, depois de o tique concluir o `banir` e o `remover_fatores` (o RB-15 diz onde a administradora confere a conclusão: a trilha ou a leitura de `pendencias_contas`), encerrar as sessões de novo (`encerrar_sessoes_usuario`, que aceita a conta desativada) e só então reativar; a frase do resíduo passa a dizer que a sessão aberta antes do banimento sobrevive a ele; a PEND-299 deixa explícito que o encerramento das sessões vem depois do banimento entregue. Alternativa no código: `reativar_usuario` corta as sessões ao reativar (cópia nova, com a reautenticação da migração 4).

#### R0021-53 (baixa, para o código): nada prova que as quatro tabelas novas ficaram sem grant

Evidência: o RF-D25 diz que `privado.fatores_conhecidos`, `privado.senhas_trocadas`, `privado.trocas_de_senha_pendentes` e `privado.janelas_de_aviso` ficam sem grant para `anon`, `authenticated` e `service_role`, e a R0021-46 depende disso (só o aviso grava a janela). A TAD14h confere só as funções. O schema `privado` tem `usage` para os três papéis (20261205120000, linha 54), e `service_role` ignora a RLS no Supabase: um grant por engano numa migração futura deixaria a chave secreta gravar a janela sem que nada falhasse. O ensaio só tem esse tipo de conferência para `privado.canais_com_problema` (`limites-e-regras.sql:128`).

Correção (pendência proposta): a TAD14h confere também `not has_table_privilege(<papel>, <tabela>, <privilégio>)` para as quatro tabelas, os três papéis e `select`, `insert`, `update` e `delete`.

#### R0021-54 (baixa, documentação do controle): o resumo da P-337 descreve a reação antiga

Evidência: `docs/00-controle/lacunas-e-premissas.md`, linha da P-337: "reação do RB-15 começa pela troca de senha da dona pelo link do e-mail", seguida da remissão "Texto revisto pela quarta emenda (...): vale a redação da spec 0021". A remissão segue o padrão aceito no R0021-51, mas aqui o resumo diz o contrário do texto vigente, e é justamente a ordem que falha no resíduo. As outras remissões (P-329, P-335, P-336, PEND-275, PEND-293, PEND-296) e as novas P-339, P-340 e PEND-299 conferem com a spec.

Correção (do controle): trocar o resumo da P-337 por "reação do RB-15: outra administradora desativa e redefine o segundo fator, reativa quando o tique concluiu, e só então a dona troca a senha pelo link", mantendo a remissão.

### 4. O que vai com o G1

- O G1 da spec 0021 abre com esta conferência; a decisão e o registro são do controle e do revisor humano do portão (R19, risco aceito R-004).
- R0021-52 e R0021-53 entram como pendências com dono antes do código da 0.20.0 (o RB-15 é escrito com o código); R0021-54 vai ao controle.
