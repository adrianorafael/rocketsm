# Changelog

Todas as mudanças relevantes do **FeedSM** são registradas aqui.

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).
Versionamento: [SemVer](https://semver.org/lang/pt-BR/), aplicado como a regra **R13** do
[Development Pattern for Web Apps](https://github.com/adrianorafael/development-pattern-for-web-apps)
define: "quebrar" significa quebrar para **quem usa o aplicativo**.

A versão é mantida no campo `version` do `package.json`: ele é a fonte da verdade, não a
tag do Git.

## [Não lançado]

## [0.52.3] - 2026-12-31

### Testes
- Onda de testes da spec 0035: Provas 530 a 540 (revisão imutável, bastidores do histórico, selos só do administrador em aal2, rever até, extras, citado por, destino citado, envio e leitura da imagem, tipo pelos bytes), cada uma derrubando a verificação BCN da sua guarda; a linha do tamanho da imagem é redundante com o teto do base64 e fica sem prova. 503 provas no total.
- E2e da base (`E2E_SO_CONHECIMENTO=1`, 538 verificações): texto rico baixado sob demanda, envio e leitura da imagem pelas rotas reais, aviso do trecho com forma de marca, recusa de outra origem e 404 da imagem inexistente; falsos de `anexar_imagem_artigo` e `ler_imagem_artigo`.
- BCN14c a BCN14e falham como verificação, não interrompendo o arquivo, quando o erro tem outro SQLSTATE.

### Corrigido
- Os campos de arquivo dos dois modos do editor ganharam rótulos próprios ("Imagem para o texto rico" e "Imagem para o Markdown").

## [0.52.2] - 2026-12-31

### Adicionado
- Texto rico: aviso quando um trecho digitado ou colado tem a forma de uma marca do Markdown (como `[a](b)` ou `|` numa célula) e seria lido como marca, conferido pela ida e volta no leitor 400 ms depois da última edição (spec 0035, seção 8, item 10).

### Testes
- Ensaio completo com as baterias de ataque: 3945 verificações (as tabelas da spec 0035 diante das baterias; os 8 BCN14 a mais).

## [0.52.1] - 2026-12-31

### Corrigido
- Imagem do artigo sem sessão é 404, não o redirecionamento ao login (a RPC já devolve nulo sem sessão).
- O envio confere a origem pelo host do próprio pedido (`x-forwarded-host` ou `host`), como o Next nas ações, e não pela `NEXT_PUBLIC_SITE_URL` (o e2e e as prévias servem em outro endereço).
- Colar ou arrastar imagem no texto rico usa o número do artigo de agora (o editor guardava o da criação: no artigo novo, depois de salvar, a imagem não entrava); uma cola com texto e imagem juntos (Office) segue como texto.
- O botão "Imagem" do modo Markdown insere no texto de agora: o que se digitou durante o envio fica.
- O texto alternativo com colchete ou quebra de linha não fecha a imagem antes no Markdown gravado pelo texto rico.

## [0.52.0] - 2026-12-31

### Adicionado
- Spec 0035, entrega C: modo de texto rico no editor de artigo (TipTap, baixado só ao abrir), ao lado do Markdown, com a barra de marcas e blocos, o menu do "/" numa linha vazia, mover bloco com Alt+Shift+setas e aviso, recolhível, tarefas e tabela. A conversão é pura e provada pela ida e volta no leitor: o bloco que mudaria fica como Markdown intacto, e abrir e fechar sem editar não grava revisão.
- Imagens no artigo: botão "Imagem" nos dois modos e colar ou arrastar no texto rico, com o texto alternativo pedido. PNG, JPEG, GIF ou WebP de até 3 MB, tipo pelos bytes (duas portas com as mesmas fixtures), sem SVG. Migração `20270115100200_cria_imagens_do_artigo.sql`, aditiva, com `public.imagens_artigo`, `anexar_imagem_artigo` e `ler_imagem_artigo`; rotas `POST /anexos/artigos` e `GET /anexos/artigos/<id>`, fora do grupo da base para o portal também ver.
- Modelos ao criar artigo: procedimento do time, orientação ao usuário, solução de problema e política.

### Dependências
- `@tiptap/core`, `pm`, `react`, `starter-kit`, `extension-blockquote`, `extension-list` e `extension-table` 3.35.3 (aprovadas na seção 10 da spec 0035; `npm audit --omit=dev` sem vulnerabilidade).

### Testes
- `tests/unit/conhecimento-editor.test.ts` (ida e volta de todos os casos da fixture do leitor e dos modelos), `conhecimento-imagens.test.ts` e `conhecimento-imagens-rotas.test.ts`; ensaio BCN14 (3804 verificações sem ataques). E2e e provas no card da onda de testes da spec 0035.

## [0.51.1] - 2026-12-31

### Corrigido
- Âncoras dos títulos (spec 0035, entrega B): o título entra no índice só pelos primeiros 200 caracteres e o contador de repetição é por base, para o leitor não voltar ao custo quadrático da PEND-565; o índice para em 200 títulos (`MAXIMO_NO_INDICE`).
- A prévia do editor e a versão aberta na aba Versões mostram como link os artigos citados que a pessoa lê; a lista do `[[` só oferece artigos publicados.
- Contagem do ensaio na documentação: 3937 verificações.

### Testes
- Os falsos do e2e respondem às RPCs da spec 0035 (avaliação, histórico, meu trabalho e citações) com formas mínimas.

## [0.51.0] - 2026-12-31

### Adicionado
- Spec 0035, entrega B: o leitor de artigos entende avisos (`> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`), lista de tarefas (`- [ ]`, `- [x]`) e o recolhível na forma exata (`<details>`, `<summary>`), sem deixar passar HTML do autor. Todo texto sem a sintaxe nova sai igual ao de antes (`tests/fixtures/markdown-referencia.json`).
- Links entre artigos: `[título](KB0000001)` vira link para o artigo que a pessoa lê (no console, a página do artigo; no portal, a página do portal) e o resto sai marcado como indisponível, igual para inexistente e ilegível. No editor, `[[` e parte do título abrem a lista de artigos para ligar.
- "Citado por" no artigo do console: os publicados que citam este e que a pessoa lê. Migração `20270115100100_cria_referencias_do_artigo.sql`, aditiva, com `public.referencias_artigo` refeita a cada versão publicada e as RPCs `ler_citado_por` e `resolver_artigos_citados`.
- Índice dos títulos ("Neste artigo") no console e no portal, à direita acima de 1024 px.

### Corrigido
- Entrega A: a restauração de versão da spec 0029 apontava como "no ar" a última revisão do rascunho; agora anexa a revisão de restauração com o conteúdo restaurado. A aba Histórico mostra um texto neutro a quem não lê os bastidores.

### Testes
- Ensaio `qa/banco/base-wiki.sql` (BCN01 a BCN13, prefixo `c3500000`); `tests/unit/conhecimento-leitor-estendido.test.ts`. Provas da spec 0035 e e2e no card da onda de testes.

## [0.50.0] - 2026-12-31

### Adicionado
- Spec 0035, entrega A (base de conhecimento a partir do Feed Wiki): toda gravação do artigo vira uma revisão em `public.revisoes_artigo`, imutável (55000 também para o dono; some só com o artigo) e encadeada por selo `sha256`. As versões publicadas antigas entram como revisões herdadas. Migração `20270115100000_cria_revisoes_do_artigo.sql`, aditiva.
- Aba "Histórico" do artigo no console: quem gravou, quando, com que comentário, quais foram publicadas e qual está no ar; comparar duas revisões; restaurar uma no rascunho; "Conferir selos" para o administrador em aal2. O editor ganha "O que mudou nesta gravação" (até 300 caracteres).
- Data de rever (até três anos) com faixa no artigo vencido e o bloco "Meu trabalho" na lista (meus rascunhos e os publicados a rever nas categorias em que escrevo).
- "Este artigo ajudou?" no console e no portal: uma resposta por pessoa, comentário no "não" que só quem escreve na categoria lê, limite de 30 por minuto. O comentário some quando o perfil é anonimizado.
- "Baixar em Markdown" do artigo publicado, em `/conhecimento/[numero]/markdown`.
- RPCs novas: `salvar_artigo_com_comentario`, `ler_historico_artigo`, `ler_revisao_artigo`, `restaurar_revisao_artigo`, `conferir_selos_artigo`, `definir_rever_ate_artigo`, `avaliar_artigo`, `ler_extras_do_artigo` e `ler_meu_trabalho_na_base`, lidas por esquema Zod estrito.

### Testes
- `tests/unit/conhecimento-revisoes.test.ts`. O ensaio BCN, as provas 530 em diante e o e2e da entrega ficam no card da onda de testes da spec 0035.

## [0.49.0] - 2026-12-30

### Adicionado
- Spec 0032, entrega B (seção 17): TELA-216, aba "Identidade visual" do portal, com a cor primária e o texto de boas-vindas. TELA-217, Marca, com a cor primária da instalação e o link para a identificação da spec 0034, que continua a única a gravar o nome da empresa e o encarregado.
- Contraste em duas portas: `lib/dominio/catalogo/marca.ts` e `privado.contraste_com_branco`, com as fixtures `tests/fixtures/marca-casos.json`. Abaixo de 4,5:1, a tela prende o salvar e o banco recusa (`23514`, `contraste`). Hover e ativo saem por aritmética inteira (85% e 70%).
- Migração `20270114101700_cria_identidade_e_marca.sql`, aditiva. Leituras novas `ler_identidade_do_portal` e `ler_marca_da_instalacao`, gravações `salvar_identidade_do_portal` e `salvar_marca_da_instalacao`. Desvio: a data da seção 10 ficaria antes de migrações já aplicadas.
- O portal usa a cor (a própria, ou a da instalação quando não é a de fábrica) por uma folha da mesma origem, `/estilos/marca?cor=`. A folha não lê o banco, revalida a cor e vale só sob `[data-marca]` no tema claro (condição C8). Só os botões principais mudam; o cabeçalho continua neutro. O início do portal mostra o texto de boas-vindas.
- Ensaio ADC14 e ADC02r a ADC02u; Provas 438 (contraste) e 439 (guarda).

### Mudado
- O resto dos quadros (logotipos, favicon, cor de destaque, rodapé, nome exibido e remetente, que não têm consumidor) fica para a PEND-637 (Fase 2). A PEND-297 ganha a mitigação certa, e a PEND-364 volta a ficar em parte aberta.

## [0.48.4] - 2026-12-28

### Documentação

- RB-15: o caminho da única administradora com mais de um fator, que não tem quem redefina o segundo fator (PEND-293).
- `docs/provisionamento.md`, "Instalação sem administrador ativo": os ramos sem pessoa elegível e com convite não aceito (PEND-364).
- A falta de reautenticação nas ações que abrem registro sensível (PEND-630) fica marcada para o revisor humano (R19), como pede a revisão da spec 0031.

## [0.48.3] - 2026-12-28

### Corrigido

- O despacho de notificações aplica ao perfil isolado de demonstração a mesma restritiva de `tarefas`: o e-mail e o aviso no app de registro do lote com grupo, solicitante ou responsável de fora não saem mais para ele (PEND-603; `privado.destinatario_pode` em `20270114101600`; CSN28 e Prova 526).

## [0.48.2] - 2026-12-28

### Alterado

- A sessão vale no máximo 24 horas e cai depois de 8 horas sem uso (`auth.sessions` em `supabase/config.jsonc` e o passo 4 do provisionamento; PEND-295). No projeto hospedado o valor vem do painel, e o recurso pode depender do plano (a verificar).
- Decisões de go-live registradas nas pendências: retenção de fábrica confirmada pelo checklist (PEND-003), MFA de administrador exigido pelo checklist (PEND-294), aviso de troca de senha no lugar de `secure_password_change` (PEND-297), desvio do /64 declarado (PEND-357); `--recuperar-acesso` e a confirmação de fatores por link vão para a Fase 2 (PEND-236 e PEND-298).

## [0.48.1] - 2026-12-28

### Corrigido

- As mensagens da resposta e da resolução aos filhos concordam no plural ("2 restritos ficaram de fora", "2 ficaram abertos"); a cobertura do domínio volta a 100% dos ramos.
- O e-mail do encarregado na política de privacidade fica numa linha própria, com o alvo de toque mínimo, e quebra em qualquer ponto a 320 px.

## [0.48.0] - 2026-12-28

### Adicionado

- A política de privacidade (`/politica-de-privacidade`, sem sessão) mostra quem trata os dados: o nome da empresa e o encarregado configurados na identificação da instalação, com o e-mail como link (spec 0034, seção 19; PEND-146).
  - Sem identificação, ou se a leitura falha, volta ao texto genérico, com o log `privacidade.contato_falhou`.
  - O texto completo editável pela administração ficou para a Fase 2 (PEND-636).
- Migração `20270114101500`: o nome da empresa ganha o grant de leitura a `anon`, como o encarregado já tinha. Ensaio ADG06 e Prova 525.

## [0.47.0] - 2026-12-28

### Adicionado

- Incidente pai com filhos abertos (spec 0024, leva C2b, RF-IN31): uma faixa no pai diz quantos filhos estão abertos.
  - "Responder aos filhos" manda a mesma nota pública a todos eles.
  - Com o pai resolvido, "Resolver os filhos" resolve os filhos com o código e a solução do pai, também os que quem resolve não lê.
  - Os restritos ficam de fora, e os que a guarda da resolução recusa continuam abertos. Até 100 filhos por vez.
- Funções `contar_filhos_abertos`, `responder_aos_filhos` e `resolver_com_filhos`, mais a recusa do filho com paridade com a guarda da resolução; ensaio AIC13 a AIC19 e Provas 512 a 524.

### Alterado

- O ensaio da cópia (AIC08b) tenta gravar e apagar pela Data API como quem atende o incidente, não só como quem não atende.

### Corrigido

- O diálogo "Pessoas em cópia" tinha dois botões "Fechar" (o do diálogo e o do rodapé); o do rodapé virou "Voltar", como nos outros diálogos do console.

## [0.46.0] - 2026-12-28

### Adicionado

- Pessoas em cópia no incidente (spec 0024, leva C2, RF-IN32). Quem atende inclui e retira pessoas pelo diálogo "Pessoas em cópia" do resumo:
  - até 10 pessoas, do mesmo lote do registro;
  - nunca no registro restrito;
  - o solicitante e o responsável não saem por ali;
  - cada mudança fica na trilha (`copia.incluida`, `copia.retirada`);
  - quem é incluído recebe aviso no app.
- Funções `incluir_em_copia` e `retirar_de_copia`; ensaio AIC07 a AIC12 e Provas 506 a 511.

### Corrigido

- Trilha de auditoria (TELA-235): o link da data e a opção "Incluir demonstração" tinham alvo menor que 44 px.

## [0.45.1] - 2026-12-28

### Corrigido

- A faixa de erro conhecido punha os botões dentro do parágrafo da faixa (HTML inválido), e o React acusava erro de hidratação no incidente: os botões vão na área de ação da faixa.

## [0.45.0] - 2026-12-28

### Adicionado

- Aba Aprovações no incidente (spec 0024, leva C1): lista só de leitura, com o nível, o aprovador (e em nome de quem, na delegação), a situação e a data da decisão, sem o comentário. Só aparece quando o incidente tem aprovação.
- Faixa de erro conhecido do serviço no incidente aberto (TELA-131): até três artigos publicados do serviço, com "Ver artigo", "Vincular" e, quando o solicitante lê o artigo, "Usar o contorno na resposta", que põe o texto no editor sem enviar.
- Leituras `ler_aprovacoes_do_registro` e `erros_conhecidos_do_registro`, com a guarda do console, o lote do perfil isolado e nada para o registro sensível; ensaio AIC e Provas 500 a 505.
- Emenda da leva C na spec 0024 (seção 18): a menção vai para a Fase 2 (PEND-635); a cópia e a resposta aos filhos ficam para a C2.

### Corrigido

- A verificação CSN22b do ensaio do sino deixou de depender do relógio: sem o filtro do dono, ela só caía quando poucos avisos de outros arquivos eram do último minuto.

## [0.44.2] - 2026-12-28

### Corrigido

- A trilha guardava no endereço os 50 primeiros cursores e repetia a página 51; agora guarda os 50 mais recentes, e "Anterior" além de 50 páginas volta à primeira.
- O detalhe do evento abria abaixo das 50 linhas, fora da vista: o link agora leva até ele, e em telas largas o painel ao lado acompanha a rolagem.

## [0.44.1] - 2026-12-28

### Corrigido

- A trilha de auditoria não passava do milésimo evento do período: depois da vigésima página, "Próxima" sumia e o resto nunca aparecia. A página agora aplica o cursor na própria seleção, e todo evento do período é alcançável (o total continua mostrado até 1.000).
- Os links da trilha não fazem mais pré-busca: a leitura grava o acesso a dado pessoal, e uma pré-busca seria um acesso que ninguém fez.
- Uma data que não existe no calendário no endereço da trilha (como 31 de fevereiro) volta ao período padrão com o aviso, em vez de chegar ao banco.

## [0.44.0] - 2026-12-28

### Adicionado

- Trilha de auditoria na administração (TELA-235, spec 0034, entrega B): filtros por período (até 92 dias, 7 por padrão), pessoa, número do registro, tipo de evento e demonstração; lista de 50 em 50 do mais recente para o mais antigo, com "Anterior" e "Próxima"; e o detalhe do evento com antes e depois lado a lado e os campos que mudaram marcados. Nada ali se edita, apaga ou exporta. O item "Auditoria" entrou em Controle na moldura da administração.
- Leituras `public.ler_trilha_de_auditoria` e `public.ler_evento_de_auditoria`: o mesmo predicado da política da trilha, o vínculo com registro sensível fora para quem não é auditor, a máscara da LGPD (o convite que não existe mais sai mascarado inteiro) e autor e alvo lidos dos cadastros, nunca da carga. Filtrar por pessoa e abrir registro sensível ficam gravados como acesso a dado pessoal a cada leitura.
- Ensaio `qa/banco/administracao-auditoria.sql` (ADB01 a ADB12) e Provas 469 a 476.

### Pendente

- O acesso do auditor às telas (PEND-633) e a exportação da trilha (PEND-634) ficam para a Fase 2; as leituras já aceitam o papel de auditor.

## [0.43.5] - 2026-12-28

### Alterado

- O link "Aprovações" do cabeçalho do portal deixou de contar todo o histórico de aprovações da pessoa a cada página: a leitura nova `public.tenho_aprovacoes` para na primeira aprovação encontrada, com as mesmas condições da central. A contagem continua só na central (PEND-553; migração 20270114100900, verificações ARA25a e ARA25b, Provas 467 e 468).

### Corrigido

- O e2e do atendimento procurava o motivo "Outro" da espera na página inteira e achava dois campos desde a entrega B2; agora procura só no diálogo aberto.
- O e2e da entrega B2 esperava habilitar o botão "Salvar impacto e urgência", que fica `aria-disabled` sem mudança: agora confere o atributo e clica forçado, provando que o envio se barra no `onSubmit`.

## [0.43.4] - 2026-12-28

### Corrigido

- Quem abria o próprio incidente ou pedido pelo portal ou por e-mail não recebia a confirmação de abertura, porque o despacho tirava o autor de todo evento. Agora a confirmação de criação sai para o solicitante, como manda a exceção da RN-454; pelo atendimento, pela API e nos outros eventos, o autor continua sem aviso (PEND-597; migração 20270114100800, verificações CDP12a e CDP12b, Provas 465 e 466).

## [0.43.3] - 2026-12-28

### Corrigido

- A anonimização de um registro (LGPD) deixava para trás textos escritos por pessoas no problema (solução definitiva, justificativas) e na mudança (justificativas, lições, revisão pós-implementação, quem revisou e quem abriu a exceção do congelamento), e o autor do escalonamento. Agora limpa todos eles (PEND-529; migração 20270114100700, verificações AIB21a a AIB21c, Provas 499, 463 e 464).

## [0.43.2] - 2026-12-28

### Corrigido

- A central de aprovações mostrava a nota pública formatada com as marcas cruas (`**`). Agora a nota formatada sai desenhada, como no console (PEND-513; leitura nova `ler_notas_da_aprovacao`, migração 20270114100600, verificações ARA24a a ARA24c, Provas 496 a 498).

## [0.43.1] - 2026-12-28

### Corrigido

- Cancelar ou concluir o último item de um pedido pelo console, enquanto alguém decide a aprovação desse item, podia travar as duas operações (deadlock). Agora as duas funções travam o pedido antes do item, na mesma ordem da decisão (PEND-556; migração 20270114100500, verificações ARA23a e ARA23b, Prova 495).

## [0.43.0] - 2026-12-28

### Adicionado

- Console do incidente (spec 0024, entrega B2):
  - O coordenador do grupo ajusta a prioridade com motivo e pode voltar à prioridade calculada. O cabeçalho mostra quem ajustou.
  - Quem atende muda impacto e urgência pela aba Detalhes. A prioridade sai da matriz, não desce do piso e não desfaz o ajuste do coordenador.
  - Quem atende escala o incidente:
    - funcional: vai a outro grupo que atende incidentes, no nível N2 ou N3;
    - hierárquico: avisa no app a coordenação do grupo.

    São até 10 escalonamentos por hora por pessoa. O cabeçalho mostra o selo "Escalado".
  - Só o coordenador declara incidente grave, e só em P1 ou P2. Ao declarar:
    - quem declarou fica como responsável, se o incidente não tinha nenhum;
    - a coordenação do grupo e do suporte do serviço e os administradores são avisados.

    O coordenador também retira a marca, fora de P1.
  - Incidente grave só resolve com problema vinculado ou com a justificativa "sem análise de causa" do coordenador. A reabertura apaga a justificativa.
  - Migrações `20270114100200`, `20270114100300` e `20270114100400`, aditivas (R10).

### Alterado

- Pela Data API, a sessão não grava mais `incidentes.incidente_grave` nem a coluna nova `sem_analise_de_causa`: as duas mudam só pelas funções. Também não muda a prioridade de registro ajustado. O código anterior só lia essas colunas.
- `privado.guardar_resolucao` aceita o grave justificado. Nenhum P1 passa a nascer grave (D-B12).

## [0.42.3] - 2026-12-28

### Adicionado

- Checklist de go-live avisa quando nenhuma definição de SLA está ativa (os registros ficariam sem prazo), com link para a tela de SLA; como o aviso das regras de notificação, não impede o go-live (PEND-607).

## [0.42.2] - 2026-12-28

### Alterado

- Console mais rápido em grupos grandes: a conferência de quem lê o conteúdo interno de um registro faz por chamada só o que depende do registro. Com 200 registros num grupo, a fila caiu de cerca de 1,9 s para 0,6 s e o resumo de 0,7 s para 0,15 s, com o mesmo resultado de acesso (PEND-421, em parte). Migração `20270114100100`, aditiva.

## [0.42.1] - 2026-12-28

### Corrigido

- Um relógio de SLA com erro não derruba mais a etapa de SLA do tique: cada relógio é avaliado à parte, os outros seguem com alertas e violações, e a falha vai ao log da execução só com o código (PEND-605). Migração `20270114100000`, aditiva.

## [0.42.0] - 2026-12-28

### Adicionado

- Administração: **Notificações** (`/administracao/notificacoes`), com as regras agrupadas por evento (canais e ativação por regra), os modelos de mensagem com as variáveis, a prévia ao vivo, o teste para o próprio e-mail e a restauração do texto de fábrica, e as entregas (as 200 mais recentes, filtro por canal e resultado, canais com problema e "Tentar agora" no detalhe), sem mostrar assunto, corpo nem endereço (spec 0034, entrega C). Sem migração.
- Console: link "Registrar pedido" nas filas, ao lado de "Registrar incidente", para agente e coordenador (PEND-622).

## [0.41.0] - 2026-12-28

### Adicionado

- Administração: página inicial (`/administracao`) com os atalhos por seção, **grupos** (lista, ficha com dados, membros, coordenadores e acesso por tipo de registro, grupo novo), **papéis** (matriz de acesso por papel com exportação em CSV, pessoas por papel, grupos por tipo e a explicação de por que uma pessoa vê um registro), **estrutura organizacional** (departamentos e localizações), **categorias** de registro por tipo (com o uso "ao menos N registros" ao desativar) e **serviços** (spec 0031). Migrações `20270110100000` e `20270110100100`, aditivas.

### Segurança

- A explicação de acesso recusa o registro sensível a quem não o lê, não mostra itens sensíveis de requisição comum e registra cada consulta na trilha de auditoria (PEND-621).
- Pessoa, grupo, grupo pai, grupo de suporte e dono de outro conjunto de dados de demonstração são recusados nas gravações de grupos, membros, categorias e serviços.
- O aviso aos administradores ao incluir alguém num grupo que atende registros sensíveis vale para todas as origens do acesso sensível, não só para a marca "Restrito".

## [0.40.0] - 2026-12-26

### Adicionado

- Administração: **catálogo** (`/administracao/catalogo`, com as abas Itens e Categorias), o **item** (dados, quem vê, sensível, visível sem login e publicação, com a lista do que falta para publicar), o **formulário** do item (rascunho, perguntas com tipo, opções, regras e condições, a pergunta com problema apontada e a versão nova ao publicar), as **aprovações** do item (níveis, modo, prazo, regras e substituto), os **modelos de tarefas** e os **portais** (endereço, quem acessa, navegação sem login com confirmação e portal padrão) (spec 0032, entrega A). Migrações `20270111100000` a `20270111100300`, aditivas.

### Segurança

- A vitrine sem login deixa de mostrar item cujo público é uma lista de grupos (PEND-610).

## [0.39.0] - 2026-12-26

### Adicionado

- Administração: telas da **matriz de prioridade** (`/administracao/prioridade`, em leitura com "Editar" e o histórico), dos **parâmetros gerais** (`/administracao/parametros`: fuso, fechamento automático do incidente e janela de edição de nota; os demais em leitura) e dos **estados e motivos** (`/administracao/estados-e-motivos`: estados por tipo em leitura e motivos de espera editáveis), pelas RPCs existentes, sem migração (spec 0033).

### Alterado

- SLA: a definição em edição não troca mais tipo e métrica (o banco já recusava) e mostra quantos relógios em curso ficam na versão atual.

## [0.38.0] - 2026-12-26

### Adicionado

- Administração: telas de **SLA** (`/administracao/sla`), da definição de SLA e do calendário de expediente (`/administracao/calendarios/[calendario]`): estado vazio com "Carregar padrão FeedSM" (as 28 definições da RN-303, os calendários padrão e os feriados nacionais), meta em minutos, horas ou dias com o exemplo de vencimento, versão nova quando a definição já tem relógios, faixas de expediente, feriados à mão ou por CSV e a confirmação do recálculo dos vencimentos (spec 0033). Migrações `20270112100000` e `20270112100100`, aditivas.
- Administração: tela **Autenticação** (`/administracao/autenticacao`) para exigir a verificação em duas etapas por papel, com confirmação do efeito imediato e reconfirmação do código; o modo de entrada aparece em leitura (spec 0033). Migração `20270112100300`, aditiva.

### Corrigido

- SLA: mudar "Pausa o SLA" de um motivo durante uma espera não deixa mais o relógio preso, em nenhum dos sentidos (spec 0033).
- SLA: a resposta de problema passa a ser cumprida quando o problema sai de `novo`; antes, todo problema violava (RN-303).
- SLA: o tique não avalia mais o prazo de relógio que ainda espera recálculo pelo calendário novo, o que gravava violação indevida e permanente.

## [0.37.0] - 2026-12-26

### Adicionado

- Spec 0034, entrega A: TELA-201 (`/administracao/checklist-de-go-live`), com os 13 itens na ordem fixa, "N de 13 concluídos", os itens manuais com observação e quem confirmou, o diálogo "Identificação" (empresa e encarregado) e "Declarar em produção" preso enquanto houver pendência; TELA-236 (`/administracao/privacidade-e-retencao`), com as abas Pedidos (atender, negar e anonimizar com o e-mail digitado e o código para conta privilegiada), Retenção (prazos com confirmação da redução e base legal com a sugestão) e Encarregado.

### Segurança

- A sessão deixou de ler a trilha de auditoria direto pela Data API, onde `antes` e `depois` saíam sem a máscara da anonimização e sem registro de acesso (spec 0034, condição C1). A leitura volta por função, com a tela da trilha.
- `anon` e `authenticated` deixaram de ler quem confirmou cada base legal (`finalidades_tratamento.confirmada_por`).

### Banco de dados

- Migrações `20270113100000` (identificação da instalação: duas funções novas), `20270113100300` (revoga o `select` da trilha e das partições) e `20270113100400` (grant por coluna em `finalidades_tratamento`). Sem mudança de dado nem de coluna, instantâneas; o código anterior não lê nenhuma das duas tabelas pela sessão. Voltar atrás é conceder de novo o `select`.

## [0.36.0] - 2026-12-26

### Adicionado

- Spec 0030, fase C: o sino de notificações (TELA-114) no portal, no console e nas telas da conta, com a contagem, a lista dos 200 avisos mais recentes, abrir o aviso (leva ao registro pelo nome da rota) e "Marcar todas como lidas". Leituras por `/api/conta/notificacoes` e `/api/conta/notificacoes/contagem`. No console abaixo de 1024 px, o título da barra encolhe com reticências para o sino caber em 320 px. O e2e da conta cobre o sino (`tests/e2e/sino.e2e.mjs`).

### Segurança

- O sino só mostra o aviso de registro que a pessoa vê pela própria RLS de `tarefas` (com a restritiva de demonstração) e, no aviso interno, só a quem lê o interno; sessão cortada deixa de ler os avisos pela Data API (políticas novas de `notificacoes_app`). Os avisos antigos nascem marcados como internos (falha fechada).
- Migrações `20270105300000` e `20270105300100`: aditivas; a cópia de `privado.gravar_despacho` mantém assinatura e retorno, e o código anterior não lê a tabela.
- PEND-603 continua aberta para o e-mail: o despacho ainda escolhe o destinatário sem a restritiva de demonstração; o sino filtra na leitura.

## [0.35.0] - 2026-12-26

### Adicionado

- Cada login por senha ou pelo link do e-mail registra o acesso (navegador, sistema e rede aproximada), sem impedir a entrada se o registro falhar; a etapa `retencao` do tique apaga os registros com mais de 30 dias (spec 0030, RF-CP26).
- Banco da segurança da conta (spec 0030, fase B): registro próprio dos acessos (navegador e sistema em categorias, rede truncada em /24 ou /48, 30 dias), leitura e exportação só dos próprios, limpeza, apagamento na anonimização e trilha da troca de senha pela própria pessoa (migração 20270105200000).
- Tela "Segurança da conta" em `/meu-perfil/seguranca`: trocar a senha, ativar, trocar e remover o aplicativo autenticador, sair dos outros dispositivos e ver os acessos dos últimos 30 dias (spec 0030, fase B).
- Casos de uso e ações da segurança da conta (TELA-026): troca de senha com a senha atual conferida no servidor, troca e remoção do aplicativo autenticador, e os acessos dos últimos 30 dias na chave `acessos` da exportação dos próprios dados.

### Alterado

- O segundo fator aceita o código de qualquer aplicativo verificado, do mais novo ao mais antigo (até três), e cada tentativa conta no limite; lista de fatores fora do ar não confere nada (spec 0030, E2).

## [0.34.0] - 2026-12-26

### Adicionado

- Spec 0030, fase A (telas): menu de conta com "Sair" no portal e nas telas da conta, acesso ao perfil pelo rodapé do console e da administração, Meu perfil (`/meu-perfil`), Preferências (`/meu-perfil/preferencias`: avisos por e-mail, página inicial, tema, densidade e fuso) e Meus dados (`/meu-perfil/meus-dados`, com a exportação e as preferências de aviso no arquivo).
- O tema e a densidade escolhidos valem também no próximo acesso, e a página inicial "portal" leva ao portal escolhido.

### Segurança

- Spec 0030, fase A (banco): pela Data API, a sessão deixa de gravar direto o nome de exibição, o telefone, a foto, o fuso, a página, o painel e o portal iniciais do próprio perfil (continuam tema e densidade), e conta inativa ou sessão cortada não grava nada. Valores antigos de nome de exibição fora da regra e de fuso desconhecido são apagados pela migração.
- O despacho passa a respeitar a preferência de e-mail da pessoa, menos em "aprovação pedida" e na abertura e conclusão do próprio pedido.
- Migrações `20270105100000` a `20270105100200`: aditivas, fora o `revoke` das colunas (o código anterior não as grava pela sessão). Provas 350 a 358; nada foi conferido num projeto real.

## [0.33.0] - 2026-12-26

### Adicionado

- Pedido em nome de outra pessoa (spec 0028, entrega C, TELA-118): agente e coordenador abrem o pedido em `/requisicoes/registrar-pedido`, com o que o solicitante pode pedir, o beneficiário quando o item aceita e o aviso ao solicitante. O banco limita a 30 envios por minuto por pessoa.

### Segurança

- Quem abre um pedido em nome de outra pessoa não o aprova, nem como gestor, nem por delegação, nem no repasse, e não usa o "não fui atendido" dele.

## [0.32.1] - 2026-12-23

### Corrigido

- No console, o **Assumir** do detalhe passa pelo limite de escrita, e o incidente que está com outra pessoa mostra o botão **Assumir**, que leva à confirmação (`/incidentes/INC.../assumir`); antes, o detalhe não oferecia a tomada (PEND-601).

### Segurança

- Pela Data API, deixa de ser aceita a tarefa filha sob registro encerrado, como a tela e a RPC já recusavam (PEND-591). Quem não atende o registro continua recebendo a mesma recusa de antes.
- As listas do detalhe do problema e a prévia de "Criar problema" deixam de mostrar ao perfil isolado de demonstração o título de registro e o nome de grupo de fora do lote (PEND-593).
- As gravações de problema e de mudança recusam versão nula, que pulava a conferência de concorrência pela Data API (PEND-596).
- Migrações `20270106100000` a `20270106100200`: aditivas, com as mesmas assinaturas e respostas; o código anterior roda sobre elas (ele sempre manda a versão).
- Verificação: ensaio com 3264 de 3264 (C32, 24 verificações) e as Provas 370 a 378; nada foi conferido num projeto real.

## [0.32.0] - 2026-12-22

### Adicionado

Spec 0024, leva B, entrega B1 (registrar incidente, mudança recente e assumir de outra pessoa):

- Telas: **Registrar incidente** (`/incidentes/registrar-incidente`, com a prévia de prioridade e metas e a faixa de mudança recente; botão nas filas e tecla N, que se desliga) e **Assumir** (`/incidentes/INC.../assumir`, com confirmação quando há outro responsável). O canal do incidente sai por extenso no resumo.
- Banco: `public.registrar_incidente_atendimento` (registro numa transação, com a causa opcional), o canal `presencial`, `public.ler_mudancas_recentes_do_servico` (mudanças em implementação ou revisão e as fechadas há até 48 horas) e `public.tomar_registro` (assumir o que está com outra pessoa, com aviso no app a quem estava).

### Segurança

- Pela Data API, o incidente inserido pela sessão deixa de aceitar categoria sensível, solicitante ou grupo de outro lote de demonstração, e a troca de grupo para outro lote também é recusada.
- Verificação: ensaio AIB (43 verificações), as provas 250 a 257, 328 a 331 e 338, unitários e o e2e do atendimento; nada foi conferido num projeto real.
- Migrações `20270104100000` a `20270104100200`: aditivas (o `check` do canal só aumenta). O código anterior roda sobre elas e continua registrando por `registrar_incidente`.
- Integração: ensaio com 3240 de 3240 depois de juntar a 0.31.1 (TFL) e a B1 (AIB).

## [0.31.1] - 2026-12-22

### Segurança

- Corrigido o R0024B-13 / PEND-590 (alta): pela Data API, um agente de outro grupo criava uma tarefa filha (ITASK, PTASK ou CTASK) sob um registro que não atendia e passava a ler as notas privadas e o Histórico dele, e a filha aberta impedia o grupo dono de resolver. A tarefa filha criada pela sessão agora só nasce de quem atende o registro pai, coordena o grupo dele ou é administrador (este, como antes, também precisa do papel de atendente), no mesmo lote de demonstração do pai; a filha continua podendo ir para outro grupo. Quem só via o registro (observador) deixa de criar tarefa nele.
- Migração `20270103100000`: aditiva (política restritiva, função de leitura e gatilho que herda o lote do pai). O código anterior roda sobre ela. Não altera dados: a conferência das tarefas já gravadas está em `docs/manutencao.md`, seção 6.
- Verificação: ensaio com 3197 de 3197 (TFL01 a TFL05) e as Provas 340 a 345; nada foi conferido num projeto real.

## [0.31.0] - 2026-12-22

### Adicionado

Spec 0027 (problemas no atendimento e configuração de mudanças), com a Emenda do G1 (`docs/09-seguranca/revisao-spec-0027.md`).

- **Telas de problema**: **Registrar problema** (`/problemas/registrar-problema`, também a partir de incidentes e de uma mudança) e o **detalhe do problema** (`/problemas/PRB...`: Detalhes, Atividade, Tarefas, Vínculos e SLA, com a análise de causa, o erro conhecido e as decisões do coordenador). O menu do incidente ganhou "Criar problema", e a revisão de uma mudança revertida oferece "Registrar problema".
- **Configuração de mudanças** (`/mudancas/configuracao`): modelos padrão (criar e editar, do gestor) e congelamentos (criar, alterar e remover, do gestor e do administrador), com conferência de quem gravou antes.

### Segurança

- Só o coordenador do grupo decide o problema (também na Data API), a transferência de grupo exige coordenar o antigo ou ser administrador, incidentes que a pessoa não vê saem do contexto e da resolução, texto de incidente restrito não é copiado para o problema, o erro conhecido de problema sensível é recusado, e modelos e congelamentos ganharam trilha e a recusa do perfil de demonstração.
- Verificação: ensaio com 3168 de 3168, os testes unitários, as provas 190 a 209 e 270 a 279 e o e2e de problemas, atendimento, mudanças, conhecimento e aprovações; nada foi conferido num projeto real.
- Integração: regressão completa com 286 de 286 provas e o e2e de problemas (295) e de atendimento (773) depois do merge da 0.30.1; RN-020 ganhou a linha `causado_por` de problema para mudança, e as PEND-520 a 534 entraram na lista de pendências.
- Migrações `20261230100000` a `20261230100600`: aditivas (funções e gatilhos novos, cópias inteiras com as mesmas assinaturas e uma coluna `versao` em `congelamentos`). Os `delete` delas são dentro de funções (remover congelamento, repor as tarefas do modelo), sem mudança de dados na migração. O código anterior roda sobre elas.

## [0.30.1] - 2026-12-22

### Corrigido (revisão de segurança, `docs/09-seguranca/revisao-0.29.0.md`)

- **Busca global não conta o que a pessoa não vê** (migração `20270102100000`, R0290-01): o registro sensível e a nota privada sem leitura interna saem já no pré-filtro; antes, `total` e `mais` mudavam conforme existissem registros ocultos com o termo.
- **Delegado sem leitura de mudança sensível** (migração `20270102100100`, R0290-04): pela delegação, a linha de `public.mudancas` não sai mais quando o registro é sensível.
- **Histórico da mudança sem id de registro invisível** (migração `20270102100200`, R0290-05): a linha de vínculo cuja outra ponta a pessoa não vê é omitida.
- **Tabela do Markdown com teto** (R0260-01): até 20 colunas e 5.000 células por documento; acima disso o trecho sai como texto.
- R10: as três migrações só recriam funções, com as mesmas assinaturas; o código anterior roda sobre elas.
- Medido: ensaio do banco com 3047 verificações, 0 falha; Provas 13, 77, 128, 129, 140 a 169, 230 a 249, 282, 316 e 317 (57) com o conjunto exato; e2e da base (524) e das mudanças (453), 0 falha.
- **Em aberto:** o p95 da busca no termo frequente, com 200 mil registros, ficou de 1,2 a 1,5 s nesta máquina, com a função anterior igual ou pior no mesmo banco; a meta de 1 s precisa ser remedida (spec 0029, seção 16).
- Integração sobre a 0.30.0: `npm run teste:entrega` sem falha (2330 testes, 479 ataques, 3090 verificações); 256 provas na regressão; Provas 128, 129, 157, 163, 232, 233, 244, 282, 316 e 317 rodadas de novo sobre o merge. PEND-450, 457, 458 e 508 tratadas; PEND-572 (p95 a remedir) e 573 (decisões do PO).

## [0.30.0] - 2026-12-22

### Adicionado

Notas e tarefa do incidente, leva A2 da `specs/0024-resto-das-telas-do-incidente.md`.

- **Nota formatada no console** (incidente, tarefa, item de requisição e mudança): negrito, itálico, listas, link e código, com botões, atalhos (Ctrl+B, Ctrl+I, Ctrl+K, Ctrl+Enter) e "Visualizar". A nota antiga continua texto puro. A resposta formatada também aparece formatada no portal do incidente.
- **Editar e excluir a própria nota** por 15 minutos. A nota "Solução" não se edita.
- **Aba Histórico** do incidente e opção "Mostrar notas das tarefas" na atividade.
- **Tela da tarefa do incidente** (`/tarefas/ITASK...`): assumir, notas privadas, esperar, concluir, não concluir e cancelar, com motivos de cancelamento próprios.
- **Limite de 60 escritas por minuto por pessoa** no console para nota (nova, editada ou excluída), vínculo e duplicado (PEND-511).

### Segurança

- A escrita de nota formatada, a edição e a exclusão são conferidas no banco: autor, janela de 15 minutos, quem pode ver o registro e nota pública em registro encerrado. O formato da nota não se troca pela Data API.
- A barreira que impede nota privada de sair por e-mail ou webhook compara o texto também sem as marcas de formatação.

### Migrações

As da leva A2 da spec 0024, aditivas e compatíveis com o código anterior (R10), sem reescrita de tabela grande:

- `20261229100500_adicionar_formato_de_nota.sql`: coluna `formato` com padrão `texto` nas duas tabelas de nota e três RPCs.
- `20261229100600_criar_leituras_do_incidente.sql`: quatro leituras novas.
- `20261229100700_carrega_motivos_de_cancelamento_da_tarefa.sql`: três linhas em `motivos_cancelamento` (a administração edita).

### Verificação

Leva A2 da spec 0024, sobre a spec 0026: `npm run teste:entrega` com 120 arquivos e 2322 testes de unidade e ensaio do banco com 479 ataques e 3078 verificações, nenhuma falha; e2e do atendimento (773), do portal da spec 0025 (798) e das mudanças (453), nenhuma falha; `PARALELO=2 PROVAS="77 170 171 172 173 174 175 176 177 178 179 180 181 182 183 184 185 186 187 188 189 280 281 283"`, 24 de 24 passaram (1078 s).

- Integração sobre a 0.29.0: `teste:entrega` sem falha (2322 testes, 3078 verificações); e2e do atendimento 773 verificações sem falha; provas da leva conferidas no ramo (24 de 24) e na revisão R19 (10 de 10).

## [0.29.0] - 2026-12-22

### Adicionado

Spec 0026 (problemas e mudanças no atendimento, recorte das mudanças), com a Emenda do G1 (`docs/09-seguranca/revisao-spec-0026.md`, condições C1 a C8). Traz o banco, as camadas TypeScript e as telas, sobre o console da spec 0023.

- **Telas de mudança do atendimento**: **Registrar mudança** (`/mudancas/registrar-mudanca`: normal, padrão por modelo e emergencial, com o questionário de risco e a conferência da janela e dos conflitos enquanto se preenche), **a mudança** (`/mudancas/CHG...`: abas Detalhes, Tarefas, Atividade, Vínculos, Aprovações, SLA e Histórico, as ações que o servidor libera para cada pessoa, a decisão de aprovação pela aba e a visão reduzida do aprovador) e o **calendário** (`/mudancas/calendario`: semana e lista, filtros na URL, congelamentos e comparação de mudanças em conflito). A moldura ganhou a entrada "Mudanças".

- **Leituras da CHG para o atendimento** (migração `20261228100000`): `public.ler_mudanca_do_atendimento` (invoker; visões `resumo`, `aprovador` e `completa`, com as CTASK por fase, as aprovações com `pode_decidir` e os conflitos visíveis mais a contagem dos ocultos), `conferir_janela_de_mudanca` (até 21 serviços e 72 horas, limite de 60 por minuto por pessoa no banco, `54000`), `calendario_de_mudancas_do_atendimento` (até 92 dias, filtros de lista fechada, `22023` fora dela; risco e conflito só para quem lê o interno; pares só entre CHG visíveis) e `ler_historico_de_mudanca` (trilha projetada: colunas de negócio por lista fechada, carga mascarada, sem `ip` nem `id_correlacao`, autor fora do lote nulo para o perfil isolado; exceção ao `auditoria_select`, PEND-413). As quatro com a guarda de sessão ativa, segundo fator e papel de atendimento. `privado.aprova_a_mudanca` (titular e delegado do conjunto, também depois da decisão).
- **Registro numa transação só** (migração `20261228100100`): `public.registrar_mudanca_completa(p_dados, p_enviar, p_id_correlacao)` (invoker) encadeia o registro, os campos, os vínculos com o INC e o PRB pelo número e, na emergencial, o envio à aprovação; qualquer recusa desfaz tudo.
- **Camadas**: `lib/dados/mudancas.ts` (`lerDoAtendimento`, `conferirJanela`, `calendarioDoAtendimento`, `historico`, `registrarCompleta`, com esquemas Zod estritos), `lib/casos-de-uso/mudancas/atendimento.ts`, `lib/dominio/mudancas/calendario.ts` (a query string do calendário, sem Zod), os esquemas `EsquemaRegistrarMudancaCompleta` e `EsquemaConferirJanela`, e as Server Actions `registrarMudancaCompleta` e `conferirJanela` em `app/_acoes/mudancas.ts`.

### Segurança

- **A linha de `mudancas` e de `problemas` só para quem lê o interno** (migração `20261228100200`, RF-MU38, G0026-04): `mudancas_select` abre também ao titular e ao delegado da aprovação e ao administrador que vê o registro; `problemas_select`, ao administrador. O participante comum e o agente da CTASK de outro grupo veem só a linha de `tarefas` (PEND-414).
- **CHG que a pessoa não vê não sai por caminho nenhum** (migrações `20261228100300` e `20261228100500`, G0026-02 saída a): cópias de `conflitos_da_mudanca`, `calendario_mudancas`, `salvar_mudanca` e `contexto_de_mudanca` só com as CHG do predicado "quem vê"; a chave `conflitos` continua `number[]` (R10). Residual aceito: PEND-412.
- **Conflito só dentro do mesmo lote** (migração `20261228100400`, emenda E1 da RN-262): cópia de `privado.conflitos_mudanca`.
- Migrações `20261228100000` a `20261228100500`: aditivas e rápidas (funções novas, cópias inteiras com as mesmas assinaturas e grants, duas políticas trocadas), sem mudança de dados nem de esquema. O código da 0.23.0 roda sobre elas: nenhuma lia `mudancas` nem `problemas` direto pela Data API, e as respostas antigas mantêm a forma.

### Verificação

Spec 0026, na entrega dela:

Medido sobre a 0.27.0.

- `npm run teste:entrega`: lint e typecheck limpos; 114 arquivos de teste unitário, 2249 testes, 0 falha, com os pisos de cobertura atingidos; ensaio do banco com 2983 verificações, 0 falha (87 desta spec, AMU00 a AMU15, em `qa/banco/atendimento-mudancas.sql`).
- Provas desta spec (`PARALELO=2 PROVAS="140 ... 169" npm run db:ensaio:regressao`): 29 de 30 com o conjunto exato em 836 s; a 148 derrubou também a AIN10 da spec 0024 (função `security definer` nova que grava vínculos), passou a esperá-la e, rodada de novo sozinha, passou.
- e2e das áreas tocadas: mudanças (`E2E_SO_MUDANCAS=1`) 453 verificações e console do atendimento (`E2E_SO_ATENDIMENTO=1`) 726, 0 falha. O e2e completo e a regressão completa ficam para o ponto de controle.
- ATD10a e ATD10b menos sensíveis à carga da máquina, com os mesmos limites: vale o menor tempo de cada medida em três voltas, até doze enquanto estiver acima do limite, sem paralelismo nem JIT na sessão. Sob seis ensaios em paralelo a fila chegava a 6,9 vezes a calibração (o limite é 5); sem carga, fica perto de 3.


### Documentação

- RN-262 com a emenda E1 (`docs/03-regras-de-negocio/mudancas.md`); políticas e exceção da trilha em `docs/05-dados/politicas-rls.md`; desvios da implementação na spec 0026.

### Verificação (ponto de controle)

- Na main com as telas de mudança: e2e completo 5292 verificações sem falha; regressão completa 241 de 241 provas (146 numa rodada interrompida pelo limite de tempo do comando e as 95 restantes em 2473 s, 3 processos); ensaio 3035 de 3035.

## [0.28.0] - 2026-12-22

### Adicionado

Busca global de quem atende, fase B da `specs/0029-conhecimento-interno-e-busca-global.md`, para agente, coordenador, gestor de mudanças, administrador e auditor.

- **Painel (TELA-113).** Campo na barra superior e Ctrl+K (Cmd+K): registros, artigos publicados e pessoas, até 10 por grupo, com contagem até "100+", abas por tipo, teclado e o número digitado (`inc4512`, `KB150`) abrindo direto. Nota privada nunca mostra trecho.
- **Página `/buscar?termo=`.** Filtros de tipo, estado e período e "ver todos" paginado. `/busca` já redirecionava para ela.
- **Barra superior do console** agora aparece em todas as larguras.

### Segurança

- `public.buscar_global` é `security definer`: confere sessão, segundo fator, papel, o limite de 60 buscas por minuto por pessoa (no banco), o que cada pessoa pode ver e o lote de demonstração. O termo não vai ao log.

### Corrigido

- O renderizador de Markdown dos artigos deixa de ter retrocesso quadrático com muitos `[`, `![` ou espaços (PEND-565); a tabela completa no máximo 10.000 células que faltam por documento.
- Base de conhecimento do portal: a falha do banco na lista de artigos é desenhada pela própria página, sem ser lançada no servidor, e vai ao log como `portal.base_falhou` (PEND-437).

### Migrações

- Migração `20270101100100`: aditiva (um índice em `tarefas`, duas funções auxiliares e `buscar_global`). O índice é criado sem `concurrently` e bloqueia a escrita em `tarefas` pelo tempo da criação (curto em instalação nova). O código da 0.27.0 roda sobre ela sem mudança (R10).

## [0.27.0] - 2026-12-22

### Adicionado

Spec `specs/0028-requisicoes-do-agente-e-aprovacoes.md`, entrega B: o item de requisição no console.

- **Detalhe do RITM (TELA-105).** `/requisicoes/RITMnnnnnnn` deixa de ser "em construção": abas Detalhes (beneficiário, solicitante, respostas do formulário, andamento das tarefas e os outros itens que a pessoa vê), Tarefas, Aprovações, Atividade e SLA, com Assumir, Concluir item, Não concluído, Colocar em espera, Retomar, Atribuir e Cancelar pedido, só quando o servidor permite. Quem não atende o item recebe 404.
- **Cancelar o pedido (TELA-130).** O agente cancela, de uma vez, os itens do pedido que atende, com motivo e resposta ao solicitante (nota pública em cada item). Os itens de outros grupos continuam e recebem o registro do pedido de cancelamento. Se os itens mudaram com o diálogo aberto, nada muda e a lista recarrega.
- **Central de aprovações no console.** Quem atende vê `/aprovacoes` na moldura do console, e o indicador "Aprovações pendentes" do atendimento leva a ela.

### Segurança

- Cancelar um item (ou o pedido) ao mesmo tempo em que a aprovação é decidida deixa de fazer deadlock: o cancelamento do item trava o pedido antes do item, e a decisão pelo chat, o pedido e o registro antes da aprovação (R0231-07, `20261231100360` e `20261231100370`). Se o cruzamento ainda ocorrer, o portal pede para tentar de novo em vez do erro genérico.
- A conta desativada, o alcance do cursor e da aba "Decididas" e o envolvimento na lista de pendentes passam a ser conferidos pelo ensaio (R0231-06); o comportamento não muda.
- Na desativação de quem aprova, a aprovação de um registro sensível deixa de ser repassada à pessoa delegada: vale o substituto, o gestor de mudanças ou o aviso de falta de substituto (PEND-555, `20261231100350`).

### Migrações

- `20261231100200` e `20261231100300`: funções novas (`ler_ritm_do_atendimento`, `previa_do_cancelamento_pelo_agente`, `cancelar_pedido_pelo_agente`), compatíveis com o código anterior (R10).
- `20261231100350`: cópia de `privado.repassar_aprovacoes` com a mesma assinatura e as mesmas chaves (R10).
- `20261231100360` e `20261231100370`: cópias de `public.cancelar_meu_item` e `public.decidir_aprovacao_pelo_chat` com a mesma assinatura, formato e erros; muda só a ordem das travas (R10).

### Alterado (testes)

- Os pisos de cobertura passam a ser por grupo: o resto de `lib/` com 90/87/85/90, `scripts/` e `proxy.ts` com 82/87/68/80; as telas saem do piso (o e2e da área as prova). O piso único da 0.26.2 caía a cada leva de telas.

## [0.26.2] - 2026-12-22

Estratégia de testes mais barata (`docs/10-system-design/estrategia-de-testes.md`, seção 17). Para quem usa o aplicativo, só muda a busca do portal quando o banco falha.

### Corrigido

- Busca do portal: depois de uma falha do banco, "Tentar de novo" podia deixar o erro 419 do React no console (PEND-435 e PEND-554). A falha agora é desenhada pela própria página, sem ser lançada no servidor, e vai ao log como `portal.busca_falhou`.

### Alterado

- A regressão do banco roda em paralelo (`PARALELO`) e aceita recorte (`PROVAS`, `PROVAS_DESDE`); não para mais na primeira prova que falha.
- O e2e usa portas livres a cada execução.
- `test:cobertura` passa a medir o projeto todo, com 100% no domínio e nos módulos de segurança e piso no resto.
- Comandos novos: `teste:entrega` e `teste:ponto-de-controle`.
- O lint ignora `.claude/` e `.e2e-capturas/` (cópias de trabalho e capturas locais).

### Verificação

- Ponto de controle sobre a 0.26.1 com esta entrega: e2e completo 4428 verificações sem falha (664 s); regressão completa 186 de 186 provas com 4 processos (2042 s); ensaio 2857 de 2857; 2148 testes unitários.


## [0.26.1] - 2026-12-22

### Correções

Revisão R19 das 0.23.0 a 0.24.0 (`docs/09-seguranca/revisao-0.24.0.md`), achados do console (spec 0023).

- **Conflito na aba Detalhes não apaga o que outra pessoa gravou (R0231-01, PEND-440).** O salvamento manda só os campos que a pessoa mudou. Depois do conflito, o formulário mostra o que mudou, atualiza os campos não tocados e só então grava de novo. Antes, o segundo "Salvar" devolvia título e descrição antigos.
- **Quem vê o incidente sem o atendimento interno (R0231-02, PEND-441).** "Ver no portal" só para quem é solicitante, e leva ao portal de entrada, não mais de volta ao console.
- **404 do console (R0231-03, PEND-442).** Página própria dentro da moldura, com um só `<main>` e "Voltar para a fila".
- **Categoria sensível por update direto (R0231-04, PEND-443).** Um gatilho de `tarefas` recusa categoria sensível em registro que não é sensível, também pela Data API. O registro criado já com a categoria (`registrar_incidente`, PEND-380) continua pendente.
- **Guardas do console provadas (R0231-05).** ATD12 (segundo fator nas seis funções) e ATD13 (prioridade e filtro de SLA de quem lê sem o interno), com as Provas 125 a 127.
- **CT-Q15 deixa de falhar ao acaso (R0231-08, PEND-446).**

### Migrações

- `20261226200200`: aditiva (função e gatilho novos em `public.tarefas`), sem reescrever linha nem índice. Compatível com o código anterior (R10): nenhum caminho dele grava categoria sensível por update em registro que não é sensível.

### Verificação

- `npm run lint` e `npm run typecheck`: limpos. `npx vitest run`: 106 arquivos, 2090 testes. `npm run scan`: limpo.
- `npm run db:ensaio`: 2780 verificações, 0 falha (122 da spec 0023).
- Provas 104 a 106 e 115 a 127: cada uma com o conjunto esperado. A rodada completa de `db:ensaio:regressao` não foi feita.
- e2e do console (`E2E_SO_ATENDIMENTO=1`): 485 verificações, 0 falha. "Ctrl + Enter envia a nota privada" falhou em duas rodadas feitas junto com o ensaio e passou sozinho: intermitente.

## [0.26.0] - 2026-12-22

### Adicionado

Resto das telas do incidente, leva A1 (`specs/0024-resto-das-telas-do-incidente.md`, com o G1 em `docs/09-seguranca/revisao-spec-0024.md`).

- **Vínculos no console.** A aba do incidente mostra o sentido de cada vínculo, cria vínculo pelo número (relacionado, pai, causado por, duplicado) e desfaz os que saem deste registro.
- **Duplicado.** "Marcar como duplicado" (no "Mais ações" e no destino "Fechado" do "Mover para") vincula, fecha, cancela as tarefas abertas e avisa o solicitante numa só gravação.
- **Reincidente.** O cabeçalho mostra o selo quando o incidente já foi reaberto duas vezes.
- **Fechamento automático.** O incidente resolvido cujo prazo de confirmação venceu é fechado pela etapa `fechamento` do tique.

### Segurança

- O banco passa a recusar pela sessão o que antes só o app recusava: fechar incidente aberto sem vínculo de duplicado, resolver sem código, solução, grupo, categoria ou com tarefas abertas, confirmar a solução por outra pessoa, mexer no prazo de confirmação, mudar prioridade fora da matriz, declarar incidente grave e cancelar incidente já reaberto sem ser o coordenador.

### Migrações

- `20261229100000` a `20261229100400`: guardas de vínculo, duplicado, resolução, prioridade e cancelamento; RPCs `marcar_duplicado` e `desfazer_vinculo`; cópia da solução aos duplicados; fechamento automático dos resolvidos sem resposta. A coluna `tarefas.piso_de_prioridade` é preenchida para os incidentes já acima da matriz, e a `versao` deles soma 1. No primeiro tique depois do deploy, os resolvidos com o prazo vencido fecham.

## [0.25.0] - 2026-12-22

### Adicionado

Base de conhecimento para quem atende, fase A da `specs/0029-conhecimento-interno-e-busca-global.md` (emendada pelo G1 em `docs/09-seguranca/revisao-spec-0029.md`), para agente, coordenador, gestor de mudanças, administrador e auditor. A busca global (fase B) ainda não existe.

- **Lista (TELA-126).** `/conhecimento`, com busca, filtros de estado, categoria, público, erro conhecido e revisão pedida na URL, total e 25 por página.
- **Editor (TELA-127).** `/conhecimento/escrever-artigo` e `/conhecimento/<numero>/editar`: barra de formatação, prévia (30.000 caracteres e 20 por minuto), "Quem pode ver" com ação própria, rascunho criado uma vez só, próxima versão aberta no lugar do publicado, conflito de versão sem perder o texto e confirmação ao sair com texto não salvo.
- **Artigo (TELA-128).** `/conhecimento/<numero>`, com as abas Artigo, Vínculos e Versões: vincular a um registro pelo número, comparar e restaurar versões (com a confirmação do artigo público), duplicar e arquivar. Imagem de outro site vira link.
- **Moldura.** O console ganha o item "Conhecimento"; quem não atende vê a moldura sem "Atendimento", "Filas" e a contagem.

### Segurança

- As duas leituras novas (`listar_base_de_conhecimento` e `opcoes_do_editor_de_artigo`) são `security definer` e conferem sessão ativa, MFA, papel, leitura interna por artigo e o lote de demonstração.

### Migrações

- Migração `20270101100000`: aditiva (duas funções novas e grants), sem mudança de dados nem de esquema, sem tempo de bloqueio relevante; o código da 0.23.0 roda sobre ela sem mudança (R10).

### Verificação

- `npm run lint` (sem `.claude/`), `npm run typecheck` e `npx vitest run` (2069 testes em 103 arquivos) sem falhas.
- `npm run db:ensaio`: 2740 verificações, nenhuma falha (26 novas, ACO). Provas 12, 13, 77, 230, 239 e 245 a 249 rodadas por cópia filtrada, todas falhando no que deviam; a rodada completa da regressão não foi feita.
- `npm run test:e2e`: completo com 4115 verificações e 2 falhas intermitentes em testes de specs anteriores; depois, só o da base (`E2E_SO_CONHECIMENTO=1`), com 333 e nenhuma falha (ver a seção "Verificação" da spec 0029). Nada foi conferido num projeto real.

## [0.24.0] - 2026-12-22

### Adicionado

Spec `specs/0028-requisicoes-do-agente-e-aprovacoes.md`, entrega A: a central de aprovações (parecer do G1 em `docs/09-seguranca/revisao-spec-0028.md`).

- **Minhas aprovações (TELA-022 e TELA-111).** `/aprovacoes` com as abas Pendentes, Decididas e Delegadas a mim, 25 por página, aprovar com um clique, rejeição com motivo, atalhos J, K, A, R e Enter com o foco na lista, delegação vigente e o link "Aprovações" no cabeçalho do portal quando há pendência ou decisão.
- **Uma aprovação (TELA-042).** `/aprovacoes/APRnnnnnnn`: o que se aprova, respostas do formulário, notas públicas, histórico e, na mudança, justificativa e planos. Abrir nunca decide. Fora do alcance é 404.

### Segurança

- `public.cabecalho_requisicao` e `public.resumo_tarefas_irmas` passam a exigir conta ativa e o segundo fator: uma sessão sem ele lia o cabeçalho do pedido e as tarefas irmãs pela Data API (`20261231100000`).
- A pessoa delegada não lê nem decide pela central uma aprovação de registro sensível, e `public.decidir_aprovacao` recusa o mesmo pela Data API (`20261231100150`). O mesmo vale em `public.minhas_aprovacoes`, que não a lista mais à delegada, e no canal de chat, que responde como para uma aprovação de outra pessoa (`20261231100160`, PEND-549). O titular não muda.
- Duas decisões ao mesmo tempo no mesmo nível deixam de fazer deadlock: a decisão trava o pedido, o registro e só então a aprovação (`20261231100150`).

### Migrações

- `20261231100000`, `20261231100100`, `20261231100150` e `20261231100160`: compatíveis com o código anterior (R10): leituras novas e cópias de funções com a mesma assinatura. Muda só a recusa da delegação em registro sensível e a do segundo fator.

### Verificação

Depois da integração com a 0.23.0:

- `npm run lint` e `npm run typecheck`: limpos. `npm test`: 103 arquivos, 2062 testes. `npm run scan`: limpo.
- `npm run db:ensaio`: 2755 verificações, 0 falha (41 da spec 0028: ARA01 a ARA06, ARA15 e ARA16).
- `npm run db:ensaio:regressao`: cento e trinta e seis provas. As dez desta spec (210 a 214 e 223 a 227) rodaram depois da integração, cada uma com o conjunto esperado; a rodada completa fica para a revisão R19.
- `npm run test:e2e`: 4019 verificações, 0 falha. O erro 419 do React na busca com falha simulada é intermitente e anterior a esta spec (PEND-554).

## [0.23.1] - 2026-12-22

### Correções

Da revisão de segurança da 0.22.0 (`docs/09-seguranca/revisao-0.22.0.md`):

- **R0220-01.** Um link ou imagem de artigo como `/.//outro-site` saía como `//outro-site`, endereço de outro site disfarçado de caminho interno. O renderizador agora recusa o caminho que, já normalizado, começa por duas barras (o texto fica, sem link e sem imagem), no portal e na leitura do atendente.
- **R0220-02.** Verificações novas no ensaio do banco para guardas que já existiam e não eram provadas (prévia do cancelamento, número de registro na busca, equipe, artigos e itens não publicados e prazo), cada uma com a sua prova de regressão (Provas 300 a 309).
- **R0220-03.** "Cancelar" no relato de problema apaga o rascunho guardado no navegador.
- **R0220-04.** A paginação da base de conhecimento não perde mais o filtro pelo assunto de id 1.

## [0.23.0] - 2026-12-22

### Adicionado

Console do atendimento, primeira leva (`specs/0023-console-do-atendimento.md`, com a emenda do G1 em `docs/09-seguranca/revisao-spec-0023.md`), para agente, coordenador e gestor de mudanças. A página inicial leva quem tem um desses papéis ao console.

- **Moldura e guarda.** Rotas no grupo `app/(atendimento)/`, com 403 para quem não atende e 404 para o registro que a pessoa não vê; o resolvedor `/registros/<numero>` e o número em minúsculas levam à rota canônica.
- **Visão geral (TELA-100).** `/atendimento`, com os indicadores e os blocos de registros que vencem, filas e aprovações, cada bloco com o próprio erro.
- **Filas (TELA-101).** Do meu grupo, sem responsável, atribuídos a mim, minhas tarefas e a fila de um grupo, com filtros na URL, ordenação por lista fechada e paginação por cursor.
- **Incidente (TELA-106).** Abas Detalhes, Tarefas, Atividade (linha do tempo e nota privada ou resposta ao solicitante), Vínculos e SLA; assumir, atribuir, classificar, "Mover para" (espera, resolução, cancelamento, reabertura) e tarefa avulsa, com a faixa de conflito de versão e a resposta parcial das gravações em dois passos.
- Os demais tipos (requisição, tarefa, problema e mudança) têm a página "Esta página chega na próxima versão."; o restante fica para a spec 0024.

### Segurança

- As quatro leituras e as duas gravações novas são `security invoker`: a RLS da pessoa decide as linhas. `classificar_registro` recusa categoria sensível.

### Migrações

- Migrações `20261226200000` e `20261226200100`: aditivas (só funções novas e grants), sem mudança de dados nem de esquema; o código da 0.22.0 roda sobre elas sem mudança (R10).

### Verificação

- `npm run lint`: 0 erro, 0 aviso. `npm run typecheck`: limpo.
- `npm test`: 102 arquivos, 2048 testes, 0 falha; `lib/dominio/atendimento/` com 100% de cobertura.
- `npm run db:ensaio`: 2714 verificações, 0 falha (novas: ATD01 a ATD10, 107 verificações).
- `npm run db:ensaio:regressao`: cento e vinte e seis provas (novas: 104 a 106 e 115 a 123). Rodadas na integração com a 0.22.0: as doze novas, 107 a 114, 130 a 136, a 33 e a 77, cada uma com o conjunto esperado; a rodada completa fica para a revisão R19 da leva.
- `npm run test:e2e`: 3783 verificações, 0 falha (474 só do console, com `E2E_SO_ATENDIMENTO=1`).
- Desempenho (ATD10, não atendido o orçamento da G0023-17): com 200 registros num grupo, a fila leva 2,9 s e o resumo 1,0 s no ensaio local.

## [0.22.0] - 2026-12-21

### Adicionado

Terceira leva do portal do solicitante (`specs/0025-terceira-leva-do-portal.md`, com a emenda do G1 em `docs/09-seguranca/revisao-spec-0025.md`).

- **Busca no portal (TELA-012).** Campo "Buscar no portal" no cabeçalho (e na gaveta abaixo de 768 px, com a tecla `/`), página `/portais/<portal>/buscar` com abas por tipo, 10 por página e o número de registro levando direto ao detalhe, pela RPC `public.buscar_no_portal` (`security invoker`, migração `20261227100000`).
- **Relatar um problema (TELA-019).** `/portais/<portal>/relatar-problema`: título, descrição, urgência pela frase e serviço; sugestões de artigos enquanto a pessoa digita (limite próprio de 60 por minuto, falha fechada só para a sugestão); rascunho no `sessionStorage` da própria pessoa; "Relatar de novo" a partir de um INC fechado (`?de=`). O INC nasce por `public.relatar_problema` (`20261227100200`), com o grupo do serviço ou o padrão da instalação, só se elegível e do mesmo lote, impacto nulo e o limite de 30 relatos por minuto.
- **Base de conhecimento no portal (TELA-020 e TELA-021).** `/portais/<portal>/artigos` com filtro por assunto e paginação (`public.listar_artigos_do_portal`, `20261227100100`) e o artigo com o corpo renderizado só por `ConteudoDoArtigo`; imagem de outro site vira link.
- **Incidente na visão do solicitante (TELA-037) e cancelamento do pedido (TELA-038).** Conversa com o nome só de quem atende o registro, andamento em texto fixo, previsão sem atraso nem violação, mensagem, "Sim, resolveu" e "Não, continua", cancelamento do INC e do pedido inteiro com a prévia por item (`public.ler_incidente_do_solicitante` e `public.previa_do_cancelamento_do_pedido`, `20261227100300`).
- **Faixa "Instalação com dados de demonstração" (TELA-036)** e o selo "Demonstração" nos registros do lote, por `public.modo_demonstracao_ativo`.

### Segurança

- O link de Markdown classifica a URL pela origem resolvida e recusa barra invertida, `%5C` e caractere de controle, também na tela do atendente (G0025-05).

### Migrações

- Migrações `20261227100000` a `20261227100300`: aditivas (só funções novas e grants), sem mudança de dados nem de esquema; o código da 0.21.3 roda sobre elas sem mudança (R10). Ensaio `qa/banco/portal-solicitante.sql` (94 verificações POR) e Provas 107 a 114 e 130 a 136; a 33 e a 77 esperam também verificações do arquivo novo.

### Verificação

- `npm run lint` e `npm run typecheck`: limpos.
- `npm test`: 97 arquivos, 1961 testes, 0 falha.
- `npm run db:ensaio`: 2607 verificações, 0 falha (novas: POR01 a POR17, 94 verificações).
- `npm run db:ensaio:regressao`: cento e catorze provas (novas: 107 a 114 e 130 a 136); a rodada completa fica para a revisão R19 da leva.

## [0.21.4] - 2026-12-19

### Correções

Revisão da 0.21.3 (`docs/09-seguranca/revisao-0.21.3.md`, PEND-361 e PEND-362), com nota da revisão na emenda da PEND-358 da spec 0021.

- **A retenção relê o titular sob trava (PEND-361, R0213-01).** `privado.executar_retencao` lia os perfis desativados há mais que o prazo sem trava, e `privado.anonimizar_titular` não relê `ativo` nem `desativado_em`: sob corrida com `reativar_usuario`, a retenção anonimizava a conta que um administrador acabara de reativar e, com a conta de administrador, o gatilho do último administrador abortava a execução inteira com 55P03 ou 23514. Cópia inteira de `executar_retencao` na migração `20261226100000`: cada titular é relido com `for update` pela mesma condição da lista antes de anonimizar (quem foi reativado sai da execução) e roda num bloco de exceção próprio (a falha de um conta em `titulares_adiados`, entra na lista nova `titulares_com_falha` da resposta, só sqlstates, e na trilha `retencao.titular_falhou`, e a execução segue; o job guarda só a lista da última chamada e pode terminar `ok` com uma falha dentro, o que fica declarado na spec como pendência proposta, e a falha fica sempre na trilha). `privado.anonimizar_titular` não muda (a Prova 14). Linha da retenção no levantamento da emenda da PEND-358 corrigida, com a nota da revisão (RF-D12e, CT-D23). TAD23t e TAD23u; Provas 102 e 103.
- **A mudança (a) do gatilho do último administrador provada (PEND-362, R0213-02).** TAD23s: a retenção anonimiza o administrador desativado com a trava dos administradores segura por outra conexão, sem falha. Prova 101 (o gatilho com a condição antiga). Sem mudança no gatilho.
- Migração `20261226100000`: aditiva e rápida (cópia inteira de uma função com a mesma assinatura e os mesmos grants), sem mudança de dados nem de esquema. A chave nova da resposta é uma lista, que `itensDe` e `somarContagens` não somam: o código da 0.21.3 roda sobre ela sem mudança (R10). O `delete from` que o doc-sync acusa é do corpo copiado da retenção.
- Prova antiga alcançada: a 90 (`perfil_para_gravar` com `for update`) espera também a TAD23t (a reativação espera o `for key share` com que o caso segura a linha).

### Verificação

- `npm run lint` e `npm run typecheck`: limpos. `npm run scan` com tudo staged: segredos, SQL e linguagem limpos; o doc-sync acusa "migração destrutiva" pelo `delete from` do corpo copiado da retenção (falso positivo, explicado no item da migração).
- `npm test`: 94 arquivos, 1913 testes, 0 falha (nenhum código TypeScript mudou).
- `npm run db:ensaio`: 2513 verificações, 0 falha (novas: TAD23s, TAD23t e TAD23u).
- `npm run db:ensaio:regressao`: saída 0 com noventa e nove provas (cerca de 44 min numa máquina local com 4 núcleos). Conjuntos novos: 101, só TAD23s; 102, só TAD23t; 103, só TAD23u. Mudou: 90 (mais TAD23t).

### Documentação

- Roteiro do preview de teste na Vercel e no Supabase, só com dados fictícios, em `docs/preview-de-teste.md`: a versão curta do runbook de provisionamento, com as variáveis de um teste e a lista do que conferir num projeto real (PEND-060, PEND-192, PEND-212, PEND-235).
- Spec 0023 (proposta, aguardando o portão G1): primeira leva do console do atendimento, com a moldura e a guarda por papel, a visão geral do agente, as filas e o detalhe do incidente, quatro leituras e duas gravações novas no banco, e a divisão do resto para a spec 0024 (`specs/0023-console-do-atendimento.md`).

## [0.21.3] - 2026-12-18

### Correções

Revisão da 0.21.2 (`docs/09-seguranca/revisao-0.21.2.md`, PEND-358 e PEND-359), com as emendas das specs 0021 e 0022 antes do código.

- **Sempre um administrador ativo, também com chamadas paralelas (PEND-358, R0212-01).** A guarda do último administrador era só o gatilho `after` que contava sem trava: duas remoções paralelas (o mesmo administrador tirando o próprio papel e o do outro em duas requisições, dois administradores tirando um ao outro, a desativação mútua) deixavam a instalação sem administrador. Trava consultiva própria, a constante de duas chaves `(21212, 1)` (`privado.travar_administradores` e `privado.travar_se_administrador`, migração `20261225100000`), tomada como primeira instrução, antes da guarda de quem age e de qualquer trava de linha, por `definir_papeis_usuario` (`20261225100100`), `definir_papeis_usuario_conferidos` (`20261225100200`), `desativar_usuario`, o invólucro `anonimizar_titular` e `cancelar_convite` (`20261225100300`), cópias inteiras das vigentes. A guarda é relida depois da espera: quem perdeu o papel enquanto esperava recebe 42501. O gatilho `privado.conferir_ultimo_administrador` (cópia inteira) só tenta a mesma trava e recusa com 55P03 sem esperar (nunca fecha ciclo), recusa fora de READ COMMITTED com 25000, conta num comando novo e só conta o administrador que estava valendo (a retenção não toma a trava). Emenda da spec 0021 (RF-D12c, CT-D20, P-348 proposta; R0212-05 corrigido na emenda da PEND-353, P-344 com ressalva). TAD23a a TAD23o e TAD23r em `qa/banco/ultimo-administrador.sql`, novo, por duas e três conexões do `dblink`; Provas 94, 95 e 96. Passo do dono para devolver um administrador: `docs/provisionamento.md`, "Instalação sem administrador ativo", com referência no RB-15.
- **Aviso no app para o perfil anonimizado (PEND-359, R0212-07).** Gatilho `trg_notificacoes_app_descartar_anonimizado` (`20261225100400`): `for key share` na linha do destinatário e descarte quando o perfil confirmado está anonimizado. RF-D12d, CT-D22, TAD23p, Prova 97.
- **Série do teto do segundo fator da mesma pessoa provada (PEND-359, R0212-02).** TAD22f, duas conexões da mesma pessoa: a segunda espera a linha, devolve `false`, e fica uma linha de bloqueio. CT-D21, Prova 98. Sem mudança no banco.
- **AVS05c sem o contorno do `$tag$` (PEND-359, R0212-03).** A limpeza lê o `prosrc`, trata `$tag$...$tag$` como string e procura o nome sozinho no corpo limpo; controles `avs_controle_dolar_apostrofo` e `avs_controle_dolar_comentario`. Emenda da spec 0022 (RF-J18, CT-J18). Provas 99 e 100.
- Migrações `20261225100000` a `20261225100400`: aditivas e rápidas (funções novas, cópias inteiras de funções com as mesmas assinaturas e grants, um gatilho novo), sem mudança de dados nem de esquema; o código da 0.21.2 roda sobre elas sem mudança (R10). O `delete from` que o doc-sync acusa é do corpo das cópias de `definir_papeis_usuario`, como antes.
- Provas antigas que alcançam as cópias novas: 25, 30 e 64 (removem também `20261225100100`; esperam também a TAD23n), 50 (tira a reautenticação também de `20261225100100` e `20261225100300`), 87 a 89 (trocam as linhas também em `20261225100200`) e 90 (deixa de esperar a TAD22a, que passa a falhar na 94).

### Verificação

- `npm run lint` e `npm run typecheck`: limpos. `npm run scan` com tudo staged: segredos, SQL e linguagem limpos; o doc-sync acusa "migração destrutiva" pelo `delete from` do corpo copiado de `definir_papeis_usuario` (falso positivo, explicado no item das migrações).
- `npm test`: 94 arquivos, 1913 testes, 0 falha (nenhum código TypeScript mudou).
- `npm run db:ensaio`: 2510 verificações, 0 falha (novas: TAD23a a TAD23p, TAD23r e TAD22f; a AVS05c com dois controles a mais).
- `E2E_SO_ADMINISTRACAO=1 NODE_PATH=... npm run test:e2e`: 717 verificações, 0 falha.
- `npm run db:ensaio:regressao`: saída 0 com noventa e seis provas (cerca de 44 min numa máquina local com 4 núcleos; o `timeout-minutes` do job do banco na CI subiu de 60 para 70). Conjuntos novos: 94, TAD22a, TAD23a a TAD23l e TAD23n; 95, TAD23l, TAD23m e TAD23r; 96, só TAD23o; 97, só TAD23p; 98, só TAD22f; 99 e 100, só AVS05c. Mudaram: 25, 30 e 64 (mais TAD23n) e 90 (sem a TAD22a); 50 e 87 a 89 com os mesmos conjuntos.

## [0.21.2] - 2026-12-18

### Correções

Revisão da 0.21.0 (`docs/09-seguranca/revisao-0.21.0.md`, PEND-353 a PEND-356), com as emendas das specs 0021 e 0022 antes do código.

- **Deadlock entre a trava do perfil e a chave estrangeira de quem é avisado (PEND-353, R0210c-09).** `privado.perfil_para_gravar` (cópia inteira em `20261224100000`) e a trava da linha do perfil em `public.registrar_teto_do_segundo_fator` (cópia inteira em `20261224100100`) passam de `for update` a `for no key update`. O `for key share` que a chave estrangeira de `fila_envios`, `notificacoes` e `auditoria` toma na linha do perfil de quem é avisado só conflita com `for update`: duas gravações cruzadas (cada administrador avisando o outro) se esperavam em ciclo. Duas gravações da mesma pessoa continuam em fila (`for no key update` conflita consigo mesmo, TAD21d). O cadastro do fator, a definição da senha, a anonimização e o provisionamento ficam com `for update`, com o motivo na emenda. Emenda da spec 0021 (RF-D12b, CT-D19, P-344 proposta). TAD22a a TAD22e por duas conexões do `dblink` (papéis, teto e o caso mútuo); Provas 90 e 91.
- **Recuperação de acesso conta o IP antes do e-mail (PEND-354, R0210c-04).** Um IP barrado não gasta mais a vaga do e-mail de quem ele tenta: antes, 200 contas pedidas três vezes de um IP enchiam o limite do e-mail de todas, e a pessoa ficava sem link de outro IP. CT-J11.
- **Rajada de webhooks válidos sem 429 longo (PEND-355, R0210c-02).** Em `criarBloqueioPorFalhas`, a vaga reservada volta assim que o banco aceita a credencial, sem segurar a transação de integração (`liberar()` não espera; a resposta espera a devolução por `aguardar()`); a reserva recusada tenta de novo uma vez depois de 250 ms e, se recusa de novo, `limite.assentadas` (vagas com mais de 30 s) separa o bloqueio por falhas de verdade (`Retry-After: 300`) das vagas em voo (`Retry-After: 2`, aviso `vagas_em_voo`). Função nova `assentadas` em `lib/dados/limite.ts`. CT-J08 com 30 entregas paralelas, CT-J12 e CT-J13.
- **Trava do limitador ocupada falha fechada (PEND-356, R0210c-06).** `55P03` na reserva da API e do webhook vira 429 com `Retry-After: 2` e aviso `limite_ocupado`; outro erro do limitador continua deixando passar (`limite_indisponivel`). CT-J14.
- **IP com zona recusado (PEND-356, R0210c-07).** `ipDoCliente` recusa o candidato com `%` (`fe80::1%eth0`) antes de qualquer chave ou parâmetro `inet`: a API não responde mais 500 com esse cabeçalho. CT-J15.
- **CNV10e (PEND-356, R0210c-05).** O encerramento das outras sessões (`sessoes_encerradas_outros`) com `p_ip` preenchido grava IP nulo; a Prova 80 espera também a CNV10e. CT-J16.
- **AVS05c sem os contornos da SB1 e da SB2 (PEND-356, R0210c-08).** A limpeza dos comentários é uma passada só da esquerda para a direita, como o lexer (`pg_temp.avs_sem_comentarios`): um `-- /*` de linha antes do parêntese, com o `*/` adiante, não come mais a chamada; e todo identificador `U&"..."` numa função de `public` ou `privado` é acusado. Controles `avs_controle_linha_e_bloco` e `avs_controle_unicode`; Provas 92 e 93. CT-J17.
- Emenda da spec 0022 (RF-J11 a RF-J17, CT-J11 a CT-J17, P-345 a P-347 propostas). `docs/manutencao.md` com os avisos `vagas_em_voo`, `limite_ocupado` e `reserva_nao_devolvida`.
- Provas antigas que alcançam as cópias novas: 37 (a chave cheia também em `20261224100100`), 64 (remove também `20261224100100`; espera também TAD22c e TAD22d), 86 (tira o aviso das duas cópias do teto) e 80 (espera também a CNV10e).

### Verificação

- `npm run lint` e `npm run typecheck`: limpos. `npm run scan`: segredos, SQL e linguagem limpos; o doc-sync aponta a versão parada (fica para o release, que sobe a versão).
- `npm test`: 1913 testes (novos: CT-J11 em `tests/unit/autenticacao-acoes.test.ts`; CT-D19 em `tests/unit/segundo-fator-teto.test.ts`; CT-J12 a CT-J14 em `tests/unit/integracoes-api.test.ts`; CT-J08 paralelo em `tests/unit/integracoes-webhook.test.ts`; CT-J15 em `tests/unit/ip-e-limites.test.ts` e `tests/unit/rota-api-v1.test.ts`; `assentadas` e o `55P03` na `cause` em `tests/unit/limite.test.ts`).
- `npm run db:ensaio`: 2492 verificações, 0 falha (novas: TAD22a a TAD22e e CNV10e; a AVS05c com dois controles a mais).
- `E2E_SO_ADMINISTRACAO=1 NODE_PATH=... npm run test:e2e`: 717 verificações, 0 falha.
- `npm run db:ensaio:regressao`: saída 0 com oitenta e nove provas (cerca de 39 min numa máquina local). Conjuntos novos: 90, TAD22a a TAD22d; 91, TAD22c a TAD22e; 92 e 93, só AVS05c. Mudaram: 64 (mais TAD22c e TAD22d) e 80 (mais CNV10e); 37 e 86 com os mesmos conjuntos.

## [0.21.1] - 2026-12-18

### Correções

Triagem das pendências pequenas do segundo fator e dos papéis (PEND-151, PEND-154, PEND-217, PEND-232 a PEND-234 e PEND-283), com as emendas das specs 0019 e 0021 antes do código.

- **Aviso à administração no estouro do teto do dia do segundo fator (PEND-232).** `public.registrar_teto_do_segundo_fator` (cópia inteira em `20261223200100`) avisa, além da pessoa, cada administrador ativo menos ela, pelo tipo novo `segundo_fator_bloqueado_na_administracao` de `privado.avisar_seguranca_por_tipo` (cópia inteira em `20261223200000`): texto fixo com a conta pelo e-mail, nunca pelo nome, o caminho do RB-15, aviso no app sempre e e-mail `conta.seguranca` com a janela de 10 minutos por administrador, pessoa e tipo. Emenda da spec 0019 (RF-G12, CT-G12 a CT-G14, P-277 revista proposta); RB-15 com o sinal novo. AVS07a a AVS07c; Prova 86.
- **Trava dos papéis no banco (PEND-283).** O "Salvar alterações" da ficha grava os papéis por `public.definir_papeis_usuario_conferidos` (`20261223200200`), com os papéis carregados: a guarda da administração antes de ler os papéis (o conflito não vira oráculo para quem não administra), a trava da linha do perfil, a comparação com os esperados (`40001`, o conflito de sempre) e a delegação a `definir_papeis_usuario`, sem guarda copiada. Fecha a janela que a P-318 aceitava entre a releitura na ação e a gravação. `definir_papeis_usuario` fica para o código anterior (R10). Emenda da spec 0021 (RF-D12a, CT-D17 e CT-D18, P-318 revista proposta); o Supabase falso do e2e ganhou a RPC. TAD21a a TAD21d (a TAD21d por duas conexões do `dblink`); Provas 87, 88 e 89 (sem a comparação, sem a trava e sem a guarda da administração antes da comparação).
- **Prova da recusa do desbloqueio da própria conta (PEND-151).** Prova 85: a linha `  if p_usuario = v_uid then` trocada por um `if` falso nas quatro cópias de `desbloquear_segundo_fator_usuario`; falha só a ENT05d.
- **`AGENTS.md` com a ressalva das cópias superadas da 0.18.1 (PEND-154).** A armadilha diz que as cópias vigentes de `concluir_definicao_de_senha` e `registrar_aceite_da_politica` são as da 0.18.2; ganhou também as armadilhas do aviso à administração, da troca de papéis conferida e da Prova 85.
- **Sem mudança, com a evidência na emenda da spec 0019:** PEND-217 e PEND-233 já resolvidas pela 0.20.3 (texto fixo por tipo, AVS01a e AVS01c com o modelo neutralizado, Prova 64); PEND-234 coberta pela 0.20.0 por outra trilha, com resíduo (o gatilho dos fatores grava `segundo_fator_conjunto_mudou` como sistema a cada mudança de situação e o tique avisa, TAD14b, TAD14d e TAD14f, Provas 56 e 61; a linha `segundo_fator_cadastrado` do cadastro demorado e a conferência do Auth num projeto continuam abertas; fechar é decisão do controle).
- Provas antigas que alcançam as cópias novas: 37 (chave cheia também em `20261223200100`), 64 (remove também `20261223200100`; espera também AVS07a a AVS07c), 65, 66 e 70 (as linhas da janela nas duas cópias de `avisar_seguranca_por_tipo`; a 66 espera também AVS07a e AVS07b).

### Verificação

- `npm run lint` e `npm run typecheck`: limpos. `npm run scan`: segredos, SQL e linguagem limpos; o doc-sync aponta a versão parada (fica para o release, que sobe a versão) e o README intocado (nada de instalação, rotas ou bootstrap mudou).
- `npm test`: 1887 testes (novos: dois do CT-D17 em `tests/unit/administracao-telas.test.ts` e o CT-G14 em `tests/unit/segundo-fator-teto.test.ts`).
- `npm run db:ensaio`: 2482 verificações, 0 falha (novas: AVS07a a AVS07c e TAD21a a TAD21d).
- `NODE_PATH=... npm run test:e2e`: 2559 verificações, 0 falha (o Supabase falso com `definir_papeis_usuario_conferidos`).
- `npm run db:ensaio:regressao`: saída 0 com oitenta e duas provas (cerca de 45 min com outra regressão em paralelo na máquina); a Prova 89, escrita depois, rodou sozinha pelo mesmo `provar_sem` (só TAD21c) e o script passou por `bash -n`. Conjuntos novos: 85, só ENT05d; 86, AVS07a a AVS07c; 87, TAD21b e TAD21d; 88, só TAD21d; 89, só TAD21c. Mudaram: 64 (mais AVS07a a AVS07c) e 66 (mais AVS07a e AVS07b); 37, 65 e 70 com os mesmos conjuntos.

## [0.21.0] - 2026-12-18

### Segurança

IP de quem chama e limites de taxa por IP, pela spec 0022 (`specs/0022-ip-e-limites-de-taxa.md`, proposta, revisão pendente), que fecha em proposta as PEND-219, PEND-220 e PEND-222 da revisão da spec 0019. Duas migrações que recriam funções com a mesma assinatura (R10: o código 0.20.11 continua mandando `p_ip`, que passa a ser ignorado); a versão não muda aqui.

- **O IP de quem chama fora da trilha (PEND-219, RF-J01 a RF-J03).** `public.concluir_definicao_de_senha` (cópia vigente em `20261223100000`, a partir de `20261218100500`) e `public.registrar_evento_de_acesso` (`20261223100100`, a partir de `20261205140000`) gravam a linha da trilha com IP nulo, como o aceite da política desde a 0.18.1: a Data API aceita qualquer valor, e quem tem sessão punha na trilha o IP de outra pessoa. O código manda `p_ip: null`. A trilha do login e da senha perde o IP (divergência 1 da spec); a ligação com o IP fica pelo `id_correlacao`, nos logs da plataforma (a verificar).
- **Sem balde comum `desconhecido` (PEND-220, RF-J04 e RF-J05).** Recuperar acesso, o tique e a saúde chaveiam o IP por `chaveDoIp` (IPv6 pelo /64; o tique e a saúde contavam por endereço) e, sem IP conhecido, o limite por IP não se aplica e o fato vai ao log (`autenticacao.ip_desconhecido` com `recuperacao`, `saude.ip_desconhecido`, `job.tique` com `ip_desconhecido`): antes, qualquer um enchia o balde comum e barrava todos. `IP_DESCONHECIDO` saiu de `lib/seguranca/ip.ts`.
- **Bloqueio por falhas da API e do webhook atômico (PEND-222, RF-J06 a RF-J10).** A vaga em `integracao_falha_ip:<chaveDoIp>` é reservada antes da credencial por `privado.reservar_tentativa_de_limite` (em série entre conexões) e devolvida assim que o banco autentica e em qualquer saída que não seja o 401 da credencial; antes, a rota lia a contagem e só contava a falha depois, e uma rajada paralela passava inteira. No webhook, uma vaga por requisição; a origem desativada entre as transações conta por `permitir`. Sem IP, não se aplica e vai ao log. Efeito colateral declarado (divergência 2): mais de 20 requisições válidas do mesmo IP esperando autenticação ao mesmo tempo recebem 429 transitório.

### Ensaio do banco

- **CNV10 (`qa/banco/convite.sql`).** A senha definida, o login e o acesso negado com `p_ip` preenchido: a linha existe e o IP é nulo (CNV10a a CNV10c); as duas assinaturas mantêm o `p_ip` (CNV10d). A AUT18 deixou de olhar o IP (a Prova 1 roda com a função antiga).
- **Provas 79 e 80.** Sem `20261223100000`, só a CNV10a; sem `20261223100100`, CNV10b e CNV10c. As Provas 32 e 34 removem também a `20261223100000` (a cópia vigente da mesma função) e esperam também a CNV10a.

### Evidências

- `npm run lint`, `npm run typecheck`, `npm test` (94 arquivos, 1899 testes; 1 arquivo e 15 testes novos: CT-J01 a CT-J09) e `npm run scan` limpos.
- `npm run db:ensaio`: 2479 verificações, 0 falha (4 novas, CNV10a a CNV10d).
- `npm run db:ensaio:regressao`: as oitenta provas passam (Prova 1 a 80; a 32 com CNV07a a CNV07e, CNV07g, CNV08a e CNV10a, a 34 com CNV08a e CNV10a, a 79 só com CNV10a, a 80 com CNV10b e CNV10c).
- `npm run test:e2e` (completo, com build): 2559 verificações, 0 falha, sem violação do axe nem de CSP (o mesmo número da 0.20.11: o e2e não tem caso novo; recuperar acesso e o login seguem com IP conhecido).
- Barreiras sabotadas no código: sem a reserva antes da credencial, falham CT-I34, CT-I57 e as CT-J06 a CT-J08; sem a devolução da vaga, as CT-J06 e CT-J08.

## [0.20.11] - 2026-12-18

### Provisionamento

Correções da revisão da 0.20.10 (`docs/09-seguranca/revisao-0.20.10.md`, R0210-01, R0210-02 e R0210-04), pelo portão da seção 21 da spec 0020. Só os scripts do operador, os testes e a documentação: nenhuma migração, nenhum código do app; o banco e a versão não mudam (R10).

- **O SNI e o nome do certificado provados (PEND-350, R0210-01).** O servidor falso do CT-H22 guarda o SNI, e o caso do TLS fechado exige `localhost`; caso novo com um host por nome (`db.feedsm-teste.invalid`) resolvido só no teste por `vi.spyOn(dns, 'lookup')`: a folha de `localhost` assinada pela CA certa é recusada com `ERR_TLS_CERT_ALTNAME_INVALID` sem nada recebido, e a folha do nome passa com o SNI do nome. Pegam o postgres.js sem `servername` (a S19) e com o `servername` fixo em `localhost` (a SA1 da revisão, que passava calada). A explicação da S19 na seção 20 da spec foi corrigida: sem `servername`, o Node 22.23.5 confere o nome contra o host da conexão, e só o SNI se perde.
- **O `.options` sem herança do protótipo (PEND-351, R0210-02).** `abrirConexaoConferida` passa ao postgres.js opções com protótipo nulo, e o julgamento exige `socket` indefinido e `debug` exatamente `false` (o `debug` herdado chega também pela query da URL, que o protótipo nulo não fecha). O CT-H25 recusa, pela fonte dos dois scripts, o import de `tls`, `dns`, `net` e `https` (com ou sem `node:`), `Reflect.`, a chave `fabrica`, `getBuiltinModule`, `Object.prototype`, `__proto__` e `setPrototypeOf`. A spec declara o resíduo: o congelamento vale para o `.options`, não para o processo, e a recusa pela fonte é um alarme, não uma garantia.
- **`--env-file` seguido de flag recusado (PEND-351, R0210-04).** Na forma separada, o argumento seguinte que começa com `-` é recusado pelo nome, sem o valor ("`--env-file` seguido de `--import`"), sem depender de como cada versão do Node o trata. A CA de `--ca-postgres` abre com `O_NOCTTY`. O runbook (`docs/provisionamento.md`) ganhou a frase e a causa nova da recusa; o comando não muda.

### Ensaio do banco

- **A AVS05c acha a chamadora com comentário entre o nome e o parêntese (PEND-352, R0210-03).** A busca pelo texto olha também a definição sem os comentários (os de bloco tirados de dentro para fora até não sobrar nenhum, porque o Postgres aceita comentário aninhado, e depois os de linha), com um terceiro controle em `pg_temp` (`plpgsql`, comentário aninhado e de linha entre o nome e o parêntese). O cabeçalho diz que só `public`, `privado` e o `pg_temp` da sessão são olhados e que o texto com cara de comentário dentro de uma string literal fica de fora. Prova 78: a SB1 da revisão, uma migração a mais com a chamadora `plpgsql` de `privado.avisar_seguranca_da_conta /* comentário */ (`; falha só a AVS05c (com o `avisos.sql` da 0.20.10, a mesma migração passa 2475 de 2475).

### Evidências

- `npm run lint`, `npm run typecheck`, `npm test` (93 arquivos, 1884 testes) e `npm run scan` limpos.
- `npm run db:ensaio`: 2475 verificações, 0 falha (a AVS05c mudou de forma, sem verificação nova).
- `npm run db:ensaio:regressao`: saída 0, as setenta e oito provas pegam o furo (cerca de 33 min); conjunto novo: 78, só AVS05c. As provas que já derrubavam a AVS05c (36, 48, 64, 71, 74 e 75) seguem com os mesmos conjuntos.
- Sabotagens da seção 21 da spec 0020 (S19, SA1 e S21 a S34): todas pegas, salvo a S33 (a AVS05c sem o texto cru), sem controle próprio e declarada; a S26 (sem `O_NOCTTY`) só pela forma da fonte. Os dois arquivos de teste do TLS e do ambiente passam também com o Node 24.22.3. Nada rodou contra Supabase ou Vercel reais.

## [0.20.10] - 2026-12-18

### Ensaio do banco

Lacunas de prova da revisão da 0.20.7 (`docs/09-seguranca/revisao-0.20.7.md`, R0207-06 e R0207-07, sabotagens S6 e S7, seção 5.1) e a parte opcional da PEND-331. Só testes: nenhuma migração, nenhum código do app; o banco e a versão não mudam.

- **A AVS05c acha a chamadora em qualquer forma (PEND-349, R0207-06).** A busca das chamadoras de `privado.avisar_seguranca_da_conta` e `privado.avisar_desbloqueio_do_segundo_fator` em `public` e `privado` passa a ler `pg_get_functiondef` (o `prosrc` do corpo `begin atomic` é vazio), sem diferença de maiúsculas e com o nome entre aspas ou não, e `pg_depend` de função para função, que o corpo `begin atomic` grava. Continua exigindo funções conferidas e a chamada vigente a `avisar_seguranca_por_tipo`, e ganha dois controles em `pg_temp` que chamam essa função, um `begin atomic` (achado pela dependência) e um com o schema e o nome entre aspas (achado pelo texto). Provas 74 e 75: a chamadora da Prova 71 com corpo `begin atomic` e com `"privado"."avisar_seguranca_da_conta"(`, numa migração a mais cada; falha só a AVS05c em cada uma. Provas separadas, e não a 71 com três rodadas, porque `provar_sem` faz um preparo por prova e assim cada forma derruba a AVS05c sozinha. Ficam de fora o SQL dinâmico com o nome montado em pedaços e a chamada numa política ou visão.
- **Lista fechada das `security invoker` de `privado` executáveis pela sessão (PEND-349, R0207-07).** PRV12e em `qa/banco/provisionamento.sql`, no formato e no sentido da PRV12d: por OID, nada `security invoker` de `privado` executável por `authenticated` fora das 13 de hoje (nome e `oidvectortypes`), e ao menos uma dentro. Prova 76: uma migração a mais concede `privado.ip_reservado(inet)` a `authenticated`, e falha só a PRV12e.
- **A AVS06 confere quem bloqueia (PEND-349, revisão da 0.20.7, seção 5.1).** Como a PRV11a: o pid da primeira conexão é guardado, e a espera da segunda só conta com `wait_event` `transactionid` ou `tuple` e esse pid em `pg_blocking_pids`; a última leitura vai no detalhe das AVS06. A AVS06d (tipos diferentes) passa a exigir nenhuma espera de trava, de linha ou outra.
- **Conta ativa em `privado.usuario_ativo` com prova própria (PEND-331, opcional; a sabotagem S6).** Prova 77: a cópia vigente em `20261211100200` sem `p.ativo`, e falham exatamente AUT12, AUT13, TAD20e e a m6 da bateria.

### Evidências (ensaio do banco)
- `npm run db:ensaio`: 2475 verificações, 0 falha (nova: PRV12e; a AVS05c e as AVS06 mudaram de forma).
- `npm run db:ensaio:regressao`: saída 0, as setenta e sete provas pegam o furo (cerca de 32 min); conjuntos novos: 74 e 75, só AVS05c; 76, só PRV12e; 77, AUT12, AUT13, TAD20e e m6. As provas que já derrubavam a AVS05c ou as AVS06 (25, 36, 48, 64, 65, 66, 70 e 71) e as da PRV12d e da PRV11a (40, 49, 69 e 73) seguem com os mesmos conjuntos.
- `npm run lint`, `npm run typecheck`, `npm test` (93 arquivos, 1861 testes) e `npm run scan` limpos. Nada rodou contra Supabase ou Vercel reais.

## [0.20.9] - 2026-12-18

### Provisionamento

Correções da revisão da 0.20.7 (`docs/09-seguranca/revisao-0.20.7.md`, R0207-01 a R0207-05 e R0207-08), pelo portão da seção 20 da spec 0020. Só os scripts do operador, os testes e a documentação: nenhuma migração, nenhum código do app; o banco e a versão não mudam (R10). R0207-06 e R0207-07 (ensaio do banco, PEND-349) ficam fora.

- **Sem TLS, só o host exato (PEND-346, R0207-01, baixa).** `hostLocal` compara o `hostname` da URL sem normalizar: `localhost.` e `127.0.0.1.` (que o resolvedor mandava ao DNS, com a senha em texto puro a quem respondesse) e `LocalHost` só passam com `verify-full`; o ponto final tem mensagem própria. O CT-H21 da seção 19 foi corrigido com nota de emenda; o runbook manda `127.0.0.1` no túnel SSH.
- **O cliente julgado fica congelado (PEND-347, R0207-02).** `abrirConexaoConferida` congela o `.options` (raso), o `ssl`, a `ca`, `host`, `port` e `connection` antes de julgar: o postgres.js 3.4.10 guarda essas referências e só as lê ao conectar, e a mutação depois do julgamento passa a lançar `TypeError`. O CT-H25 recusa qualquer acesso a `options` nos dois scripts.
- **Só `--env-file` na linha de comando do `node` (PEND-347, R0207-03).** `flagsDoNodeRecusadas`: lista permitida com `--env-file` e `--env-file-if-exists`; `--use-system-ca`, `--tls-keylog`, `--require` e qualquer outra são recusadas pelo nome. O runbook diz que a recusa do `NODE_OPTIONS` vindo do arquivo é melhor esforço.
- **A CA lida por descritor e os testes do TLS sem o `openssl.cnf` do sistema (PEND-348, R0207-04, R0207-05, R0207-08).** `lerArquivoRegular` abre com `O_NONBLOCK`, confere `fstat` no descritor e lê por ele; os certificados de teste saem de `tests/unit/apoio/certificados.ts` com configuração própria (o servidor falso serve uma folha assinada pela CA); novo caso da CA certa com o nome errado (`ERR_TLS_CERT_ALTNAME_INVALID`, nada enviado depois do TLS) e do FIFO num processo filho com prazo.
- O GL-31 (`docs/08-processos/provisionamento-por-empresa.md`) diz que o comando não leva outra flag do `node`.

### Evidências (provisionamento)
- `npm run lint`, `npm run typecheck` e `npm test` limpos no Node 22.23.5; os quatro arquivos de teste do provisionamento também com `OPENSSL_CONF=/dev/null`. No `npm run scan`, os scanners de segredos, SQL e linguagem limpos; o de documentação, sobre o commit, aponta a versão parada em `package.json` (esta entrega não muda a versão; ela sobe no release) e o README (OLHE, sem mudança de uso).
- Casos CT-H21, CT-H22 e CT-H25 emendados, CT-H27 e CT-H28 novos (spec 0020, seção 20).
- 20 sabotagens (seção 20 da spec): 19 pegas, entre elas a S1 da revisão (o arquivo não regular); a S19 (postgres.js sem `servername`) passa calada, porque o Node confere o nome contra `localhost` por padrão, e está registrada.
- O cliente congelado exercitado contra um Postgres 16 local (vetor, jsonb, bigint, `sql.begin`, aviso e cancelamento) e a conferência real (`env -i node --env-file`) contra ele: aprova com `127.0.0.1`, recusa `localhost.` e recusa `--use-system-ca --tls-keylog`.
- Não rodados: `npm run db:ensaio` e a regressão (o diff não toca banco nem `qa/`), o e2e e a matriz do Node na CI.

## [0.20.8] - 2026-12-18

### Ensaio do banco

Lacunas de prova da revisão da 0.20.4 (`docs/09-seguranca/revisao-0.20.4.md`, R0204-03, R0204-05 e R0204-06, sabotagens C1 e E). Só testes: nenhuma migração, nenhum código do app (o script de conferência ganha só um comentário); o banco e a versão não mudam.

- **A consulta da leitura sob RLS rodada num Postgres (PEND-335, R0204-03).** PRV13a a PRV13h em `qa/banco/provisionamento.sql`. O `rodar.sh` extrai a consulta de `lerFatos` do próprio `scripts/provisionar/conferir-instalacao.ts` (da linha `const [leitura] = await tx` até o primeiro fim em crase e ponto e vírgula; recusa a extração vazia, sem `row_security_active(c.oid)` ou com crase ou cifrão) e a passa ao psql; nada de cópia à mão. `CONFERENCIA_DA_INSTALACAO` aponta outra cópia do script. A consulta roda em sete situações, numa transação desfeita, com os resultados saindo por `\gset`: o dono superusuário e o papel com BYPASSRLS leem e não estão sujeitos; `authenticated` está sujeito; o dono não superusuário das três tabelas não está; o mesmo dono de só uma (`perfis`) está (PRV13e); o dono das três com FORCE só em `papeis_usuario` está (PRV13f); o BYPASSRLS com FORCE em `instalacao` não está. A PRV13h confere que a troca de dono, o FORCE e os papéis foram desfeitos. Prova 72: numa cópia do script, a linha do sujeito com `bool_and` no lugar do `bool_or` (a sabotagem C1), e falham exatamente PRV13e e PRV13f, os dois casos mistos; nos outros cinco a resposta é igual nas três tabelas.
- **Lista fechada das `security definer` de `privado` executáveis por `authenticated` (PEND-337, R0204-05).** PRV12d: por OID, nada `security definer` de `privado` executável por `authenticated` fora de uma lista de 49 (nome e `oidvectortypes` dos argumentos; as funções das políticas e dos ajudantes da sessão), e ao menos uma dentro. Só num sentido, para as provas que removem migrações. Prova 73: uma migração a mais, depois de todas, concede `privado.cortar_sessoes(uuid)` a `authenticated` (a sabotagem E), e falha só a PRV12d. A Prova 69 (o aviso do desbloqueio concedido a `public`) passa a esperar também a PRV12d.
- **A PRV11a confere quem bloqueia (PEND-338, R0204-06).** O pid da primeira conexão é guardado antes do `begin`, e `pg_temp.esperou_trava` só conta a espera da segunda com `wait_event` `transactionid` ou `tuple` e esse pid em `pg_blocking_pids`; a última leitura vai no detalhe da PRV11a. As Provas 40 e 49 continuam com os mesmos conjuntos.

### Evidências (ensaio do banco)
- `npm run db:ensaio`: 2474 verificações, 0 falha (novas: PRV12d e PRV13a a PRV13h).
- `npm run db:ensaio:regressao`: saída 0, as setenta e três provas pegam o furo (cerca de 27 min); conjuntos novos ou tocados: 69, PRV12a a PRV12d; 72, PRV13e e PRV13f; 73, só PRV12d. As Provas 40 (PRV04a, PRV11a e PRV11b) e 49 (PRV11a e PRV11b) seguem iguais com o bloqueador conferido.
- `npm run lint`, `npm run typecheck`, `npm test` (92 arquivos, 1831 testes) e `npm run scan` limpos. Nada rodou contra Supabase ou Vercel reais.

## [0.20.7] - 2026-12-18

### Provisionamento

Correções da revisão da 0.20.5 (`docs/09-seguranca/revisao-0.20.5.md`, R0205-01 a R0205-07), pelo portão da seção 19 da spec 0020. Só os scripts do operador, os testes, a CI e a documentação: nenhuma migração, nenhum código do app; o banco e a versão não mudam (R10).

- **TLS verificado na conexão do operador (PEND-341, R0205-01, média).** Fora do banco local (host exatamente `localhost` ou `127.0.0.1`), a URL do Postgres só passa com `sslmode=verify-full`; ausente, `disable`, `prefer`, `allow`, `require`, `verify-ca` e qualquer outro texto são recusados antes de abrir socket, e host IP fora do local também (com ele, o postgres.js não confere o nome do certificado: executado com o servidor falso). O postgres.js é aberto com `ssl` explícito (`{ rejectUnauthorized: true }`), que vence também um `NODE_TLS_REJECT_UNAUTHORIZED=0`. A CA do projeto entra por `--ca-postgres <arquivo>`, nos dois scripts, lida e conferida antes de conectar (PEM de CA, no prazo; repetida ou com conexão sem TLS, recusada). Como o Supabase emite o certificado do Postgres direto e do pooler fica **a verificar** (PEND-235): a página oficial manda baixar a CA no painel. As conexões do app (`lib/dados`) não mudam; nota "a verificar" em `docs/manutencao.md`.
- **Variáveis do Node recusadas (PEND-342, R0205-02).** `VARIAVEIS_DO_NODE_RECUSADAS`, lista fechada da documentação do Node: as que mudam o TLS (`NODE_TLS_REJECT_UNAUTHORIZED`, `NODE_EXTRA_CA_CERTS`, `NODE_USE_SYSTEM_CA`, `SSL_CERT_FILE`, `SSL_CERT_DIR`, `OPENSSL_CONF`), carregam código (`NODE_OPTIONS`, `NODE_PATH`, `NODE_PRESERVE_SYMLINKS`, `NODE_REPL_EXTERNAL_MODULE`, `NODE_COMPILE_CACHE`, `NODE_COMPILE_CACHE_PORTABLE`), mudam a rede (`NODE_USE_ENV_PROXY`) ou mostram o interno do Node (`NODE_DEBUG`, `NODE_DEBUG_NATIVE`), no terminal ou no arquivo de `--env-file`, nos dois scripts. `NODE_ENV` e o `NODE` que o npm põe passam.
- **`--papel app` com a URL do dono reprova (PEND-343, R0205-03).** A rodada `app` com o papel sem RLS reprova o item da leitura (saída 1) com texto próprio; `--papel` repetido é recusado.
- **Uma função só abre a conexão (PEND-344, R0205-04).** `abrirConexaoConferida` monta as opções, cria o cliente uma vez e julga o `.options` desse mesmo cliente, com o `ssl` exato; o portão e os dois scripts usam ela, e os scripts não chamam `postgres(` (CT-H25 confere pela fonte). As sabotagens S14 e S15 da revisão agora são pegas.
- **Informativos (PEND-345, R0205-05 a R0205-07).** Host com rótulo vazio recusado; conflito de ref do host direto sem diferenciar maiúsculas; `versaoComSuporte` exata (`^\d+\.\d+\.\d+$`, sem zero à esquerda); a matriz do job do Node mínimo ganha `24.24.0` e `26.15.1` (nodejs.org/dist/index.json, 2026-12-18). `--projeto`, `--postgres` e `--ca-postgres` repetidos são recusados.

### Evidências (provisionamento)
- `npm run lint`, `npm run typecheck`, `npm test` (93 arquivos, 1861 testes) e `npm run scan` limpos, no Node 22.23.5. A suíte unitária também passou (1861 de 1861) nos binários oficiais 22.18.0, 24.3.0, 24.24.0 e 26.15.1 (SHA-256 conferido com o SHASUMS256.txt de nodejs.org); o `npm ci`, o lint e o typecheck neles ficam para a CI.
- Casos CT-H21 a CT-H26 (spec 0020, seção 19), entre eles o servidor falso local com certificado autoassinado gerado na hora (`tests/unit/provisionamento-tls.test.ts`).
- 29 sabotagens próprias, uma por recusa nova (e as S14 e S15 da revisão): todas pegas. A TLS (`provisionamento-tls.test.ts`) rodou 30 vezes seguidas sem falha.
- A conferência real (`env -i node --env-file`) contra o servidor falso: com `require` e `prefer`, recusa sem conectar; com `verify-full`, `DEPTH_ZERO_SELF_SIGNED_CERT` sem o StartupMessage; com `NODE_TLS_REJECT_UNAUTHORIZED=0` no arquivo, recusa pelo nome; com `--ca-postgres` do certificado, o TLS fecha.
- Não rodados: o job da matriz na CI, `npm run db:ensaio` e o e2e (o diff não toca banco nem tela).

## [0.20.6] - 2026-12-18

### Ensaio do banco

Lacunas de prova da revisão da 0.20.3 (`docs/09-seguranca/revisao-0.20.3.md`, R0203-01 a R0203-03). Só testes: nenhuma migração, nenhum código do app; o banco e a versão não mudam.

- **A vez do aviso por tipo com duas conexões (PEND-330, R0203-01).** AVS06a a AVS06d em `qa/banco/avisos.sql`: duas conexões de verdade pelo `dblink`, como o LIM14 e o PRV11, com `lock_timeout` de 10 s e a espera da segunda vista em `pg_stat_activity` (`wait_event_type = 'Lock'`). Sem linha de janela e com a janela vencida, a segunda conexão espera e só a primeira manda o e-mail (a outra linha nasce `suprimida` com `seguranca_na_janela`); com a primeira desfazendo, a segunda manda; com tipos diferentes, a segunda não espera e cada tipo manda o seu. Prova 70: a vez decidida por `not exists` e gravada depois, em dois comandos (a sabotagem C da revisão), falha AVS06a e AVS06b.
- **Conta inativa e sessão cortada em `ler_modo_de_cadastro` (PEND-331, R0203-02).** TAD20e em `qa/banco/administracao-telas.sql`: o administrador inativo e a sessão anterior a `perfis.sessoes_encerradas_em` (por `teste.como_sessao`) recebem 42501, e a sessão nova da mesma pessoa lê (o controle). Sem prova própria: a linha `or not privado.usuario_ativo()` repete a guarda que `privado.tem_papel` já aplica por `privado.papeis_atuais`, e sem ela a TAD20e continua passando (rodado: 2465 de 2465). Quem derruba a TAD20e é a Prova 13, que tira o corte de `privado.usuario_ativo`.
- **Nenhum chamador das funções antigas do aviso (PEND-332, R0203-03).** AVS05c: nenhuma função de `public` ou `privado`, fora as duas, tem chamada a `privado.avisar_seguranca_da_conta` nem a `privado.avisar_desbloqueio_do_segundo_fator` no corpo; a verificação exige funções conferidas e acha as chamadas vigentes a `privado.avisar_seguranca_por_tipo` (não passa no vazio) e vale com ou sem as funções antigas no banco. Prova 71: uma migração a mais, depois de todas, cria uma função de `privado` que chama a antiga, e falha só a AVS05c.
- **Listas das provas antigas.** A 13 espera também a TAD20e; a 25 (sem a isenção do limite), a AVS06d (a segunda conexão acha o endereço travado e a linha nasce `retida`); as 36, 48 e 64, que trazem de volta um chamador antigo, a AVS05c; as 65 e 66, que trocam a janela, AVS06a e AVS06b.

### Evidências (ensaio do banco)
- `npm run db:ensaio`: 2465 verificações, 0 falha (novas: AVS05c, AVS06a a AVS06d e TAD20e).
- `npm run db:ensaio:regressao`: saída 0, as setenta e uma provas pegam o furo (cerca de 29 min); conjuntos novos ou tocados: 13, ADM14a a ADM14d e TAD20e; 25, os de antes mais AVS06d; 36, 48 e 64, os de antes mais AVS05c; 65, AVS04a, AVS06a e AVS06b; 66, AVS06a, AVS06b, ENT06c, LIM17a e LIM17b; 70, AVS06a e AVS06b; 71, só AVS05c. A linha `usuario_ativo` tirada só de `ler_modo_de_cadastro` deixa o ensaio inteiro passando (2465 de 2465), por isso não virou prova.
- `npm run lint`, `npm run typecheck`, `npm test` (92 arquivos, 1802 testes) e `npm run scan` limpos.

## [0.20.5] - 2026-12-18

### Provisionamento

Correções da revisão da 0.20.4 (`docs/09-seguranca/revisao-0.20.4.md`, R0204-01, R0204-02, R0204-04 e R0204-07 a R0204-09), pelo portão da seção 18 da spec 0020. Nenhuma migração nova; o banco não muda (R10). Os scripts mudam só para o operador.

- **URL do Postgres completa e portão sobre a conexão (PEND-333, R0204-01).** `conferirUrlDoPostgres` (`scripts/provisionar/ambiente.ts`) exige host, porta, usuário e banco explícitos, recusa fragmento e toda chave da query fora de `sslmode`: o postgres.js 3.4.10 manda as outras (`options`, `host`, `user`, `database`...) como parâmetros de inicialização, e elas vencem o usuário e o banco da URL. Nenhuma `PG*` do postgres.js vale mais, nem do terminal, nem do próprio arquivo, com ou sem `--env-file` (`variaveisDoPostgresNoProcesso`; substitui a frase da seção 17 "dentro do próprio arquivo elas continuam valendo"). O portão compara a URL com `postgres(url, OPCOES_DA_CONEXAO).options`, montado sem conectar (`conexaoDoPostgresJs`, `conexaoConfere`), e os dois scripts conectam com as mesmas opções. `--postgres` é recusado para host de pooler compartilhado do Supabase (`pooler.supabase.com` e `*.pooler.supabase.com`, normalizado), e o Auth em domínio próprio com o Postgres no pooler é recusado.
- **Ref do usuário só no pooler (PEND-334, R0204-02).** O ref de `<papel>.<ref>` só vale com o host `aws-<n>-<região>.pooler.supabase.com` (a verificar, PEND-235); com o host direto, usuário de outro ref é recusado; host com vírgula, crua ou `%2C`, é recusado.
- **Conferência em duas rodadas (PEND-336, R0204-04).** `--papel app` julga os grants do app e deixa as três tabelas sob RLS "a verificar" (sem reprovar); `--papel dono` julga as tabelas e deixa os grants do app "a verificar". Uma linha mostra a rodada e o papel conectado. Sem `--papel`, a rodada única da seção 17. O GL-31 e os passos 7, 9.6 e 10.2 do runbook pedem as duas rodadas com saída 0 quando o app está sob RLS. O seed recusa `--papel`.
- **Informativos (PEND-339, R0204-07 a R0204-09).** O runbook não cita mais a recusa inexistente "não é do projeto de --projeto" e ganhou as recusas novas; `ProjetoDoPostgres` só tem `mesmo` e `host_confirmado` (sem os ramos mortos de `linhaDoPostgres`); IPv6 literal (`[::1]`) recusado com o remédio (`localhost` ou `127.0.0.1`). O job "Node mínimo" da CI vira uma matriz com os dois pisos do `engines`.
- **Node 24.2.0 fora (achado ao rodar a suíte nele).** No 24.2.0, `import.meta.main` vale `false` num `.ts` chamado como script (só o `.mjs` dá `true`): o seed e a conferência saíam com 0 sem fazer nada. `engines.node` passa a `^22.18.0 || >=24.3.0` (o `npm ci` com `engine-strict` recusa o 24.2.0), `execucaoDireta` confere também a versão (`versaoComSuporte`) e sai com 1 e `NODE_SEM_SUPORTE` fora da faixa, e a matriz da CI é 22.18.0 e 24.3.0.

### Evidências (provisionamento)
- `npm run lint`, `npm run typecheck` e `npm test` (92 arquivos, 1831 testes) no Node 22.23.5, no 22.18.0 e no 24.3.0 (binários oficiais, SHA-256 conferido com o `SHASUMS256.txt`). No 24.2.0, antes da recusa pela versão, seis testes do CT-H05 caíam com saída 0 dos scripts; `console.log(import.meta.main)` num `.ts` dá `false` no 24.2.0 e `true` no 22.18.0 e no 24.3.0. `npm ci` (pasta descartável, `--ignore-scripts`) passa no 24.3.0; `npm ci --dry-run` recusa o 24.2.0 com `EBADENGINE`.
- Sabotagens (cada uma desfeita): recusa das `PG*`, porta, usuário, banco, query, multi-host, IPv6, conferência do postgres.js, parâmetros de inicialização, TLS, host único diferente, `path` de socket, `--postgres` no pooler, ref do usuário com qualquer host, conflito usuário e host direto, as duas rodadas, `--papel` com valor qualquer, a matriz da CI, o 24.2 aceito, a versão fora de `execucaoDireta` e o `engines` antigo: cada uma derruba ao menos um teste novo.
- Conferência de verdade num Postgres 16 local (stubs e todas as migrações, por TCP em 127.0.0.1) com um papel do app sujeito à RLS e com os grants: `--papel app` saiu com 0 (as três tabelas "a verificar"), `--papel dono` com o superusuário saiu com 0, a rodada única com o app saiu com 1; sem o `delete` em `eventos_limite`, `--papel app` saiu com 1 e `--papel dono` com 0. `PGSSL` no terminal e `--papel` errado recusados antes de conectar; `[::1]` recusado com a mensagem do IPv6.
- `npm run scan` limpo. Nada rodou contra Supabase ou Vercel reais.

## [0.20.4] - 2026-12-18

### Provisionamento

Correções da revisão da 0.19.2 do provisionamento (`docs/09-seguranca/revisao-spec-0020.md`, R0020-18 a R0020-22), pelo portão da seção 17 da spec 0020. Nenhuma migração nova; o banco não muda (R10). Os scripts mudam só para o operador.

- **Conferência com papel sujeito à RLS (PEND-262, PEND-290).** `lerFatos` lê por OID se a RLS vale para o papel da `POSTGRES_URL` em `instalacao`, `perfis` ou `papeis_usuario` (`row_security_active`). Valendo, não lê as tabelas, e o item novo "Leitura de instalacao, perfis e papeis_usuario sem RLS" reprova com o remédio (com o papel do app sujeito à RLS, uma segunda rodada com a URL do dono para as tabelas; os grants valem pela do app); o espelho do demo e o primeiro administrador saem "não conferido", nunca "linha ausente" ou "ainda não criado". O GL-31 e os passos 7, 9.6 e 10.2 do runbook apontam só o arquivo da instalação (`env -i ... node --env-file=<conferir.env> ... --projeto <ref>`) e dizem o que o operador confere à mão nos itens "a verificar".
- **Portão do projeto também no Postgres (PEND-286).** `portaoDoProjeto` (`scripts/provisionar/ambiente.ts`), comum ao seed e à conferência: quando as duas URLs trazem o ref, ele precisa ser o mesmo (e o do `--projeto`); com uma delas fora das formas do Supabase (banco local, domínio próprio), recusa com a instrução, a menos que o operador confirme o host dela (com a porta) em `--postgres`. A conferência ganha `--projeto` e `--postgres`, e a `NEXT_PUBLIC_SUPABASE_URL` passa a ser obrigatória nela. Nenhuma recusa mostra o valor esperado.
- **`PG*` do shell (PEND-287).** As variáveis que o postgres.js 3.4.10 lê do ambiente (as que completam a URL, `PGHOST`, `PGPORT`, `PGUSER`, `PGUSERNAME`, `PGPASSWORD`, `PGDATABASE`, `PGAPPNAME`, `PGTARGETSESSIONATTRS`, e as das opções padrão, como `PGSSL`) são recusadas pelo nome quando vêm só do shell e há arquivo de `--env-file`; um teste confere a lista contra o código do postgres.js instalado.
- **Node (PEND-265, PEND-288, PEND-267).** `engines.node` passa a `^22.18.0 || >=24.2.0` (`import.meta.main` entrou no v22.18.0 e no v24.2.0; no 24.1.0 é `undefined`), e a mensagem do Node sem suporte cita as duas faixas. A CI ganha o job "Node mínimo (22.18.0)" com `npm ci`, lint, typecheck e `npm test`. O build da Vercel com `engine-strict` fica a verificar em `docs/manutencao.md`.
- **Ensaio do banco.** PRV11 sem `pg_sleep` (PEND-264): espera, por até 5 s, a segunda conexão aparecer em `pg_stat_activity` com `wait_event_type = 'Lock'`, e a PRV11a exige a espera vista. PRV12a a PRV12c (PEND-289, R0020-21): `privado.avisar_desbloqueio_do_segundo_fator` sem execução por `anon`, `authenticated` e `service_role`, nenhuma `privado.avisar%` executável por eles, e nada de `privado` executável por `anon` ou `service_role` fora de uma lista fechada (a de `privado.avisar_seguranca_por_tipo` já era a AVS05b). Prova 69: o `revoke` da função trocado por `grant` falha PRV12a a PRV12c; as Provas 47 e 48 passam a esperar também a PRV12a.
- **PEND-253** (descartar a conta `seed` pendente): proposta na seção 17 da spec 0020, não implementada (pede spec própria).

### Evidências (provisionamento)
- `npm run lint`, `npm run typecheck` e `npm test` (92 arquivos, 1802 testes) no Node 22.23.5; `npm ci`, lint, typecheck e `npm test` também no Node 22.18.0 (binário oficial, SHA-256 conferido com o `SHASUMS256.txt`). `npm ci` com `engine-strict`: passa no 24.2.0 e recusa o 24.1.0 (`EBADENGINE`), onde `import.meta.main` é `undefined`.
- `npm run db:ensaio`: 2459 verificações, 0 falha (novas: PRV12a a PRV12c). `npm run db:ensaio:regressao`: saída 0, as sessenta e nove provas pegam o furo; conjuntos tocados: 40, PRV04a, PRV11a e PRV11b; 47 e 48, os de antes mais PRV12a; 49, PRV11a e PRV11b; 69, PRV12a a PRV12c. `npm run scan` limpo.
- Conferência de verdade num Postgres 16 local (stubs e todas as migrações): com um papel com os grants e sujeito à RLS, "[falhou] Leitura de instalacao, perfis e papeis_usuario sem RLS ... o papel conferente está sujeito à RLS" e os dois itens "não conferido", saída 1; com o dono, os três "[ok]". Sem `--postgres` para uma URL local, recusa antes de conectar; `PGPORT` só do shell com a URL sem porta, recusada pelo nome.

## [Não publicado]

### Adicionado
- Protótipo HTML estático da Fase 4 em `prototipo-html/` (abre por `file://`, sem rede em tempo de execução): os 63 quadros do Figma tocados pelos seis protótipos, gerados por `prototipo-html/_fonte/gerar.mjs` a partir das variáveis do `@theme` do handoff, com tema claro e escuro, ícones Lucide embutidos e fontes IBM Plex locais. Os seis pontos de partida dos fluxos J-01 a J-04 navegam de ponta a ponta, J-03 incluído (TELA-104, 108, 110, 111 e 117). Abaixo de 768 px: barra do aplicativo com menu, título, busca, novo e sino; cabeçalho do portal com menu, busca e marca reduzida; seletor de seção na administração; diálogos em tela cheia; fila e tabelas da administração em cartões; calendário em agenda.
- Relatório de fidelidade em `docs/11-design/fidelidade-fase-4.md`: captura do Figma contra captura Playwright a 1280 px, fração de pixels diferentes por quadro (e só no recorte do diálogo, nos 16 quadros com diálogo), revisão quadro a quadro das 63 linhas, comparação de 37 quadros de 360 px, 14 do tema escuro e 4 de 360 escuro, desvios, o que falta e premissas e pendências propostas (P-080 a P-082, PEND-050 a PEND-055).

### Corrigido
- Protótipo HTML, ressalvas do G4 (`docs/11-design/revisao-fidelidade-g4.md`, PEND-080 a PEND-085): anel de foco nos campos de busca e no "Adicionar pessoa"; sem rolagem lateral de 360 a 1440 px (navegação recolhida de 1024 a 1279, gaveta abaixo de 1024, células que quebram linha); nota privada e bloco de segredo com tracejado de 2 px e `EditorNotaMovel` abaixo de 768 px; aba Atividade dos avisos, X do diálogo do token, faixa da TELA-038, erro único da TELA-123 e cartão da TELA-017; 360 do portal, da fila, do calendário e das entregas como o Figma; axe-core sem violação nos 63 quadros em 360, 1280, claro e escuro. Segue também as correções da Designer no Figma (P-120 a P-123).
- `docs/11-design/fidelidade-fase-4.md` com a medida refeita depois das correções e os pontos que o parecer do G4 apontou (PEND-087); frase do `data-interacao` no `prototipo-html/README.md`.
- Protótipo HTML, reconferência do G4 (PEND-097 a 099, PEND-089 e PEND-098): nada sai da própria caixa de 360 a 1440 px (aviso do editor abaixo do controle segmentado de 768 a 899 px, ações da TELA-228, texto do calendário, selo de tipo, link solto da navegação recolhida), com a medida nova em `prototipo-html/_fonte/transbordo.mjs`; Ver payload em cada cartão da TELA-245 a 360 e payload em tela cheia (P-150); fichas do `SeletorPessoa` com alvo de remover de 44 px (P-151); controle segmentado e aviso do editor de 360 como o `EditorNotaMovel`; legenda colorida, congelamento no título do dia e número da mudança como código no calendário.
- `docs/11-design/fidelidade-fase-4.md` na terceira medida, com a medida por caixa e a TELA-245 a 360 corrigidas (PEND-087); tabela da J-04 em `docs/11-design/prototipos-e-fluxos.md` com o caminho de 360.

## [0.20.3] - 2026-12-18

Correções da reconferência da 0.20.2 (`docs/09-seguranca/reconferencia-0.20.2.md`, R0202-01 a R0202-03; no controle, PEND-327 a PEND-329) e pendências dos avisos de segurança (PEND-263, PEND-285, PEND-296) e da TELA-204 (PEND-308). O banco ganha seis migrações, todas aditivas (funções novas ou recriadas por cópia inteira, nenhuma tabela, coluna ou dado muda; o `delete from public.eventos_limite` que o `scan-doc-sync.sh` aponta é o corpo do desbloqueio, que já existia); o aplicativo muda na TELA-204 e no `matcher` do `proxy.ts`. Nenhuma variável de ambiente e nenhuma dependência nova.

### Segurança
- Avisos de segurança com texto fixo e janela por tipo (PEND-296, PEND-263, PEND-285; migração `20261222100000`): os avisos de papéis alterados, segundo fator cadastrado, bloqueado e desbloqueado (pelo administrador e pelo suporte) saem por `privado.avisar_seguranca_por_tipo`, com título e texto fixos na função, fora de `modelos_mensagem` (a sessão de administração roubada não esvazia mais esses avisos), e com janela de 10 minutos por destinatário, pessoa afetada e tipo em `privado.janelas_de_aviso`, tomada pela própria função e nunca contada por `fila_envios.criado_em`: o reenvio não move a janela, e um tipo não suprime outro (o e-mail do desbloqueio não cala mais o do próximo bloqueio). O texto dos papéis cita o e-mail da conta, não o nome, que a pessoa edita.
- O desbloqueio do segundo fator que não removeu tentativa nenhuma não manda e-mail nem abre janela (PEND-285): qualquer administrador deixava de poder abrir a janela sobre qualquer pessoa. O aviso no app e a trilha continuam.
- As chamadoras ganharam cópia inteira nova que chama a função nova (migrações `20261222100100` a `20261222100400`). `privado.avisar_seguranca_da_conta` e `privado.avisar_desbloqueio_do_segundo_fator` não foram recriadas, porque as Provas 25, 30, 47 e 48 removem as migrações delas e passariam sem a correção: ficam no banco sem chamador vigente (spec 0021, desvio 33).
- A exclusão do `matcher` do `proxy.ts` é por existência (R0202-01, PEND-327): cada arquivo de `public/` e os ícones de `app/` entram pelo nome exato, e `_next/static/` continua pela forma do nome. `/fontes/nao-existe.woff2`, `/marca/nao-existe.svg` e o nome com a caixa trocada passam pelo proxy e saem com a CSP com nonce. `tests/unit/proxy-matcher.test.ts` remonta a entrada a partir dos arquivos e exige igualdade.

### Adicionado
- Leitura do modo de cadastro para a administração (PEND-308; migração `20261222100500`): `public.ler_modo_de_cadastro()` devolve só `convites_ativos`, com a guarda de `convidar_usuario` (administrador ativo com o MFA satisfeito) e esquema Zod estrito. Foi escolhida a RPC, e não o grant da coluna, que a abriria para toda sessão e para `anon` e mexeria na verificação x014p. A TELA-204 segue o modo: com convites desligados, título, apoio e botão "Cadastrar usuário", sem a faixa da validade; sem a leitura, os textos do convite (spec 0021, desvio 10 resolvido, divergência 13).

### Corrigido
- Spec 0003 (RF-A01 e seção 6) e SD-017 citam a ADR 0046: o proxy lê papel só em `/administracao`, só para escolher a página do 404, e não redireciona; o redirecionamento para `/entrar` é do `exigirSessao` da página (R0202-02, PEND-328).
- Frases que afirmavam mais do que foi medido (R0202-03, PEND-329): o "113 das 656" da 0.20.2 saiu (a prova inversa repetível é a do unitário), e a sonda inversa e o desvio 31 dizem que o Auth falso atendeu a renovação, não que o proxy renovou. ADR 0046 (só o texto do R0202-01), a entrada da 0.20.2, AGENTS.md, `proxy.ts` e o teste dizem que a exclusão de `public/` é por nome exato desde esta versão.
- Comentários que citavam as cópias antigas das funções do segundo fator e o caso de uso do convite (a sessão já lê o modo).

### Evidências
- Testes unitários: 92 arquivos e 1791 testes (novos: o modo de cadastro da TELA-204 e o esquema estrito, a igualdade da exclusão do `matcher` com os arquivos, os nomes inexistentes pelo proxy e as cópias vigentes do teto do segundo fator).
- Ensaio do banco (`npm run db:ensaio`): 2456 verificações, 0 falha. Novas: `qa/banco/avisos.sql` (AVS01a a AVS05b: texto fixo dos quatro tipos com o modelo neutralizado, um tipo não suprime outro, desbloqueio sem remoção sem e-mail nem janela, reenvio que não move a janela, tipo desconhecido e grants, todas com `count(*) > 0` onde contam linhas), PRV09i (texto fixo do desbloqueio pelo suporte) e TAD20a a TAD20d (leitura do modo de cadastro).
- Provas de regressão (`npm run db:ensaio:regressao`): as sessenta e oito provas passam, cada ataque falha sem a correção que testa. Novas: 64 (sem as quatro cópias), 65 (janela contada por `fila_envios.criado_em`), 66 (sem janela), 67 e 68 (sem a guarda do papel e do MFA na leitura do modo). As provas antigas das funções recopiadas passaram a tirar ou remover também a cópia nova.
- e2e (`npm run test:e2e`, completo, com build): 2559 verificações, 0 falha, com o axe sem violação e nenhuma violação de CSP. Novos: a TELA-204 no modo cadastro (título, aba, apoio, sem faixa, envio e aviso, axe) e, na sonda do `matcher`, nomes inexistentes de `public/` e com a caixa trocada, com e sem sessão, saindo pelo proxy com o nonce.
- A verificar num projeto (CT-D13): o texto dos avisos no e-mail real e o `matcher` na Vercel.

## [0.20.2] - 2026-12-18

Correções da reconferência da 0.20.1 (`docs/09-seguranca/reconferencia-0.20.1.md`, R0201-01 a R0201-05; no controle, PEND-322 a PEND-326) e a sonda inversa da reautenticação (PEND-321). Só o aplicativo e os testes mudam: nenhuma migração, nenhuma tabela, nenhuma variável de ambiente e nenhuma dependência nova.

### Segurança
- O `matcher` do `proxy.ts` ganhou a entrada própria `/administracao/:path*`, sem exceção por extensão: `/administracao/usuarios/x.png`, `x.svg` e `convidar.png` deixam de sair na casca `__next_error__` para quem não administra e recebem o 404 da rota inexistente, com a trilha (R0201-01).
- A entrada geral do `matcher` exclui os arquivos estáticos pela forma do nome (`_next/static`, `_next/image`, `fontes/<nome>.woff2` e `.txt`, `marca/<nome>.svg`, `icon.svg` e `apple-icon.png`), e não mais todo caminho terminado em `.png`, `.svg` e afins: página dinâmica com extensão no caminho (`/portais/x.png`) passa pelo proxy e sai com a CSP com nonce, a correlação e a renovação da sessão (R0201-04, CTRL-022). `tests/unit/proxy-matcher.test.ts` recusa pasta de `public/` ou ícone de `app/` fora da exclusão. As fontes de `public/fontes/`, que passavam pelo proxy (o filtro antigo não excluía `.woff2`), deixam de passar. As exclusões são por nome de arquivo (`_next/static/` só com os caracteres que o build gera, `_next/image` exato): caminhos crus como `/fontes/..%2fadministracao/usuarios` e `/_next/static/..%2f..%2fadministracao/usuarios`, em que o Next desenha o 404 da raiz, passam pelo proxy e saem com a CSP com nonce (o de `_next/static/` já saía sem ela na 0.20.1; nenhum dos dois revelava a rota). A exclusão era por forma de nome, não por existência: um nome inexistente que coubesse na forma (`/fontes/nao-existe.woff2`, `/marca/nao-existe.svg`) saía com o 404 HTML da raiz sem a CSP com nonce e sem a correlação, sem revelar rota nem dado (R0202-01; corrigido na 0.20.3).
- Em `/administracao`, a conta ativa sem o papel recebe o 404 antes do redirecionamento ao segundo fator (aal1 com MFA exigido) e à troca de senha: a rota que existe deixa de responder diferente da inexistente para essas pessoas (R0201-03). Quem administra continua sendo redirecionado pela página.

### Corrigido
- CHANGELOG da 0.20.1: o parágrafo de abertura cobre o banco e as telas (o aplicativo mudou), as evidências das telas (unitário e e2e) entraram, a frase dos cabeçalhos do 404 diz o que a sonda prova, e as subseções seguem o formato do arquivo (R0201-02).
- Spec 0021, desvio 23: a parte da 0.20.2 e os resíduos medidos na reconferência (os cabeçalhos de reescrita no RSC, o oráculo durante a falha da leitura, a conta inativa, o self-host com o endereço de ligação diferente e a normalização na borda), com a decisão do 404 antes do segundo fator (R0201-03). Desvio 31 com a sonda inversa.
- ADR 0046 (proposta): o proxy lê papel só no prefixo `/administracao`, só para escolher a página do 404, não é barreira, e o `matcher` cobre a área inteira; AGENTS.md cita a ADR (R0201-05).

### Evidências
- Testes unitários: 92 arquivos e 1786 testes (novos: `tests/unit/proxy-matcher.test.ts`, com o compilador do `matcher` do próprio Next, interno e a verificar a cada versão; o 404 antes do segundo fator e da senha pendente em `tests/unit/administracao-404.test.ts`).
- e2e (`npm run test:e2e`, completo, com build): 2528 verificações, 0 falha, com o axe sem violação e nenhuma violação de CSP. Novos: a sonda do 404 com `x.png`, `x.svg`, `convidar.png` e `<uuid>.svg`, comparados com `/administracao/nao/x.png` e com a rota inexistente da raiz (cabeçalhos fora os da reescrita), a CSP com nonce em cada resposta, seis caminhos crus com `..` mandados sem normalizar (`node:http`) pelas exclusões do `matcher`, Marcos e Rita (MFA exigido em aal1) e Pedro (senha pendente) com o 404 e a trilha, Renata e Ana ainda redirecionadas; `sondaDoMatcher` (`/portais/x.png` com e sem sessão com a CSP com nonce; fontes, marca, ícones e todos os arquivos de `_next/static` lidos do HTML carregam sem passar pelo proxy); `sondaInversaDaReautenticacao` (PEND-321). A prova inversa repetível é a do unitário: com o `matcher` da 0.20.1, `tests/unit/proxy-matcher.test.ts` falha. Uma rodada do e2e com o `matcher` e a decisão da 0.20.1 de volta foi feita sem registro do comando nem da contagem, e a reconferência não a reproduziu: o número que estava aqui saiu (R0202-03).
- Ensaio do banco e provas de regressão: sem mudança (nenhuma migração).
- A verificar num projeto (CT-D13): o `matcher` e a reescrita na Vercel, o repasse dos cabeçalhos de reescrita e a normalização do caminho na borda.

## [0.20.1] - 2026-12-18

Correções da revisão do banco (`docs/09-seguranca/revisao-0.20.0-banco.md`, R020A-01 a R020A-06; no controle, PEND-302 a PEND-307) e da revisão das telas (`docs/09-seguranca/revisao-0.20.0-telas.md`, R020B-01 a R020B-12; PEND-309 a PEND-320) da 0.20.0. O aplicativo muda: o 404 da administração sai do `proxy.ts`, que passa a ler o papel só em `/administracao`, e as telas de pessoas ganham as correções da revisão (os desvios 23 a 31 da spec 0021). O banco ganha duas migrações novas e aditivas (`20261221100000` e `20261221100100`), só com cópias inteiras de três funções de `privado` com a mesma assinatura e a mesma resposta, compatíveis com o código 0.20.0 (R10). Nenhuma tabela, coluna ou dado muda; aplicar leva o tempo de três `create or replace function`, e a volta é rodar de novo as definições de `20261220100100`.

### Segurança
- Os gatilhos em `auth.mfa_factors` e em `auth.users` ganharam `set lock_timeout = '200ms'` como atributo da função (R020A-01, migração `20261221100000`): uma DDL concorrente que segure trava forte em `public.auditoria` ou nas tabelas de `privado` que eles gravam não faz mais a operação do Auth (cadastrar, confirmar ou remover um fator, trocar a senha) esperar até o `statement_timeout` e ser cancelada; a espera cai em `55P03`, que o bloco de exceção pega, e a operação segue sem a marca (no de fatores, a impressão fica divergente e a passada seguinte do tique grava e avisa; no da senha, a marca vai para as pendentes).
- O `id_evento` do aviso de texto fixo (`privado.avisar_seguranca_em_texto_fixo`) passa a usar a marca em segundos desde a época Unix em vez do texto do `timestamptz`, que saía no fuso da conexão (R020A-05, migração `20261221100100`): a mesma marca dá o mesmo `id_evento` em qualquer conexão, e o `on conflict` volta a deduplicar entre elas. Uma marca já avisada pela 0.20.0 não é avisada de novo (o `avisado_em` continua decidindo).

### Corrigido
- Verificações que faltavam no ensaio do banco: a carga inicial da migração 2 rodada de novo sobre fatores que já existem (TAD17, R020A-02; o `rodar.sh` extrai o bloco `do $carga$` da pasta de migrações em uso e passa o arquivo em `carga_dos_fatores`), a importação sem papel privilegiado sem `totp` recente (TAD09p, R020A-03), só a linha `totp` antiga na sessão viva com a `password` de agora e o `amr` recente (TAD12j, R020A-04), os gatilhos com trava de relação presa por outra conexão (TAD18a a TAD18c) e o `id_evento` igual em dois fusos (TAD19a). A TAD14l e a TAD16e medem também a duração (menos de 150 ms), porque a trava que espera da Prova 59 passou a terminar sem erro.
- Spec 0021, desvio 32: a porta TypeScript da reautenticação mora em `lib/dominio/reautenticacao.ts` (módulo sem Zod), não em `lib/dominio/autenticacao.ts` (R020A-06). AGENTS.md com as cópias, as formas fixas e a armadilha dos gatilhos da 0.20.1.
- O 404 da administração para quem não é administrador é o mesmo da rota inexistente no status, no corpo e no título, na lista, no convite e na ficha (R020B-01, RF-D02, RN-532); os cabeçalhos são os da rota inexistente de dentro da área, e diferem dos da raiz só pelos da reescrita (`x-middleware-rewrite` e, no RSC e no prefetch, `x-nextjs-rewritten-path`). Os caminhos com extensão de imagem (`/administracao/usuarios/x.png`) ficaram fora do proxy nesta versão (R0201-01, corrigido na 0.20.2). A causa da casca `__next_error__`: todo `notFound()` de página ou layout no Next 16.5 responde com a casca de erro e o payload do RSC da rota pedida. O `proxy.ts` passou a ler o papel só em `/administracao` e a reescrever quem não administra para um caminho que nunca casa, com a trilha `acesso_negado_administracao` (`esconderAdministracao`, `lib/seguranca/administracao.ts`); a página e as ações conferem de novo. As páginas leem o título por `generateMetadata` depois da guarda. A sonda do e2e compara status e corpo (HTML e RSC) com os da rota inexistente da raiz, os cabeçalhos com os da rota inexistente da área e o título no navegador; o e2e sobe o `next start` em `localhost` (desvio 23).
- Um diálogo "Confirme que é você" por tela, na moldura (`ProvedorDeReautenticacao`), com ids de `useId`: o campo do código tem nome acessível em qualquer diálogo, também no das ações do cartão e no de qualquer linha da lista (R020B-02). O conteúdo remonta a cada abertura, sem o código nem o erro da vez anterior (R020B-04; desvio 24).
- Desistir ("Voltar", "Fechar", Esc) enquanto o código é conferido cancela a ação; o reenvio que já saiu trava o fechamento até terminar (R020B-03, `lib/dominio/administracao/reconfirmacao.ts`; desvio 25). O e2e segura o `verify` do falso para provar.
- O erro final do diálogo oferece "Entrar de novo para confirmar" (`entrarDeNovoParaConfirmar`, o plano B), com a volta da tela (R020B-12; desvio 26).
- O gestor digitado e não escolhido da lista não sai mais como "sem gestor": o envio para com o erro no campo e o foco nele; a busca que falha anuncia "Não foi possível buscar agora." (R020B-05; desvio 27).
- Desistir do código numa resposta parcial da ficha diz o que já foi gravado, e a ficha fica suja só pelo que faltou (R020B-06; desvio 28).
- "Convite cancelado." e "Convite reenviado." ficam na página, fora da linha que o `refresh` tira da lista, com o foco no `h1` quando ele se perde (R020B-07). As mensagens das ações são anunciadas por regiões vivas sempre montadas; "Usuários" na moldura tem `aria-current="page"` só na lista; o menu da linha fecha com Tab para fora (R020B-10; desvio 29).
- A ficha diz quando a lista de grupos não carregou, em vez de esconder "Adicionar a um grupo"; a lista não cai mais pela falha da contagem por estado, que ela não usava (R020B-08). Na etapa `fatores` do tique, a falha de uma função não impede a outra, e a resposta passa por esquema estrito (R020B-09; desvio 30).
- Testes novos no e2e e no unitário para os casos que o desvio 21 não declarava (R020B-11; desvio 31, com a sonda inversa na PEND-321 proposta).

### Evidências
- Testes unitários: 91 arquivos e 1780 testes (novos para as telas: as leituras que falham da ficha e da lista, a falha de `listFactors` na pré-conferência de `salvarFichaDoUsuario`, o 404 pelo proxy em `tests/unit/administracao-404.test.ts` e no `proxy.test.ts`), medidos na reconferência.
- e2e (`npm run test:e2e`, completo, com build): 2297 verificações, 0 falha, com o axe sem violação e nenhuma violação de CSP em 1280, 360 e 320 px, claro e escuro, medido na reconferência.
- Ensaio do banco: 2440 verificações (9 novas em `qa/banco/administracao-telas.sql`: TAD09p, TAD12j, TAD17a a TAD17c, TAD18a a TAD18c e TAD19a), 0 falhas. As sabotagens B (sem o filtro `totp` na sessão viva) e C (importação que exige sempre) da revisão agora derrubam exatamente a TAD12j e a TAD09p.
- Provas de regressão: 63, todas pegam o furo. A 54 espera também a TAD12j, a 56 também TAD18a e TAD18c e a 58 também TAD18b (as TAD18 exigem a marca dos gatilhos); a 59 troca a trava nas duas cópias das funções de gatilho e a 60, a janela nas duas cópias do aviso; a 61 remove `20261221100000` (TAD18a a TAD18c), a 62 remove `20261221100100` (TAD19a) e a 63 sabota a carga inicial de `20261220100100` (TAD17a, TAD17c).
- A verificar num projeto (CT-D13): o `lock_timeout` como atributo de função de gatilho em tabela do Auth criada pelo dono das migrações, como o resto dos gatilhos.

## [0.20.0] - 2026-12-17

Telas de pessoas da administração (spec 0021, `specs/0021-telas-de-pessoas-da-administracao.md`, G1 aberto em 16/12/2026), em duas fases: o banco (fase A) e as telas, as Server Actions, os casos de uso e a etapa `fatores` do tique (fase B). A fase B não muda o banco; os desvios das duas estão na spec.

### Adicionado (fase B, telas)
- Moldura da administração (`app/administracao/layout.tsx`, `components/administracao/moldura.tsx`) com a sessão lida uma vez por requisição (`sessaoDaAdministracao`, `React.cache`); quem não é administrador recebe o 404 da raiz, com a trilha `acesso_negado_administracao`, e nenhum `loading.tsx` existe acima de `/administracao` (CT-D12).
- TELA-202 Usuários (`/administracao/usuarios`): busca, filtros saneados campo a campo, paginação, contagem por situação, último acesso, estado vazio que nomeia os filtros, estado de erro e o menu da linha (abrir, reenviar e cancelar convite).
- TELA-203 Usuário (`/administracao/usuarios/[usuario]`): dados, papéis (com a combinação e a confirmação de dar ou tirar administrador e auditor), e-mail, grupos e o cartão de acesso (último acesso, sessões, segundo fator, bloqueio por tentativas e as ações encerrar sessões, redefinir e desbloquear o segundo fator, desativar, reativar, reenviar e cancelar convite). Um "Salvar alterações" grava só as partes que mudaram, na ordem dados, papéis e e-mail, e diz o que gravou quando para no meio; a ação do cartão com edição não salva pede antes a confirmação.
- TELA-204 Convidar usuário (`/administracao/usuarios/convidar`), com o e-mail repetido no campo e o link para o cadastro existente.
- Reautenticação nas ações que concedem ou tomam conta privilegiada (RF-D20 a RF-D23): a Server Action confere antes o fator estabelecido e o `totp` do `amr` há até 540 s; sem ele, o diálogo "Confirme que é você" pede o código e reenvia a ação uma vez, montada do estado atual do formulário. A TELA-002 ganhou o modo `reconfirmar=1` (com `totp` de até 60 s volta direto), e as ações `reconfirmarSegundoFator` e `entrarDeNovoParaConfirmar` (plano B do RF-D24); `entrar` aceita `reconfirmar=1`.
- Etapa `fatores` do tique (`lib/casos-de-uso/jobs/fatores.ts`): `privado.conferir_fatores_conhecidos` e `privado.avisar_trocas_de_senha` pela conexão dos jobs, as duas em `FUNCOES_DA_CONEXAO_DIRETA`.
- Leituras estritas (Zod) das RPCs novas em `lib/dados/administracao.ts` e casos de uso em `lib/casos-de-uso/administracao/` (`reautenticacao`, `telas`, `ficha`, `convite`).
- e2e das telas de pessoas (`tests/e2e/administracao.e2e.mjs`, `tests/e2e/administracao-falso.mjs`) contra o Supabase falso, em 1280, 360 e 320 px, claro e escuro, com o axe e a CSP; `E2E_SO_ADMINISTRACAO=1` roda só essa parte.

**Fase A, banco.** Parte do banco da spec 0021 (telas de pessoas da administração; `specs/0021-telas-de-pessoas-da-administracao.md`, G1 aberto em 16/12/2026). Cinco migrações novas e aditivas (`20261220100000` a `20261220100400`): quatro tabelas novas só em `privado`, funções novas e cópias inteiras das RPCs da tabela do RF-D20 com a mesma assinatura e a mesma resposta, compatíveis com o código 0.19.2 (R10); o único efeito novo para ele é a recusa `28R01` ou `28R02` numa ação que concede ou toma conta privilegiada. As telas, as Server Actions, os casos de uso, a etapa `fatores` do tique e o e2e são a fase B.

### Adicionado (fase A, banco)
- Leituras da administração (migração `20261220100000`): `public.contar_pessoas_por_estado`, `public.ultimos_acessos_de_usuarios` (no máximo 20 pessoas e 20 convites) e `public.ler_acesso_de_usuario` (último acesso, sessões abertas, fator desde e bloqueio do segundo fator pela mesma chave, máximo e janela do teto do dia, `privado.segundo_fator_bloqueado`). Só administrador ativo com MFA satisfeito.
- Relógio do conjunto de fatores e marca da troca de senha (migração `20261220100100`, RF-D25): `privado.fatores_conhecidos`, `privado.senhas_trocadas`, `privado.trocas_de_senha_pendentes` e `privado.janelas_de_aviso`, sem política e sem grant para a sessão; os gatilhos `trg_mfa_factors_registrar_mudanca` (em `auth.mfa_factors`) e `trg_auth_users_registrar_troca_de_senha` (em `auth.users`) só marcam e nunca esperam trava; as funções da etapa `fatores` do tique (`privado.conferir_fatores_conhecidos` e `privado.avisar_trocas_de_senha`) e o aviso de texto fixo `privado.avisar_seguranca_em_texto_fixo` (fora de `modelos_mensagem`, isento do limite por hora, janela de 10 minutos por destinatário, pessoa e aviso que adia e nunca descarta, e que o reenvio não move); `public.meu_relogio_de_fatores` para a mensagem com a data de liberação.
- Porta TypeScript pura da reautenticação (`lib/dominio/reautenticacao.ts`, sem Zod), provada com o SQL pelas mesmas fixtures (`tests/fixtures/reautenticacao-casos.json`, `tests/unit/reautenticacao-paridade.test.ts` e TAD07).

### Segurança
- Reautenticação recente exigida no banco (RF-D20 e RF-D23, migrações `20261220100200` a `20261220100400`): `definir_papeis_usuario` quando `administrador` ou `auditor` entra ou sai; `redefinir_mfa_usuario` e `desbloquear_segundo_fator_usuario` sempre; `convidar_usuario`, `importar_usuarios`, `liberar_convites`, `reenviar_convite`, `trocar_email_usuario`, `reativar_usuario`, `desativar_usuario` e `public.anonimizar_titular` quando o caso é privilegiado. `privado.exigir_reautenticacao` confere o fator estabelecido (um só fator, TOTP verificado, conjunto sem mudança há 24 horas; senão `28R02`), a sessão viva do claim `session_id` em `auth.sessions` e `auth.mfa_amr_claims` (aal2, o fator, `totp` de até 600 s) e o `totp` de até 600 s no `amr` do JWT (senão `28R01`). O dono e os jobs não passam por ela.
- PEND-300: `reativar_usuario` passa a cortar as sessões da pessoa (`privado.cortar_sessoes`) ao reativar, como desativar já fazia: a sessão aberta entre o corte da desativação e a entrega do banimento não sobrevive à reativação.
- Aviso de texto fixo à pessoa e, se ela tem papel privilegiado, aos outros administradores ativos quando os fatores mudam ou a senha é definida ou trocada (RF-D25), com a trilha `segundo_fator_conjunto_mudou` e `senha_trocada`.

### Evidências
- Fase B: testes unitários, 89 arquivos e 1753 testes (novos em `tests/unit/administracao-telas.test.ts`, `autenticacao-acoes.test.ts`, `autorizacao.test.ts` e `rotas.test.ts`, CT-D01 a CT-D04, CT-D06, CT-D07, CT-D11 do lado das ações e CT-D12); e2e com 2168 verificações e 0 falhas, das quais 343 nas telas de pessoas, com o lado da página do CT-D11 (o que o CT-D10 não cobre está nos desvios da spec) (axe sem violação e nenhuma violação de CSP em 1280, 360 e 320 px, claro e escuro); ensaio do banco igual ao da fase A (2431, 0 falhas), sem migração nova.
- Ensaio do banco: 2431 verificações (116 novas em `qa/banco/administracao-telas.sql`, TAD01 a TAD16; o total antigo, 2315, passa igual com as fixtures ajustadas para o auxiliar `teste.como_reautenticado`), 0 falhas.
- Provas de regressão: 60. Novas: 50 a 60 (a chamada da reautenticação, as guardas das leituras, o fator estabelecido, a sessão viva, o relógio, os dois gatilhos, o `amr`, a trava que espera e a janela lida da fila). Ajustadas: 25 e 30 removem também a migração 3 (mais TAD08a a TAD08c; a 25, também a TAD14k), 38 tira a guarda também da cópia da migração 5, 47 e 48 removem também a migração 5 (mais TAD09b).
- A verificar num projeto (CT-D13, PEND-275): as colunas e o comportamento de `auth.sessions` e `auth.mfa_amr_claims`, os gatilhos nas tabelas do Auth criados e lidos pelo dono das migrações, o `statement_timeout` do papel do Auth, o status HTTP de `28R01` e `28R02` e a transação do `db push`.

## [0.19.2] - 2026-12-12

Correções baixas do provisionamento e do segundo fator (reconferência da 0.19.1 em `docs/09-seguranca/revisao-spec-0020.md`; PEND-240, PEND-251, PEND-252, PEND-254 a PEND-256 e PEND-258 a PEND-261; spec 0020, seção 16). Uma migração nova e aditiva (`20261219100500`), só com uma função nova de `privado` e cópias inteiras das duas funções de desbloqueio com a mesma assinatura e o mesmo retorno, compatível com o código 0.19.1 e de aplicação instantânea; o `delete` de `public.eventos_limite` continua dentro das funções, como na 0.18.2. Nenhuma tela nova e nenhuma dependência nova.

### Segurança
- O desbloqueio do segundo fator pelo administrador passa a avisar a pessoa no app e por e-mail (`conta.seguranca`), como o do operador (PEND-251). Os dois saem por `privado.avisar_desbloqueio_do_segundo_fator`, com texto próprio (sem "papéis") e janela própria de 10 minutos que só conta e-mails de desbloqueio: o e-mail do bloqueio não suprime mais o do desbloqueio, e um laço de desbloqueios manda no máximo um e-mail a cada 10 minutos (PEND-252).
- `npm run db:seed` exige `--projeto <ref>`, conferido contra a `NEXT_PUBLIC_SUPABASE_URL` antes de qualquer escrita (PEND-260).
- Com algum `--env-file`, o seed e a conferência recusam variável exigida que veio só do shell e `--env-file` em `NODE_OPTIONS` (PEND-259, PEND-256).
- O seed confere o isolamento da conexão do dono antes do Auth e, fora de READ COMMITTED, diz o que corrigir sem criar conta órfã; o 25000 do banco ganhou mensagem própria (PEND-258).

### Corrigido
- A conferência parava inteira com 42501 quando o papel não tinha USAGE em `public`: agora lê os catálogos por OID e reprova só o item (PEND-261).
- O seed e a conferência saem com 1 e dizem a versão mínima quando o Node não tem `import.meta.main` (antes de 22.18); `engines` pede `>=22.18.0` e o `.npmrc` com `engine-strict=true` faz o `npm ci` recusar o Node antigo (PEND-255).
- Runbook `docs/provisionamento.md`: o ref do projeto no passo 8, o `--projeto` nos comandos, as saídas novas, o aviso de `NODE_OPTIONS` e o item GL-31 (a conferência do provisionamento de novo no dia do go-live, com saída 0) no checklist de `docs/08-processos/provisionamento-por-empresa.md` (PEND-240; o checklist do banco tem duas portas e um esquema estrito, e o item lá fica para uma spec própria). RB-15 com o aviso do administrador.

### Evidências
- Testes unitários: 85 arquivos, 1667 testes (13 novos em `tests/unit/seed.test.ts`, `provisionamento.test.ts` e `provisionamento-ambiente.test.ts`, incluindo a recusa real do Node a `--env-file` em `NODE_OPTIONS`).
- Ensaio do banco: 2315 verificações (6 novas: ENT06a a ENT06c em `qa/banco/entrada.sql`; PRV09h, PRV11a e PRV11b em `qa/banco/provisionamento.sql`, a PRV11 com dois seeds concorrentes pelo `dblink`), 0 falhas.
- Provas de regressão: 49, todas pegam o furo. A 38 tira o aviso também da cópia nova, a 43 e a 46 tiram as guardas das três cópias, a 47 remove `20261219100400` e `20261219100500`; a 48 remove só `20261219100500` (ENT06a a ENT06c, PRV09h) e a 49 tira a trava da instalação das duas cópias do provisionamento (PRV11a, PRV11b).
- A verificar: o `engine-strict` no build da Vercel, a recusa de `--env-file` em `NODE_OPTIONS` a cada versão do Node e, num projeto, o que já estava na PEND-235.

## [0.19.1] - 2026-12-12

Correções da revisão de segurança e operação da spec 0020 (`docs/09-seguranca/revisao-spec-0020.md`, R0020-01 a R0020-12; PEND-241 a PEND-250; spec 0020, seção 15). Três migrações novas, só com cópias inteiras de funções de `privado` sem grant para a sessão, de aplicação instantânea e compatíveis com o código 0.19.0, exceto que o seed 0.19.0 (sem a marca em `app_metadata`) passa a ser recusado no banco, falhando fechado (nenhuma instalação foi provisionada com ele). Nenhuma tela nova e nenhuma dependência nova.

### Segurança
- A conta "criada pelo seed" deixa de ser reconhecida pelo metadado de usuário, que a própria pessoa grava pelo cadastro aberto (R0020-01): o seed grava `app_metadata.feedsm_origem = 'seed'` por `auth.admin.updateUserById` logo depois do `generateLink`, e `privado.conta_criada_pelo_seed` (migração `20261219100200`) exige essa marca, `invited_at` preenchido, nenhuma entrada (`last_sign_in_at` vazio) e senha vazia. A conta que ficou sem a marca não é retomada.
- `privado.provisionar_primeiro_administrador` recusa (25000) fora de READ COMMITTED, onde a trava da instalação não põe dois seeds em série (R0020-06; migração `20261219100300`).
- O desbloqueio do segundo fator pelo operador avisa a pessoa no app e por e-mail (`conta.seguranca`, R0020-12; migração `20261219100400`).
- O seed e a conferência recusam variável exportada no shell com valor diferente do arquivo de `--env-file` e Auth e Postgres de projetos diferentes pelo ref (R0020-04, `scripts/provisionar/ambiente.ts`); o seed mostra o projeto antes de qualquer escrita e exige a `POSTGRES_URL_NON_POOLING` (sem recuo para a `POSTGRES_URL`, P-286).
- Na retomada e no reenvio, a conta devolvida pelo `generateLink` precisa ser a do estado (R0020-09).

### Corrigido
- O seed e a conferência saíam com 0 sem fazer nada quando o caminho do repositório tinha espaço, acento ou symlink: a guarda de execução direta é `import.meta.main` (R0020-03).
- A conferência aprovava as funções de `privado` sem o USAGE no schema (R0020-02) e dizia "ainda não criado" quando o papel não lia `perfis` (R0020-10).
- Mensagens do seed: o espelho é alinhado mesmo com o arquivo do link recusado (R0020-07); a falha diz se a conta ficou órfã no Auth, se o perfil já foi gravado (use `--reenviar-convite`) ou se a retomada resolve (R0020-08); o reenvio avisa que o link anterior pode continuar valendo (R0020-05).
- Runbook `docs/provisionamento.md`: comandos com `env -i`; a conferência do passo 7 com a `NEXT_PUBLIC_SUPABASE_URL` e o aviso de que o item do espelho falha até o seed; `seed.env` e `conferir.env` apagados só no fim do passo 9; o passo 9.6 com o arquivo certo; procedimentos "Conta órfã no Auth" e "Link perdido ou vazado" (R0020-04, R0020-05, R0020-10). RB-15: a consulta de diagnóstico lista o desbloqueio pelo operador e a verificação inclui o aviso (R0020-11, R0020-12). Divergências 2 e 3 da spec 0020 corrigidas.

### Evidências
- Testes unitários: 85 arquivos, 1654 testes (27 novos, em `tests/unit/seed.test.ts`, `provisionamento.test.ts` e no novo `provisionamento-ambiente.test.ts`, que roda os dois scripts pelo Node com `--env-file` de verdade); cobertura de 100% em linhas, ramos, funções e instruções no conjunto medido de `lib/dominio` (os scripts ficam fora da medida, cobertos pelos testes que os executam).
- Ensaio do banco: 2309 verificações (8 novas em `qa/banco/provisionamento.sql`: PRV01e, PRV02h a PRV02k, PRV10a, PRV10b e PRV09g; PRV09c passa a rodar sem nenhum outro administrador ativo), 0 falhas.
- Provas de regressão: 47, todas pegam o furo. As Provas 39 a 43 tiram a guarda também das cópias novas; a 44 remove `20261219100200` (falham PRV01e e PRV02h a PRV02k), a 45 remove `20261219100300` (PRV10a e PRV10b), a 46 tira a recusa de quem não é administrador do desbloqueio pelo operador (PRV09c) e a 47 remove `20261219100400` (PRV09g).
- A verificar num projeto (PEND-235, acréscimo): `invited_at` pelo convite, a marca em `raw_app_meta_data` junto das chaves de `provider`, o OTP e o cadastro aberto sem `invited_at`, se o `recovery` usado invalida o `invite`, as formas do host e do usuário do Postgres com o ref.

## [0.19.0] - 2026-12-12

Provisionamento de uma instalação e primeiro administrador (spec 0020; PEND-210, PEND-096, PEND-216 e PEND-203). Também fecha (proposto) a PEND-150. Duas migrações novas e aditivas, só com funções novas (o `delete` de `public.eventos_limite` fica dentro da função do desbloqueio, como na 0.18.2), compatíveis com a 0.18.2 e de aplicação instantânea. Nenhuma tela nova e nenhuma dependência nova.

### Adicionado
- `npm run db:seed` cria o primeiro administrador de uma instalação: a conta pelo `generateLink` do Auth Admin (sem e-mail), o perfil `seed` com a troca de senha pendente e o papel `administrador` por `privado.provisionar_primeiro_administrador`, e o link `<site>/confirmar-acesso?token_hash=...&type=invite` num arquivo novo, 0600, fora do repositório (`--link-em`), que leva à TELA-006. Idempotente: a segunda execução diz "Nada alterado"; `--reenviar-convite` gera um link de `recovery` para a conta ainda pendente; a conta criada numa tentativa que falhou no meio é retomada. Nada de chave, e-mail ou link no terminal: a falha mostra só o código curto.
- O seed alinha `instalacao.permite_demo` com `FEEDSM_PERMITE_DEMO` a cada execução (`privado.sincronizar_permite_demo`, PEND-096), sem grant para a sessão.
- `npm run instalacao:conferir` (`scripts/provisionar/conferir-instalacao.ts`): conferência só leitura dos pré-requisitos pela `POSTGRES_URL`, numa transação `read only` (as funções de `privado` que a conexão direta chama, os grants de `public.eventos_limite`, as extensões, o papel `feedsm_integracao`, o gancho de token, a última migração, o espelho do demo e o primeiro administrador), com a lista do que só o painel mostra (Site URL, Redirect URLs, modelos de e-mail com `token_hash`, gancho ligado, SMTP, cadastro aberto). Saída 1 quando algum item automático falha.
- Caminho do RB-15 para o único administrador bloqueado no segundo fator (PEND-150): esperar a janela de 24 horas ou, com a identidade confirmada e um chamado, o desbloqueio pelo operador com a conexão do dono (`privado.desbloquear_segundo_fator_pelo_operador`, migração `20261219100100`), que zera só o contador e grava a trilha como sistema com a referência; recusa com outro administrador ativo.
- Runbook `docs/provisionamento.md`: o passo a passo da primeira empresa, do projeto Supabase ao go-live, com o que depende do projeto real marcado a verificar.
- `lib/dominio/link-de-acesso.ts`: a montagem do link de acesso com o `hashed_token`, usada pelo tique (`lib/supabase/admin.ts`) e pelo seed.

### Segurança
- As barreiras do primeiro administrador moram no banco, também para quem chama a função com a conexão do dono: conta do Auth que o seed não criou (metadado `feedsm_origem` e senha vazia), perfil existente (nunca promovido), outro administrador ativo e bootstrap concluído são recusados (migração `20261219100000`). Nenhuma das cinco funções novas é executável por `anon`, `authenticated` ou `service_role`.

### Alterado
- `docs/08-processos/provisionamento-por-empresa.md` e `docs/06-acessos-e-administracao/bootstrap-do-primeiro-admin.md` apontam para o runbook e deixam de dizer `inviteUserByEmail`, `redirectTo` em `/aceitar-convite` e que `CRON_SECRET` não é variável; `docs/10-system-design/estrutura-do-repositorio.md` lista `CRON_SECRET`, obrigatória em Production desde a spec 0005.

### Evidências
- Testes unitários: 84 arquivos, 1627 testes, cobertura de 100% em linhas, ramos, funções e instruções.
- Ensaio do banco: 2301 verificações (34 novas em `qa/banco/provisionamento.sql`, PRV01 a PRV09), 0 falhas.
- Provas de regressão: 43, todas pegam o furo; as Provas 39 a 42 tiram uma guarda de `privado.provisionar_primeiro_administrador` cada, e a 43 a recusa com outro administrador do desbloqueio pelo operador.
- Fora do escopo, com pendência proposta: `--recuperar-acesso` (PEND-236), `--com-exemplos` (PEND-237), a conferência da configuração do Auth pela Management API (PEND-238) e a conferência contra um projeto real (PEND-235).

## [0.18.2] - 2026-12-12

Correções da reconferência das telas da spec 0019 (seção 5 de `docs/11-design/revisao-telas-0019.md`; PEND-218 e PEND-224 a PEND-228). Quatro migrações novas, compatíveis com a 0.18.1. A PEND-229 (o limite por IP no escritório) segue com o Product Owner.

### Segurança
- O aceite da política de privacidade só é gravado com o link do convite (ou de senha) dos últimos 16 minutos no token assinado, a mesma janela da senha do convite: uma sessão de convite abandonada não grava mais o consentimento no lugar da pessoa (`registrar_aceite_da_politica`, migração `20261218100600`; PEND-225).
- Só a conta do provisionamento (origem `seed`) conclui a instalação; o administrador convidado antes dela define a senha sem ser registrado como quem concluiu (`concluir_definicao_de_senha`, migração `20261218100500`; PEND-224).
- A trilha "segundo fator cadastrado" só é gravada com um fator TOTP verificado da própria pessoa criado na última hora, uma vez por fator: o login comum de quem já tinha fator não grava mais um cadastro que não aconteceu (`registrar_segundo_fator_cadastrado`, migração `20261218100700`; PEND-218).
- Teto do dia do segundo fator: a tentativa barrada não conta mais (só a que chega a conferir o código), então insistir depois do teto não prolonga o bloqueio. O estouro vai à trilha (`segundo_fator_bloqueado`) e avisa a pessoa pelo aviso de segurança, uma vez por bloqueio, com o banco conferindo a chave cheia (`registrar_teto_do_segundo_fator`). O administrador com o segundo fator confirmado desbloqueia (`desbloquear_segundo_fator_usuario`, ação `desbloquearSegundoFatorUsuario`, com trilha); passo a passo no RB-15 (migração `20261218100800`; PEND-226).

### Alterado
- TELA-007: "Copiar chave" ao lado da chave a partir de 768 px, como nos quadros (a variante `sm:` não existe no tema e agora é recusada pelo teste de tema); o código digitado fica no campo depois do erro, com o foco nele (PEND-227).
- TELA-005 e TELA-006: o e-mail travado com a aparência de travado do quadro (fundo rebaixado, borda padrão, texto e rótulo apagados), pelo estado desabilitado de `.controle` (PEND-227).
- Spec 0019 e `AGENTS.md`: a ADR 0044 e a emenda dela como registradas, o portão `invite` ou `recovery` e as correções da reconferência, com P-275 a P-279 e PEND-230 a PEND-234 propostas (PEND-228).
- RB-15 (pessoa bloqueada no segundo fator) em `docs/08-processos/operacao-e-runbooks.md`.

### Testes
- Unitários: a tentativa barrada fora do teto do dia, a trilha do estouro (e a falha que só vai ao log), o desbloqueio (própria conta, aal2, ação só para administrador), a paridade do prefixo, do 50 e das 24 horas entre `LIMITES` e a migração (`tests/unit/segundo-fator-teto.test.ts`) e nenhuma variante `sm:`.
- Ensaio do banco: CNV08 (bootstrap só `seed`), CNV09 (aceite sem o link recente), ENT03e a ENT03g (fator novo), ENT04 (teto) e ENT05 (desbloqueio); CNV04 e CNV05 com o link recente, para só a guarda sob teste recusar; AUT21 com a conta do provisionamento. Stub de `auth.mfa_factors`. Provas 34 a 38; a 31 tira as guardas também da cópia nova do aceite e a 32 remove também a cópia nova da senha.
- e2e: "Copiar chave" ao lado da chave a 1280 e abaixo a 360 e 320, o código mantido depois do erro, a TELA-007 sem rolagem lateral a 768 e 1024 px e o fundo do e-mail travado; o falso confere o link recente no aceite e o fator novo na trilha.
- 83 arquivos e 1594 testes unitários, cobertura a 100%. e2e com 1825 verificações. Ensaio do banco com 79 migrações e 2267 verificações (`convite.sql` com 29, `entrada.sql` com 25, `autenticacao.sql` com 42); trinta e oito provas de regressão.

## [0.18.1] - 2026-12-12

Correções da revisão das telas da spec 0019 (`docs/11-design/revisao-telas-0019.md`, achados 1 a 10). Quatro migrações novas, compatíveis com a 0.18.0.

### Segurança
- A conta de convite ou do primeiro administrador com a troca de senha pendente só define a senha pelo aceite do convite: `/trocar-senha`, `/redefinir-senha` e as duas ações mandam a `/aceitar-convite`, e o banco recusa a senha dessa conta sem o aceite da política gravado, sem o motivo do convite e sem o link do convite (ou de senha) dos últimos 16 minutos no token assinado (migração `20261218100100`). O primeiro administrador não conclui mais a instalação por outra porta (achado 1).
- Limites de entrada atômicos: a contagem e a gravação são um comando só, em série com as outras conexões pela trava da chave (`privado.reservar_tentativa_de_limite`, migração `20261218100300`). O login reserva a vaga do IP antes de chamar o Auth; a senha certa devolve a reserva. Uma rajada paralela não passa do limite (achado 2).
- Limite de falhas de login por IP: 100 em 15 minutos (antes 30), IPv6 contado pelo /64; sem cabeçalho de IP, o limite do IP não se aplica (fica o por e-mail) e o caso vai ao log, em vez de um balde comum que qualquer um enchia (achado 3).
- O cadastro do segundo fator só começa por POST ("Começar"); abrir a página não cadastra nem remove fator (achado 4).
- Cadastrar o segundo fator grava a trilha (`segundo_fator_cadastrado`) e avisa a dona da conta pelo aviso de segurança, com o teto do aviso (`public.registrar_segundo_fator_cadastrado`, migração `20261218100400`; achado 5).
- Teto de 50 códigos do segundo fator por pessoa em 24 horas, além dos 10 em 15 minutos (achado 6).
- O IP informado por quem chama `registrar_aceite_da_politica` é ignorado e o aceite grava IP nulo; o parâmetro continua, por compatibilidade (migração `20261218100200`; achado 8).
- "Primeiro administrador" só para a conta de origem `seed`; outro administrador convidado antes da instalação concluída vê a TELA-005 (achado 9).

### Alterado
- TELA-007: chave em grupos de quatro ("Copiar chave" copia sem espaços), exemplo "000 000" e a ajuda "O código muda a cada 30 segundos." no campo, nota como legenda, sem caixa (achado 7).
- Spec 0019: correções da revisão, divergências 9 a 11 (a caixa da política na TELA-006, o QR claro no escuro, o "Começar"), a ADR 0044 como registrada, o desvio 8 com os quadros 33:862 e 33:886 e a tabela das barreiras com a TELA-008 (achado 10).

### Testes
- Unitários: a conta de convite e seed nas quatro portas da senha (falha sem a correção), a reserva antes do Auth e a rajada paralela, 100 por IP, IPv6 por /64, IP desconhecido, o teto do dia, o cadastro só por POST, a trilha do cadastro, o IP nulo no aceite, a chave em grupos.
- Ensaio do banco: `qa/banco/entrada.sql` (ENT01 a ENT03, com duas conexões de verdade pelo `dblink`), CNV03c e CNV07a a CNV07g. Provas 31 (as guardas do convite e do aceite, PEND-214), 32 (a senha do convite sem o aceite e o link) e 33 (a reserva sem a trava).
- e2e: a sonda da Letícia (sessão do convite recente, de 20 minutos e de 30 dias em `/trocar-senha` e `/redefinir-senha`), o "Começar" do cadastro, a chave em grupos, 100 falhas por IP e a rajada de 12 com 5 vagas.
- 82 arquivos e 1588 testes unitários, cobertura a 100%. e2e com 1805 verificações. Ensaio do banco com 75 migrações e 2248 verificações (`entrada.sql` com 11, `convite.sql` com 24); trinta e três provas de regressão.

## [0.18.0] - 2026-12-11

Spec 0019 (`specs/0019-convite-segundo-fator-e-limites-de-entrada.md`): o restante das telas de entrada que bloqueiam o go-live (PEND-190, PEND-191), os limites de entrada (PEND-197) e as correções da reconferência da 0018 (PEND-207 a PEND-209). Uma migração nova, compatível com a 0.17.2.

### Adicionado
- Aceite do convite (TELA-005) e do primeiro administrador (TELA-006) em `/aceitar-convite`: senha, aceite obrigatório da política de privacidade com o link para ela e, para o administrador, o aviso e o segundo fator marcado. A página exige conta de convite ou seed com a troca de senha pendente e sessão aberta pelo link do convite nos últimos 15 minutos; convite usado, vencido ou de outra conta mostra "Este convite não vale mais".
- Cadastro do segundo fator (TELA-007) em `/configurar-segundo-fator`: QR, chave para digitar com "Copiar chave" e o código. Quem tem o segundo fator exigido e nenhum fator vai da confirmação para o cadastro.
- `public.ler_meu_convite()` e `public.registrar_aceite_da_politica()` (migração `20261218100000`), só para a própria conta de convite ou seed com a troca pendente. O aceite fica na auditoria (`politica_aceita`), uma vez só.
- Página 403 própria de `/redefinir-senha`, "Este link não vale mais", com "Pedir um novo link".

### Segurança
- O link do convite e o de definir a senha que o FeedSM manda são montados com o `hashed_token` do Auth para `/confirmar-acesso` (`token_hash` e `type`), sem passar pelo `/verify` do Auth num GET, que leitores de e-mail gastariam (ADR 0044 proposta). O destino do link sai do estado da conta: o convidado que pede "Esqueci minha senha" chega ao aceite do convite.
- Limite de falhas de login por IP: 30 senhas erradas em 15 minutos bloqueiam o IP antes de chamar o Auth, também para a senha certa; o login certo não zera a conta (PEND-197).
- Limite de códigos do segundo fator: 10 em 15 minutos por pessoa, na confirmação e no cadastro, zerado no acerto; sem o contador, falha fechada (PEND-197).
- O aceite da política é gravado antes da senha: se ele falhar, a senha não muda e a troca pendente continua.
- O fator usado na conclusão do cadastro é sempre o não verificado mais novo, escolhido no servidor; quem já tem fator verificado não cadastra outro pela TELA-007, e a falha ao listar os fatores fecha o cadastro.

### Alterado
- O 403 fora de `/redefinir-senha` tem texto genérico ("A sua conta não tem acesso a esta página.") e só "Ir para o início" (PEND-208).
- O primeiro administrador vai ao início (`/`) depois do aceite, não a `/administracao`, que ainda não tem tela (P-263 proposta).

### Corrigido
- CAT17b do ensaio não passa mais no vazio: o CAT17b0 exige que o RITM da outra pessoa exista; o CAT17e cobre a beneficiária de um só item (PEND-207).
- A seção 12 da spec 0018 cita as faixas registradas (PEND-209).

### Testes
- CT-G01 a CT-G04 em `tests/unit/autenticacao-acoes.test.ts` e CT-G05 em `tests/unit/supabase-admin.test.ts`; cada barreira foi sabotada e um teste falhou sem ela (spec 0019, seção 13). CT-G06 no ensaio do banco e CT-G07 no e2e; CT-G08, contra o Auth real, fica a verificar num projeto.
- e2e: Letícia (convite), Ana (primeiro administrador até o segundo fator) e Rita (segundo fator exigido sem fator), convite inválido e malformado, link reusado, nos quatro temas e larguras e em 320 claro e escuro; os dois limites uma vez no fim.
- 82 arquivos e 1573 testes unitários, cobertura a 100%. e2e com 1726 verificações.
- `qa/banco/convite.sql` (CNV01a a CNV06a, 16 verificações). Ensaio do banco com 2229 verificações; trinta provas de regressão, sem prova nova (as RPCs novas não recriam função que uma prova remove).

## [0.17.2] - 2026-12-11

Correções da revisão das telas da spec 0018 (`docs/11-design/revisao-telas-0018.md`, achados 1 a 5 e 8 a 14). Sem migração.

### Segurança
- A volta depois de entrar não abre mais outro site: `destinoDeVolta` confere o caminho já normalizado e só aceita ponto fixo, recusa barra codificada, barra invertida e caracteres de controle, e `/trocar-senha` e `/confirmar-segundo-fator` passam pela mesma conferência antes de redirecionar. `/.//evil.example`, `/a/..//evil.example` e `/%2e%2e//evil.example` caem no início (achados 1 e 13).
- O link do e-mail não se gasta ao ser aberto: `/confirmar-acesso` mostra "Continuar" e a troca por sessão acontece numa Server Action (POST), o que protege o link de leitores de e-mail que abrem endereços sozinhos (achado 4).
- `/confirmar-acesso` aceita só o link de recuperação: código de convite, link mágico ou OAuth encerra a sessão aberta e volta ao aviso de link inválido (achado 3).
- Redefinir a senha pede uma sessão aberta pelo link de recuperação nos últimos 15 minutos (`recovery` no `amr` assinado); outra sessão recebe a página "Você não pode abrir esta página" (achado 5).
- O detalhe do pedido (TELA-018) e Minhas solicitações mostram só pedidos do portal aberto e de que a pessoa é solicitante ou beneficiária (achado 8).

### Adicionado
- Página 403 em português, com "Pedir um novo link" e "Ir para o início", nas telas de entrada e fora delas, sem estilo inline (achado 2).
- Aviso na página "Continuar" quando o navegador já tem uma sessão aberta, que o link troca (achado 12).

### Alterado
- Regra "Mínimo de 12 caracteres." sempre visível abaixo do campo de senha, e os placeholders do quadro (achado 10).
- O teto da senha é de 72 bytes, o do Auth: "A senha pode ter no máximo 72 caracteres. Letras com acento e símbolos contam como dois ou mais." (achado 11).
- O aviso de link inválido é lido pelo leitor de tela junto com o campo de E-mail (achado 9).

### Testes
- CT-E01 com os ataques normalizados, codificados e unicode; CT-E04 e CT-A22 refeitos; sonda do `307 Location` no e2e; o Auth falso conta as verificações do link e conhece um link de recuperação antigo (20 minutos).
- 82 arquivos e 1542 testes unitários, cobertura a 100%. e2e com 1333 verificações. Ensaio do banco com 2211 verificações (CAT17a a CAT17d: a solicitante não lê a REQ, o RITM nem os itens de outra pessoa); trinta provas de regressão.

## [0.17.1] - 2026-12-11

Correções dos três achados baixos da reconferência da spec 0017 (`docs/09-seguranca/revisao-spec-0017.md`, seção 6.3, R0017-11 a R0017-13; PEND-188, PEND-189 e PEND-149).

### Segurança
- O reenvio decide se a mensagem é interna por todos os eventos que ela leva: o da linha e os agrupados pelo despacho em `detalhes.eventos`. Se qualquer um for interno e o destinatário não lê o interno hoje, a linha vira `suprimida` (`destinatario_inativo`) e a resposta é `{"reenviado": false}` (R0017-11, PEND-188, LIM13e, Prova 29).
- O aviso de segurança da conta (`conta.seguranca`, "Papéis de administração alterados") continua fora do limite de 20 e-mails por hora, sem atraso, mas sem rajada: no máximo um e-mail por destinatário e pessoa afetada a cada 10 minutos. Os seguintes da janela ficam na fila como `suprimida` com `seguranca_na_janela` e a pessoa afetada em `detalhes`; o aviso no app sai sempre, um por mudança, e o e-mail avisa que as mudanças seguintes da janela aparecem só no app. As 30 trocas de papel da sondagem T18 mandam agora um e-mail a cada administrador, não 30 (R0017-12, PEND-189, LIM17, Prova 30; premissas propostas).

### Testes
- Provas próprias para o resumo complementar (Prova 27: sem `20261217101000`, falham exatamente LIM05h e LIM14c) e para a conferência do isolamento na trava do limite (Prova 28: a trava real sem as três linhas do isolamento, falha exatamente a LIM14d) (R0017-13, PEND-149).
- A Prova 22 remove também `20261217101200` e a Prova 25 também `20261217101300`, que recriam a função que cada uma tira; as duas esperam ainda a verificação nova (LIM13e e as LIM17).
- 82 arquivos e 1533 testes unitários (depois do merge da 0.17.0), sem mudança no TypeScript; cobertura a 100%. Ensaio do banco com 70 migrações e 2207 verificações (116 de `qa/banco/limites-e-regras.sql`, LIM13e e LIM17a a LIM17c novas). Provas 27 a 30 novas: trinta provas.

### Migrações
- `20261217101200_reconfere_eventos_agrupados_no_reenvio.sql`: `public.reenviar_envio` por cópia inteira de `20261217100900`, mesma assinatura e mesma resposta.
- `20261217101300_agrupa_avisos_de_seguranca.sql`: `privado.avisar_seguranca_da_conta` nova (sem grant para a sessão) e `public.definir_papeis_usuario` por cópia inteira de `20261217100500`, mesma assinatura e mesma resposta. As duas aditivas; o código da 0.17.0 continua funcionando com elas (R10).

## [0.17.0] - 2026-12-11

### Adicionado
- Telas de entrada (spec 0018): `/entrar` (TELA-001), `/confirmar-segundo-fator` (TELA-002), `/recuperar-acesso` com o estado "link enviado" (TELA-003), `/redefinir-senha` (TELA-004) e `/trocar-senha` no primeiro acesso (TELA-008), sobre as ações da spec 0003. Fecha o laço da PEND-147: sem sessão, o portal, o 404 e a política levam a uma tela de entrada que existe.
- Volta ao endereço de origem depois de entrar (RF-004): `exigirSessao` leva o caminho atual em `?voltar=`, aceito só como caminho interno (`destinoDeVolta` em `lib/rotas.ts`).
- `/confirmar-acesso`: troca o link de recuperação do e-mail por sessão no servidor (`exchangeCodeForSession` ou `verifyOtp` com `token_hash`); a recuperação passa a pedir o link com esse destino.
- Detalhe do pedido só de leitura (TELA-018): a REQ com os itens, o estado e para quem de cada um, e o resumo do pedido. Andamento, conversa, prazo e cancelamento ficam para a PEND-129.
- e2e das telas de entrada contra o Auth do Supabase falso, com o limite de taxa do login num Postgres local temporário (`public.eventos_limite`).

### Alterado
- Depois de entrar, do segundo fator e das trocas de senha, o destino padrão é `/` (que abre o portal), não `/feed`, que não tem tela.
- Mensagens do quadro: "E-mail ou senha não conferem. Confira os dois campos ou redefina a senha." e "Código incorreto ou vencido. Digite o código que aparece agora no aplicativo.".
- "Acompanhar o pedido" da confirmação leva ao detalhe do pedido, não mais a Minhas solicitações (PEND-165).
- Item que pede uma informação que o portal não coleta (usuário, grupo, anexo): sempre obrigatória, o aviso aparece no lugar do formulário; obrigatória por condição, o envio é barrado no navegador com o mesmo aviso (PEND-167). O seletor de pessoa e de grupo e o anexo continuam fora.

### Corrigido
- Política de privacidade provisória diz também que o portal guarda registros técnicos de acesso e um cookie de sessão (PEND-168).
- "Nenhum portal disponível para você" sem supor a equipe de TI (PEND-169).
- e2e: o axe só roda com o título da rota nova presente e parado, o que tira a falha intermitente de `document-title` na confirmação (PEND-169).
- Botões "Sair" e "Voltar para o login" das telas de entrada com alvo de 44 px de largura.

## [0.16.1] - 2026-12-11

Correções da revisão independente da spec 0017 (`docs/09-seguranca/revisao-spec-0017.md`, R0017-01 a R0017-10).

### Corrigido
- O resumo da hora não perde mais a retida que chega depois dele (R0017-05): ela vai a um resumo complementar, e só vira `resumida` a linha que está num resumo gravado.
- Regra de notificação com id em número não canônico (`2.0`) volta a casar com o grupo, o serviço ou o item (R0017-08): o casamento compara o número.
- O canal "com problema" só é marcado pela falha atribuível ao endereço (R0017-09); chave inválida, domínio não verificado, cota, rede e erro do provedor contam em `falhas_do_provedor` na etapa `envios`, sem marcar a pessoa. O bounce assíncrono fica a verificar.
- O aviso de segurança da conta "Papéis de administração alterados" (RN-517) e a "Nova aprovação" do repasse não contam mais no limite de 20 e-mails por hora (R0017-04, premissa proposta): saem como `conta.seguranca` e `aprovacao.repassada`.
- Documentação (R0017-10): oito RPCs públicas novas na 0.16.0, não nove; a etapa `resumos_email` na lista de `observabilidade-e-operacao.md`; os estados `retida` e `resumida` em `saida-chat-email-whatsapp-sms.md`.

### Segurança
- O limite de 5 testes por hora (modelo e webhook juntos) passa a ser conferido também nas RPCs `enviar_teste_modelo` e `enviar_evento_teste_webhook`, pela trilha do ator, e recusa com `54000` (R0017-01, Prova 21).
- O reenvio confere de novo o destinatário (ativo, não anonimizado, mesmo lote, mesmo endereço, permissão de leitura de hoje) e suprime a linha de quem não pode mais receber; o e-mail reenviado passa pelo limite por hora como um envio novo (R0017-02, Prova 22).
- A trava por endereço do limite nunca espera: é tentada por até 1 s e, sem ela, a linha fica `retida` com `limite_trava_ocupada`, decidida de novo pela etapa `resumos_email`. Duas transações que gravam os mesmos endereços em ordem inversa não terminam mais em deadlock (R0017-03, Prova 23). Fora de READ COMMITTED a linha também fica retida por trava ocupada (R0017-06); a corrida de duas conexões está no ensaio (Prova 24).
- O gatilho do limite confere também a linha que nasce `falhou`; o que ele não cobre (o dono com `criado_em` retroativo) está escrito na migração, na Prova 19 e no `AGENTS.md` (R0017-07).

### Migrações
- `20261217100400_limita_testes_por_hora.sql` a `20261217101100_compara_condicoes_como_numero.sql`, oito, aditivas: funções novas em `privado` (`conferir_limite_de_testes`, `avisar_pessoas_com_tipo`, `travar_endereco_de_email`, `motivo_de_retencao_de_email`) e funções recriadas por cópia inteira com a mesma assinatura e as mesmas chaves de resposta (`enviar_teste_modelo`, `enviar_evento_teste_webhook`, `reenviar_envio`, `definir_papeis_usuario`, `privado.email_conta_no_limite`, `avisar_pessoas`, `repassar_aprovacoes`, `vigiar_limite_de_email`, `gerar_resumos_email`, `regra_casa`). O código da 0.16.0 continua funcionando com elas.

### Testes
- 82 arquivos e 1514 testes unitários; `lib/dominio/**` a 100%, `lib/dominio/notificacoes/canal-com-problema.ts` incluído. Ensaio do banco com 68 migrações e 2203 verificações (112 de `qa/banco/limites-e-regras.sql`, LIM12 a LIM16 novas, a corrida e o deadlock com duas conexões pelo `dblink`). Provas 21 a 26 novas e a Prova 19 ampliada: vinte e seis provas.

## [0.16.0] - 2026-12-11

### Adicionado
- Limite de 20 e-mails por hora por endereço com resumo (spec 0017, RN-463, PEND-142): o 21º e-mail da mesma hora (UTC, hora cheia) para o mesmo endereço fica `retida`; a etapa `resumos_email` do tique junta as retidas de cada hora já fechada num único e-mail "Você tem N atualizações em M registros", com até 50 linhas, e as retidas passam a `resumida`. Aprovação, incidente grave, o próprio resumo e o teste não contam nem são retidos. Destinatário inativo, anonimizado ou do lote de demonstração não recebe o resumo: as retidas dele viram `suprimida`.
- Alcance das regras de notificação, ainda sem tela (RN-471, RF-255): condições por prioridade, grupo, serviço e item de catálogo (E entre as chaves, OU dentro da lista) e destinatários extras (pessoas, membros de grupos e o dono do serviço), que passam pelos mesmos filtros dos outros destinatários. Regra de nota privada não aceita destinatário extra.
- Filtro por grupo no webhook de saída (RF-381): lista vazia vale todos.
- Enviar teste (RF-257, RF-381): o modelo de e-mail para o próprio e-mail do administrador, com valores de exemplo; o webhook ativo recebe um evento `feedsm.teste` com carga sintética. 5 testes por hora por pessoa.
- Reenvio de um envio em `falhou` ou `dead_letter` e o canal "com problema" (RF-258, RN-470): a falha definitiva de e-mail marca o canal da pessoa; o envio seguinte que chega, ou o reenvio, desmarca. A leitura (nome, canal, código e desde, sem endereço) vale para administrador e auditor.
- Oito Server Actions: `lerAlcanceDaRegra`, `definirAlcanceDaRegra`, `enviarTesteDoModelo`, `reenviarEnvio` e `lerCanaisComProblema` em `app/_acoes/notificacoes.ts`; `lerGruposDoWebhook`, `definirGruposDoWebhook` e `enviarEventoDeTesteDoWebhook` em `app/_acoes/integracoes-de-saida.ts`.

### Corrigido
- Portal do solicitante, ressalvas da revisão das telas da spec 0015 (`docs/11-design/revisao-telas-0015.md`):
  - foco no `h1` depois que o conteúdo da rota nova substitui o esqueleto do `loading.tsx`, na categoria, no item, em Minhas solicitações e no início; a gaveta do menu fecha na troca de rota (PEND-160);
  - textos dos estados que têm quadro no Figma: carrinho vazio com o título da página, Minhas solicitações vazia por aba, com erro e carregando no próprio segmento, categoria vazia e com erro; sai "Pedir para outra pessoa chega numa próxima versão do portal." (PEND-161);
  - link "Política de privacidade" no rodapé, para a nova `/politica-de-privacidade`, sem sessão e com texto mínimo provisório (RNF-046, PEND-162);
  - erro de envio do carrinho pede remover a linha e pedir de novo, com "Pedir de novo" na linha marcada (PEND-163);
  - "Ir para o início" no 404 e no erro da raiz, para a nova `/`, que abre o portal padrão que a pessoa alcança (SD-027 reduzida, PEND-164);
  - "Acompanhar o pedido" leva a Minhas solicitações até a TELA-018 (PEND-165);
  - migalha do item com a categoria, faixa de erro do formulário acima dele com o X, concordância da linha indisponível e da confirmação, subtítulo do início (PEND-166).

### Segurança
- O limite mora num gatilho da fila (`trg_fila_envios_vigiar_limite_de_email`), único ponto por onde todo e-mail passa, também para o dono do banco, com trava de transação por endereço (Prova 19).
- As condições da regra são conferidas nas duas portas e num gatilho que vale também para o dono (Prova 20).
- O e-mail do teste sai de `perfis`, nunca de quem chama; a marca do canal com problema fica em `privado`, sem endereço e sem grant.

### Migrações
- `20261217100000_amplia_fila_regras_e_webhooks.sql`: estados `retida` e `resumida` na fila e dois índices; `regras_notificacao.condicoes`, `pessoas`, `grupos_destino` e `dono_servico` com restrições; `webhooks_saida.grupos`; evento `feedsm.teste` nas entregas; `privado.canais_com_problema`; `privado.condicoes_de_regra_invalidas` e `regra_casa`. Aditiva; as linhas existentes ganham os padrões, que não filtram.
- `20261217100100_cria_resumo_alcance_teste_e_reenvio.sql`: resumo, isenções, marca do canal com problema; `privado.reservar_eventos` e `enfileirar_webhooks` recriadas por cópia com a mesma assinatura; oito RPCs públicas novas, só `authenticated` (a contagem de nove, corrigida na 0.16.1). Leituras novas, sem mudar `regra_em_json` nem a leitura do webhook (o código da 0.15.0 continua funcionando).
- `20261217100200_limita_emails_por_hora.sql` e `20261217100300_protege_condicoes_de_regra.sql`: os dois gatilhos, em migrações próprias para as Provas 19 e 20.

### Testes
- 81 arquivos e 1497 testes unitários; `lib/dominio/**` a 100%. Ensaio do banco com 60 migrações e 2184 verificações (93 de `qa/banco/limites-e-regras.sql`). Provas 19 e 20 novas.

## [0.15.0] - 2026-12-11

### Adicionado
- Canal do Teams por grupo pelo despacho, ainda sem tela (spec 0016, PEND-104): o administrador escolhe os eventos do canal do grupo (registro criado, atribuído sem responsável, alerta de SLA, SLA violado, incidente grave; nada sai até escolher). O banco decide os grupos de cada evento (`privado.destinos_de_canal`): o grupo atribuído, ativo, fora do lote de demonstração, com o canal ligado; nunca nota privada. A fila guarda `grupo:<id>`, nunca a URL. O envio lê a URL cifrada do grupo que ainda tem o canal, decifra, monta um cartão adaptável sem botões (Markdown básico neutralizado, corte em 24 KB), espera a vez no limite de 3 por segundo por URL (contador no Postgres com o SHA-256 da URL) e envia pelo envio conferido da spec 0014. Registro sensível sai sem título; SLA violado, incidente grave, P1 e aprovação saem na hora.
- `lerEventosCanalGrupo` e `definirEventosCanalGrupo` em `app/_acoes/configuracao.ts`.
- Etapa `dados_cifrados` do tique e `FEEDSM_VERSAO_CHAVE_DADOS` (opcional, padrão 1): a troca de `FEEDSM_CHAVE_DADOS` recifra as respostas sensíveis do catálogo em lotes, condicionada ao nonce (PEND-103). A rotação da chave de dados passa a ser possível (RB-12).
- Avisos da administração por e-mail (PEND-061): todo aviso que já ia ao aplicativo (papéis de administração, grupos, aprovações repassadas, webhook desativado) vai também por e-mail pelo modelo `aviso_conta_email`, a quem está ativo e fora do lote de demonstração. A desativação de uma pessoa avisa os coordenadores de cada grupo em que ela tinha registros abertos (os administradores, se o grupo não tem coordenador); a pessoa desativada não recebe aviso.
- Com provedor de e-mail configurado, o convite e o link de definição de senha saem pelo `generateLink` do Auth e pelos modelos `conta_convite_email` e `conta_definir_senha_email`, com o nome da pessoa (PEND-061). Sem provedor, o e-mail do próprio Auth, como antes.
- Famílias de variáveis dos modelos: `conta_*` ganha `{{pessoa.nome}}`; `aviso_*` tem `{{aviso.titulo}}` e `{{aviso.texto}}`. A prévia usa os valores de exemplo da família. Renderização também no banco (`privado.renderizar_modelo`), provada pelas mesmas fixtures do TypeScript.

### Segurança
- O cadastro da URL do canal do Teams resolve o nome e recusa o que aponta para a rede interna (PEND-095); a cada envio, DNS de todos os endereços, IP fixado, sem redirecionamento.
- Gatilho `trg_fila_envios_conferir_canal`: linha do Teams só com destino `grupo:<id>` de grupo ativo com o canal ligado, fora do lote de demonstração e sem nota privada, também para o dono do banco (Prova 18).
- A URL do canal só existe em claro na memória do envio: nunca na fila, no limite, no log nem no erro gravado.

### Migrações
- `20261216100000_amplia_canal_de_grupo_e_modelos_de_conta.sql`: `grupos.canal_eventos` (padrão vazio, com check da lista); `privado.variaveis_da_familia` e `renderizar_modelo`; `privado.modelo_invalido`, `modelos_ativos` e `modelo_em_json` recriadas; modelos de fábrica `aviso_conta_email`, `conta_convite_email` e `conta_definir_senha_email`. Aditiva.
- `20261216100100_cria_rpcs_do_canal_de_grupo.sql`: `public.ler_eventos_canal_grupo` e `definir_eventos_canal_grupo`, só `authenticated`. Aditiva.
- `20261216100200_cria_saida_ao_canal_recifragem_e_avisos.sql`: funções dos jobs (destinos do canal, canal no envio, recifragem dos dados, aviso por e-mail, aviso de desativação) e três recriadas com a mesma assinatura (`privado.avisar_pessoas`, `privado.desativar_webhook_por_falhas`, `public.desativar_usuario`). Aditiva; o código da 0.14.0 continua funcionando com ela.
- `20261216100300_protege_saida_ao_canal.sql`: gatilho `trg_fila_envios_conferir_canal`. Aditiva; o código anterior não grava linha do Teams.

### Testes
- 78 arquivos e 1448 testes unitários; `lib/dominio/**` a 100%, `lib/dominio/notificacoes/canal-teams.ts` incluído. Ensaio do banco com 56 migrações e 2091 verificações (74 de `qa/banco/canais.sql`). Prova 18 nova.

## [0.14.0] - 2026-12-11

### Adicionado
- Primeiras telas do portal do solicitante (spec 0015, primeiro recorte da J-01): TELA-010 início, TELA-013 categoria, TELA-014 item com o formulário gerado da definição vigente e os erros por campo, TELA-015 carrinho com linha indisponível, limite, resumo e erro de envio com a linha marcada, TELA-016 confirmação como estado do carrinho, e TELA-017 minhas solicitações com abas, contagem e paginação. Rotas `portal`, `portal.categoria`, `portal.item`, `portal.carrinho`, `portal.solicitacoes` e `portal.solicitacao` (esta ainda sem a TELA-018, que vai para a próxima spec de telas do portal). Toda página começa por `exigirSessao`; as ações são as de `app/_acoes/catalogo.ts`.
- Bloco `@theme` do handoff em `app/globals.css`, tema escuro pelo sistema e pelo cookie `feedsm-tema`, fontes IBM Plex e marca servidas pelo app, componentes em `components/ui` e `components/portal`.
- Leituras do portal pela Data API com a RLS da sessão em `lib/dados/portal.ts`, casos de uso por tela em `lib/casos-de-uso/portal/telas.ts` e regras de apresentação em `lib/dominio/portal/` (100% de cobertura). Nenhuma migração.
- `app/error.tsx` e `app/not-found.tsx` no lugar das páginas padrão do Next.
- e2e `npm run test:e2e` (`tests/e2e/portal.e2e.mjs`) com um Supabase falso (JWKS ES256 e PostgREST mínimo): a J-01 em 1280 e 360 px, claro e escuro, com axe-core, alvos de 44 px, rolagem lateral e violações de CSP.

### Mudado
- A CSP com nonce passa a bloquear (`Content-Security-Policy`) fora do `next dev`; Report-Only só com `NODE_ENV=development` (PEND-022). `NODE_ENV` entra no esquema de `lib/env.ts` e no `.env.example`, definida pelo próprio Next.

### Dependências
- `lucide-react` 1.89.0 (ISC): ícones das telas, mesma versão do `lucide-static` do protótipo.

## [0.13.0] - 2026-12-11

### Adicionado
- Webhooks de saída no servidor, ainda sem tela (spec 0014): criar, editar, ativar e desativar a assinatura com eventos da lista fechada e filtro por tipo de registro; segredo gerado no servidor, cifrado com `lib/cifragem.ts` e mostrado uma única vez, com "segredo terminado em"; "Gerar novo segredo" com o anterior assinando junto por 24 horas (`X-FeedSM-Assinatura: v1=<nova>,v1=<antiga>`); últimas entregas sem a carga, reenvio de uma entrega e das `dead_letter` de um intervalo de até 30 dias, com a carga refeita no banco e o mesmo `id_evento`.
- Etapa `webhooks_saida` do tique: o despacho enfileira uma entrega por assinatura ativa com a projeção pública do registro (número, tipo, título, estado, prioridade, grupo, código de resolução, data); a etapa assina com HMAC-SHA256 sobre `v1:<timestamp>:<corpo>`, repete 408, 429, 5xx, tempo e rede pela escada de 1 min a 24 h com variação e `Retry-After`, e trata 3xx, 4xx e destino não público como falha definitiva. Vinte falhas seguidas, ou 72 horas sem sucesso, desativam a assinatura e avisam os administradores no app e por e-mail.
- Modelos de mensagem por evento e canal, com texto de fábrica e "Restaurar", variáveis da lista fechada (`registro.numero`, `registro.tipo`, `registro.titulo`, `registro.estado`, `registro.prioridade`, `evento.frase`, `link`) e prévia com registro de exemplo. O despacho usa o modelo ativo; registro sensível continua sem título e a nota privada com o texto fixo. O e-mail de troca de endereço usa o modelo `conta_troca_email` (PEND-073).
- Regras de notificação editáveis (nome, tipo, evento, destinatários, canais), com quem desativou e quando.
- Registro de entregas (sem assunto, corpo nem endereço) e chamadas recebidas por origem (sem corpo nem IP).
- Etapa `segredos` do tique e `FEEDSM_VERSAO_CHAVE_INTEGRACOES` (opcional, padrão 1): a troca da chave de integrações recifra o canal do Teams e os segredos dos webhooks em lotes, sem corrida com a troca de segredo (PEND-093).
- Casos de uso em `lib/casos-de-uso/administracao/integracoes-de-saida.ts` e `notificacoes.ts`; dezesseis Server Actions em `app/_acoes/integracoes-de-saida.ts` e `app/_acoes/notificacoes.ts`.

### Segurança
- Destino de webhook conferido contra SSRF (PEND-095): `https`, porta 443, sem credencial na URL, sem `localhost` nem IP literal reservado (IPv4, IPv6, IPv4 mapeado e NAT64), nas duas portas e num gatilho que vale também para o dono do banco (Prova 17). No cadastro e a cada entrega, todos os endereços do DNS são conferidos e a conexão é feita no endereço conferido (`lib/integracoes/http/saida.ts`), sem redirecionamento, com 10 s e 64 KB de limite.
- Nenhuma RPC recebe ou devolve o segredo em claro; a trilha de `webhooks_saida` omite o vigente e o anterior. Nota privada, registro sensível e lote de demonstração nunca geram entrega; o modelo recusa variável que lembre nota privada ou interna, também para o dono do banco.

### Migrações
- `20261214100000_amplia_notificacoes_e_webhooks_de_saida.sql`: `webhooks_saida.identificador` (UUID com padrão, para o AAD), `segredo_final`, segredo anterior, `atualizado_em` e `ativado_em`; `regras_notificacao.atualizado_em`, `desativada_em` e `desativada_por`; `modelos_mensagem.assunto_fabrica` e `corpo_fabrica`; `privado.ip_reservado`, `url_de_saida_invalida` e `modelo_invalido`; gatilho `trg_modelos_mensagem_conferir`; dezessete modelos de fábrica. Aditiva; as linhas existentes ganham os padrões.
- `20261214100100_cria_rpcs_de_notificacoes_e_saida.sql`: as quinze RPCs públicas da spec 0014, só `authenticated`. Aditiva.
- `20261214100200_cria_entrega_de_webhooks_e_recifragem.sql`: funções dos jobs (enfileirar, reservar, concluir, desativar por falhas, modelos, recifragem), sem execução para `anon` nem `authenticated`. Aditiva; nenhuma função existente recriada.
- `20261214100300_protege_destino_de_webhook.sql`: gatilho `trg_webhooks_saida_conferir`. Um destino antigo fora da regra continua lendo, mas não é regravado fora dela. Aditiva.

### Testes
- 72 arquivos e 1346 testes unitários; `lib/dominio/**` a 100%, `lib/dominio/enderecos.ts` incluído. Ensaio do banco com 52 migrações e 2017 verificações (185 de `qa/banco/saida.sql`). Prova 17 nova.

## [0.12.0] - 2026-12-11

### Adicionado
- Configuração da instalação e do processo no servidor, ainda sem tela (spec 0013): parâmetros gerais com faixa por chave (prazo de confirmação do INC de 1 a 10 dias úteis, anexo até 25 MB, lista de tipos MIME sem conteúdo ativo, itens por página de 10 a 100, carrinho de 1 a 90 dias, janela da nota de 1 a 60 minutos) e o fuso padrão; matriz de prioridade editável inteira, com trava pelo hash e histórico de versões (a de fábrica é a versão 1); rótulos dos estados e motivos de espera (ativação e pausa do SLA) sem mudar o código; códigos de resolução e motivos de cancelamento novos ou editados; categorias por tipo de registro até três níveis e serviços com grupo de suporte, dono e lista de sistemas; checklist de go-live com sete itens automáticos e seis confirmados com nome e data, e a conclusão só com tudo aprovado; canal do Teams por grupo com a URL cifrada. Casos de uso em `lib/casos-de-uso/administracao/configuracao.ts` e dezenove Server Actions em `app/_acoes/configuracao.ts`.
- `lib/cifragem.ts`: AES-256-GCM na aplicação (ADR 0023), nonce aleatório de 12 bytes, AAD `<tabela>:<coluna>:<id>`, chave atual na gravação e atual ou anterior na leitura.

### Mudado
- Todas as listas editáveis do painel (estados, motivos de espera, códigos de resolução, motivos de cancelamento, categorias e serviços) ganham `atualizado_em`: a gravação com a versão antiga é recusada com "Outra pessoa alterou esta configuração. Recarregue para ver a versão atual." (RN-533).
- Categoria nova ou movida respeita o tipo do pai, pai ativo, nenhum ciclo e três níveis contando a subárvore; não se desativa categoria com subcategoria ativa; categoria sensível exige grupo de atendimento ativo. Serviço exige grupo de suporte de atendimento ativo e dono ativo quando eles mudam.

### Segurança
- O valor de cada parâmetro é conferido por gatilho que vale também para o dono do banco (Prova 15). Chave nova só por migração, com a regra em `privado.parametro_invalido`.
- A URL do Teams é conferida antes de cifrar (`https`, sem usuário e senha, sem porta fora da 443, sem `localhost` nem IP literal privado, de loopback, de enlace local ou reservado, IPv6 e IPv4 mapeado incluídos) e só os quatro últimos caracteres ficam em claro. Nenhuma RPC devolve a URL ou o texto cifrado; a trilha grava a ação sem valor e a sessão não lê as colunas do canal.
- A sessão não grava direto em nenhuma tabela de configuração: toda escrita é RPC `security definer` de administrador ativo com MFA satisfeito.
- O checklist de go-live lê "permite demonstração" de `instalacao.permite_demo`, que a sessão não lê nem grava, e não do parâmetro de quem chama: um administrador pela Data API não aprova o item nem conclui o go-live numa instalação que permite demonstração (Prova 16).

### Migrações
- `20261213100000_amplia_configuracao_de_processo.sql`: regras com porta TypeScript em `privado`; `atualizado_em` com padrão `now()` em seis tabelas; `servicos.sistemas` (padrão vazio), `grupos.canal_teams_url_final` e `instalacao.go_live_concluido_em` (anuláveis, fora do grant de leitura); tabelas `versoes_matriz_prioridade` (com a matriz atual como versão 1) e `confirmacoes_go_live` com RLS e as restritivas de MFA e de demonstração; gatilhos de guarda de categoria e serviço e de trilha. Aditiva e idempotente.
- `20261213100100_cria_rpcs_de_configuracao.sql`: as dezenove RPCs da spec 0013 e `privado.fatos_go_live`. O `delete from` está no corpo de `confirmar_item_go_live` (desfazer a confirmação), não roda na migração. Aditiva.
- `20261213100200_protege_parametros.sql`: gatilho `trg_parametros_conferir`. Os valores de fábrica passam na regra; uma instalação que tenha gravado valor fora da faixa direto no banco continua lendo o valor, mas não grava outro fora da faixa. Aditiva.
- `20261213100300_adiciona_permite_demo_da_instalacao.sql`: `instalacao.permite_demo boolean not null default true`, sem grant para `anon` nem `authenticated`. O padrão falha fechado: o go-live não conclui até o provisionamento gravar `false` (`update public.instalacao set permite_demo = false where id;`, em `docs/08-processos/provisionamento-por-empresa.md`). Aditiva.
- `20261213100400_le_permite_demo_do_banco.sql`: `privado.fatos_go_live` lê a coluna; `p_permite_demo` das RPCs fica na assinatura sem efeito. Mesma assinatura.

### Testes
- 67 arquivos e 1141 testes unitários; `lib/dominio/**` a 100%, `lib/dominio/configuracao` incluído. Ensaio do banco com 48 migrações e 1832 verificações (193 de `qa/banco/configuracao.sql`). Provas 15 e 16 novas.

## [0.11.0] - 2026-12-11

### Adicionado
- Adaptador do Auth Admin e do Storage em `lib/supabase/admin.ts` (spec 0012), montado só pelo tique: a etapa `contas` passa a criar a conta (convite do Auth ou conta confirmada com link de definição de senha, conforme `instalacao.convites_ativos`), reenviar o link quando a conta já existe, banir e desbanir; a etapa `retencao` anonimiza a conta no Auth e remove o objeto do Storage. Os pedidos que esperavam desde a 0.10.0 saem no primeiro tique.
- Troca de e-mail pelo administrador: o link de confirmação do Auth vai ao novo endereço pelo provedor de e-mail da instalação, e o perfil só muda quando a pessoa confirma.
- Redefinição do MFA de outra pessoa (RN-504), com o segundo fator de quem pede: corta as sessões e remove os fatores no Auth.
- Importação de pessoas por CSV (RF-323): prévia com o motivo por linha ("Linha 14: e-mail inválido"), até 2.000 linhas e 512 KB, modos "criar" e "criar e atualizar", papel amplo só com confirmação, convites retidos até a liberação. Server Actions `trocarEmailUsuario`, `redefinirMfaUsuario`, `previaDaImportacao`, `importarUsuarios` e `liberarConvites`.
- Runbook RB-14 (pedidos de conta ou pendências da LGPD parados) e as etapas `retencao` e `contas` nos documentos de operação e observabilidade (PEND-065).

### Mudado
- Desativar uma pessoa repassa as aprovações pendentes dela (RN-417, RN-511): ao delegado vigente, senão ao gestor, ao aprovador substituto do item ou ao coordenador do grupo padrão (na mudança, aos gestores de mudança), com prazo novo. Sem substituto, a aprovação continua pendente e os administradores são avisados. O aviso da desativação diz quantas foram repassadas e quantas ficaram sem substituto.
- O pedido de conta encerrado (cancelado, aceito, ou de pessoa desativada ou anonimizada) é apagado depois de 30 dias pela retenção, na categoria nova `convites_encerrados`.
- A anonimização passa a limpar o departamento, a localização e o corte de sessões do perfil, apagar os convites e as trocas de e-mail pendentes da pessoa e tirá-la da gestão de departamentos.

### Segurança
- A secret key só é usada pelo adaptador, montado em `lib/casos-de-uso/jobs/dependencias.ts`; nenhuma requisição de pessoa chega ao Auth Admin. O erro do Auth vira o `code` curto na fila, nunca a mensagem, o e-mail ou o link.
- Nem o link nem os endereços da troca de e-mail vão ao log ou à trilha; a chave de idempotência do e-mail é um hash.
- A Prova 14 mostra que, sem a migração `20261212100300`, a anonimização deixa nome e e-mail no convite.

### Migrações
- `20261212100000_amplia_pedidos_de_conta.sql`: `pendencias_contas.novo_email` e os tipos `trocar_email` e `remover_fatores`; `convites_usuario.origem` e `envio_liberado` (padrão `true`, nada muda para as linhas existentes); `privado.reservar_pendencias_contas` passa a devolver só `banir` e `desbanir` (o código da 0.10.0 continua certo) e `privado.reservar_pedidos_de_conta` nova; gatilho `trg_auth_users_sincronizar_email` em `auth.users`; RPCs `trocar_email_usuario`, `redefinir_mfa_usuario`, `liberar_convites` e `importar_usuarios`. Os `delete from` estão nos corpos das funções (troca de e-mail anterior), não rodam na migração. Aditiva.
- `20261212100100_repassa_aprovacoes_de_desativado.sql`: `privado.repassar_aprovacoes` e `public.desativar_usuario` com a mesma assinatura. Aditiva.
- `20261212100200_retem_convites_encerrados.sql`: categoria `convites_encerrados` (30 dias) e `privado.executar_retencao` com a mesma assinatura. O `delete from` roda só na retenção. Aditiva.
- `20261212100300_completa_anonimizacao.sql`: `privado.anonimizar_titular` com a mesma assinatura. Os `delete from` rodam só na anonimização. Aditiva.

## [0.10.0] - 2026-12-10

### Adicionado
- Pessoas, grupos, papéis e sessões no servidor, ainda sem tela (spec 0011): editar o usuário com trava (departamento, localização e gestor sem ciclo), cadastrar e convidar (o pedido de conta entra na fila e a conta no Auth nasce pela etapa `contas` do tique), reenviar e cancelar o convite, desativar (com o aviso dos registros e das aprovações que continuam com a pessoa) e reativar com os mesmos papéis; papéis pela combinação da RN-506, com confirmação para administrador e auditor; departamentos e localizações; grupos de um nível de hierarquia, membros e coordenadores, desativação sem registro novo; os dez níveis de acesso por tipo do grupo (RF-327) e os grupos do item sensível (RF-330); lista de pessoas e grupos, matriz de permissões em três vistas com CSV e "por que esta pessoa vê este registro". Casos de uso em `lib/casos-de-uso/administracao/` e Server Actions em `app/_acoes/administracao.ts`.
- Etapa `contas` no tique: cria a conta, bane e desbane pelo Auth Admin, em lotes de 20 com reserva de 120 s. Sem o adaptador (`lib/supabase/admin.ts`, spec 0012) grava `sem_adaptador` sem reservar nada, e os pedidos esperam na fila.

### Mudado
- Encerrar as sessões de uma pessoa (RF-349, PEND-039): a desativação, a troca de papéis e o pedido do administrador gravam o corte, e toda sessão iniciada antes dele deixa de valer na próxima consulta, sem esperar o token vencer.
- Nunca fica sem administrador ativo: revogar o papel, desativar ou anonimizar o último é recusado pelo banco.
- Grupo desativado não recebe registro novo; o gestor do departamento precisa estar ativo.
- O cadastro aberto por convite passa a nascer desligado em instalação nova (RF-322, D-004); a instalação existente não muda.

### Segurança
- A sessão não grava direto em papéis, grupos, membros, acessos, departamentos, localizações nem nos campos de cadastro de perfis (continua só com as próprias preferências): toda escrita passa por função que confere conta ativa, MFA, lote de demonstração e papel (ADR 0036 proposta). O Auth Admin só é chamado pela fila da etapa `contas`, com a conexão dos jobs.
- `privado.usuario_ativo()` recusa a sessão iniciada antes de `perfis.sessoes_encerradas_em` (pelo claim `amr`, ou por `auth.sessions`), e falha fechada quando não sabe o início. A Prova 13 mostra que, sem esse corte, a sessão encerrada continua lendo.
- O CSV da matriz neutraliza fórmula no começo da célula.

### Migrações
- `20261211100000_cria_estrutura_e_pedidos_de_conta.sql`: tabelas `departamentos`, `localizacoes`, `convites_usuario` e `pendencias_contas` com RLS e as restritivas de MFA e de demonstração; colunas anuláveis `perfis.departamento_id`, `localizacao_id` e `sessoes_encerradas_em` (fora do grant de update da sessão); regras com porta TypeScript em `privado`; gatilhos de guarda (gestor sem ciclo, último administrador, hierarquia do grupo, gestor do departamento, grupo ativo no registro novo). O padrão de `instalacao.convites_ativos` passa a `false`; a linha existente não muda. Aditiva e idempotente.
- `20261211100100_cria_rpcs_de_pessoas_e_grupos.sql`: as RPCs públicas da spec 0011 e as funções de `privado` da etapa `contas`; `privado.motivos_de_acesso` (nova) com os treze motivos do "por que vê", inclusive `aprovador`. Os `delete from` estão nos corpos das funções (membros, papéis, acessos e itens sensíveis trocados; sessões em `auth.sessions`), não rodam na migração. Aditiva.
- `20261211100200_corta_sessoes_encerradas.sql`: `privado.inicio_da_sessao()` nova e `privado.usuario_ativo()` recriada com a mesma assinatura. Aditiva.

### Testes
- 60 arquivos e 936 testes unitários; `lib/dominio/**` a 100%. Ensaio do banco com 39 migrações e 1579 verificações (130 de `qa/banco/administracao.sql`). Prova 13 nova. O ensaio ganhou o stub de `auth.sessions`.

## [0.9.0] - 2026-12-10

### Adicionado
- Base de conhecimento no servidor, ainda sem tela (spec 0010): criar o artigo em rascunho com o número KB, editar com trava (o publicado ganha a próxima versão e os leitores continuam na publicada), publicar, arquivar (terminal) e duplicar como rascunho; versões imutáveis, comparação linha a linha e restauração como versão nova; visibilidade interna, por portal ou pública, com a confirmação do público gravada na trilha; categorias em dois níveis com ordem, ícone, grupo dono e portais; artigo de erro conhecido gerado a partir do problema, um publicado por problema, e aviso ao autor quando o problema fecha; busca e sugestão pelo texto completo, só no que a pessoa pode ler, com o erro conhecido do mesmo serviço primeiro; vínculo do artigo com incidente, item de requisição e problema, com "usado na resolução". Casos de uso em `lib/casos-de-uso/conhecimento/` e Server Actions em `app/_acoes/conhecimento.ts`.
- O corpo do artigo é Markdown e sai em HTML montado no servidor, com tudo escapado: HTML gravado não vale, links só `https`, `http` e `mailto`. Nenhuma biblioteca nova.

### Mudado
- A nota pública que cita um artigo que o solicitante ou o beneficiário não abriria é recusada: "Este artigo é interno e o solicitante não poderá abri-lo".
- Publica e edita artigo quem atende a base de conhecimento pelo grupo da categoria (RF-327) e o administrador; tornar público e publicar o erro conhecido ficam com o coordenador (spec 0010, seção 8).

### Segurança
- A sessão não grava mais direto nas tabelas da base de conhecimento: toda escrita passa por função que confere conta ativa, MFA, lote de demonstração e permissão (ADR 0035 proposta).
- A leitura de artigos pela sessão confere a visibilidade e o portal em toda consulta; a Prova 12 mostra que, sem esse filtro, o artigo interno e o de portal restrito vazam.

### Migrações
- `20261210100000_cria_base_de_conhecimento.sql`: colunas novas em `artigos` (slug, resumo, palavras-chave, serviço, sintomas, causa, contorno, versão, versão publicada, revisão, arquivamento, duplicação, revisão pedida, vetor de busca) e em `categorias_conhecimento` (ordem, ícone, grupo dono), todas anuláveis ou com padrão; tabelas `categorias_conhecimento_portais`, `versoes_artigo`, `rascunhos_artigo` e `vinculos_artigo` com RLS e as restritivas de MFA e de demonstração; funções de acesso e gatilhos de guarda. Linhas antigas recebem o slug pelo número. Aditiva e idempotente.
- `20261210100100_protege_leitura_de_artigos.sql`: `artigos_select` recriada (os bastidores seguem o grupo da categoria) e leitura por coluna (`problema_id`, `autor_id` e as colunas de bastidor saem do grant da sessão; o atendente lê por `ler_artigo`). A política do anônimo não muda. Nenhum código anterior lê artigos.
- `20261210100200_cria_rpcs_de_conhecimento.sql`: vinte RPCs públicas e o gatilho do aviso ao autor quando o problema fecha. Os `delete from` estão nos corpos das funções (troca dos portais de um artigo e de uma categoria), não rodam na migração: o aviso de "migração destrutiva" do `scan-doc-sync.sh` é falso positivo. Aditiva.

### Testes
- 56 arquivos e 858 testes unitários; `lib/dominio/**` a 100%. Ensaio do banco com 36 migrações e 1449 verificações (139 de `qa/banco/conhecimento.sql`). Prova 12 nova. A fixture de `qa/banco/problemas-e-mudancas.sql` que publica o erro conhecido passa a gravar a categoria, que a publicação exige.

## [0.8.0] - 2026-12-10

### Adicionado
- Problemas no servidor, ainda sem tela (spec 0009): registrar o PRB proativo ou a partir de um ou vários incidentes (copiando título, descrição, serviço e categoria do primeiro e vinculando cada um), análise com causa raiz, método, contorno e solução definitiva, erro conhecido como vínculo com o artigo publicado, resolução que resolve os incidentes escolhidos que a pessoa pode atender e deixa a sugestão nos de outro grupo, e fechamento depois de 10 dias úteis de observação ou com justificativa. Casos de uso em `lib/casos-de-uso/problemas/` e Server Actions em `app/_acoes/problemas.ts`.
- Mudanças no servidor, ainda sem tela (spec 0009): padrão, normal e emergencial; questionário de risco de cinco perguntas com faixas, elevação pelo gestor só para cima; aprovação pelo plano fixo (dono do serviço, gestores de mudança e CAB por maioria), sem quem pediu nem o responsável; janela de até 72 horas, conflito por serviço e janela com a justificativa "ciente do conflito", congelamento com aviso na emergencial e exceção pelo gestor, antecedência de 3 dias úteis, reprogramação; implementação de 15 minutos antes do início até o fim da janela, reversão, resultado com lições e revisão pós-implementação da emergencial; CTASK que abrem por fase; aviso na CHG que causou um incidente. Modelos de mudança padrão com pré-aprovação auditada, duração máxima e suspensão automática depois de duas falhas em 90 dias; calendário de mudanças com conflitos e congelamentos. Casos de uso em `lib/casos-de-uso/mudancas/` e Server Actions em `app/_acoes/mudancas.ts`.

### Mudado
- A mudança normal só chega a `agendada` quando o conjunto de aprovações corrente termina aprovado; rejeitada, volta ao rascunho com o motivo em nota privada.
- A CTASK de implementação, teste e revisão nasce `pendente` e abre quando a mudança chega à fase; a de planejamento nasce aberta.

### Segurança
- As guardas de problema e de mudança valem também para quem grava direto pela Data API: gatilhos no banco recusam o avanço sem os dados exigidos, a mudança encerrada, o tipo e o modelo trocados e as colunas protegidas (risco, resultado, revisão, exceção, janela aprovada).
- As ações do gestor de mudanças (elevar risco, exceção ao congelamento, revisão, modelos, congelamentos) conferem papel, conta ativa e MFA na própria RPC (ADR 0034 proposta); reverter e registrar o resultado, o responsável ou o gestor.

### Migrações
- `20261209100000_cria_problemas_e_mudancas.sql`: colunas novas em `problemas` e `mudancas`; tabelas `modelos_mudanca`, `tarefas_modelo_mudanca`, `servicos_mudanca`, `congelamentos_mudanca` e `servicos_congelamento`, com RLS e as restritivas de MFA e de demonstração; políticas de insert e update de `problemas` e `mudancas` e grants por coluna; funções de regra em `privado`; 22 RPCs públicas. Os `delete from` estão nos corpos das funções (serviços afetados e tarefas do modelo trocados), não rodam na migração. Aditiva e idempotente.
- `20261209100100_protege_avanco_de_problemas_e_mudancas.sql`: gatilhos de guarda em `tarefas`, `mudancas` e `servicos_mudanca`. Aditiva.
- `20261209100200_cria_efeitos_de_problemas_e_mudancas.sql`: gatilhos de efeito (aprovações, decisão do conjunto, CTASK por fase, notas, suspensão do modelo); `criar_tarefa_filha` e `privado.envolvido_no_registro` recriadas com a mesma assinatura. Aditiva.

## [0.7.0] - 2026-12-06

### Adicionado
- LGPD no servidor, ainda sem tela (spec 0008): política de retenção por categoria de dado, com prazo padrão, limites fixos e finalidade; base legal por finalidade, proposta de fábrica e confirmada pelo administrador; anonimização de quem saiu, pelo administrador (com confirmação pelo e-mail e motivo) ou pela retenção, trocando o nome por "Pessoa anonimizada XXXX" e mantendo registros, SLA e relatórios; anonimização do registro fechado há mais que o prazo, sem notas, anexos nem pessoas; exportação dos próprios dados em JSON (`meus-dados-AAAA-MM-DD.json`), só do titular, sem nota privada e sem dado de terceiro; pedidos de correção e de eliminação com prazo de 15 dias e fila para o administrador. Casos de uso em `lib/casos-de-uso/lgpd/` e Server Actions em `app/_acoes/meus-dados.ts` e `app/_acoes/privacidade.ts`.
- Etapa `retencao` no tique: uma vez por dia, depois das 03:15 no fuso da instalação, apaga em lotes o que venceu (só linhas já processadas), anonimiza registros e perfis vencidos, sinaliza as partições de auditoria vencidas e grava a execução em `execucoes_job`. Repete o lote só enquanto a chamada anterior andou e cabe em 30 s; o que sobra fica para o dia seguinte.

### Segurança
- A trilha de auditoria continua imutável: linha nova de registro ou perfil anonimizado guarda só as colunas alteradas, sem os valores; a linha antiga fica até a partição vencer e é lida com a máscara do pseudônimo (ADR 0033 proposta).
- Exportação limitada a 3 por pessoa em 24 horas, contada no banco, também para quem chama a RPC direto.
- O pedido do titular entra só pela RPC, com o prazo definido no banco: o insert direto em `solicitacoes_titular` foi revogado da sessão.

### Migrações
- `20261208100000_cria_politicas_de_retencao_e_lgpd.sql`: tabelas `finalidades_tratamento`, `politicas_retencao` e `pendencias_lgpd_externas` com RLS e restritivas de MFA e de demonstração; `tarefas.anonimizado_em`; `solicitacoes_titular.campos` e `resposta`; gatilho que propaga as colunas antigas `instalacao.retencao_*` para a política (R10); revoga o insert direto de `solicitacoes_titular`. Aditiva e idempotente.
- `20261208100100_redige_auditoria_anonimizada.sql`: `privado.registrar_auditoria` recriada com a mesma assinatura, com a redação de registro e perfil anonimizados e a chave das tabelas novas. Nenhuma linha existente muda.
- `20261208100200_cria_anonimizacao_e_retencao.sql`: funções de corte, pseudônimo, máscara, anonimização, retenção e pendências em `privado`; RPCs `alterar_politica_retencao`, `registrar_base_legal`, `pedir_direito_titular`, `fila_pedidos_titular`, `atender_pedido_titular` e `anonimizar_titular`; `privado.validar_respostas_item` recriada com a mesma assinatura. Os `delete from` estão nos corpos das funções (expurgo por prazo), não rodam na migração. Aditiva.
- `20261208100300_cria_exportacao_do_titular.sql`: `public.exportar_meus_dados`. Aditiva.

## [0.6.0] - 2026-12-06

### Adicionado
- Catálogo, carrinho, pedidos e aprovações no servidor, ainda sem tela (spec 0007): ler o portal pelo slug (inclusive como anônimo, com redirecionamento do slug antigo) e o formulário vigente do item; acrescentar, alterar e remover linhas do carrinho; resumo com disponibilidade e prazo típico em dias úteis; enviar o pedido com chave de idempotência e comentário; aprovar ou rejeitar; delegar aprovações por escopo; cancelar o próprio item ou o pedido inteiro; pedir cancelamento por comentário; informar que não foi atendido. Casos de uso em `lib/casos-de-uso/catalogo/` e Server Actions em `app/_acoes/catalogo.ts`.
- Formulário dinâmico validado igual no servidor e no banco: variáveis condicionais, obrigatoriedade condicional, descarte do que está oculto ou fora da definição, tipos e limites, com o erro de cada campo em português.
- Item "por pessoa": uma linha com até 25 pessoas vira um item de pedido por pessoa, cada um com as aprovações do próprio gestor.
- Tarefas do modelo do item: etapas sequenciais e paralelas, obrigatórias e opcionais; o item conclui, ou fica não concluído, quando as tarefas terminam.

### Mudado
- O carrinho aceita até 20 linhas ou 50 itens; acima disso o banco recusa a gravação e o envio: "O carrinho aceita até 20 linhas ou 50 itens. Envie este pedido e comece outro."
- Linha indisponível (item despublicado, sem permissão, pessoa inativa ou fora do público do item) fica no carrinho e é pulada no envio; formulário inválido aborta o envio inteiro, com a linha e o campo.
- Quem pede e quem recebe nunca aprovam o próprio pedido: a aprovação vai para o substituto da regra RN-415, com a observação do motivo.
- Rejeitar exige motivo de pelo menos 10 caracteres, também pelo chat.
- O prazo de 5 dias úteis para reabrir (ou informar que não foi atendido) conta pelo calendário de expediente, com feriados (PEND-027).

### Migrações
- `20261207100000_cria_catalogo_carrinho_e_fluxo.sql`: colunas aditivas com padrão (`itens_catalogo.por_pessoa`, `aceita_outra_pessoa`, `quantidade_maxima`; `itens_carrinho.beneficiarios`, `atualizado_em`; `etapas_modelo_tarefas.obrigatoria`, com `grupo_id` passando a aceitar nulo; `tarefas_catalogo.obrigatoria`; `itens_requisicao.fluxo`; `requisicoes.chave_envio` e `comentario`; `delegacoes.itens_catalogo_ids` e `inclui_pendentes`), funções de validação do formulário, dias úteis e fluxo, e `public.portal_por_slug`, `formulario_do_item`, `disponibilidade_carrinho`. `public.submeter_carrinho(bigint, text)` dá lugar a `submeter_carrinho(bigint, text, uuid default null, text default null)`: a chamada antiga, com dois argumentos, continua funcionando (R10). O `delete from` do diff está dentro do corpo da função (limpa as linhas enviadas), não é migração destrutiva.
- `20261207100100_limita_carrinho.sql`: gatilho `trg_itens_carrinho_limite`. Aditiva.
- `20261207100200_cria_efeitos_de_aprovacao_e_tarefas.sql`: gatilhos de efeito da decisão, avanço das tarefas, cancelamento abaixo do item e prazo de reabertura; `decidir_aprovacao` e `decidir_aprovacao_pelo_chat` recriadas com a mesma assinatura; `criar_delegacao`, `minhas_aprovacoes`, `cancelar_meu_item`, `cancelar_minha_requisicao`, `informar_nao_atendido`; `contexto_de_acao` ganha `dias_uteis_desde_termino`. Aditiva.

## [0.5.1] - 2026-12-06

### Segurança
- Removida a função antiga de autenticação genérica das integrações, que aceitava o token de um webhook como chave da API. A API e o webhook já usavam as funções por tipo.

### Corrigido
- Entrega de webhook que ficava em `processando` (origem suspensa no meio, função interrompida) agora vira `erro` com o motivo depois de 15 minutos, pelo tique, e conta em `execucoes_job` na etapa `entregas_presas`. Ela não é reprocessada: a origem precisa reenviar, e a deduplicação evita incidente duplicado.

### Migrações
- `20261206150000_remove_autenticacao_generica_da_integracao.sql` (spec 0006): revoga e remove `public.integracao_autenticar(text, text)`. Idempotente; nenhuma tabela, coluna ou política muda.
- `20261206160000_fecha_entregas_presas.sql` (spec 0006): função `privado.fechar_entregas_presas(idade_seg, lote)`, idade mínima de 600 s. Aditiva e idempotente; execute só para o dono.

## [0.5.0] - 2026-12-06

### Adicionado
- API REST pública v1 (spec 0006): `POST /api/v1/incidentes`, `GET /api/v1/incidentes/{numero}`, `GET /api/v1/incidentes/{numero}/notas`, `POST /api/v1/incidentes/{numero}/notas-publicas` e `.../notas-privadas`, e `GET /api/v1/registros/{numero}/status`, com chave de API por `Authorization: Bearer`, escopos, `Idempotency-Key`, erros em `application/problem+json` e limites de 120 leituras e 60 escritas por minuto por origem.
- Webhook de entrada por origem em `POST /api/v1/webhooks/entrada/{identificador}`, com token no cabeçalho, predefinição para o Prometheus Alertmanager e payload genérico, deduplicação por chave, reabertura, correlação e resolução automática. Responde 202 com o id da entrega.
- Casos de uso prontos para a futura tela de integrações: criar origem (a credencial aparece uma única vez) e testar o mapeamento com um payload colado, sem gravar nada.

### Segurança
- A rota do tique (`POST /api/interno/tique`) passa a ter limite de taxa por IP (30 em 5 minutos), contado antes da conferência do segredo; acima dele, 429 com `Retry-After` e o mesmo corpo neutro (PEND-029).
- API e webhook: 20 credenciais recusadas em 5 minutos bloqueiam o IP com 429; credencial na query string é recusada; corpo acima de 256 KB (API) ou 1 MB (webhook) recebe 413, contado nos bytes lidos.

### Corrigido
- Execução do tique que ficava presa em `em_execucao` (função derrubada no tempo máximo, conclusão que falhou) agora é fechada como `erro` com `erro = 'abandonada'` no início da execução seguinte, depois de 6 minutos, e a contagem vai para `detalhes.abandonadas_fechadas` (PEND-029, SD-107).

### Migrações
- `20261206130000_fecha_execucoes_presas.sql`: função `privado.fechar_execucoes_presas(nome, idade_seg)`. Aditiva e idempotente; execute só para o dono.
- `20261206140000_cria_funcoes_da_api_e_dos_webhooks.sql` (spec 0006): autenticação da API e do webhook por tipo e IP, configuração da origem, operações da API e do webhook sob a RLS de `feedsm_integracao` e `public.criar_origem_integracao` para o administrador com MFA. Aditiva e idempotente; nenhuma tabela, coluna ou política alterada.

## [0.4.0] - 2026-12-06

### Adicionado
- Prazos de SLA que escalonam sozinhos: ao atingir cada marco, o aviso vai ao responsável, ao coordenador do grupo ou aos administradores, e as regras de escalonamento podem reatribuir o grupo ou subir a prioridade (spec 0005).
- Notificações no app e por e-mail a partir do histórico de atividade, para quem tem acesso ao registro: o autor da ação não é avisado, registro sensível nunca mostra o título, nota privada nunca sai por e-mail, e várias atualizações do mesmo registro em 2 minutos viram um só e-mail (P1 e aprovação saem na hora).
- Envio de e-mail pelo Resend quando `EMAIL_PROVEDOR_CHAVE_API` e `EMAIL_REMETENTE_PADRAO` estão configuradas, com novas tentativas em 1 min, 5 min, 30 min, 2 h e 6 h e sem envio duplicado. Sem as variáveis, nada sai para a rede e as mensagens esperam na fila.
- Tique dos jobs em `POST /api/interno/tique`, agendado no `vercel.json` (Vercel Schedules) a cada minuto e protegido por `CRON_SECRET`; cada execução fica registrada em `execucoes_job`. As ações de registro também despacham logo depois de gravar.

### Mudado
- `CRON_SECRET` passa a ser obrigatória em Production: cadastre no painel da Vercel antes de atualizar.

### Migrações
- `20261206120000_cria_despacho_e_agenda_de_jobs.sql` (spec 0005): funções `privado.escalonar_marco`, `privado.destinatario_pode`, `privado.reservar_eventos`, `privado.gravar_despacho`, `privado.reservar_envios`, `privado.concluir_envio`, `privado.iniciar_execucao` e `privado.concluir_execucao`; `privado.avaliar_slas` substituída com a mesma assinatura (escalonamento por marco); liga `pg_cron` se disponível e agenda `feedsm_sla` a cada minuto. Aditiva e idempotente; execute só para o dono (revogado de anon e authenticated). Nenhuma tabela nova.

## [0.3.1] - 2026-12-06

### Mudado
- Um incidente passa a ser causado por no máximo um problema (RN-021): vincular um segundo problema é recusado com a orientação de desfazer o vínculo atual antes. Um problema continua aceitando vários incidentes, e o vínculo com mudança não muda.

### Migrações
- `20261206100000_limita_problema_por_incidente.sql` (spec 0004, RN-021): gatilho `trg_vinculos_problema_unico` em `vinculos_tarefas` e a função `privado.conferir_problema_unico()`. Recusa (23514) um segundo `causado_por` do mesmo incidente para outro problema; incidente causado por mudança não entra no limite. Aditiva e idempotente; não mexe em vínculos já gravados.

## [0.3.0] - 2026-12-06

### Adicionado
- Ciclo de vida dos registros garantido pelo banco: cada tipo (incidente, item de requisição, tarefas, problema, mudança, aprovação) só nasce no estado inicial e só muda de estado pelas transições do workflow; datas de resolução e de fechamento, reaberturas e trocas de grupo são gravadas pelo próprio banco (spec 0004).
- Histórico de atividade automático: abertura, mudança de estado, atribuição (com o motivo da troca de grupo), nota pública, nota privada e vínculo geram evento na mesma gravação. Nota privada, atribuição e vínculo só aparecem para quem atende.
- Ações de registro no servidor, ainda sem tela: registrar incidente, mudar estado (com motivo de espera), atribuir grupo e responsável, criar tarefa filha, nota pública e privada, vincular registros, resolver, responder à solução, fechar e cancelar. Cada ação confere a regra antes de gravar e o banco confere de novo; registro alterado por outra pessoa no meio do caminho é recusado com aviso para recarregar.

### Migrações
- `20261205150000_cria_transicoes_e_acoes_de_registro.sql` (spec 0004): tabela `public.transicoes_estado` (leitura para logados, sem escrita), gatilhos de transição, carimbos e eventos em `tarefas`, `aprovacoes`, notas e vínculos, regras de vínculo, e `privado.registrar_violacao_sla()` substituída com a mesma assinatura. Aditiva e idempotente. Muda comportamento para quem grava direto: transição fora do workflow passa a ser recusada (23514).
- `20261205150100_cria_rpcs_de_registro.sql` (spec 0004): RPCs `contexto_de_acao`, `registrar_incidente`, `mudar_estado_registro`, `atribuir_registro`, `criar_tarefa_filha`, `adicionar_nota`, `vincular_registros`, `resolver_incidente`, `cancelar_registro`, `responder_solucao_incidente` e `cancelar_meu_incidente`, só para `authenticated`; política `tarefas_mudanca_insert`; grant de update em `motivo_cancelamento_id` e `observacao_cancelamento`. Aditiva e idempotente.

### Dependências
- `@vitest/coverage-v8` 5.1.2 (desenvolvimento): cobertura do domínio dos registros, exigida a 100% por `npm run test:cobertura` (spec 0004). Mesma versão do `vitest`, que ela exige como par.

## [0.2.0] - 2026-12-05

### Adicionado
- Limite de tentativas: 5 logins em 15 minutos por e-mail; 3 pedidos de recuperação por hora por e-mail e 20 por IP.
- Sessão renovada a cada requisição, sem deslogar quem está usando o app (spec 0003).
- Autorização no servidor: papel e lote lidos sempre do banco; sem o papel, 403 na própria página; a área de administração responde 404 a quem não é administrador e registra a tentativa.
- Segundo fator exigido para os papéis que a política da instalação define.
- Entrar, sair, sair dos outros dispositivos, recuperar acesso (sempre com a mesma resposta), redefinir senha, aceitar convite, trocar a senha no primeiro acesso e verificar o código do aplicativo autenticador, ainda sem tela.
- Limite de 300 consultas em 5 minutos por IP em `/api/saude`, com resposta 429.

### Segurança
- A troca de senha só é dada como concluída quando a senha mudou de fato: chamar o banco direto não zera mais a pendência nem conclui a instalação do primeiro administrador. O registro de login na auditoria só aceita um login com senha recente, uma vez por sessão.

### Migrações
- `20261205130000_cria_rpcs_de_autenticacao.sql` (spec 0003): coluna `perfis.troca_de_senha_pendente` (padrão `false`) e as funções `public.minha_autorizacao()`, `public.registrar_evento_de_acesso()` e `public.concluir_definicao_de_senha()`, executáveis só por `authenticated`. Aditiva e idempotente; a versão anterior do código ignora a coluna e as funções.
- `20261205140000_protege_conclusao_de_senha_e_eventos_de_acesso.sql` (spec 0003): tabela `privado.senhas_conhecidas` (só o resumo sha256 do hash, sem grant para ninguém), gatilho em `perfis` e as funções `concluir_definicao_de_senha()` e `registrar_evento_de_acesso()` substituídas com a mesma assinatura. Aditiva e idempotente.

### Configuração
- `supabase/config.jsonc`: segundo fator por aplicativo autenticador (TOTP) ligado no stack local e `/redefinir-senha` aceito como destino do link de recuperação.
- `experimental.authInterrupts` ligado em `next.config.ts`, para o 403 na própria página.

### Dependências
- `postgres` 3.4.10: driver Postgres para o contador de limite de taxa em `public.eventos_limite`, pela conexão `POSTGRES_URL` (spec 0003). A 4.x não foi adotada: a skill cita a 3, e a `v3-latest` é a linha mantida.

## [0.1.0] - 2026-12-05

### Adicionado
- Verificação de saúde em `/api/saude` para monitor externo: responde só "ok" ou "falha" (spec 0001).
- Página de manutenção: com a instalação em manutenção, toda página responde 503 com aviso e tempo de espera sugerido.
- Cabeçalhos de segurança em toda resposta e política de conteúdo (CSP) com nonce, em modo de relatório nesta versão.
- Logs estruturados com id de correlação em cada requisição, sem segredo nem dado pessoal.
- Validação do ambiente: o app não sobe sem as variáveis obrigatórias e diz quais faltam.
- Redirecionamentos 301 das rotas antigas da SD-064.

### Migrações
- Treze migrações em `supabase/migrations/`, de `20261205120000_cria_extensoes_e_esquemas.sql` a `20261205121200_cria_buckets_e_politicas_do_storage.sql`: o esquema inicial e as políticas de RLS da Fase 2, sem mudança de conteúdo (spec 0002). Criação inicial, aditiva, idempotente. As políticas vêm em migrações próprias, depois das tabelas; entre uma e outra, as tabelas ficam fechadas pela RLS.

### Configuração
- Todas as variáveis da SD-066 em `.env.example`, validadas por `lib/env.ts`.
- `FEEDSM_MANUTENCAO` (nova, fora da SD-066): `true` liga a página de manutenção.
- `supabase/config.jsonc` para o stack local do Supabase CLI 3.5.0.

### Dependências
- `next` 16.5.0, `react` e `react-dom` 19.3.1: o framework (ADR da stack).
- `@supabase/supabase-js` 2.120.0 e `@supabase/ssr` 0.12.7: cliente do Supabase com sessão por cookie.
- `zod` 4.6.7: validação do ambiente e das respostas do banco.
- `server-only` 0.0.1: impede que `lib/env.ts` e o cliente de servidor entrem no pacote do navegador.
- Desenvolvimento: `typescript` 6.0.3 (o 7 ainda não é aceito por `eslint-config-next`), `eslint` 9.39.5 (os plugins de React, import e acessibilidade ainda não aceitam o 10), `eslint-config-next` 16.5.0, `tailwindcss` e `@tailwindcss/postcss` 4.3.5, `vitest` 5.1.2, `supabase` (CLI) 3.5.0, `@types/node` 22.20.7, `@types/react` 19.3.3, `@types/react-dom` 19.3.0.
