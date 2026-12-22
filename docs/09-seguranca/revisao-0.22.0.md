# Revisão de segurança da 0.21.4 e da 0.22.0

Revisor: agente de segurança do squad, sem participação na escrita das duas versões (R19). Data: 2026-12-22. Nível do projeto: N3 (P-001).

Objeto:

- **0.21.4:** a retenção relê o titular sob trava (PEND-361 e PEND-362, migração 20261226100000, TAD23s a TAD23u, Provas 101 a 103, RF-D12e da spec 0021). O código está em `git diff cd01dd4 d5bb096`;
- **0.22.0:** `git diff 8c8f09a 3aa7b7e`, a spec 0025 (terceira leva do portal do solicitante), com a emenda do G1 (`docs/09-seguranca/revisao-spec-0025.md`, condições C1 a C7).

Os ids desta revisão são R0220-nn. Nada rodou contra Supabase ou Vercel reais; o que se diz sobre o Postgres foi executado num Postgres 16 local, com os stubs do ensaio. O comportamento num projeto hospedado continua **a verificar** (R4).

## 1. Veredito

**0.21.4: segue ao portão de release.** Sem achado. A cópia de `privado.executar_retencao` difere da anterior só nas linhas declaradas, `privado.anonimizar_titular` não foi recriada, e a resposta nova (`titulares_com_falha`) é uma lista. O código da 0.21.3 a tolera (R10): não há esquema estrito na resposta, `itensDe` só soma números e `somarContagens` troca o que não é número pelo valor da última chamada. Nenhuma migração existente foi editada. R0213-01 e R0213-02 estão fechados (TAD23s a TAD23u e Provas 101 a 103, executadas; o cenário de três conexões não foi refeito por fora).

**0.22.0: não segue ao portão de release até corrigir o R0220-01.** O defeito é uma regressão introduzida por esta versão, justamente na correção que o G1 exigiu (C5), e o conserto é de uma linha em `lib/dominio/conhecimento/markdown.ts`, com os casos de teste. Com ele corrigido e reconferido, a 0.22.0 pode seguir; os demais achados não bloqueiam.

A autorização das funções novas resistiu: as três `security definer` que leem ou gravam registro (relato, leitura do INC e prévia) devolvem `null` ou recusam sem dizer se o registro existe, o andamento sai por texto fixo, o nome só sai de quem atende o registro, o grupo do relato respeita nível, finalidade, estado e lote, e o limite de relatos é atômico.

| Severidade | Quantidade | Ids |
| --- | --- | --- |
| Crítica ou alta | 0 | |
| Média | 1 | R0220-01 |
| Baixa | 3 | R0220-02 a R0220-04 |

### Condições do G1

| Condição | Situação |
| --- | --- |
| C1 (lote) | Cumprida no código. Grupo, serviço, portal, relacionado, nome e equipe conferem o lote; POR04j, POR04n, POR04o, POR04p, POR05e, POR10h e Prova 135. A linha da equipe não tem verificação (R0220-02) |
| C2 (grupo elegível) | Cumprida (POR04b a POR04l; tirar o nível, o `ativo` ou a finalidade derruba POR04e a POR04h e POR04l) |
| C3 (nome de quem atende) | Cumprida (POR10a a POR10h, Provas 130 e 136) |
| C4 (prazo) | Cumprida (POR12a a POR12g; voltar a decidir a pausa por `estado` derruba POR12e) |
| C5 (origem do caminho) | **Não cumprida** (R0220-01). A barra invertida, o `%5C` e o controle são recusados; a normalização dos segmentos de ponto produz um caminho com duas barras |
| C6 (provas) | Cumprida na letra (as provas listadas existem e caem), com a ressalva do R0220-02: a prévia continua sem verificação do MFA e do lote |
| C7 (ajustes baixos) | Cumprida ou registrada em pendência, salvo o "Cancelar" do rascunho (R0220-03) |

## 2. O que foi rodado

