# Revisão de segurança e de UX/acessibilidade: fase B da 0.20.0 (spec 0021)

Revisor: agente de segurança e de UX/acessibilidade do squad. Não participou da escrita da spec nem da implementação (R19). Data: 2026-12-18. Nível do projeto: N3 (P-001).

Base revisada: `git diff 4db121d 9acbd30`, a fase B da 0.20.0 (as telas, as Server Actions, os casos de uso, a etapa `fatores` do tique e os testes). Ela foi confrontada com:

- a spec aprovada `specs/0021-telas-de-pessoas-da-administracao.md`: RF-D, mensagens exatas, CT-D, critérios de aceite e desvios 10 a 22;
- as armadilhas de telas do AGENTS.md.

Nenhum comando rodou contra Supabase ou Vercel reais. O e2e roda contra o Supabase falso (`tests/e2e/supabase-falso.mjs` e `tests/e2e/administracao-falso.mjs`) e um Postgres 16 local temporário.

## 1. Resumo

O que foi lido por inteiro:

- **Ações e páginas:** `app/_acoes/administracao.ts`, `app/_acoes/autenticacao.ts` (as partes novas: `reconfirmar`, `reconfirmarSegundoFator`, `entrarDeNovoParaConfirmar`), `app/(acesso)/confirmar-segundo-fator/page.tsx` e as páginas, o layout e `_sessao.ts` de `app/administracao/`.
- **Casos de uso:** `lib/casos-de-uso/administracao/{reautenticacao,ficha,pessoas,importacao,telas}.ts`, `lib/casos-de-uso/lgpd/administracao.ts` e `lib/casos-de-uso/jobs/{fatores,tique}.ts`.
- **Dados e domínio:** `lib/dados/{administracao,autenticacao,contas,lgpd}.ts`, `lib/dominio/reautenticacao.ts` e `lib/dominio/administracao/{ficha,apresentacao}.ts`.
- **Componentes:** todos os de `components/administracao/` e os ajustes em `components/ui/`.
- **Estilo:** o diff de `app/globals.css`.
- **Testes:** `tests/unit/administracao-{reautenticacao,telas}.test.ts`, os casos novos de `tests/unit/autenticacao-acoes.test.ts` e `tests/unit/jobs-fatores.test.ts`, e `tests/e2e/administracao.e2e.mjs` com os falsos.

**Veredito: aprovada com ressalvas.** Nenhum achado permite a quem não é administrador ler ou mudar uma pessoa. Nenhum achado permite a uma administradora fazer uma ação privilegiada sem a reautenticação. A barreira de verdade continua no banco (fase A, `privado.exigir_reautenticacao`). A pré-conferência do servidor (540 s, fator estabelecido) só antecipa a recusa, e falha fechada quando a leitura dos fatores falha.

As ressalvas são de dois tipos:

1. **Duas médias, que quebram um critério de aceite ou a WCAG:**
   - o 404 da administração para quem não é administrador não é o mesmo da rota inexistente: o título e a casca do HTML revelam a rota (R020B-01);
   - o campo do código no diálogo de reautenticação perde o nome acessível fora do primeiro diálogo da página (R020B-02).
2. **Dez baixas:** comportamento do diálogo, mensagens que se perdem, estados vazios que escondem falhas, a etapa `fatores` e lacunas de teste não declaradas.

| Severidade | Quantidade |
| --- | --- |
| Alta | 0 |
| Média | 2 |
| Baixa | 10 |

## 2. O que foi rodado

| O quê | Resultado |
| --- | --- |
| `npm ci` | sem erro, 0 vulnerabilidades |
| `npm run lint && npm run typecheck && npm test` | os três passam; 89 arquivos, 1753 testes |
| `E2E_SO_ADMINISTRACAO=1 NODE_PATH=/opt/node22/lib/node_modules npm run test:e2e` | "343 verificações, 0 falha(s)", saída 0 |
| Sondas próprias no navegador do e2e (uma função a mais no fim de `tests/e2e/administracao.e2e.mjs`, desfeita depois; `E2E_SEM_BUILD=1`) | resultados nos achados R020B-01, R020B-02, R020B-03 e R020B-07 |
| Travessão (R17): `grep -P` nos 77 arquivos de `git diff --name-only 4db121d 9acbd30` que existem e neste parecer | nenhum |

