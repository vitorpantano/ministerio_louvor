# 🔔 Notificações no celular: configuração

O app envia dois tipos de notificação:

- **Chat da escala:** quando alguém escreve no chat, **os outros membros escalados** recebem a mensagem. Quem enviou não recebe.
- **Lembretes:** todo dia às **9h** (horário de Brasília), quem está escalado daqui a **7 dias**, **3 dias** ou **1 dia** recebe um aviso com o nome da escala, a data, o horário e a própria função.

Ao tocar na notificação, o app abre direto na escala.

Quem faz o envio são as **Cloud Functions** da pasta `functions/`. Elas só funcionam no **Plano Blaze**. Siga os passos abaixo **na ordem**.

---

## 1) Ativar o Plano Blaze (cadastrar o cartão)

> O cadastro do cartão é feito por você, direto no site do Google. Nunca envie dados do cartão para ninguém.

1. Abra o <https://console.firebase.google.com> e entre no projeto **ministerio-louvor-11289**.
2. No canto inferior esquerdo, ao lado de **Spark**, clique em **Fazer upgrade**.
3. Escolha **Blaze (pagar conforme o uso)** e clique em **Continuar**.
4. Clique em **Criar uma conta do Cloud Billing**. Uma página do Google Cloud abre:
   - País: **Brasil**. Moeda: **BRL (Real)**. A moeda não pode ser trocada depois.
   - Tipo de conta: **Individual**.
   - Preencha nome, endereço e os **dados do cartão**, e confirme.
   - O Google pode fazer uma cobrança pequena de verificação, que é estornada.
5. Volte ao Firebase. A conta de faturamento recém-criada aparece selecionada. Clique em **Continuar**.
6. Na tela **Definir um orçamento**, digite **10** (R$ 10,00) e clique em **Continuar** e depois em **Comprar**.

## 2) Limite de gastos de R$ 10,00 por mês

⚠️ **Importante:** o Google **não tem um limite que trava a cobrança**. O "orçamento" funciona como um **alarme**: ele manda e-mails quando o gasto chega a 50%, 90% e 100% do valor, mas **não desliga nada sozinho**.

Se você não definiu o orçamento no passo 1.6, ou quer ajustar os alertas:

1. Abra <https://console.cloud.google.com/billing>, escolha a conta de faturamento e clique em **Orçamentos e alertas → Criar orçamento**.
2. **Nome:** `Louvor - limite mensal`. **Período:** Mensal. **Projetos:** `ministerio-louvor-11289`. Deixe marcadas as opções de descontos e créditos. Clique em **Próxima**.
3. **Tipo de orçamento:** Valor especificado. **Valor desejado:** `10` (R$). Clique em **Próxima**.
4. **Limites de alerta:** 50%, 90% e 100% (real). Marque **"Enviar alertas por e-mail para administradores e usuários de faturamento"**. Clique em **Concluir**.

**Quanto deve custar?** Pelo tamanho do ministério, **praticamente R$ 0,00**. Tudo o que o app usa tem uma cota grátis mensal bem acima do uso de uma equipe de louvor:

- **Cloud Functions:** 2 milhões de execuções por mês grátis.
- **Cloud Messaging (o envio das notificações):** sempre grátis.
- **Cloud Scheduler:** 3 tarefas grátis (o app usa 1).
- **Firestore:** 50 mil leituras por dia grátis.

O código também limita as funções a no máximo 3 cópias rodando ao mesmo tempo, com pouca memória, para não gerar surpresas.

Durante o primeiro deploy (passo 4), o Firebase pergunta sobre uma **"cleanup policy"** (apagar imagens antigas das funções). Responda **Y (sim)** e aceite o padrão de 1 dia. Assim essas imagens não ocupam espaço pago.

## 3) Gerar a chave de notificações (VAPID)

1. No Firebase Console, clique na engrenagem ⚙️ → **Configurações do projeto** → aba **Cloud Messaging**.
2. Role até **Configuração da Web → Certificados push da Web** e clique em **Gerar par de chaves**.
3. Copie a chave que aparece. É um texto longo que começa com `B…`.
4. No arquivo **`firebase-config.js`**, troque `COLE_AQUI_A_CHAVE_VAPID` pela chave:
   ```js
   export const vapidKey = "BLc3...sua-chave...";
   ```
   Essa chave é pública, como as outras do arquivo, e pode ficar no GitHub.

## 4) Publicar as funções (deploy), sem instalar nada no computador

Use o **Cloud Shell**, um terminal do Google que roda no navegador.

1. Abra <https://console.cloud.google.com>. No topo, selecione o projeto **ministerio-louvor-11289**.
2. Clique no ícone **`>_` (Ativar o Cloud Shell)**, no canto superior direito, e espere o terminal abrir.
3. Cole os comandos abaixo, um de cada vez:
   ```bash
   git clone https://github.com/vitorpantano/ministerio_louvor.git
   ```
   ```bash
   cd ministerio_louvor
   ```
   ```bash
   cd functions && npm install && cd ..
   ```
   ```bash
   npx firebase-tools login --no-localhost
   ```
   (Abra o link que aparecer, entre com a conta Google do Firebase, copie o código e cole no terminal.)
   ```bash
   npx firebase-tools deploy --only functions,firestore:rules
   ```
4. O deploy leva alguns minutos. No fim deve aparecer **"Deploy complete!"**, com as funções `notificarChat`, `lembretesEscalas` e `notificarConfirmacao` (aviso ao criador da escala quando alguém confirma presença).

> Nas próximas vezes em que as funções mudarem, abra o Cloud Shell e rode `cd ministerio_louvor && git pull`, depois só o último comando (deploy).

### Se der erro no deploy

