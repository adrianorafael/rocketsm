# Reconferência da 0.20.1 (correções das revisões da 0.20.0)

Revisor: agente de segurança, arquitetura e acessibilidade do squad, sem participação na escrita da spec 0021, da 0.20.0 nem das correções (R19). Faz também os papéis de Arquiteto e de Security Champion pedidos para o desvio 23. Data: 2026-12-18. Nível do projeto: N3 (P-001).

Base: `git diff 948ff41 a12c273` (sem `docs/00-controle`), com:

- o banco: `docs/09-seguranca/revisao-0.20.0-banco.md` (R020A-01 a R020A-06), corrigidos em `e88c2de` (migrações `20261221100000` e `20261221100100`, TAD09p, TAD12j, TAD14l e TAD16e com duração, TAD17 a TAD19, Provas 61 a 63 e ajustes nas Provas 54, 56, 58, 59 e 60);
- as telas: `docs/09-seguranca/revisao-0.20.0-telas.md` (R020B-01 a R020B-12), corrigidos em `6c2f32b`, `d48e663`, `30089be` e `6161177` (desvios 23 a 31 da spec `specs/0021-telas-de-pessoas-da-administracao.md`; o 32 é o R020A-06);
- o merge `9472eb6` (conflitos em `AGENTS.md` e `CHANGELOG.md`).

Nada rodou contra Supabase ou Vercel reais. O banco roda num Postgres 16 local (`qa/banco/rodar.sh`, stubs do Auth); as telas, contra o Supabase falso do e2e e um `next start` local.

## 1. Veredito

**Aprovada com ressalvas.** Os doze achados das telas e os seis do banco estão corrigidos: dezessete por inteiro, e o R020B-01 em parte. Nenhuma correção abriu caminho para quem não administra ler ou mudar uma pessoa. Nenhuma abriu caminho para uma ação privilegiada sem o código, nem fez um gatilho do Auth esperar.

A ressalva que pesa é o **R0201-01 (média)**. O 404 de quem não administra continua com a casca de erro numa forma de URL: o caminho da ficha terminado em `.png`, `.svg` e afins. O `matcher` do `proxy.ts` pula esses caminhos, então o item 6 do proxy nunca roda neles. A correção é de uma linha, com um caso novo na sonda do e2e.

As demais ressalvas são baixas, na maior parte de documentação.

**Portão de release.** A 0.20.1 pode seguir para o portão depois de corrigir o R0201-01, ou com ele registrado como risco aceito pelo revisor humano. O portão continua dependendo do CT-D13 num projeto real e do revisor humano (R-004). Os baixos podem ir junto com a correção ou para a próxima versão.

| Severidade | Achados novos |
| --- | --- |
| Alta | 0 |
| Média | 1 |
| Baixa | 4 |

## 2. O que foi rodado

| O quê | Resultado |
| --- | --- |
| `npm ci` | sem erro, 0 vulnerabilidades |
| `npm run lint && npm run typecheck && npm test` | os três passam; 91 arquivos, 1780 testes |
| `npm run db:ensaio` | `TOTAL=2440 PASSOU=2440 FALHOU=0` |
| `NODE_PATH=/opt/node22/lib/node_modules npm run test:e2e` (completo, com build) | "2297 verificações, 0 falha(s)", saída 0 |
| Provas 54, 56, 58, 59, 60, 61, 62 e 63 (`provar_sem`, uma a uma, sem nada rodando junto) | as oito passam, cada uma com exatamente a lista esperada |
| Sabotagens próprias, com o ensaio inteiro (seção 5) | B, C e L derrubam exatamente o que deviam |
| Sondas próprias contra o build do e2e (seção 4) | resultados nos itens 4.1 a 4.6 e no R0201-01 |
| Travessão (R17) nos arquivos do diff e neste parecer | nenhum |

As Provas 1 a 53 não rodaram nesta reconferência: a 0.20.1 não toca as migrações delas. As que mudaram de lista ou de preparo (54, 56, 58, 59 e 60) rodaram.

As sondas foram scripts fora do repositório. Cada uma sobe o Supabase falso e o `next start` do build do e2e, e manda pedidos HTTP crus, sem normalizar o caminho. Uma delas põe um repassador entre o app e o falso, para derrubar as N próximas chamadas de `minha_autorizacao`.

## 3. Parecer sobre o desvio 23 (o 404 da administração sai do proxy)