## 3. O que foi conferido e está correto

- **Guardas.**
  - Toda página de `app/administracao/` começa por `sessaoDaAdministracao()`, que chama `exigirAdministracao` e dá 404 a quem não é administrador. Só depois vêm a leitura e o `ehUuid` do parâmetro, que dá `notFound()`.
  - Toda Server Action nova passa por `executar()`, que chama `entrar()` antes de qualquer `safeParse`. Isso vale para `salvarFichaDoUsuario`, `convidarUsuarioPelaTela`, as leituras do combobox e as ações do menu da linha.
  - `reconfirmarSegundoFator` usa `exigirSessao({ aceitaAal1: true })` e o mesmo caso de uso da confirmação, sem redirecionar.
  - Não há `loading.tsx` sob `app/administracao/`, o que mantém o 404 com status 404.
- **Papel e lote.** Nenhuma leitura de `app_metadata` ou `user_metadata`. O papel vem de `public.minha_autorizacao()` pela sessão.
- **Ids do formulário.**
  - O id da pessoa, o do convite, o do grupo e o do gestor são validados pelo esquema e conferidos de novo no servidor. A ficha é relida antes de decidir o que mudou (`lib/casos-de-uso/administracao/ficha.ts`).
  - A RLS e as RPCs `security definer` da fase A conferem o administrador.
  - Não há IDOR: nada que a pessoa escolhe no formulário dispensa a guarda do banco.
- **Pré-conferência e tradução.**
  - `conferirReautenticacao` exige o fator estabelecido e o `totp` do `amr` com até 540 s, e falha fechada quando `listarFatoresCrus` ou `lerRelogioDosFatores` falham (`FalhaDeDependencia`).
  - `refinarRecusa` traduz `28R01` em `codigo`. No `28R02`, relê o motivo e cai na mensagem genérica sem data quando a releitura falha.
  - `comReautenticacao` segue a tabela do RF-D20, ação por ação:
    - papéis: só quando um papel privilegiado muda;
    - convite e importação: só quando há papel privilegiado;
    - e-mail, desativar e reativar: só quando a pessoa alvo é privilegiada, com a ficha lida antes;
    - redefinir e desbloquear: sempre;
    - reenviar e liberar: o banco decide;
    - anonimizar: só `refinarRecusa`.
- **Gravação em três passos.**
  - A ficha decide o conflito de papéis antes do código e confere `ultimo_administrador` e o e-mail igual antes de exigir a reautenticação. Só depois grava dados, papéis e e-mail, parando na primeira falha.
  - A releitura pega a trava otimista (`atualizado_em`). O conflito na primeira gravação é mais estrito que o critério do CT-D04 ("só papéis com dados mudados por outra pessoa"), e é seguro.
- **Reenvio único.** `useAcaoReautenticada` reenvia uma vez depois do código certo. Um segundo `codigo` mostra "Não foi possível confirmar agora. Entre de novo para continuar." e não abre laço.
- **Laço de `reconfirmar=1`.** A página de confirmação no modo `reconfirmar` só desenha no GET:
  - sem fator, manda ao cadastro;
  - com `totp` de até 60 s, volta direto com `reconfirmado=1`;
  - senão, mostra o formulário e "Voltar sem confirmar".
  - Nenhum caminho redireciona de volta para ela mesma.
- **Redirecionamento aberto.**
  - `entrar` com `reconfirmar=1`, `verificarSegundoFator` e `entrarDeNovoParaConfirmar` passam pelo `destinoDeVolta` e pelo `destinoOuInicio`.
  - `tests/unit/autenticacao-acoes.test.ts` prova o ataque `//outro.exemplo` em `entrar`. A lacuna do e2e está em R020B-11.
