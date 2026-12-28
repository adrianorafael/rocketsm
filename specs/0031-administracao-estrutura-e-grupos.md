# Spec 0031: estrutura, grupos, categorias e serviços na administração

| | |
| --- | --- |
| **Spec** | `specs/0031-administracao-estrutura-e-grupos.md` |
| **Status** | Aprovada com as condições do G1 (emenda na seção 16). Aguarda o revisor humano |
| **Autor** | Analista de produto e arquiteto (IA) |
| **Data** | 2026-12-23 |
| **Versão alvo** | próxima minor livre na integração (base 0.32.1) |
| **Nível de segurança (R7)** | N3 (P-001) |
| **Squad** | Os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |
| **Depende de** | Specs 0011, 0013 e 0021, já integradas |

## 1. Objetivo

Dar tela ao que o administrador precisa configurar antes de operar e que hoje só existe no servidor: grupos, estrutura, categorias e serviços, com a matriz de permissões para consulta e uma entrada em `/administracao`. Sem grupo, categoria e serviço, o atendimento não funciona numa instalação nova. A tela é casca: a regra está no servidor.

## 2. O que já existe (conferido no código e nas migrações)

| Peça | Onde | Uso aqui |
| --- | --- | --- |
| `listar_grupos`, `ler_grupo`, `salvar_grupo`, `incluir_membro_grupo`, `retirar_membro_grupo`, `definir_acessos_grupo` | 20261211100100 | TELA-206 e 207 |
| `matriz_de_acessos`, `contagem_por_papel`, `explicar_acesso`; `MATRIZ_DE_PERMISSOES` e `matrizEmCsv` (`lib/dominio/administracao/matriz.ts`) | 20261211100100 | TELA-208 |
| `listar_estrutura`, `salvar_departamento`, `salvar_localizacao` | 20261211100100 | TELA-241 |
| `ler_categorias_e_servicos`, `salvar_categoria`, `salvar_servico`, gatilhos `conferir_categoria` e `conferir_servico` | 20261213100000 e 100100 | TELA-242 e 243 |
| Esquemas Zod de entrada e de resposta, casos de uso e Server Actions (`salvarGrupo`, `definirAcessosGrupo`, `incluirMembroGrupo`, `retirarMembroGrupo`, `salvarDepartamento`, `salvarLocalizacao`, `salvarCategoria`, `salvarServico`) | `lib/`, `app/_acoes/administracao.ts` e `configuracao.ts` | reaproveitados sem mudança |
| Moldura, `sessaoDaAdministracao()`, 404 pelo proxy, `ComboboxDePessoa`, `MensagemDaAcao`, diálogos | spec 0021 | todas as telas |

Guardas já no banco: hierarquia de um nível, finalidade em uso, grupo inativo, confirmação de "restrito" e de desativar com registros abertos (RN-520), hierarquia e tipo de categoria, grupo da categoria sensível, nome repetido, trava `atualizado_em` em grupo, departamento, localização, categoria e serviço.

O que falta no servidor: só a contagem de registros por categoria (seção 6). `ler_categorias_e_servicos` devolve apenas `em_uso`.

## 3. Fora de escopo

- TELA-200 completa (indicadores, aviso de MFA, "Falta configurar", alterações recentes; PEND-272) e TELA-201 (checklist). Aqui a TELA-200 é só a entrada com atalhos.
- Aba "Gestores" da TELA-241 (correção em lote). O gestor continua na ficha do usuário (TELA-203), onde o ciclo já é recusado.
- TELA-205 (importação).
- Canal do Slack e do Teams do grupo, calendário e SLA padrão: a TELA-207 não os edita e devolve os valores lidos (PEND-173, PEND-177; o Teams é da TELA-230).
- Grupos com acesso sensível por item (RF-330): a lista é editada no editor de item, sem tela. A TELA-207 só mostra os itens em leitura.
- Visão do auditor (o mapa a prevê em 241 a 243): o auditor continua com 404 (PEND-277).
- Coordenador gerindo membros fora de `/administracao`: a ação existe, a tela não entra.
- Apagar grupo, departamento, localização, categoria ou serviço: só desativar.

## 4. Requisitos funcionais

### Moldura e entrada