O desvio muda a convenção do AGENTS.md, "o proxy não barra nada". Para as requisições de `/administracao` com sessão, o `proxy.ts` passa a ler `minha_autorizacao()`. Quando a decisão é `nao_encontrado`, ele grava a trilha e reescreve para `/_nao-encontrado`.

### 3.1 O que foi conferido

**A premissa do desvio se confirma.** No build do e2e, todo `notFound()` de página ou layout sai na casca `<html id="__next_error__">`, também fora da administração: `/portais/x.png` dá a mesma casca. Só a rota que não casa com nenhuma pasta recebe o not-found desenhado no servidor. Sem a reescrita, a página não consegue igualar o corpo.

**O proxy não é a barreira.**

- `app/administracao/_sessao.ts` continua chamando `exigirAdministracao`, agora com `PAPEIS_DA_ADMINISTRACAO` (a mesma lista `['administrador']`).
- `app/_acoes/administracao.ts` não mudou: toda Server Action ainda passa por `entrar()`.
- As RPCs e a RLS do banco não mudaram.
- Com a leitura do proxy derrubada (N=1), a página do agente ainda dá 404 pela guarda dela.
- Um POST com cabeçalho `next-action` do agente em `/administracao/usuarios` é reescrito (`x-middleware-rewrite` na resposta). A ação usada na sonda era inventada, então o 400 que voltou não prova a guarda. A prova da guarda das ações é que `app/_acoes/administracao.ts` não mudou, e a revisão das telas já leu `executar()` e `entrar()` nele.

**Igualdade da resposta, para o agente (sessão sem o papel).** Em `/administracao/usuarios`, o HTML e o RSC normalizados (sem o nonce e sem as chaves das fronteiras do metadata) foram comparados por diferença de caracteres com os de `/rota-que-nao-existe`:

- **HTML:** a única diferença é o array `"c"` com os segmentos do caminho pedido, que a pessoa já conhece.
- **RSC:** idêntico.
- **Status:** 404 nos dois.
- **Título:** "FeedSM" nos dois.
- **Cabeçalhos:** todos foram comparados, menos `date`, correlação, `content-length`, `set-cookie`, os de conexão e o nonce da CSP. A única diferença é `x-middleware-rewrite: /_nao-encontrado` no HTML. No RSC e no prefetch, a diferença é esse cabeçalho e `x-nextjs-rewritten-path: /_nao-encontrado`. Nada sai só na raiz.

### 3.2 Formas do caminho

| Forma | Agente | Administrador |
| --- | --- | --- |
| `/administracao`, `/administracao/usuarios`, `/administracao/rota-que-nao-existe`, `/administracao/%75suarios` | reescrito, 404 igual à raiz | página ou 404 da raiz |
| `/administracao/` e `//administracao/usuarios` | 308 para a forma sem a barra, igual para todos | igual |
| `/Administracao/usuarios`, `/ADMINISTRACAO/usuarios`, `/administracao%2Fusuarios`, `/%61dministracao/usuarios` | 404 da raiz: nenhuma rota casa (o Next é sensível à caixa e não decodifica para casar) | 404 da raiz |
| `/x/../administracao/usuarios`, `/administracao/usuarios/../usuarios`, `/administracao/usuarios/%2e%2e/usuarios` | normalizado antes do proxy e reescrito | a página |
| `/administracao/usuarios;x` | reescrito | 404 |
| `?_rsc=...` | reescrito, 404 igual à raiz | a página |
| `rsc: 1` e `next-router-prefetch: 1`, sem `?_rsc` | reescrito; mesmo status, corpo e tamanho da raiz | 307 para a mesma rota com `?_rsc=...` (a proteção de cache do Next) |
| `Next-Router-State-Tree` inventado na sonda | 500 em todos, também na raiz | 500 |
| **`/administracao/usuarios/x.png`, `.svg`, `/administracao/usuarios/convidar.png`** | **casca `__next_error__`, sem o proxy** (R0201-01) | casca de erro |

A linha da árvore de estado só mostra que uma árvore inválida falha igual em toda rota; uma árvore capturada de uma navegação real não foi testada. As formas da tabela foram medidas no `next start`. A normalização de caixa e de codificação por cento na borda da Vercel não foi: se ela diferir da do Next, o proxy e o roteador podem discordar e reabrir o oráculo da casca de erro. Entra na lista do CT-D13.