- **CSRF.** Toda mudança é Server Action (POST com a conferência de Origin do Next). Nenhum GET grava, e os filtros são um `form` GET só de leitura.
- **Log.** Nenhum campo pessoal novo. Os eventos usam a lista fechada da SD-080.
- **CSP e tema.**
  - Nenhum atributo `style`, `next/image`, `next/font` ou script inline. O único `<img>` tem o `eslint-disable` explicado.
  - O e2e conta zero violações em todas as telas visitadas.
  - Nenhuma classe `sm:` nova (`tests/unit/telas-tema.test.ts` passa).
  - As classes novas de `app/globals.css` usam só variáveis do `@theme`.
- **Etapa `fatores`.**
  - `privado.conferir_fatores_conhecidos` e `privado.avisar_trocas_de_senha` estão em `FUNCOES_DA_CONEXAO_DIRETA`. O CT-H07 passa.
  - A etapa roda pela mesma conexão das contas e antes de `envios`, para o aviso sair na mesma passada.
- **Mensagens.** Os textos do diálogo, das recusas da reautenticação e das faixas de sucesso conferem com a seção 10 da spec (`lib/dominio/administracao/ficha.ts`, `components/administracao/reautenticacao.tsx`).
- **Foco no `h1`.** `components/administracao/moldura.tsx:63` monta o `FocoNoTitulo` do portal. Sem `loading.tsx` no segmento, a armadilha do título dentro do `Esqueleto` não se aplica. A prova no e2e falta (R020B-11).
- **`forbidden()`.** Não é usado na administração: a única recusa de acesso é o 404 (RF-D02). As recusas de reautenticação são estados da ação, não páginas.
- **Carregando.** A lista abre dois `Suspense` (`app/administracao/usuarios/page.tsx:49` e `:58`). O da tabela usa o `Esqueleto` com o rótulo visível "Carregando usuários" e a chave dos filtros, que refaz o esqueleto a cada filtro. A ficha e o convite não têm `Suspense`: a página espera a leitura inteira.
- **Diálogo.** `<dialog>` nativo com `showModal`, `aria-labelledby`, botão "Fechar" e a volta do foco à origem no `onClose`. O axe passa com o diálogo do formulário aberto.

## 4. Achados

### R020B-01 (média): o 404 da administração revela a rota pelo título e pela casca

**Evidência.**

- `app/administracao/usuarios/page.tsx:31`, `app/administracao/usuarios/[usuario]/page.tsx:24` e `app/administracao/usuarios/convidar/page.tsx:17` declaram `metadata` estático: "Usuários | Administração | FeedSM", "Usuário | Administração | FeedSM" e "Convidar usuário | Administração | FeedSM".
- A recusa sai de `sessaoDaAdministracao()`, chamada primeiro pelo layout (`app/administracao/layout.tsx:14`) e de novo pela página. O AGENTS.md já registra que o `notFound()` do layout sobe para a raiz.

O que foi observado para quem não é administrador (agente e auditora do falso), na lista e na ficha:

| Rota | Casca do HTML | Título | Tamanho |
| --- | --- | --- | --- |
| `/administracao/usuarios` e a ficha | `<html id="__next_error__">`, sem a marcação do not-found desenhada no servidor | o da página, no payload do RSC; no navegador, `document.title` é "Usuários \| Administração \| FeedSM" | 9676 bytes |
| `/administracao/rota-que-nao-existe` e a rota inexistente da raiz | `<html lang="pt-BR">` com a página "Página não encontrada" | "FeedSM" | 11430 bytes |

`/administracao/usuarios/convidar` não foi sondada. O mesmo resultado é inferido do mesmo padrão (metadata estático e a mesma guarda).

Nos dois casos o status é 404, o `h1` é "Página não encontrada" e não há violação de CSP. Mas a rota inexistente e a rota protegida diferem em duas coisas, e cada uma diz a quem não é administrador que a rota existe:

- **(a) O título.** É lido por leitor de tela, visível na aba e está no payload.
- **(b) A casca.** É `__next_error__` sem o not-found desenhado no servidor, contra a página completa. Basta um `curl` para ver a diferença, sem navegador.

Isso contraria o RF-D02, a RN-532 ("não revelar a rota") e o critério de aceite do mesmo corpo da rota inexistente.