- **RF-M01** A moldura da spec 0021 ganha os grupos "Pessoas e acessos" (Usuários, Estrutura organizacional, Grupos, Papéis) e "Processo" (Categorias, Serviços), com "Início" no topo. O item "Administração" e a marca passam a apontar para `/administracao`. `SecaoEstreita` recebe a lista de seções e marca a atual pelo caminho.
- **RF-M02** Toda página começa por `sessaoDaAdministracao()`, antes de ler `params` e `searchParams`. Sem `loading.tsx` (CT-D12 da spec 0021). Quem não é administrador recebe o mesmo 404 da rota inexistente, com a trilha. O proxy já cobre `/administracao/*`.
- **RF-M03** (TELA-200) `/administracao` mostra o título e um cartão com link por seção existente, com uma frase do que se faz nela, e o atalho "Convidar usuário". Nenhum número, nenhuma leitura nova, nenhum link para tela que não existe. `administracao` sai de `ROTAS_SEM_TELA` (o teste de `rotas.test.ts` muda no mesmo commit). O destino depois do login não muda.

### Grupos

- **RF-M04** (TELA-206) Tabela de `listar_grupos` na ordem que o banco devolve: nome (subgrupo com recuo e o texto "subgrupo de <pai>"), finalidade, membros, coordenadores, "Restrito" com cadeado e texto, situação. Busca por nome no navegador. "Novo grupo" leva a `/administracao/grupos/novo`. Vazio explica para que serve um grupo.
- **RF-M05** (TELA-207) Cartão "Dados": nome, descrição, e-mail, finalidade, grupo pai (só grupos ativos sem pai, nunca o próprio), "Visível ao grupo pai" (só com pai), "Restrito", "Ativo". Os campos não editados (`calendarioId`, `slaPadraoId`, `canal`, `canalSlackId`) vão ocultos com os valores de `ler_grupo`, e o `atualizado_em` como veio (texto). O canal aparece em leitura. Grupo novo: `canal = nenhum`.
- **RF-M06** Ligar "Restrito" abre "Este grupo passará a atender registros sensíveis". Desativar com `registros_abertos > 0` abre o diálogo que diz quantos são (RN-520). Só o "Confirmar" envia `confirmacao=true`; fechar o diálogo descarta. A confirmação não vale para um envio seguinte.
- **RF-M07** Cartão "Membros" (grupo já salvo e ativo para incluir): lista com nome, situação e marca de coordenador; incluir por `ComboboxDePessoa` (com `exigirEscolha`); "Coordenador" reenvia `incluirMembroGrupo` com a marca; "Retirar" com confirmação.
- **RF-M08** Cartão "Acesso por tipo de registro" (só finalidade `atendimento`): um `fieldset` por tipo (dez), rádios "Sem acesso", "Ler atribuídos", "Atender atribuídos", "Ler todos do tipo", com o efeito em texto. **Só os tipos alterados são enviados** a `definirAcessosGrupo`, para não desfazer o que outra pessoa gravou nos demais. Nada alterado: "Nada a salvar", sem chamada.
- **RF-M09** Cartão "Itens sensíveis" em leitura (`itens_sensiveis`), quando houver.

### Papéis

- **RF-M10** (TELA-208) Três blocos de leitura: a matriz papel por funcionalidade (`MATRIZ_DE_PERMISSOES`), com texto em toda célula, cabeçalho e primeira coluna fixos, e lista por papel abaixo de 768 px; pessoas por papel, cada número com link para `/administracao/usuarios?papel=<p>`; grupo por tipo (`matriz_de_acessos`). "Exportar CSV" baixa o texto de `matrizEmCsv` por `Blob` no navegador.
- **RF-M11** "Por que esta pessoa vê este registro?" (RF-329): `ComboboxDePessoa`, número do registro e a ação `explicarAcesso`; mostra as frases do caso de uso. O título do registro segue o que a RPC devolve (nulo quando o administrador não pode lê-lo). Sem quadro no Figma: cartão com formulário no padrão aprovado.

### Estrutura, categorias e serviços