### 3.3 Falha da leitura no proxy

Medida com o repassador derrubando `minha_autorizacao`:

| Leituras que falham | Agente em `/administracao/usuarios` | Administrador | Rota inexistente da raiz |
| --- | --- | --- | --- |
| nenhuma | 404 igual ao da raiz (1 leitura) | 200 (2 leituras: proxy e página) | 404 (0 leitura) |
| a do proxy (N=1) | **404 na casca de erro**: a página decide | 200 | 404 |
| as duas (N=2) | **500** na casca de erro | 500 | 404 |

**A falha fecha para o conteúdo.** Nenhum dado de pessoa nem título da administração sai para o agente.

**A falha não fecha para o oráculo.** Durante a falha, a rota que existe responde diferente da inexistente. O desvio 23 diz que a página decide "como antes", mas não diz que isso revela a rota (R0201-03).

### 3.4 Outros resíduos medidos

- **Cabeçalhos de reescrita.**
  - Toda resposta reescrita leva `x-middleware-rewrite: /_nao-encontrado`, também na rota inexistente da área.
  - As de RSC e prefetch levam também `x-nextjs-rewritten-path: /_nao-encontrado`. O desvio não cita esse cabeçalho.
  - A sonda do e2e compara os cabeçalhos com os da rota inexistente da **área**, que também é reescrita. Ela não compara com os da raiz. Por isso a frase do CHANGELOG "o mesmo da rota inexistente ... nos cabeçalhos" vale só dentro da área (R0201-03).
  - Esses cabeçalhos dizem que a área existe, não qual rota dela existe. Sem sessão, a área já se revela: `/administracao/usuarios` redireciona para `/entrar`, e `/administracao/rota-que-nao-existe` dá 404. É o resíduo (b) do desvio, aceito pela P-312.
- **Host do `next start`.**
  - Com `-H 127.0.0.1`, a reescrita sai absoluta (`http://localhost:3999/_nao-encontrado`), e o Next a busca como externa no próprio servidor.
  - O agente ainda recebe o 404 sem conteúdo da administração. O cabeçalho, porém, leva o host e a porta internos.
  - O `Host` da requisição não muda o destino: com `Host: exemplo.invalid` ou o de outra porta local, nada saiu para fora. Não há SSRF pelo cabeçalho.
  - Isso só vale para self-host com o endereço de ligação diferente do nome que o `NextURL` usa. Na Vercel, a reescrita relativa e o repasse dos cabeçalhos `x-middleware-rewrite` e `x-nextjs-rewritten-path` ao navegador estão **a verificar** (CT-D13).
- **Custo.** O administrador paga uma leitura de `minha_autorizacao()` a mais por requisição de `/administracao`, prefetch e RSC incluídos (medido: 2 leituras por requisição). Quem não administra paga a mesma uma e não chega à página. Aceitável para uma área de poucas pessoas.
- **Trilha.** Uma linha `acesso_negado_administracao` por requisição reescrita, também por prefetch e RSC. É o que a página já fazia, e o e2e confere que sai uma vez por requisição.
- **Redirecionamentos de quem não administra.** Quando a decisão é redirecionar, o proxy devolve `false` e a página decide. Medido com Marcos (fator cadastrado) e Rita (sem fator), os dois sem o papel e com MFA exigido, em aal1:
  - `/administracao/usuarios` dá 307 para `/confirmar-segundo-fator` (Marcos) ou `/configurar-segundo-fator` (Rita), com a volta;
  - `/administracao/rota-que-nao-existe` e `/rota-que-nao-existe` dão 404.
  O unitário do proxy mostra o mesmo caminho para a conta inativa e para a senha pendente (o proxy devolve `false`); esses dois não foram medidos no e2e. Hoje a tela de configuração só liga o MFA do administrador (`mfa_administradores`), mas a coluna `mfa_obrigatorio_papeis` aceita qualquer papel. Nenhum desses casos está no desvio (R0201-03).

### 3.5 Parecer do Arquiteto

**Aceito, com duas condições.**

**Por que aceitar.**

- É a única forma, no Next 16.5 instalado, de igualar o corpo à rota inexistente. A medida confirma a premissa.
- A mudança é estreita:
  - um prefixo fixo (`ehCaminhoDaAdministracao`, por `rota()`);
  - a mesma `decidirAcesso` de `exigirAdministracao`;
  - a mesma lista de papéis num módulo só (`lib/seguranca/administracao.ts`), lido pelo proxy e pela página;
  - nenhuma decisão nova: só a escolha da página do 404.