Tudo em `3aa7b7e`, no worktree, com `npm ci`. As sabotagens rodaram em cópias da pasta de migrações (`MIGRACOES=...`), sem tocar o worktree.

| O quê | Resultado |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npx vitest run`, `npm run scan` | saída 0 nos quatro (97 arquivos, 1961 testes) |
| `npm run db:ensaio` | 2607 de 2607 (bateria 479 de 479; `portal_solicitante` 94 de 94) |
| `npm run db:ensaio:regressao` | ver seção 5 |
| `E2E_SO_PORTAL_0025=1 npm run test:e2e` | 750 verificações, 0 falha, saída 0 |
| `npm run test:e2e` inteiro | 3309 verificações, 0 falha, saída 0. Uma execução anterior, cortada por tempo e com a máquina carregada, teve 2 falhas nas telas da 0025 (erro 419 do React na busca e sugestões sem aparecer) que não se repetiram. Nas três execuções as portas foram trocadas só enquanto rodavam, porque outra sessão usava as fixas |
| `urlSegura` e `renderizarMarkdown`, antes e depois | seção 3, R0220-01 |
| privilégios de coluna das leituras diretas novas (`perfis.fuso`, `tarefas.lote_demo_id`, `servicos`, `motivos_cancelamento`) | a sessão lê todas |
| 34 sabotagens próprias (ensaio inteiro em cada uma) | seção 4 |

## 3. Achados

### R0220-01 (média): `urlSegura` devolve um endereço de outro site como caminho interno

`lib/dominio/conhecimento/markdown.ts`, `urlSegura`. O caminho interno passou a sair normalizado (`u.pathname`). O `URL` do WHATWG resolve os segmentos `.` e `..` e conserva a barra dupla que sobra, com a origem ainda igual à base; o resultado começa por `//`, que no HTML é endereço relativo ao protocolo, ou seja, outro host.

Executado:

```
urlSegura('/.//evil.example/login', false)   -> '//evil.example/login'
urlSegura('/..//evil.example/p.png', true)   -> '//evil.example/p.png'
urlSegura('/%2e//evil.example/x', false)     -> '//evil.example/x'
urlSegura('/a/..//evil.example/x', false)    -> '//evil.example/x'

renderizarMarkdown('[a](/.//evil.example/login)')
  antes (8c8f09a):  <a href="/.//evil.example/login">a</a>   (mesma origem)
  depois (3aa7b7e): <a href="//evil.example/login">a</a>     (outro site)
```

**Cenário de falha.** Quem escreve na base (ou grava pela RPC) publica `[Entre de novo](/.//evil.example/login)` e `![x](/.//evil.example/p.png)`. No portal (TELA-021) e no HTML que o caso de uso `lerArtigo` entrega ao atendente (Server Action `lerArtigo`, TELA-128, ainda sem página):

- o link leva a outro site, sai sem `rel="noopener noreferrer nofollow"` e passa por interno em qualquer revisão do texto cru;
- a imagem sai como `<img src="//evil.example/p.png">`, mesmo com `imagensExternas: 'link'`: viola a CSP (o critério da RF-O14 é nenhuma violação).

O autor já pode escrever um link externo comum, por isso a severidade é média e não alta. Mas é regressão: a versão anterior devolvia a URL crua, que o navegador resolve na própria origem. É a mesma armadilha que o AGENTS.md já registra para `destinoDeVolta` (`/.//host`).

**Correção proposta:** depois de montar o caminho interno, recusar o que começa por `//` (`const caminho = ...; return caminho.startsWith('//') ? null : caminho;`), ou exigir ponto fixo como `destinoDeVolta`. Casos no CT-O06 com as quatro formas acima, em link e em imagem, e no artigo hostil do e2e.

### R0220-02 (baixa): guardas sem verificação no ensaio

Sabotagens que passam com 2607 de 2607:

| Guarda tirada | O que passaria sem ninguém ver |
| --- | --- |
| `mfa_satisfeito()` de `previa_do_cancelamento_do_pedido` | sessão `aal1` de quem tem MFA exigido lê os itens do pedido |
| lote e `pode_ver_tarefa` da prévia, as duas juntas | o perfil de demonstração isolado vê a prévia de pedido real dele |
| posse do INC e do RITM no número de `buscar_no_portal`, as duas juntas | quem lê o registro pela RLS passa a ser redirecionado pelo número de outra pessoa (RN-762); só a REQ é provada (POR14g) |
| lote da `equipe` em `ler_incidente_do_solicitante` | o nome de um grupo real para o perfil isolado |
| `a.estado = 'publicado'` e `i.publicado` de `buscar_no_portal` | rascunho e item não publicado na busca do portal, para quem os lê pela RLS |
| `concluido_em is null` e o estado terminal do prazo, as duas juntas | prazo de relógio concluído ou de INC encerrado |
| `not privado.estado_terminal` do laço da prévia | item já terminado listado na prévia |

As guardas estão no código e corretas; falta a verificação. As duas primeiras linhas são as que o G1 (G0025-06) pediu pelo nome: "a guarda de sessão, conta ativa e MFA das três funções" e o "isolamento de demonstração na leitura do INC e na prévia". A prévia repete as guardas de `cancelar_minha_requisicao`, então uma cópia futura poderia perdê-las calada.

**Correção proposta:** em `qa/banco/portal-solicitante.sql`, a prévia sem o MFA e a prévia pelo perfil isolado de um pedido real dele (esperam `null`); o número de INC e de RITM de outra pessoa buscado por um administrador (`registro` nulo); rascunho e item não publicado buscados pelo administrador; a equipe real para o perfil isolado. Duas provas em `provar-regressao.sh` (o MFA e o lote da prévia).

### R0220-03 (baixa): o "Cancelar" não apaga o rascunho do relato

A seção 9 da spec 0025 diz que o rascunho do `sessionStorage` é "apagado no envio aceito e no Cancelar". Em `components/portal/relatar-problema.tsx`, "Cancelar" é um `BotaoLink` para o início, sem nenhum apagamento; só o envio aceito remove a chave.

**Cenário de falha.** A pessoa escreve um relato com dado pessoal, clica em "Cancelar" e volta a "Relatar um problema" na mesma aba: o texto descartado reaparece, e continua no armazenamento do navegador até a aba fechar ou outra conta abrir essa tela. O descarte das chaves de outras pessoas (G0025-12) funciona.

**Correção proposta:** apagar a chave no clique do "Cancelar" e acrescentar o caso ao e2e; ou corrigir a spec, se a intenção for conservar o rascunho.

### R0220-04 (baixa): a paginação da base perde o assunto de id 1

`components/portal/busca-e-base.tsx`, `comParametros`: o filtro `v !== 1`, feito para omitir `pagina=1`, omite qualquer parâmetro numérico igual a 1. Na TELA-020, `categoria` é número: com o assunto de id 1 escolhido, "Próxima", "Carregar mais" e os números de página saem sem `categoria`, e a página 2 lista a base inteira. Não é falha de segurança. Achado por leitura do código, não executado.

**Correção proposta:** omitir o valor 1 só na chave `pagina`; um caso unitário.

## 4. Sabotagens próprias

Cada uma numa cópia da pasta de migrações, com `qa/banco/rodar.sh` inteiro.

**Pegas** (a verificação que caiu): MFA do relato (POR01c); lote do portal (POR04p) e do serviço (POR04o); lote do nome (POR10h); nome direto de `perfis` no responsável (POR10b, POR10h); nível, `ativo` e finalidade do grupo (POR04e a POR04h, POR04l); visibilidade na busca (POR14c) e na lista (POR15b); alcance do portal na busca (POR14i) e na lista (POR15c); pausa por `estado` (POR12e); evento não público no andamento (POR11b); posse da REQ na busca (POR14g); conta ativa em `modo_demonstracao_ativo` (POR16d); lote e `pode_ver_tarefa` do relacionado juntos (POR05e).