- **RF-M12** (TELA-241) Abas "Departamentos" e "Localizações" (`?aba=`), com nome, pessoas, situação e, no departamento, o gestor ou o selo "Sem gestor". Criar e editar em diálogo (nome, gestor, ativo). A tela não promete encaminhamento de aprovação a partir do gestor do departamento (seção 12).
- **RF-M13** (TELA-242) Abas por tipo (Incidentes, Problemas, Mudanças, Requisições = `item_requisicao`). Árvore pelo `nivel`, com "Sensível" e o grupo, situação e o uso (RF-M15). Diálogo: nome, categoria pai (mesmo tipo, ativa), "Sensível", grupo (obrigatório se sensível; ativos de atendimento) e "Ativa". O tipo não muda.
- **RF-M14** Desativar categoria em uso avisa antes: "<n> registros usam esta categoria. Eles não mudam." Marcar ou desmarcar "Sensível" avisa: "Vale para os registros novos. Os que já existem não mudam." e pede confirmação.
- **RF-M15** Coluna de uso: o número de `contar_uso_de_categorias`; sem número e `em_uso` verdadeiro, "Em uso"; senão, "Sem uso".
- **RF-M16** (TELA-243) Tabela com nome, dono, grupo padrão, criticidade (selo com texto), janela de manutenção e situação. Diálogo: nome, descrição, dono (`ComboboxDePessoa`), grupo padrão (ativos de atendimento, ou nenhum), criticidade, janela, sistemas afetados (um por linha, até 50) e "Ativo". Nome repetido aparece no campo. Valor atual desativado continua selecionável, marcado "(inativo)", para salvar não o apagar.

### Comum

- **RF-M17** Recusa do servidor mantém o que a pessoa digitou (`onSubmit` com `startTransition`); `40001` pede para atualizar; `MensagemDaAcao` anuncia; depois de gravar, `router.refresh()`. Diálogo com `<form>` fica fora do formulário da tela. `FalhaDeDependencia` na leitura desenha o estado de erro com "Tentar de novo".
- **RF-M18** Nenhuma ação desta spec pede reautenticação: o RF-D20 da spec 0021 exclui "as ações de grupos e de estrutura", e nenhuma concede ou toma conta privilegiada (decisão DA-03).

Não funcionais: os da spec 0021 (CSP sem `style`, 320 px sem rolagem horizontal fora das abas e tabelas, teclado, axe sem violação, tema claro e escuro). Cliente não importa valor de módulo com Zod.

## 5. Telas e rotas

| Tela | Rota | Nome em `lib/rotas.ts` |
| --- | --- | --- |
| TELA-200 | `/administracao` | `administracao` |
| TELA-206 | `/administracao/grupos` | `administracao.grupos` |
| TELA-207 | `/administracao/grupos/novo`, `/administracao/grupos/[grupo]` | `administracao.grupos.novo`, `administracao.grupo` |
| TELA-208 | `/administracao/papeis` | `administracao.papeis` |
| TELA-241 | `/administracao/estrutura-organizacional` (premissa do design) | `administracao.estrutura` |
| TELA-242 | `/administracao/categorias` | `administracao.categorias` |
| TELA-243 | `/administracao/servicos` | `administracao.servicos` |

`[grupo]` que não é inteiro positivo, ou grupo inexistente: `notFound()` depois da guarda. Fontes: `docs/11-design/telas-administracao-e-relatorios.md` (241 a 243 com quadros; 200, 206 a 208 com quadros 1280 e 360).

## 6. Contratos (só o novo)

`public.contar_uso_de_categorias() returns jsonb`, `stable security definer set search_path = ''`:

```sql
  perform privado.entrar_na_administracao(null);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', c.id, 'registros', x.n) order by c.id)
      from public.categorias_registro c
      join (select t.categoria_id, count(*) as n from public.tarefas t
             where t.categoria_id is not null and not t.sensivel
             group by t.categoria_id) x on x.categoria_id = c.id
     where not c.sensivel), '[]'::jsonb);
```

- `revoke execute` de `public`, `anon` e `service_role`; `grant` a `authenticated`.
- Esquema novo, estrito, em `lib/dados/configuracao.ts`: `z.array(z.strictObject({ id: z.number().int().positive(), registros: z.number().int().positive() }))`. Falha da contagem não derruba a tela: cai em "Em uso" ou "Sem uso" e vai ao log.
- R10: função nova; `ler_categorias_e_servicos` e o esquema dela não mudam.
- Lote de demonstração: a guarda já exclui o perfil do lote em instalação mista, porque `privado.papeis_atuais` retira `administrador` dele (REV-029). O administrador real conta tudo, como o `em_uso` de hoje. Categorias, serviços e estrutura não têm lote próprio.

## 7. Segurança e ameaças