- A dependência de camadas fica certa. O proxy usa `lib/dados` pelo `criarAcessoDados`, como `lib/sessao.ts`, e não importa caso de uso. A leitura usa o cliente da própria requisição, já renovado.
- O custo é baixo, e a manutenção vence a reescrita, sem tocar no banco.

**Condição 1: o lugar da regra.** A convenção mudou num item de desvio da spec 0021. Mas a regra "o proxy não lê papel" é da seção 6 da spec 0003 e do AGENTS.md. O AGENTS.md foi atualizado. A spec 0003, não: falta uma emenda nela, ou uma ADR curta, que diga:

- só o prefixo `/administracao` tem leitura de papel no proxy;
- o proxy só escolhe a página do 404, nunca redireciona nem barra;
- toda área nova que queira o mesmo entra na lista desse módulo com a regra por caminho, como o cabeçalho de `lib/seguranca/administracao.ts` já pede para o auditor.

**Condição 2: o `matcher`.** O item 6 tem de valer para toda forma de caminho que casa com uma página da área. Hoje não vale para os caminhos com extensão de imagem (R0201-01).

### 3.6 Parecer do Security Champion

**Aceito, com a correção do R0201-01 antes do portão.**

**Por que aceitar.**

- A reescrita não substitui nenhuma guarda. A página, as ações, as RPCs e a RLS continuam conferindo o papel. A medida com a leitura derrubada mostra que nenhum conteúdo sai.
- O proxy só esconde quando a decisão é `nao_encontrado`, a mesma que a página tomaria. Sem sessão, com redirecionamento ou com falha, ele devolve o controle à página.
- O destino (`/_nao-encontrado`) é uma pasta privada, que nunca casa com rota.
- A trilha sai uma vez por requisição, e a falha da trilha não muda a resposta.
- O `Host` forjado não mexe no destino.

**O que fica como resíduo aceitável, e precisa estar escrito no desvio** (R0201-03):

- os cabeçalhos de reescrita;
- o oráculo durante a falha da leitura;
- o caso do papel com MFA exigido em aal1;
- o caso sem sessão, que já é da P-312.

Todos dizem no máximo que a área existe, ou que uma rota existe durante uma falha. Nenhum dá dado.

**O que não é aceitável sem correção ou risco aceito:** a forma `.png` do R0201-01. Ela quebra, numa URL que qualquer pessoa com sessão monta, o critério de aceite que motivou o desvio.

## 4. Conferência por achado

### 4.1 Banco (R020A)

| Achado | Situação | Evidência e observação |
| --- | --- | --- |
| R020A-01 (gatilhos esperando trava de relação) | **Resolvido** | Detalhes abaixo da tabela. |
| R020A-02 (carga inicial sem dados) | **Resolvido** | A TAD17 roda de novo o bloco `do $carga$` da pasta de migrações em uso, sobre fatores com `created_at` e `updated_at` conhecidos. Ela confere a impressão de agora, `mudou_em` no maior instante, `avisado_em` igual, a linha já gravada intacta e nenhum aviso na passada seguinte. A Prova 63 (a sabotagem I) derruba exatamente TAD17a e TAD17c. A TAD17b não cai com a sabotagem porque o `on conflict do nothing` não muda: correto. A migração `20261220100100` não foi editada. Se a forma das duas linhas do bloco mudar, o `rodar.sh` aborta com mensagem, não passa no vazio. |
| R020A-03 (importação sem papel privilegiado) | **Resolvido** | A TAD09p importa uma linha `agente` e uma sem `papeis`, com `totp` de 2 horas, e exige `ok` e os dois convites (`count = 2`). A sabotagem C (exigir sempre) derruba exatamente a TAD09p. |
| R020A-04 (método `totp` da sessão viva) | **Resolvido** | A TAD12j monta a linha `password` de agora, a `totp` de 2 horas e o `amr` do JWT recente, e confere que a linha `password` foi mesmo atualizada (`count > 0`). A sabotagem B (sem o filtro) derruba exatamente a TAD12j. A Prova 54 a inclui. |
| R020A-05 (`id_evento` pelo fuso) | **Resolvido** | Detalhes abaixo da tabela. |
| R020A-06 (módulo da porta TypeScript) | **Resolvido** | Desvio 32 da spec e a linha do AGENTS.md citam `lib/dominio/reautenticacao.ts`. O merge renumerou de 23 para 32 nos três arquivos sem perder texto (seção 6). |