**Por que o teste passa.** A sonda `sondaDoAdministracao404` (`tests/e2e/administracao.e2e.mjs:300-318`) calcula os corpos sem o nonce (`semNonce`, linha 311), mas não os compara. Ela só procura `/não encontrada/` em cada um (linha 318), e o texto aparece também dentro do payload do RSC.

**Correção proposta.**

1. **Título (a).** Trocar o `metadata` estático por `generateMetadata` que chame `sessaoDaAdministracao()` antes (o `React.cache` evita a segunda leitura), ou usar títulos neutros.
   - A documentação do Next instalado permite `notFound()` dentro de `generateMetadata` (`node_modules/next/dist/docs/app/api-reference/functions/generate-metadata.md`, linha 197).
   - Fica a verificar se o título passa a ser o da raiz nesse caminho.
2. **Casca (b).** Fazer a recusa sair como a rota inexistente.
   - Não conferi na documentação por que o `notFound()` lançado pelo layout do segmento sai na casca `__next_error__`. A causa está a verificar.
   - Caminhos possíveis: uma rota de captura dentro do segmento que reproduza a raiz; ou um `not-found.tsx` em `app/administracao/` que só valha se a recusa vier da página (com o layout sem lançar e só a página chamando `notFound()`). Medir com `curl` antes de escolher.
3. **Sonda.** Fazer a sonda comparar os corpos normalizados (sem nonce e sem ids de build) com os da rota inexistente da raiz, e conferir `document.title` no navegador para as três rotas e para os dois perfis sem acesso. Sem a correção (b), essa comparação continua falhando: é o que deve acontecer.

### R020B-02 (média): o campo do código fica sem nome acessível (id repetido)

**Evidência.**

- `components/administracao/reautenticacao.tsx:125-130` fixa `id="codigo-reconfirmacao"` no campo e `id="erro-codigo-reconfirmacao"` na mensagem.
- `useAcaoReautenticada` (linhas 80-87) desenha um `DialogoDeReconfirmacao` por chamada do hook, e o diálogo fica montado mesmo fechado.
- `components/administracao/menu-da-linha.tsx:32-33` chama o hook duas vezes por linha.
- A ficha chama o hook duas vezes: as ações do cartão em `components/administracao/ficha-do-usuario.tsx:78` e o formulário em `:171`.

O que foi medido no e2e:

- **Na lista:** 40 `input[name=codigo]` com o mesmo id. O primeiro recebe os 40 `label`, os outros nenhum.
- **Na ficha:** 2 campos, e o segundo fica sem `label`.
- **Com o diálogo de uma ação do cartão aberto** (desbloquear, `totp` envelhecido): o retrato da árvore de acessibilidade mostra um `textbox` sem nome. O `getByLabel('Código de verificação')` resolve para o campo do outro diálogo, escondido.

Quem usa leitor de tela ouve só "caixa de texto". A mensagem de erro também pode ser anunciada pelo `aria-describedby` do diálogo errado. Isso viola a WCAG 1.3.1, 4.1.2 e 3.3.2.

O e2e passa porque só exercita o diálogo do formulário da ficha, que por acaso é o primeiro do documento, e o da primeira linha da lista.

**Correção proposta.**

1. Gerar os ids com `useId()` dentro de `DialogoDeReconfirmacao`.
2. De preferência, desenhar um só diálogo por tela, com o hook guardando qual ação está pendente: evita 40 `<dialog>` na lista.
3. Acrescentar ao e2e o axe e o `getByRole('textbox', { name: 'Código de verificação' })` com o diálogo de uma ação do cartão aberto e com o de uma linha que não seja a primeira.

### R020B-03 (baixa): fechar o diálogo durante a confirmação não cancela a ação

**Evidência.** Em `components/administracao/reautenticacao.tsx:98-110`, `aoEnviar` chama `reconfirmarSegundoFator` e, no `ok`, chama `aoConfirmar()` (o `reenviar` do hook) sem conferir se o diálogo ainda está aberto. "Voltar" (linha 134), Esc e o botão "Fechar" continuam ativos enquanto `enviando`, e `aoFechar` (linha 84) só fecha e chama `desistir`.