| Ameaça | Defesa | Prova |
| --- | --- | --- |
| Não administrador abre a tela ou chama a ação ou a RPC | proxy (404), guarda da página, da ação e do banco | CT-M06, CT-M10, Provas 400 e 401 |
| Contagem revela quantos registros sensíveis existem (RN-525) | categoria sensível sem número; registro sensível fora da contagem | CT-M11, Prova 402 |
| Sessão roubada de administrador põe uma conta num grupo, amplia o acesso do grupo ou tira "sensível" de categoria | já possível pelas ações existentes (specs 0011 e 0013). Aqui: confirmação, trilha e aviso aos coordenadores de grupo restrito (RN-531). Sem reautenticação (DA-03) | risco registrado, PEND proposta |
| Salvar sobrescreve mudança alheia | `atualizado_em`; nos acessos, só o alterado (RF-M08) | CT-M03, CT-M14 |
| Salvar o grupo apaga canal, calendário ou SLA | campos ocultos com o valor lido | CT-M02, CT-M13 |
| Texto de nome ou descrição com marcação | escape do React; nenhum `dangerouslySetInnerHTML` | CT-M08 |
| CSV com fórmula | o texto é constante do código, sem dado de usuário | CT-M04 |

## 8. Casos de teste

Unitários (`tests/unit/administracao-estrutura*.test.ts`): CT-M01 seções da moldura só com rota existente; CT-M02 formulário do grupo devolve os campos ocultos sem mudança; CT-M03 só os níveis alterados são enviados; CT-M04 CSV da matriz; CT-M05 texto de uso (número, "Em uso", "Sem uso") e árvore por nível; CT-M06 toda página chama `sessaoDaAdministracao()` antes dos parâmetros, sem `loading.tsx`; CT-M07 esquema novo recusa chave a mais; CT-M08 nenhum `dangerouslySetInnerHTML` nas pastas da administração.

Ensaio (`qa/banco/administracao-estrutura.sql`, prefixo `AES`, fixtures `c2e00000-...`, antes do `configuracao.sql`): CT-M09 (AES01) contagem correta por categoria; CT-M10 (AES02) recusa `anon`, agente, coordenador, auditor, administrador sem o segundo fator exigido, inativo e administrador do lote em instalação mista, e `anon` sem `execute`; CT-M11 (AES03) categoria sensível e registro sensível fora; CT-M12 (AES04) categoria marcada sensível não muda o `sensivel` dos registros que já existem (sustenta o texto do RF-M14).

Regressão (`qa/banco/provar-regressao.sh`): Prova 400 tira a linha `  perform privado.entrar_na_administracao(null);` (espera AES02); Prova 401 troca o `revoke` por `grant` a `anon` (espera a parte de `anon` do AES02); Prova 402 tira `not t.sensivel` e `where not c.sensivel` (espera AES03). Sobram 403 a 419. As guardas das RPCs antigas já têm as provas das specs 0011 e 0013.

e2e (`tests/e2e/adm-estrutura.e2e.mjs` e o falso em `adm-estrutura-falso.mjs`, `E2E_SO_ADM_ESTRUTURA=1`): CT-M13 criar e editar grupo com as duas confirmações e os campos preservados; CT-M14 membros e acessos; CT-M15 departamento e localização; CT-M16 categoria (criar, sensível sem grupo recusada, desativar em uso); CT-M17 serviço com nome repetido; CT-M18 matriz, CSV e explicar acesso; CT-M19 404 das sete rotas para agente e auditor, igual ao da rota inexistente; CT-M20 axe, CSP e 360 px em todas.

Entrega: `npm run teste:entrega`, `PROVAS_DESDE=<commit de partida>` e o e2e da área.

Aceite: os critérios dos RF-325, RF-326, RF-329 e RF-338 passam pelas telas; do RF-324, o ciclo de gestores continua recusado na TELA-203.

## 9. Migrações

`20270110100000_cria_contagem_de_uso_de_categorias.sql`. Só função nova, idempotente. Nenhuma tabela, coluna ou política.

## 10. Documentação e release

CHANGELOG, `AGENTS.md` (moldura com várias seções, falso novo, `E2E_SO_ADM_ESTRUTURA`, linhas de forma fixa das Provas 400 a 402, contagens do ensaio), README se listar telas.

## 11. Ordem de implementação

1. Moldura, `/administracao`, rotas.
2. Grupos (206 e 207).
3. Categorias (com a migração) e serviços.
4. Estrutura.
5. Papéis.

Se o dia não bastar, sair nesta ordem, sem mexer no resto: RF-M11 (explicar acesso), "Exportar CSV", contagem por categoria (fica "Em uso"; dispensa a migração e as Provas 400 a 402).