**R020A-01, os gatilhos.**

- A `20261221100000` recria as duas funções de gatilho com `set lock_timeout = '200ms'` como atributo. Ela partiu das cópias de `20261220100100`: a única diferença, por `diff`, é o atributo.
- O `55P03` é pego pelo `exception when others` de cada bloco:
  - no gatilho dos fatores, a marca não é gravada, a impressão fica divergente e o tique avisa;
  - no da senha, a marca vai para as pendentes.
- Pior caso, pela construção (não medido): duas esperas de 200 ms por linha, bem abaixo do `statement_timeout` do papel do Auth. As TAD18 só limitam o fim a menos de 1 s.
- As TAD18 seguram `access exclusive` por outra conexão em `privado.fatores_conhecidos`, `privado.senhas_trocadas` e `public.auditoria`, e exigem fim em menos de 1 s e o estado certo, com `count > 0`.
- As provas, rodadas uma a uma:
  - a Prova 61 derruba exatamente as três TAD18;
  - a sabotagem L (o atributo com `1500ms`) também.
- **A Prova 59 continua significativa.**
  - A trava que espera, sabotada nas duas cópias, cai em `55P03` depois de 200 ms.
  - A TAD14l e a TAD16e passaram a exigir menos de 150 ms e derrubam exatamente as duas.
  - O preparo confere que a `20261221100000` continua com o atributo.
- **Ressalva de manutenção, sem achado.** A margem entre 150 ms e 200 ms é estreita. Numa CI lenta, o insert normal pode passar de 150 ms e dar falso positivo. Se acontecer, subir o atributo (por exemplo, para 500 ms) e o limite da TAD (300 ms) juntos, mantendo a folga.

**R020A-05, o `id_evento`.**

- A `20261221100100` copia a função inteira. A única diferença, por `diff`, é `extract(epoch from coalesce(v_marca, p_desde, now()))::text`, que não depende do fuso.
- A TAD19a avisa a mesma marca em `America/Sao_Paulo` e em `Asia/Tokyo`, depois da janela, e exige um e-mail só e uma notificação só. A Prova 62 a derruba.
- `create or replace` é idempotente.
- Uma marca já avisada pela 0.20.0 tem `avisado_em` e não é avisada de novo pelo `id_evento` novo.

### 4.2 Telas (R020B)

| Achado | Situação | Evidência e observação |
| --- | --- | --- |
| R020B-01 (404 que revela a rota) | **Em parte** | Detalhes abaixo da tabela. |
| R020B-02 (id repetido no campo do código) | **Resolvido** | Um `ProvedorDeReautenticacao` na moldura desenha o único diálogo, e os ids vêm de `useId`. O e2e confere um campo de código só na lista e na ficha, e o `textbox` "Código de verificação" com nome no diálogo do cartão, com o axe. O hook fora do provedor lança, e nenhuma tela o usa fora. |
| R020B-03 (desistir não cancelava) | **Resolvido** | Detalhes abaixo da tabela. |
| R020B-04 (diálogo reabre com o código e o erro antigos) | **Resolvido** | O conteúdo tem `key` pela geração e remonta a cada abertura. |
| R020B-05 (gestor sem escolha vira "sem gestor") | **Resolvido** | `data-sem-escolha` e `exigirEscolha` na ficha e no convite. "Não foi possível buscar agora." na falha. As duas no e2e. |
| R020B-06 (resposta parcial some na desistência) | **Resolvido** | O aviso guardado sai como alerta no `aoDesistir` e depois do erro final. A base do "não salvo" passa a ser o que foi gravado. O e2e confere a mensagem, o que foi gravado e a ficha suja pelo papel. |
| R020B-07 (mensagem do menu some com a linha) | **Resolvido** | `ProvedorDaMensagemDaLista` na página. O foco vai ao `h1` quando se perde. O e2e cancela pelo menu e confere a mensagem antes e depois do `refresh`. |
| R020B-08 (falhas de leitura viram vazios) | **Resolvido** | `lerGruposDaTela` devolve `null` e a ficha mostra a faixa. `lerPaginaDaLista` não lê mais a contagem. Dois testes unitários novos. |
| R020B-09 (etapa `fatores` frágil) | **Resolvido** | As duas funções rodam cada uma por si e vão ao log com `codigo_erro`. Esquema Zod estrito, que confere com as chaves das duas funções do banco (`jsonb_build_object` em `20261220100100`). O motivo de não receber o prazo está no cabeçalho. |
| R020B-10 (anúncio, `aria-current`, Tab) | **Resolvido** | Regiões vivas sempre montadas, com a `Faixa` visível `viva={false}`. `LinkDaSecao` com `page` só na lista e `true` abaixo dela, com o mesmo destaque visual. O menu fecha no Tab. O `aria-current` não tem verificação no e2e nem no unitário: só a leitura do código. |
| R020B-11 (testes que faltavam) | **Resolvido** | Os casos do desvio 31 estão no e2e e no unitário. A sonda inversa ficou na PEND-321 proposta, registrada. |
| R020B-12 ("Entre de novo" sem ação) | **Resolvido** | O botão "Entrar de novo para confirmar" usa `entrarDeNovoParaConfirmar` com a volta. O e2e confere o destino `/entrar?reconfirmar=1&voltar=...`. |