**Observado.** No e2e, Esc logo depois de "Confirmar" no diálogo de "Desbloquear segundo fator" ainda desbloqueou o fator e mostrou "Segundo fator desbloqueado.". A pessoa desistiu e a ação privilegiada aconteceu.

Não abre nada além do que a administradora já podia fazer (ela digitou o código certo), por isso baixa. Mas contraria o que "Voltar" promete. Na ficha, `desistir` também desfaz a confirmação do papel (`confirmado.current = false`), e o reenvio sai mesmo assim com a confirmação lida antes.

**Correção proposta.**

1. Um contador de geração no hook (incrementado em `aoFechar`), conferido antes de `aoConfirmar()` e antes do `reenviar`.
2. Ou `disabled` em "Voltar" e "Fechar" e `preventDefault` no `cancel` do `<dialog>` enquanto `enviando`.
3. Um teste unitário do hook para "fechar durante o envio não reenvia".

### R020B-04 (baixa): o diálogo reabre com o código e o erro da vez anterior

**Evidência.** Em `components/administracao/reautenticacao.tsx:93-130`, o estado `erro` e o valor do campo (não controlado) vivem no `DialogoDeReconfirmacao`, que continua montado com o diálogo fechado. Só `erroFinal` é limpo em `aoFechar` (linha 84).

Na segunda ação que pede o código, o diálogo abre com o código antigo (já gasto) no campo e com "Código incorreto..." ligado ao campo por `aria-describedby` e `aria-invalid`, antes de a pessoa digitar.

**Correção proposta.** Limpar `erro` e o campo quando `aberto` passa a `true` (um `useEffect` em `aberto`), ou montar o conteúdo do diálogo só aberto (`key` que muda a cada abertura).

### R020B-05 (baixa): o combobox do gestor apaga o gestor sem aviso

**Evidência.**

- `components/administracao/combobox-de-pessoa.tsx:87` apaga a escolha quando o texto muda.
- `:91`: o erro "Escolha uma pessoa da lista." só aparece no `blur`.
- `:104`: o campo escondido vai vazio quando não há escolha.
- `components/administracao/ficha-do-usuario.tsx:210-216`: `aoEnviar` não confere o combobox.

Se a pessoa digita um nome e salva com Enter, sem escolher da lista e sem sair do campo, o formulário vai com `gestorId` vazio e o servidor grava "sem gestor". A faixa diz "Dados salvos.".

A busca que falha (`listarUsuarios` sem `ok`, linha 42) anuncia "0 pessoas encontradas" (linha 46), em vez de um erro.

**Correção proposta.**

1. Em `aoEnviar`, recusar o envio quando há texto sem escolha, com o erro no campo e o foco nele, como a seção 10 da spec manda para os erros de campo.
2. Na falha da busca, anunciar "Não foi possível buscar agora." no `aria-live`.
3. Teste unitário dos dois casos.

### R020B-06 (baixa): a resposta parcial da ficha some se a pessoa desiste do código

**Evidência.** Em `components/administracao/ficha-do-usuario.tsx:184-185`, quando a ficha grava os dados e os papéis pedem o código, `aoTerminar(null)` apaga a faixa. Só o diálogo do código aparece.

Se a pessoa clica "Voltar", nenhuma mensagem diz que os dados foram salvos e os papéis não. A mensagem "Os dados foram salvos. Os papéis não..." da resposta parcial (`v.aviso`) se perde, e o formulário continua marcado como sujo, com os dados já gravados. O mesmo acontece se o reenvio dá "Não foi possível confirmar agora.": o `terminar` do hook roda (`reautenticacao.tsx:54`), mas a faixa recebe `null`.

**Correção proposta.**

1. Guardar `v.aviso` da resposta parcial e mostrá-lo (tom de alerta) quando o diálogo fecha sem o reenvio bem-sucedido, no `aoDesistir` e no erro final.
2. Atualizar a base de `serializar` com os dados que já foram gravados.

### R020B-07 (baixa): "Convite cancelado." e "Convite reenviado." se perdem na lista