## 12. A verificar (R4)

- Se o gestor do departamento entra em alguma regra de aprovação (nesta leitura, nenhuma migração lê `departamentos.gestor_id` para isso; a nota do design supõe que sim).
- CT-M12: que a categoria sensível não altera registros existentes.
- `matriz.ts` ainda é igual à matriz de `autenticacao-e-papeis.md` (há teste; rodar).
- Se uma pessoa real pode ser incluída em grupo do lote de demonstração, ou o contrário: não vi guarda de lote em `incluir_membro_grupo`.
- Figma: os quadros não foram abertos nesta leitura; usei os dois documentos de `docs/11-design`.

## 13. Decisões abertas (PO)

| # | Decisão | Recomendação |
| --- | --- | --- |
| DA-01 | TELA-200 só com atalhos, sem indicadores | Sim; o painel completo depois, com a TELA-201 |
| DA-02 | Auditor em leitura nas TELA-241 a 243 (mapa) | Adiar: exige regra por caminho no proxy e telas sem botões |
| DA-03 | Reautenticação para acesso de grupo, grupo restrito e categoria sensível | Não agora; decidir junto da PEND-282 |
| DA-04 | Aba "Gestores" da TELA-241 | Adiar; o gestor é corrigido na ficha e na importação |
| DA-05 | "Explicar acesso" sem quadro no Figma (RF-329 é MVP) | Incluir com o padrão de formulário; Designer confere no código |
| DA-06 | Contagem sem número para categoria sensível | Aceitar |

Nota (2026-12-23): o PO (delegado) decidiu que DA-01 a DA-06 seguem a recomendação da tabela. A DA-03 tem condição do G1 (`docs/09-seguranca/revisao-spec-0031.md`, seção 3 e C2).

## 14. Pendências propostas (sem número)

- TELA-200 completa e checklist de go-live (complementa a PEND-272).
- Visão do auditor em estrutura, categorias e serviços.
- Aba "Gestores" com correção em lote.
- Trava de concorrência em `definir_acessos_grupo` no próprio banco.
- Reautenticação nas ações que ampliam acesso a registros.
- Guarda de lote de demonstração na inclusão de membro, se a conferência da seção 12 confirmar a falta.
- Editor dos grupos com acesso sensível por item (RF-330), junto do editor de catálogo.

## 15. Estimativa

Um dia de agente (8 a 10 horas), sem folga, com a lista de corte da seção 11. É estimativa, não medida: as sete telas são formulários sobre servidor pronto, e o maior custo é o falso do e2e. Não inclui G1, revisão do código nem revisão humana, que podem pedir outra volta.

## Aprovação

| | |
| --- | --- |
| **PO** | aprovada (delegado, 2026-12-23: DA-01 a DA-06 pela recomendação) |
| **G1 (segurança)** | aprovada com condições C1 a C7 (`docs/09-seguranca/revisao-spec-0031.md`, 2026-12-23); emenda na seção 16 |
| **Revisor humano** | pendente |

## 16. Emenda do G1 (C1 a C7)

Esta seção vale sobre o corpo quando divergem.

### 16.1 C1: explicação de acesso sem o sensível (G0031-01, PEND-621)

`public.explicar_acesso` (cópia inteira em `20270110100100`, mesma assinatura):

- registro sensível que quem pergunta não passa em `privado.passa_trava_sensivel` é recusado com `28S01`, sem `ve`, `atende` nem `motivos`; a tela mostra "Este registro é sensível e a explicação não está disponível para você.";
- o motivo `item_da_requisicao` que aponta item sensível que quem pergunta não alcança sai da resposta (só ele: a filha não diverge do pai na marca sensível);
- a consulta atendida grava `acesso.explicado` na trilha (`privado.registrar_acao_de_pessoas`), com a pessoa e o número, sem o título;
- o auditor passa a trava e continua recebendo tudo.

Divergência declarada do RF-329: ninguém explica pela tela o acesso a um registro sensível que não alcança (o auditor recebe 404 na área nesta versão).

### 16.2 C2: aviso da inclusão em grupo que abre registro sensível (G0031-02)