**R020B-01, o 404.**

- **Resolvido:**
  - o título nas três páginas (`generateMetadata` depois da guarda);
  - o corpo, o status e o título no HTML, no RSC e no prefetch, em todas as formas de caminho que passam pelo proxy (seção 3).
- **Não resolvido:** a forma com extensão de imagem (R0201-01).
- **Documentação incompleta:** os resíduos e a frase dos cabeçalhos no CHANGELOG (R0201-03).

**R020B-03, a desistência.**

- **O que acontece ao desistir.** `ControleDaReconfirmacao` invalida a geração. O acerto do código que chega depois não reenvia: `vigente` é conferido no conteúdo e de novo em `reenviar`. O e2e segura o `verify` do falso, aperta Esc no meio e confere que o fator continua bloqueado e que não sai a mensagem de sucesso.
- **O que já saiu.** O código aceito pelo servidor continua valendo para a sessão nos 540 s seguintes. O e2e confere que o desbloqueio seguinte não pede o código. É o comportamento declarado no desvio 25, coerente com a reautenticação ser da sessão, não da ação.
- **Depois que o reenvio sai.** O diálogo fica `bloqueado`: "Voltar" e "Fechar" desabilitados, e o `cancel` recusado. Há uma janela de uma renderização entre o envio do reenvio e o `ocupar`. Um Esc nela fecha o diálogo, mas o resultado do reenvio ainda é mostrado (`tratar` com o pedido nulo chama `terminar`). É o caso que o desvio declara.
- **Nenhum caminho em que a ação rode sem o código.** A barreira é `privado.exigir_reautenticacao` no banco. O cliente só decide se reenvia.

## 5. Sabotagens próprias

Cada uma numa cópia das migrações, com o ensaio inteiro, pela `provar_sem`:

| | Sabotagem | Falharam |
| --- | --- | --- |
| B | sem o filtro `authentication_method = 'totp'` em `sessao_reautenticada` | TAD12j |
| C | `importar_usuarios` exige a reautenticação sempre | TAD09p |
| L | o `lock_timeout` dos gatilhos em `1500ms` | TAD18a, TAD18b, TAD18c |

## 6. O merge `9472eb6`

Conferido linha a linha. Cada linha que um dos dois lados acrescentou em `AGENTS.md`, `CHANGELOG.md` e na spec 0021, contra a base `948ff41`, está no resultado, com três diferenças deliberadas:

- o desvio do R020A-06 passou de 23 para 32 na spec, no AGENTS.md e no CHANGELOG, porque as telas ocuparam 23 a 31;
- o cabeçalho `## 0.20.1` das telas foi unido ao `## [0.20.1] - 2026-12-18` do banco;
- a linha da reautenticação no AGENTS.md ficou com "desvio 32".

Nada se perdeu dos dois lados. O que ficou inconsistente é o texto do bloco do banco no CHANGELOG, escrito antes das telas (R0201-02).

## 7. Achados novos

### R0201-01 (média): o 404 da administração ainda sai na casca de erro nos caminhos com extensão de imagem

**Evidência.**