**Evidência.** Em `components/administracao/menu-da-linha.tsx:28-33`, a mensagem de sucesso é estado do `MenuDaLinha`, e logo depois vem `router.refresh()`. Quando o convite cancelado sai da lista, a linha desmonta e a faixa vai junto.

**Observado.** Depois de "Cancelar convite" da Helena, 0 faixas na tela, e a lista mostra o estado vazio. Nada anuncia ao leitor de tela que a ação deu certo. O reenvio mantém a linha, mas o mesmo risco vale se a ordenação mudar.

**Correção proposta.** Subir a mensagem para a página (um contexto da lista ou o `guardarAviso` do desvio 14), fora da linha. Pôr o foco no `h1` ou na faixa depois do `refresh`. Acrescentar ao e2e o cancelamento pelo menu.

### R020B-08 (baixa): falhas de leitura viram estados vazios

**Evidência.**

- `lib/casos-de-uso/administracao/telas.ts:23-26`: `gruposParaATela` troca a falha de `listarGrupos` por `[]`. Na ficha, o cartão de grupos mostra "Nenhum" e esconde "Adicionar", como se a pessoa não tivesse grupo. No filtro, o "Grupo" fica só com "Todos".
- `telas.ts:48-55`: `lerPaginaDaLista` lê `contarPessoasPorEstado` junto com a lista e devolve a falha dela como falha da página inteira. Mas a página não usa essas `contagens`: lê as próprias em `app/administracao/usuarios/page.tsx:66`, com `catch`. Uma falha da contagem derruba a lista sem necessidade, e a leitura é feita duas vezes.

**Correção proposta.**

1. Na ficha, distinguir "sem grupo" de "não foi possível carregar os grupos" (a `Faixa` de erro do cartão, como nos outros estados de erro da spec).
2. Tirar a contagem de `lerPaginaDaLista`, ou usar a dela na página e retirar a segunda leitura.

### R020B-09 (baixa): a etapa `fatores` tem pontos frágeis

**Evidência.**

- `lib/casos-de-uso/jobs/fatores.ts:23-24`: `avisarTrocasDeSenha` só roda se `conferirFatoresConhecidos` não lançar. Uma falha persistente na primeira (um fator com dado inesperado) para também os avisos de troca de senha em todas as passadas.
- `lib/dados/contas.ts:116-119`: `contagem` transforma qualquer forma inesperada da resposta em zeros, sem log. Uma mudança no retorno das funções passa como "nada a fazer".
- `processarFatores` não recebe o prazo do tique, ao contrário das outras etapas que devolvem trabalho. As funções do banco usam `for update skip locked` e lote, então o risco é só atrasar `envios`.

**Correção proposta.**

1. Rodar as duas funções de forma independente (cada uma no seu `try`, com a falha registrada no log e na contagem).
2. Validar a resposta com um esquema estrito e cair em falha de dependência na forma inesperada, como as outras leituras.
3. Passar o prazo, ou registrar por que não precisa.

### R020B-10 (baixa): detalhes de anúncio e navegação

**Evidência.**

- **Faixa montada com o texto.** `components/administracao/mensagem-da-acao.tsx:13-24` monta a `Faixa` (`role="status"` ou `alert`, `components/ui/faixa.tsx:13`) já com o texto dentro. Uma região viva inserida com o conteúdo pronto nem sempre é anunciada (NVDA e VoiceOver variam), e a troca de uma faixa por outra do mesmo tom reusa o nó.
- **`aria-current` fixo.** `components/administracao/moldura.tsx:33` e `:53` põem `aria-current="page"` fixo em "Usuários" também na ficha e no convite. O leitor de tela anuncia "página atual" num link que leva a outra página.
- **Menu aberto no Tab.** O menu da linha (`menu-da-linha.tsx`) fecha com Esc e com clique fora, mas continua aberto quando o foco sai com Tab.

**Correção proposta.**

1. Manter a região viva sempre montada (vazia) e trocar só o texto.
2. Usar `aria-current="page"` só na lista, e `aria-current="true"` (ou nada) nas subpáginas.
3. Fechar o menu no `focusout` que sai do contêiner.