Em `public.incluir_membro_grupo`, o aviso da RN-531 vale na primeira inclusão quando o grupo tem a marca "Restrito" ou abre registro sensível por alguma origem da trava (`privado.grupo_abre_sensivel`: grupo restrito de categoria sensível ativa, de item sensível, linha em `grupos_acesso_sensivel`, registro sensível atribuído ou restrito ao grupo, linha em `grupos_sensiveis_tarefa` de registro sensível). Sem coordenador além de quem age e de quem entra, avisa os demais administradores ativos (fora do lote de demonstração). Resíduos: inclusão vinda de convite (`privado.concluir_convite`) e registro sensível que chega ao grupo depois da inclusão. A RF-M06 pede confirmação também para desligar "Restrito". Sem reautenticação (DA-03): risco residual no registro de riscos, PEND própria.

A linha da seção 7 sobre a sessão roubada passa a ler: "confirmação, trilha e aviso aos coordenadores do grupo que abre registro sensível, ou aos administradores quando não há coordenador".

### 16.3 C3: guardas do lote de demonstração (G0031-03)

Sem `instalacao.demo_dedicada`, recusa com `22023` e `detail = 'lote'`: pessoa e grupo de lotes diferentes em `incluir_membro_grupo`; grupo do lote em `privado.grupos_do_convite` (o convite é de pessoa real; cobre `convidar_usuario` e `importar_usuarios`); grupo pai de outro lote em `salvar_grupo`; grupo restrito do lote em `salvar_categoria`; grupo de suporte ou dono do lote em `salvar_servico`. A guarda fica nas RPCs, não em gatilho. Mensagem na tela: "A pessoa ou o grupo escolhido pertence a outro conjunto de dados.", sem citar o lote.

### 16.4 C4: a contagem não é um total (G0031-05)

RF-M14 passa a dizer "Ao menos <n> registros usam esta categoria. Eles não mudam." A contagem exclui registros sensíveis e categorias sensíveis e inclui os do lote de demonstração (RN-665: só o administrador real a chama).

### 16.5 C5 a C7

- **C5:** toda página, inclusive `/administracao`, e todo `generateMetadata` chamam `sessaoDaAdministracao()` antes de `params`, `searchParams` e de qualquer leitura.
- **C6:** as provas são 400 a 419, uma linha cada (`qa/banco/provar-regressao.sh`, marcas por comentário no fim da linha nas migrações `20270110100000` e `20270110100100`): 400 guarda da contagem, 401 o `revoke`, 402 o registro sensível, 403 a categoria sensível, 404 a recusa do sensível, 405 a omissão do item, 406 a trilha, 407 a 412 as guardas do lote (membro, convite, categoria, pai, grupo e dono do serviço), 413 a condição do grupo sensível no aviso, 414 o aviso aos administradores e 415 a 419 cada origem do sensível. O ensaio é `qa/banco/administracao-estrutura.sql` (AES01 a AES07).
- **C7:** o CSV continua só de `matrizEmCsv()`; dado de pessoa ou de registro exige emenda.

### 16.6 Migrações

`20270110100000_cria_contagem_de_uso_de_categorias.sql` (a função nova) e `20270110100100_corrige_grupos_estrutura_e_explicacao.sql` (cópias inteiras de `privado.grupos_do_convite`, `salvar_grupo`, `incluir_membro_grupo`, `explicar_acesso`, `salvar_categoria` e `salvar_servico`, mais `privado.grupo_abre_sensivel`, sem execução para a sessão). R10: mesmas assinaturas; o código anterior lê a mesma forma.

## 17. Desvios da implementação

1. A TELA-200 entrega os atalhos por seção (a partir de `components/administracao/secoes.ts`) e o "Convidar usuário"; o painel da instalação fica para a Fase 2 (PEND-627). O item "Início" da moldura só fica marcado na própria `/administracao` (`exato`), para não marcar duas seções ao mesmo tempo.
2. O editor dos grupos com acesso sensível por item (RF-330) não entrou: a ficha do grupo só lista os itens sensíveis que o grupo atende (PEND-632).
3. As tabelas largas da TELA-208 usam a classe nova `.tabela-fixa` (cabeçalho e primeira coluna fixos, rolagem dentro do bloco); abaixo de 768 px a matriz vira uma lista por papel, para não haver rolagem horizontal da página.
4. As traduções das recusas por `detail` (`22023:lote`) moram em `lib/dados/rpc.ts`, comuns a todas as leituras: a chave com o `detail` vence a do código sozinho.
5. O e2e substitui, no falso, `listar_grupos`, `listar_estrutura` e as RPCs dos membros da administração por versões com o mesmo efeito nos perfis dela (`tests/e2e/adm-estrutura-falso.mjs`).