- `proxy.ts`, `config.matcher`: `'/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'`. O proxy não roda em caminho que termina numa dessas extensões.
- `/administracao/usuarios/x.png` casa com `app/administracao/usuarios/[usuario]/page.tsx`. A guarda do layout lança `notFound()`, que sai na casca de erro.
- Medido com o agente:

| Caminho | Status | Tamanho | Casca de erro |
| --- | --- | --- | --- |
| `/administracao/usuarios/x.png` | 404 | 10256 | sim |
| `/administracao/usuarios/convidar.png` | 404 | 10270 | sim |
| `/administracao/usuarios/x.svg` | 404 | 10256 | sim |
| `/administracao/nao/x.png` (não casa) | 404 | 11251 | não, a página "Página não encontrada" completa |
| `/rota-que-nao-existe.png` | 404 | 11243 | não |

Quem tem sessão e não administra distingue a rota da ficha (e a área) de uma inexistente, exatamente a diferença que o R020B-01 apontou e o desvio 23 diz ter fechado. O título não vaza (`generateMetadata` depois da guarda), e nenhum dado sai.

A mesma resposta sai só com o `content-security-policy` do `next.config.ts` (`frame-ancestors 'none'`), sem `script-src` com nonce nem `x-feedsm-correlacao`. Ver o R0201-04.

A sonda do e2e (`sondaDoAdministracao404`) não tem esse caso.

**Por que média.** É a mesma classe do R020B-01, que a revisão anterior pôs como pré-condição do release: quebra o critério de aceite do RF-D02 numa URL que qualquer pessoa com sessão monta. Não sobe porque nada além da existência da rota sai, e porque a existência já sai sem sessão (P-312).

**Correção proposta.**

1. Acrescentar ao `matcher` uma entrada que cubra a área inteira, por exemplo `'/administracao/:path*'`. As entradas do array se somam (`dist/docs/app/api-reference/file-conventions/proxy.md`, a conferir na versão instalada antes de escrever). Outra opção é tirar o filtro de extensão do `matcher` e decidir no próprio `proxy`.
2. Na sonda do e2e, os caminhos `/administracao/usuarios/x.png` e `/administracao/usuarios/<uuid>.svg` comparados com `/administracao/nao/x.png`, que também passará pelo proxy. Comparar com `/rota-que-nao-existe.png` só funciona se a exclusão do `matcher` também for estreitada (a correção do R0201-04): senão a resposta da área terá a CSP com nonce e a da raiz não, e os cabeçalhos diferem.
3. No unitário do proxy, o `config.matcher` aplicado a esses caminhos.

### R0201-02 (baixa): o bloco do banco no CHANGELOG da 0.20.1 ficou falso depois do merge

**Evidência.** `CHANGELOG.md`, seção `[0.20.1]`:

- o primeiro parágrafo diz "Sem mudança no aplicativo.";
- as evidências dizem "Testes unitários: 89 arquivos e 1753 testes, sem mudança (a 0.20.1 não muda o TypeScript)".

A versão inclui as telas: 91 arquivos e 1780 testes nesta reconferência, e o e2e com 2297 verificações. O bloco das telas não tem evidências próprias. A seção também mistura `### Segurança` e `### Corrigido` com `### Telas` e `#### Corrigido`, fora do formato do resto do arquivo. Contraria o R13 (o CHANGELOG é a evidência da versão).

**Correção proposta.**

1. Um parágrafo de abertura para a versão inteira (banco e telas), com o aplicativo mudando.
2. As evidências juntas: unitário, ensaio, provas e e2e.
3. As subseções no formato do arquivo.

### R0201-03 (baixa): resíduos do desvio 23 não registrados, e a sonda dos cabeçalhos mais fraca do que o texto diz

**Evidência.** Seção 3 deste parecer. O desvio 23 lista dois resíduos: `x-middleware-rewrite` e o caso sem sessão. Medidos e não listados:

- `x-nextjs-rewritten-path: /_nao-encontrado` nas respostas de RSC e prefetch;
- com a leitura do proxy falhando, a rota que existe responde na casca de erro (N=1) ou com 500 (N=2), e a inexistente com o 404 completo;
- quem tem papel em `mfa_obrigatorio_papeis` sem ser administrador, em aal1, é redirecionado na rota que existe e recebe 404 na inexistente (medido com Marcos e Rita); a conta inativa e a senha pendente seguem o mesmo caminho no código (o unitário do proxy), sem medida no e2e.