- **Erro de região** (algo como *"...must be in the same region as the database"*): veja a região do banco em *Firestore Database* (campo **Local**). No arquivo `functions/index.js`, ajuste `const REGION = "southamerica-east1";`: use `us-central1` se o banco estiver em `nam5`, ou `europe-west1` se estiver em `eur3`. Depois rode o deploy de novo.
- **Erro de permissão do Eventarc ou de "service agent"** no **primeiro** deploy: é normal. O Google ainda está ativando os serviços. Espere uns 5 minutos e rode o mesmo comando de novo.
- **Pergunta sobre APIs** (*"enable … API?"*): responda **Y**.

## 5) Cada membro ativa no próprio celular

- **Android / computador (Chrome, Edge, Firefox):** abra o app e toque em **Ativar** no aviso do início, ou vá em **Meu perfil → Notificações → Ativar notificações**. Depois, permita as notificações quando o navegador perguntar.
- **iPhone / iPad (iOS 16.4 ou mais novo):** a Apple só permite notificações de sites **instalados na Tela de Início**:
  1. Abra o site no **Safari** e toque em **Compartilhar → Adicionar à Tela de Início**.
  2. Abra o app **pelo ícone** que foi criado.
  3. Vá em **Meu perfil → Notificações → Ativar notificações** e permita.

A ativação vale **por aparelho**. Quem usa celular e computador ativa nos dois. Ao **sair da conta**, aquele aparelho para de receber os avisos. Ao entrar de novo, volta a receber automaticamente.

## Como conferir se está funcionando

- **Firebase Console → Functions → Registros (Logs):** cada mensagem do chat gera uma linha `Chat` com o número de envios (`sent`). Todo dia às 9h aparece `Lembretes de AAAA-MM-DD: …`.
- Aparelhos que deixaram de existir (app desinstalado, permissão retirada) são removidos sozinhos da lista `pushTokens`.

---

<a id="whatsapp"></a>
## 💬 Lembretes no WhatsApp (API oficial da Meta)

**Quando sai:** um lembrete só, **2 dias antes** da escala (cada mensagem é paga, uns R$ 0,04).
E-mail e celular continuam **7, 3 e 1 dia antes**. Vale para as escalas do louvor e do áudio.

**Quem recebe:** só quem ligou **💬 Lembretes no WhatsApp** em Meu perfil (ou tocou em
Ativar no aviso do Início) e tem telefone no cadastro. Fica gravado em
`membros/{uid}.whatsLembretes = true` (com a data em `whatsLembretesEm`). Esse aceite é
exigido pela Meta e pela LGPD.

**Quem envia:** um número só, o do Escala Sim, para todos os ministérios. Esse chip
**não pode ter WhatsApp instalado** (nem o comum, nem o Business).

Desde a versão 2.2.0 a opção aparece para todos. Para esconder de novo, mostrando só ao dono da plataforma,
use `WHATS_ABERTO = false` em `app.js`. Número oficial: +55 15 99854-4264.

### Passo a passo (uma vez só)

1. **Conta de negócios:** em business.facebook.com, crie o portfólio empresarial "Escala Sim".
2. **App:** em developers.facebook.com → Meus apps → Criar app → tipo **Empresa** →
   adicione o produto **WhatsApp** e ligue ao portfólio.
3. **Número:** em WhatsApp → Configuração da API → **Adicionar número de telefone**.
   Nome de exibição: **Escala Sim**. Confirme com o código por SMS do chip.
4. **Pagamento:** no Gerenciador do WhatsApp, cadastre o cartão (cobrança por mensagem).
5. **Modelo de mensagem:** no Gerenciador do WhatsApp → Modelos de mensagem → Criar:
   - Categoria: **Utilidade** · Nome: `lembrete_escala` · Idioma: **Português (BR)**
   - Corpo (copie igual):

     ```
     Olá, {{1}}! 🎶

     Este é o lembrete da sua escala no ministério {{2}}.

     🎤 Escala: {{3}}
     🗓️ Data: {{4}}
     🎸 Sua função: {{5}}

     Veja os detalhes e confirme sua presença no app: {{6}}

     Mensagem automática do Escala Sim. Para não receber mais, desative em Meu perfil no app.
     ```
   - Exemplos pedidos pela Meta: `Ana` · `Louvor Monte Sião` · `Culto de Domingo` ·
     `domingo, 28/12 às 19:00` · `Vocal` · `https://app.escalasim.com.br/`
6. **Token permanente:** em business.facebook.com → Configurações → Usuários do sistema →
   crie um usuário (Admin), dê acesso ao app e ao WhatsApp e gere um token com as permissões
   `whatsapp_business_messaging` e `whatsapp_business_management`, **sem validade**.
7. **Guardar no Firebase** (Cloud Shell; o valor é digitado só lá, nunca em chat):

   ```bash
   cd ~/ministerio_louvor && git pull
   npx firebase-tools functions:secrets:set WHATSAPP_TOKEN
   npx firebase-tools functions:secrets:set WHATSAPP_PHONE_ID
   npx firebase-tools deploy --only functions
   ```
   `WHATSAPP_PHONE_ID` é o **ID do número de telefone** (aparece em Configuração da API;
   não é o número em si).

> **Antes disso:** as funções já pedem esses dois segredos. Se precisar publicar as
> funções antes de o número ficar pronto, grave `-` nos dois (`secrets:set` e digite `-`).
> Com `-`, nada é enviado pelo WhatsApp e o resto funciona normalmente.

**Limite sem CNPJ:** sem verificar a empresa na Meta, o número manda para até ~250 pessoas
diferentes por dia. Quando tiver CNPJ, faça a verificação (Central de Segurança do portfólio).

**Conferir:** Firebase Console → Functions → `lembretesEscalas` → Registros: a linha
"Lembretes de ..." mostra quantos WhatsApp saíram e as falhas.
