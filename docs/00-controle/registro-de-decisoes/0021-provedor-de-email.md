# 0021. O FeedSM recomenda o Resend para envio e recebimento de e-mail, atrás de um adaptador `ProvedorEmail` que permite trocar de provedor por instalação

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G2) |
| **Relacionada a** | L-001, D-006, LC-03, LC-07, RN-577 a RN-579, RN-584 a RN-586, P-033, `07-integracoes/entrada-api-webhooks-email.md` seção 6.4, `10-system-design/limites-e-custos.md` 4.2, ADR 0020 |

## Contexto

O MVP envia notificações (3 mil a 30 mil por mês por instalação) e recebe e-mail para ticket com threading (D-006). A escolha comercial final (contrato e preço por instalação) segue com o Product Owner (L-001); esta ADR fixa a recomendação técnica e o adaptador. A comparação da Fase 1 recomendou provisoriamente Postmark ou SendGrid porque entregam a mensagem já analisada. O critério que mais pesa, porém, é a LC-07: a função da Vercel aceita corpo de até 4,5 MB, e o FeedSM aceita anexos de até 25 MB (P-015). Provedor que manda anexos dentro do próprio webhook estoura esse limite com qualquer e-mail grande. Conferido em 2026-12-05: o webhook de entrada do Postmark traz os anexos dentro do JSON (`Attachments` com `Content`), https://postmarkapp.com/developer/webhooks/inbound-webhook. A página de recebimento do Resend indica a obtenção do conteúdo completo e dos anexos (metadados e URLs temporárias de download) como etapa separada do aviso por webhook, ou seja, entrega por referência, https://resend.com/docs/dashboard/receiving/introduction; o formato exato do webhook e a assinatura ficaram **a verificar** nas páginas de webhook e da API de recebimento. O Amazon SES grava a mensagem bruta no S3 e avisa por SNS (entrega por referência, **a verificar** em https://docs.aws.amazon.com/ses/ (seção de recebimento de e-mail)), com esforço alto de implementação (parser MIME, IAM). Disponibilidade de recebimento do SES na região `sa-east-1` também **a verificar**.

## Decisão

1. Todo envio e recebimento passa pela interface `ProvedorEmail` em `lib/integracoes/email/`, com dois papéis: `enviar(mensagem)` devolve o identificador do provedor; `normalizarEntrada(requisicao)` autentica a chamada e devolve o objeto interno único já definido como `ProvedorEmailEntrada` no documento de entrada (remetente, destinatários, assunto, `Message-ID`, `In-Reply-To`, `References`, texto, HTML, lista de anexos por referência, resultados de SPF, DKIM e DMARC). Os dois nomes passam a ser um adaptador só, com duas operações.
2. **Recomendação padrão: Resend** para envio e recebimento, pelo motivo da LC-07 (conteúdo e anexos buscados por API depois do aviso, sem passar pelo limite de 4,5 MB da função), um único provedor e um único contrato por instalação, e preço de envio conhecido (Pro de US$ 20 por mês até 50 mil e-mails, `limites-e-custos.md` 4.2; preço de recebimento **a verificar** em https://resend.com/pricing).
3. **Alternativa suportada: Amazon SES** quando a instalação exigir região AWS escolhida (por exemplo `sa-east-1` para envio) ou custo mínimo; exige o adaptador de entrada com S3 e SNS, previsto para a Fase 2 se nenhuma instalação do MVP pedir.
4. Postmark e SendGrid ficam fora do padrão enquanto entregarem anexos dentro do webhook; podem voltar se a documentação mostrar entrega por referência.
5. O processamento da entrada segue a ADR 0020: a rota grava a entrada e responde rápido; o download dos anexos pela API do provedor e a gravação no Storage privado acontecem no processamento assíncrono, com antivírus (ADR 0022).
6. O mesmo provedor serve de SMTP próprio do Supabase Auth (P-033), se oferecer SMTP; senão, o Auth usa SMTP de outro provedor (a verificar na spec).

Itens a verificar antes da spec: formato e assinatura do webhook de recebimento do Resend, limite de tamanho de mensagem, retenção dos anexos no provedor e prazo de validade das URLs temporárias, resultados de autenticação SPF, DKIM e DMARC entregues, região de processamento e cláusulas para transferência internacional (LGPD, RN-630), preço de recebimento.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Postmark | Mensagem analisada em JSON, resposta sem citação já recortada | Anexos dentro do JSON estouram 4,5 MB (LC-07); autenticação do webhook a verificar | Limite da função decide |
| SendGrid Inbound Parse | Mensagem analisada | Anexos no `multipart/form-data` do próprio POST (**a verificar** em https://www.twilio.com/docs/sendgrid (seção Inbound Parse)); plano necessário a verificar | Mesmo motivo |
| Amazon SES | Região escolhida, menor custo por mensagem, entrega por referência | MIME bruto, S3, SNS e IAM por instalação | Esforço alto no MVP; fica como alternativa |
| Provedores diferentes para envio e entrada | Melhor de cada um | Dois contratos, dois segredos, dois painéis por instalação | Contraria a simplicidade por instalação (D-024) |

## Consequências

- **Melhora:** anexos de até 25 MB por e-mail sem estourar a função; troca de provedor por instalação sem tocar em RN-577 a RN-579.
- **Custa:** cerca de US$ 20 por mês por instalação no cenário recomendado (preços **a verificar** na data do contrato); dependência de um provedor com recebimento mais recente que o envio, cuja maturidade precisa de prova de conceito.
- **Passa a ser obrigatório:** prova de conceito de recebimento com anexo de 20 MB antes da spec de e-mail; teste de contrato do adaptador com um provedor falso; o Product Owner registra a escolha comercial final no fechamento de L-001.