`sondaDoAdministracao404` compara os cabeçalhos com os de `/administracao/rota-que-nao-existe`, também reescrita, e não com os da raiz. O CHANGELOG ("o mesmo da rota inexistente, no status, nos cabeçalhos, no corpo e no título") promete mais do que a sonda prova.

**Correção proposta.**

1. Acrescentar os três resíduos ao desvio 23, como aceitos (nenhum dá dado; todos revelam no máximo a área ou uma rota durante uma falha).
2. Ajustar a frase do CHANGELOG.
3. Na sonda, comparar com a raiz também, tolerando só os dois cabeçalhos de reescrita.
4. Registrar na emenda da spec 0003 pedida no parecer do Arquiteto.

### R0201-04 (baixa, anterior à 0.20.1): páginas dinâmicas servidas sem a CSP com nonce nos caminhos com extensão de imagem

**Evidência.** O mesmo `matcher` do R0201-01 deixa sem o proxy toda URL de página dinâmica terminada em `.png`, `.svg` e afins, também fora da administração. Medido em `/portais/x.png` e `/administracao/usuarios/x.png`: status 404 (com sessão) ou 307 (sem sessão), com a casca de erro, `content-security-policy: frame-ancestors 'none'` e nenhum `x-feedsm-correlacao`. Essas respostas:

- não têm `script-src` com nonce (só o `frame-ancestors` do `next.config.ts`);
- não têm id de correlação;
- não passam pela renovação da sessão.

Hoje só saem páginas de erro por aí: os parâmetros com extensão não são ids válidos. Mas a defesa em profundidade da CSP (CTRL-022) depende de nenhuma página futura aceitar um parâmetro com ponto.

**Correção proposta.** Restringir a exclusão do `matcher` aos arquivos que existem de fato: `_next/static`, `_next/image`, `favicon.ico` e as pastas de `public/` (`fontes`, `marca`). Ou incluir no `next.config.ts` uma CSP de reserva restritiva (`script-src 'none'`) para as respostas que o proxy não toca. Conferir na documentação instalada antes.

### R0201-05 (baixa): a convenção do proxy mudou só num desvio da spec 0021

**Evidência.**

- A seção 6 da spec 0003 continua dizendo que o proxy não lê papel.
- O cabeçalho de `proxy.ts` e o AGENTS.md foram atualizados.
- A spec 0003 e as ADRs não foram.

A próxima área que quiser o mesmo (auditoria, privacidade) vai encontrar a regra antiga na spec de origem.

**Correção proposta.** Emenda da spec 0003 (seção 6) ou ADR curta, com o que o parecer do Arquiteto pede (seção 3.5).

## 8. Observações sem achado

- **A margem de tempo das TAD14l e TAD16e** (150 ms contra o atributo de 200 ms) é estreita para uma CI lenta (seção 4.1). Se houver falso positivo, subir os dois juntos.
- **O e2e em `localhost`.** A troca de `-H 127.0.0.1` por `-H localhost` esconde que, em self-host com o endereço de ligação diferente do nome do `NextURL`, a reescrita vira busca externa ao próprio servidor e o cabeçalho leva o host interno (seção 3.4). Não afeta a Vercel, onde o comportamento está a verificar no CT-D13.
- **A resposta parcial da ficha.** `pedeDeNovo` com `e.ok` chama `terminar` antes de reabrir o diálogo. Isso é correto: a ficha adota o que gravou antes de o reenvio sair do estado novo.
- **`codigoDe` na etapa `fatores`** corta o código em 40 caracteres e usa o nome da classe na falta de `code`. Nada pessoal vai ao log.
- **A faixa crítica dos grupos na ficha** (R020B-08) continua `Faixa` viva. É um texto diferente do da `MensagemDaAcao` e não repete leitura. A armadilha do AGENTS.md trata do mesmo texto em duas regiões.

## 9. Recomendação

1. **Antes do portão:** corrigir o R0201-01 (o `matcher` e o caso na sonda), ou registrá-lo como risco aceito pelo revisor humano.
2. **Junto, por serem só texto:** R0201-02, R0201-03 e R0201-05.
3. **Na próxima versão, se não couber agora:** R0201-04, anterior a esta versão.
4. **O portão continua dependendo** do CT-D13 num projeto real (os gatilhos do Auth com o `lock_timeout`, a reescrita e os cabeçalhos dela na Vercel) e do revisor humano (R-004).