### R020B-11 (baixa): lacunas de teste não declaradas no desvio 21

**Evidência.** O desvio 21 lista o que fica fora do e2e. Também não são exercitados, sem registro:

**No e2e:**

- "Desativar" com a confirmação e o texto "2 sessões abertas serão encerradas.";
- "Cancelar convite" pelo menu da linha;
- a "sonda inversa" da spec: a renovação do token não renova o `totp`, então a reautenticação volta a pedir o código depois de 540 s mesmo com a sessão renovada;
- o plano B (`entrarDeNovoParaConfirmar`), coberto só no unitário;
- o foco no `h1` na troca de rota da administração: `focoNoTitulo` é recebido em `tests/e2e/administracao.e2e.mjs:25` e nunca é usado (o componente está montado, ver a seção 3; falta só a prova);
- os redirecionamentos novos (`reconfirmar=1`, `reconfirmado=1`) na `sondaDaVolta`, que a armadilha do AGENTS.md pede para todo ataque novo de volta.

**No unitário:** a falha de `listFactors` no caminho de `salvarFichaDoUsuario`. Só `redefinirMfa` prova a falha fechada da pré-conferência.

A sonda do 404 também não compara os corpos (R020B-01) e o e2e não abre o diálogo de uma ação do cartão com o axe (R020B-02). Foi por essas lacunas que os dois achados médios passaram.

**Correção proposta.** Acrescentar os casos acima, ou registrá-los no desvio 21 com a pendência correspondente.

### R020B-12 (baixa): "Entre de novo" sem ação para entrar de novo

**Evidência.** Em `components/administracao/reautenticacao.tsx:113-118`, o estado final mostra "Não foi possível confirmar agora. Entre de novo para continuar." com um só botão, "Voltar". A ação `entrarDeNovoParaConfirmar` (plano B, `app/_acoes/autenticacao.ts`) existe e está testada, mas nenhuma tela a usa. A mensagem pede uma ação que a pessoa não tem como fazer dali.

A reserva `?reconfirmar=1` (linha 96) existe no diálogo comum, mas não neste estado.

**Correção proposta.** Pôr no estado final o botão "Entrar de novo" (formulário com `entrarDeNovoParaConfirmar` e a volta) ou o link para a reserva `confirmar-segundo-fator?reconfirmar=1`, conforme a seção 10 da spec. Ou registrar no desvio que o plano B fica só no servidor.

## 5. Observações sem achado

- **`reconfirmarSegundoFator` aceita aal1.** Está correto: a sessão que precisa reconfirmar é aal2, e a ação não redireciona. Ela só gasta as mesmas chaves de limite `segundo_fator:<usuario>` e `segundo_fator_dia` da TELA-008, então não abre um caminho de força bruta próprio.
- **O conflito na primeira gravação.** O CT-D04 encena "só papéis com dados mudados por outra pessoa" como mudança entre a leitura e a releitura. O código recusa já na primeira gravação. É mais estrito que o critério e seguro. Vale alinhar o texto do CT na spec.
- **A janela de 540 s.** Os 60 s de folga em relação aos 600 s do banco fazem a pré-conferência pedir o código um pouco antes. Nada passa no servidor que o banco recusaria pela idade.

## 6. Recomendação

Corrigir R020B-01 e R020B-02 antes do release da 0.20.0. Os dois quebram um critério de aceite da spec e a WCAG que o projeto promete. O R020B-02 tem correção local (`useId`). O R020B-01 tem correção local no título, mas a casca pede a investigação marcada "a verificar". Os dois precisam de testes novos no e2e.

R020B-03 é baixa só porque a administradora já tinha digitado o código certo: no e2e, a ação privilegiada correu depois de ela desistir. R020B-03, R020B-05 e R020B-06 mudam o que a pessoa acredita ter acontecido numa ação de administração. Também convém corrigi-los antes do release, ou registrá-los como pendência com prazo.

Os demais podem ir para a próxima versão, com R020B-11 registrado no desvio 21 enquanto os testes não existem.
