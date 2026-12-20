# Pagamentos com cartão (Asaas)

Assinatura mensal no cartão de crédito, cobrada automaticamente pelo Asaas.

## Como funciona
1. Admin abre **Plano** → **Assinar com cartão**, escolhe a faixa e informa nome, CPF/CNPJ e e-mail de quem paga.
2. A função `assinaturaCriar` cria o cliente e a assinatura mensal no Asaas e devolve o link da 1ª fatura.
   O cartão é digitado na página do Asaas (o Escala Sim nunca vê o número).
3. O Asaas avisa a função `asaasWebhook` a cada pagamento. Ela grava em `igrejas/{id}`:
   - `plano = { status: "ativa", limite, ativaAte }`. `ativaAte` = próximo vencimento + 5 dias de folga.
     Se o pagamento seguinte não vier, o plano volta sozinho para o grátis (até 5) depois dessa data.
   - `assinatura = { status: pendente | ativa | atrasada | cancelada, limite, valor, faturaUrl, proximoVencimento }`.
4. **Trocar faixa** (`assinaturaAlterar`): o limite muda na hora; o valor novo vale a partir da próxima cobrança.
5. **Cancelar** (`assinaturaCancelar`): sem novas cobranças; o período pago vale até `ativaAte`.
6. Estorno ou chargeback: o período pago termina na hora.

Dados do pagador e ids do Asaas ficam em `pagamentos/{igrejaId}` e `asaasAssinaturas/{id}`.
Só o servidor lê essas coleções (as regras bloqueiam o app).
Planos ativados à mão no Painel do dono não têm `ativaAte` e valem até alguém mudar.

## Secrets
    npx firebase-tools functions:secrets:set ASAAS_API_KEY        # $aact_hmlg_... (Sandbox) ou $aact_prod_... (real)
    npx firebase-tools functions:secrets:set ASAAS_WEBHOOK_TOKEN  # senha do webhook (openssl rand -hex 24)

O endereço da API sai do prefixo da chave (Sandbox ou produção).

## Webhook no Asaas
Integrações → Webhooks → Adicionar:
- URL: `https://southamerica-east1-ministerio-louvor-11289.cloudfunctions.net/asaasWebhook`
- Token de autenticação: o mesmo valor de `ASAAS_WEBHOOK_TOKEN`
- Versão da API v3, fila de sincronização ativa
- Eventos: todos de **Cobranças** e de **Assinaturas**

## Enquanto estiver no Sandbox
- Com a chave `$aact_hmlg_`, só quem está em `plataforma/config.admins` consegue assinar (o servidor recusa os demais).
- No app, o botão do cartão só aparece para o dono (`CARTAO_ABERTO = false` em app.js).

## Para valer de verdade
1. Conta real aprovada no Asaas: gerar a chave de produção (sem permissão de saque).
2. `functions:secrets:set ASAAS_API_KEY` com a chave `$aact_prod_...` e criar o webhook igual na conta real.
3. `CARTAO_ABERTO = true` em app.js (passar pelo dev e publicar).
4. `npx firebase-tools deploy --only functions`.
