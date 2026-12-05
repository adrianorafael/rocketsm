# 0022. Anexos ficam em quarentena até a varredura por um serviço de API externo, chamado de forma assíncrona atrás de um adaptador `VerificadorAntivirus`

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G2) |
| **Relacionada a** | L-002, P-015, CTRL-015, AM-014, LC-05, LC-16, RNF-021, `05-dados/esquema-sql-inicial.sql` (`anexos.verificacao`), ADR 0020, ADR 0021 |

## Contexto

Anexos chegam pelo upload direto do navegador ao bucket privado (sem passar pela função, LC-05) e pelo e-mail de entrada (ADR 0021), com até 25 MB por arquivo. A coluna `anexos.verificacao` já existe com `pendente`, `limpo`, `infectado` e `erro`. A arquitetura é serverless: função da Vercel com até 2 GB de memória no padrão e pacote de até 250 MB, sem processo residente. O ClamAV precisa de banco de assinaturas carregado em memória (centenas de MB, atualizado várias vezes por dia), o que não combina com função efêmera. A Vercel tem Daemons (processos de longa duração a partir de um Dockerfile, skill `vercel:daemons`), cujo preço e situação no plano Pro ficam **a verificar** em https://vercel.com/docs.

## Decisão

1. **Política de quarentena (independe do provedor):** todo anexo nasce `pendente`. Enquanto não for `limpo`, ninguém baixa o arquivo: a geração de URL assinada recusa (CTRL-015), a tela mostra "Em verificação" e o e-mail nunca leva link de anexo (RN-586). `infectado`: o objeto é movido para o caminho `quarentena/` do bucket (ou apagado, se o provedor não permitir mover), a linha mantém nome e hash, o autor e o grupo recebem aviso, e a auditoria registra o evento. `erro`: nova tentativa pelo tique (1, 5, 30 min, 2 h); depois de 4 falhas fica `erro` com alerta técnico, e o download continua bloqueado, salvo liberação manual do administrador com motivo (auditada). Falha do provedor não impede abrir, atender e fechar registros (RNF-021).
2. **Mecanismo:** etapa `antivirus` do tique e `after()` da confirmação do upload (ADR 0020). A função gera uma URL assinada curta do objeto e a envia ao serviço de varredura por URL, quando o serviço aceitar; senão, transmite o arquivo em fluxo (até 25 MB) sem gravá-lo em disco. O resultado e o `sha256` são gravados na linha. Mesmo `sha256` já verificado como `limpo` nas últimas 24 h dispensa nova varredura.
3. **Provedor recomendado:** um serviço de API de varredura comercial com contrato de operador de dados (LGPD), sem compartilhar o arquivo com terceiros e com retenção zero do conteúdo. Candidatos a comparar na spec, todos com funcionalidades e preços **a verificar**: Cloudmersive Virus Scan API, AttachmentScanner e Verisys Antivirus API. Serviços que compartilham amostras com a comunidade são proibidos (o VirusTotal é o exemplo citado; a política de compartilhamento dos arquivos enviados fica **a verificar** em https://docs.virustotal.com (termos e privacidade)), porque o anexo pode conter dado pessoal.
4. **Alternativa por instalação:** ClamAV próprio em contêiner (Vercel Daemons ou outro provedor de contêiner) atrás do mesmo adaptador, para cliente que não aceite enviar arquivo a terceiro. Fica para a Fase 2, sob demanda.
5. **Demonstração:** com dados fictícios (P-008), a instalação de demonstração pode desligar o antivírus pela variável `FEEDSM_ANTIVIRUS=desligado`, recusada por `lib/env.ts` fora da instalação de demonstração; nesse modo o anexo vira `limpo` com o evento "verificação desligada". Piloto e produção com dado real exigem antivírus ativo ou risco aceito por escrito no checklist de go-live.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| ClamAV dentro da função da Vercel | Sem terceiro | Assinaturas grandes (tamanho atual **a verificar** em https://docs.clamav.net) e atualização frequente; partida a frio lenta; possível choque com o limite de pacote da função | Não combina com função efêmera |
| ClamAV em contêiner residente (Daemons ou outro) | Sem envio do arquivo a terceiro; custo fixo previsível | Um contêiner por instalação para operar, atualizar e monitorar; preço a verificar | Peso operacional alto para o porte D-003; alternativa da Fase 2 |
| Varredura no provedor de nuvem do bucket (por exemplo, proteção contra malware de bucket S3) | Gerenciado | O Storage do Supabase não oferece isso nativamente (a verificar); exigiria copiar para outro provedor | Duplica armazenamento e dado pessoal |
| Sem antivírus, só lista de tipos e verificação pelos bytes | Simples | Não detecta macro maliciosa em documento permitido | Contraria P-015 e CTRL-015 em N3 |
| Varredura síncrona no upload | Resultado imediato | Upload vai direto ao Storage; bloquear a tela por até dezenas de segundos piora a experiência | Assíncrono com estado visível atende |

## Consequências

- **Melhora:** nenhum arquivo é servido antes da varredura; o provedor pode ser trocado por instalação; a instalação sem antivírus fica explícita no checklist.
- **Custa:** preço por varredura ou por plano mensal (**a verificar**; estimativa de 160 a 1.600 arquivos por mês por instalação, `limites-e-custos.md` 4.1); alguns segundos a minutos até o anexo ficar disponível; contrato de operador com o provedor.
- **Passa a ser obrigatório:** teste com o arquivo de teste EICAR em integração (provedor real no preview, falso no local); teste de que URL assinada de anexo `pendente` ou `infectado` é recusada; escolha do provedor registrada na spec de anexos com preço conferido na data.
