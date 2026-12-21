# 🎧 Aba Áudio (escala do Ministério de Áudio)

A escala do áudio, que antes ficava no site separado `escala-audio`, agora fica neste app, no mesmo banco de dados.

## Quem vê o quê

| Quem | O que pode fazer |
|---|---|
| Quem **não** tem a função **Áudio** no cadastro | Não vê a aba. |
| Quem tem a função **Áudio** | Vê a escala, o calendário, as participações e a equipe. Confirma (ou desfaz) a **própria** presença. Cadastra a própria chave do WhatsApp automático. |
| **Liderança do áudio** = Admin, ou Ministro com a função Áudio | Também cria, edita e exclui escalas, envia avisos (WhatsApp/e-mail), manda o resumo no grupo e configura as notificações. |

Para colocar ou tirar alguém da equipe do áudio, marque ou desmarque a função **Áudio** no cadastro, em *Membros*.

> O Admin também precisa ter a função **Áudio** no cadastro para ver a aba.

## O que veio do site antigo

- Calendário do mês colorido (✅ confirmado, ⏳ pendente, ❌ vago).
- Próximas escalas, com Confirmar/Desfazer, 🔔 aviso e editar/excluir.
- "Agendar culto": data, culto (Quinta, Domingo Manhã, Domingo Noite, Extra), nome da escala e responsável (ou VAGO).
- Participações no mês e equipe com telefone, e-mail e WhatsApp.
- Avisos manuais: WhatsApp (abre a conversa com a mensagem pronta) e e-mail (EmailJS, se configurado; senão abre o app de e-mail), com ✓ de "já avisado".
- 📋 Resumo dos próximos 30 dias para o grupo do WhatsApp.
- Configuração: canais, e-mails em cópia, assunto, mensagem com {nome} {data} {diaSemana} {tipo} {titulo} {link}, link, EmailJS e dias dos lembretes automáticos.
- **Lembretes automáticos** todo dia às 9h17 (horário de Brasília), por e-mail, notificação no celular e **WhatsApp** (API oficial, só 2 dias antes e só para quem ligou em Meu perfil; veja [NOTIFICACOES.md](NOTIFICACOES.md#whatsapp)).

Novidades: aviso de "⚠ indisponível" quando o responsável marcou indisponibilidade na data, cartão "Sua próxima escala no áudio", lembrete no Início e selo no menu com as escalas a confirmar.

## Banco de dados (coleções novas)

| Coleção | Conteúdo |
|---|---|
| `audioSchedules` | Uma escala por documento: `date`, `tipo`, `titulo`, `responsavelId` (membro do app, ou vazio), `responsavel` (nome ou `VAGO`), `confirmado`, `avisadoWhatsEm`, `avisadoEmailEm`, marcas dos lembretes automáticos (`autoEmail7d`, `autoWhats7d`, `autoPush7d`...). |
| `audioConfig/notificacoes` | Configuração dos avisos. |
| `audioPrivate/{uid}` | Antigo: chave do CallMeBot (não é mais usada). |

## Como publicar (uma vez)

Depois de testar na versão de teste e dizer "pode publicar":

1. **Senhas do Gmail.** Os lembretes por e-mail (áudio e louvor) saem como **contato@escalasim.com.br**, por uma conta Gmail com **senha de app**. Essa conta precisa ter contato@escalasim.com.br em *Enviar e-mail como* (Gmail → Configurações → Contas e importação); se não tiver, o Gmail usa o endereço da própria conta (a mesma usada no site antigo serve; para criar uma: Conta Google → Segurança → Verificação em duas etapas → Senhas de app). No **Cloud Shell**:
   ```bash
   cd ministerio_louvor && git pull
   ```
   ```bash
   npx firebase-tools functions:secrets:set GMAIL_USER
   ```
   (digite o endereço do Gmail e Enter)
   ```bash
   npx firebase-tools functions:secrets:set GMAIL_APP_PASSWORD
   ```
   (cole a senha de app e Enter). Sem e-mail? Digite `-` nos dois: os outros canais funcionam normalmente.
2. **Funções e regras:**
   ```bash
   cd functions && npm install && cd ..
   ```
   ```bash
   npx firebase-tools deploy --only functions,firestore:rules
   ```
   No fim devem aparecer também `lembretesAudio` e `lembretesAudioAgora`.
3. **Importar a escala antiga.** No app, um Admin **com a função Áudio** abre a aba **Áudio** e toca em **Importar**. Ligue cada nome do sistema antigo a um membro do app (quem não for ligado fica só com o nome no histórico) e confirme. A importação traz escalas, confirmações, telefones que faltarem e a configuração de avisos. Pode ser repetida sem duplicar.
4. **Desligar o site antigo**, para ninguém receber lembrete em dobro:
   - no GitHub, repositório `escala-audio` → **Actions** → *notificacoes* → **⋯** → **Disable workflow**;
   - depois de conferir que está tudo certo no app, troque as regras do banco antigo (projeto `escala-audio-bola-de-neve` → Firestore → Regras) para bloquear tudo, porque hoje ele está aberto para qualquer pessoa:
     ```
     rules_version = '2';
     service cloud.firestore { match /databases/{database}/documents { match /{document=**} { allow read, write: if false; } } }
     ```
   - opcional: no site antigo, deixe só um aviso com o link do app novo.

## Testar o envio

Na aba Áudio → **Notificações** → **Simular hoje** mostra o que seria enviado hoje, sem enviar. **Enviar agora** faz o envio do dia na hora (quem já recebeu aquele lembrete não recebe de novo).

## Custos

Tudo dentro da cota gratuita do Plano Blaze: uma execução por dia e poucos documentos. O Secret Manager cobra a partir de 6 senhas; usamos 2.

## Envio pela Brevo (e-mails assinados pelo domínio)

Pelo Gmail, os e-mails falham no SPF/DKIM do escalasim.com.br e podem cair no
spam. Pela Brevo (grátis até 300 e-mails/dia) eles saem assinados pelo domínio.

1. Brevo: crie a conta, autentique o domínio escalasim.com.br (registros DKIM
   e "brevo-code" no DNS do registro.br) e gere uma chave SMTP em
   "SMTP & API". Não crie um segundo registro SPF.
2. Cloud Shell (cada comando pede o valor; cole só lá):
   npx firebase-tools functions:secrets:set GMAIL_USER          -> login SMTP (…@smtp-brevo.com)
   npx firebase-tools functions:secrets:set GMAIL_APP_PASSWORD  -> chave SMTP da Brevo
   npx firebase-tools deploy --only functions
Para voltar ao Gmail: grave de novo o Gmail e a senha de app e publique.