**Passam caladas:** as do R0220-02. Também passam, sem consequência porque outra linha cobre a mesma condição: o lote ou o `pode_ver_tarefa` do relacionado sozinhos; o lote ou o `pode_ver_tarefa` da prévia sozinhos (juntos passam, R0220-02); o `p.ativo` do portal no relato (`alcanca_portal` já recusa).

## 5. Regressão

Rodou inteira no worktree, em `3aa7b7e`: **114 de 114 provas pegaram o furo, saída 0, nenhum `❌`**. As desta leva falharam nas verificações anunciadas: 101 (TAD23s), 102 (TAD23t), 103 (TAD23u), 107 (POR08b), 108 (POR02b), 109 (POR06c e POR07a), 110 (POR13a e POR13d), 111 (POR09a e POR09c), 112 (POR05c), 113 (POR11a e POR11b), 114 (POR12c e POR12d), 130 (POR10e), 131 (POR08f), 132 (POR13b), 133 (POR05a), 134 (POR08g), 135 (POR04j e POR04n) e 136 (POR10f). Nenhuma prova cobre o R0220-01 nem o R0220-02.

## 6. O que foi conferido e está correto

- **Autorização:** as quatro `security definer` novas têm `search_path` vazio, `execute` só para `authenticated` (POR17) e nenhum parâmetro decide quem é a pessoa; o auxiliar dos nomes é revogado da sessão. As duas `security invoker` novas (`buscar_no_portal` e `listar_artigos_do_portal`) deixam a RLS decidir e recusam portal nulo ou fora do alcance.
- **Vazamento:** nota privada não é lida; nota oculta ou excluída sai pelo filtro; `resumo`, `dados` e `ator_id` não saem da função; atraso e violação de SLA não saem.
- **Limite e concorrência:** a reserva é a primeira trava, pela chave da pessoa, sem excedente gravado; o relato recusado não gasta vaga; a segunda conexão espera a trava consultiva (POR07a). A sugestão reserva antes do banco e falha fechada só para ela.
- **XSS:** o único `dangerouslySetInnerHTML` do portal é o de `ConteudoDoArtigo`, com o tipo `HtmlSeguro`; termo, título e mensagens saem como texto do React.
- **R10:** as quatro migrações só criam funções; `cancelarMeuIncidente` não mudou de contrato.
- **R13:** as contagens do AGENTS.md (2607 verificações, 114 provas) conferem com a execução; CHANGELOG, README, `.env.example` (`E2E_SO_PORTAL_0025`), `qa/banco/README.md` e a estrutura do repositório acompanham a leva.
- **Retenção (0.21.4):** o titular é relido com `for update` pela condição da lista, e a falha de um volta só o que foi dele. `reativar_usuario` que chega depois espera a linha e, pela releitura de `perfil_para_gravar`, recebe `P0002` sobre o perfil já anonimizado. A limitação do detalhe do job já está declarada (PEND-420).

Fica **a verificar** num projeto hospedado: as quatro funções novas sob os papéis, o MFA e o PostgREST reais, o `statement_timeout` de `authenticated` (PEND-391) e a origem de imagens do Supabase na CSP.

## 7. Pendências propostas (para o controle; este arquivo não edita `docs/00-controle`)

| Proposta | Origem | Conteúdo |
| --- | --- | --- |
| PEND-430 (antes do release) | R0220-01 | `urlSegura` recusa o caminho normalizado que começa por `//`; casos no CT-O06 e no e2e |
| PEND-431 | R0220-02 | Verificações da prévia (MFA e lote), do número de INC e RITM, do rascunho e item não publicado, da equipe e do prazo encerrado; provas do MFA e do lote da prévia |
| PEND-432 | R0220-03 | Apagar o rascunho no "Cancelar", com o caso no e2e |
| PEND-433 | R0220-04 | `comParametros` omite o 1 só em `pagina` |
