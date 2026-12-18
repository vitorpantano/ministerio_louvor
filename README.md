# 🎤 Ministério de Louvor · Bola de Neve Sorocaba

Sistema web (PWA-like, mobile-first) para gerenciar **escalas**, **repertório**, **datas indisponíveis**, **metrônomo** e **relatórios** do Ministério de Louvor.

- **Frontend:** HTML5 + JavaScript ES Modules (sem build) + Tailwind CSS (CDN)
- **Backend:** Firebase Authentication (e-mail/senha) + Cloud Firestore (SDK modular v10)
- **Hospedagem:** GitHub Pages (100% estático)

---

## 📁 Estrutura de arquivos

```
ministerio_louvor/
├── index.html          # Shell HTML, Tailwind CDN + tema, hosts de toasts e metrônomo
├── styles.css          # Animações, safe-area (iPhone), metrônomo, impressão
├── firebase-config.js  # Credenciais do Firebase + inicialização (app, auth, db)
├── metronome.js        # Motor Web Audio API (lookahead scheduler + Worker) e painel de UI
├── app.js              # SPA: auth, RBAC, roteador, telas, formulários, relatórios
├── firestore.rules     # Regras de segurança (RBAC + regra do primeiro Admin)
├── push.js             # Ativar/desativar notificações no aparelho (Firebase Cloud Messaging)
├── sw.js               # Service Worker: mostra as notificações e abre a escala ao tocar
├── functions/          # Cloud Functions: notificações do chat, lembretes 7/3/1 dia e lembretes do áudio
├── firebase.json / .firebaserc  # Configuração do deploy (firebase-tools)
├── NOTIFICACOES.md     # Passo a passo: Plano Blaze, limite de gastos, chave VAPID e deploy
├── AUDIO.md            # Aba Áudio: permissões, importação do site antigo e lembretes por e-mail/WhatsApp
├── demo/               # Modo demonstração: Firebase simulado em memória + dados fictícios (data.js)
├── dev/                # VERSÃO DE TESTE (…/ministerio_louvor/dev/): sempre com dados fictícios
├── ferramentas/dev.py  # Atualiza a versão de teste e publica o que foi aprovado (ver DESENVOLVIMENTO.md)
├── assets/
│   ├── icon-512.png / icon-192.png / favicon-64.png / apple-touch-icon.png  # ícone do sistema
├── manifest.webmanifest  # nome/ícone ao "Adicionar à tela inicial"
└── README.md
```

## 🗄️ Modelagem do Firestore

| Coleção | Documento | Campos |
|---|---|---|
| `users` | `{uid}` (mesmo uid do Auth) | `name`, `email`, `phone`, `birthday` (`YYYY-MM-DD`), `role` (`admin` \| `ministro` \| `user`), `status` (`pending` \| `approved` \| `rejected`; sem o campo = aprovado), `approvedBy`/`approvedAt`, `functions` (array: `Ministro`, `Vocalista`, `Backing vocal`, `Violão`, `Guitarra`, `Baixo`, `Teclado`, `Bateria`, `Cajon`, `Áudio`), `active` (bool), `createdAt` |
| `songs` | auto-id | `title`, `artist`, `key` (tom padrão), `bpm` (number), `cifraUrl`, `youtubeUrl`, `extraUrl` + `extraLabel` (link adicional e seu nome), `tags` (array: `Celebração`, `Adoração`, `Abertura`, `Ceia`, `Oferta`…), `createdBy`, `createdByName`, `createdAt`, `updatedAt` |
| `schedules/{id}/messages` | auto-id | **Chat da escala**: `text` (até 1000 caracteres), `uid`, `name`, `createdAt`, `clientAt`. A escala guarda o resumo `messageCount`, `lastMessageAt`, `lastMessageBy`, `lastMessageName` (contador e aviso de mensagens novas). |
| `invites` | e-mail (minúsculo) | Recadastro de um e-mail que já tinha login: `name`, `email`, `phone`, `birthday`, `functions`, `role`, `createdBy`. É apagado quando o membro entra pela primeira vez. |
| `schedules` | auto-id | `title`, `date` (`YYYY-MM-DD`), `time` (`HH:mm`), `notes`, `participants` (array de `{uid, name, function}`), `participantIds` (array de uid, p/ filtro "Minhas escalas"), `songs` (array ordenado de `{songId, title, artist, key, bpm, cifraUrl, order}`; tom/BPM específicos da escala), `roteiro` (texto exibido como **Comentários**), `confirmations` (mapa `{uid: Timestamp}` de quem **confirmou presença**; quem criou a escala conta como confirmado), `createdBy`, `createdByName`, `createdAt`, `updatedAt`, `updatedBy`, `updatedByName` |
| `unavailability` | auto-id | `userId`, `userName`, `start` (`YYYY-MM-DD`), `end` (`YYYY-MM-DD`; o calendário grava um dia por documento), `createdBy`, `createdAt` |
| `events` | auto-id | `title`, `type` (`Culto`, `Evento`, `Ensaio`, `Conferência`, `Reunião`, `Outro`), `date`, `time`, `endTime`, `location`, `description`, `seriesId` (eventos semanais), `createdBy`, `createdByName`, `createdAt` |
| `pushTokens` | token do aparelho | `uid`, `url` (endereço do app), `device`, `updatedAt`: aparelhos que recebem notificações. Cada pessoa só grava, lê e apaga os próprios. |
| `audioSchedules` | auto | Escala do ministério de áudio (aba Áudio). Veja `AUDIO.md`. |
| `audioConfig` | `notificacoes` | Configuração dos avisos do áudio (e-mail, WhatsApp, celular). |
| `audioPrivate` | uid | Chave do CallMeBot (WhatsApp automático) de cada pessoa. |
| `meta` | `bootstrap` | `adminUid`, `createdAt`: criado **uma única vez**, junto com o primeiro usuário (Admin) |

> Datas são salvas como string `YYYY-MM-DD` para evitar problemas de fuso horário e permitir ordenação/consulta lexicográfica.
> O **histórico de músicas tocadas** é calculado automaticamente a partir de `schedules` com `date <= hoje`, sem coleção extra.

## 🔐 Perfis (RBAC)

| Ação | Admin | Ministro | User |
|---|:-:|:-:|:-:|
| Ver escalas (filtro Todas / Minhas) | ✅ | ✅ | ✅ |
| Criar escala | ✅ | ✅ | ❌ |
| Editar escala completa (data, equipe…) | ✅ qualquer | ✅ só as que criou | ❌ |
| Excluir escala | ✅ qualquer | ✅ só as que criou | ❌ |
| Confirmar a própria presença na escala | ✅ se escalado | ✅ se escalado (automático se criou) | ✅ se escalado |
| Editar músicas/comentários da escala | ✅ | ✅ se estiver escalado ou se criou a escala | ✅ só se estiver escalado |
| Cadastrar música no repertório | ✅ | ✅ | ❌ |
| Editar música do repertório | ✅ | ✅ só as que cadastrou | ❌ |
| Excluir música | ✅ | ❌ | ❌ |
| Gerenciar membros e perfis de acesso | ✅ | ❌ | ❌ |
| Suas datas indisponíveis (calendário) | ✅ (+ de qualquer membro) | ✅ | ✅ |
| Ver agenda da igreja | ✅ | ✅ | ✅ |
| Criar evento na agenda | ✅ | ✅ | ❌ |
| Editar/excluir evento | ✅ qualquer | ✅ só os que criou | ❌ |
| Aviso de conflito de datas no Início | ✅ | ✅ | ❌ |
| Ranking de escalas dos membros | ✅ | ❌ | ❌ |
| Relatórios | ✅ | ✅ | ❌ |

As permissões são aplicadas **na interface** (botões ocultos) **e no servidor** (`firestore.rules`).

### 👑 Regra do primeiro Admin
No primeiro login/cadastro, o app executa uma **transação**: se `meta/bootstrap` não existe, o perfil é criado com `role: "admin"` e `meta/bootstrap` é gravado com o `uid` dele. As regras só aceitam `role: "admin"` no auto-cadastro quando `meta/bootstrap` **ainda não existe** e passa a existir na mesma escrita (`existsAfter`/`getAfter`). Todos os cadastros seguintes entram como `user`, e o Admin promove quem quiser em **Membros → Editar**.

## ✨ Funcionalidades

- **Cadastro:** nome, telefone, **data de aniversário (obrigatória, não pode ser futura)** e **ao menos uma função no ministério (obrigatório)**, e-mail e senha. As mesmas validações valem no cadastro de membros feito pelo Admin.
- **Dashboard:** aviso de **conflitos de data** (Admin/Ministro) até serem resolvidos, próximas escalas, total no mês/ano, card da próxima escala com músicas (cifra + metrônomo), atalho para indisponibilidade, próximos eventos da agenda, aniversariantes do mês.
- **Escalas:** filtro *Todas* / *Minhas*, *Semana* / *Próximas*, busca; formulário com participantes agrupados por função e **alerta de indisponibilidade**; músicas com ordem (↑/↓), tom e BPM específicos; campo de comentários (com modelo); compartilhar no WhatsApp; **chat da escala** em tempo real (Enter envia, Shift+Enter quebra linha; links clicáveis; visível só para os membros escalados e para os Admins; quem não está na escala vê "Você não faz parte desta escala"; cada um apaga as próprias mensagens e o Admin apaga qualquer uma). Escalas com mensagens novas ganham o selo "nova" e um contador no menu Escalas. O "lido" fica salvo em cada aparelho. Ao excluir a escala, o chat é apagado junto.
- **Agenda da igreja:** calendário mensal com cultos, eventos, ensaios e reuniões (cores por tipo), eventos semanais recorrentes, escalas do louvor no calendário e botão **Criar escala** a partir de um evento.
- **Indisponibilidade:** calendário em que o membro toca nas datas para bloquear/liberar (sem motivo); Admin pode bloquear por qualquer membro; lista da equipe com filtros **Mês atual / Trimestre / Anual** e busca por membro. Se a data bloqueada já tem escala, o membro é avisado e a liderança recebe o alerta de conflito.
- **Repertório:** busca por nome/cantor, filtro por tom e classificação, link CifraClub (ou busca automática), contagem de execuções e última vez tocada.
- **Metrônomo:** Web Audio API (agendamento preciso + Web Worker), pulso visual, ±1/±5, Tap tempo, 4/4, 3/4 e 6/8, volume, mantém a tela acesa (Wake Lock) e mini-player flutuante enquanto toca.
- **Membros:** WhatsApp em 1 toque, funções múltiplas, Admin cria contas, define perfis, desativa ou exclui. A exclusão apaga o cadastro (com o e-mail), as indisponibilidades e retira o membro das escalas futuras; se ele voltar, pode se cadastrar de novo com o mesmo e-mail.
- **Relatórios:** **ranking de escalas dos membros** (Admin: total, funções, última escala, próximas e dias indisponíveis; ordenação mais/menos escalados), músicas mais tocadas, última execução, filtro por período e ministro, músicas não tocadas, histórico.
- **Áudio:** aba do ministério de áudio, visível só para quem tem a função **Áudio**. Calendário colorido, confirmação de presença, avisos por WhatsApp/e-mail, resumo para o grupo e lembretes automáticos (e-mail, WhatsApp pelo CallMeBot e celular). Detalhes em **[AUDIO.md](AUDIO.md)**.
- **Notificações no celular:** mensagens do chat para os membros escalados e lembretes **7, 3 e 1 dia** antes da escala (todo dia às 9h). Cada membro ativa em *Meu perfil → Notificações* (no iPhone, depois de *Adicionar à Tela de Início*). Configuração em **[NOTIFICACOES.md](NOTIFICACOES.md)** (requer Plano Blaze).
- **Modo demonstração:** botão *Conhecer o app* na tela de login. A pessoa escolhe entrar como Admin, Ministro ou Membro e explora o sistema com uma equipe, músicas, escalas, agenda e chat **fictícios** (datas sempre calculadas a partir de hoje). Tudo fica só naquela aba do navegador: nada é gravado no Firebase. Uma faixa no topo permite trocar de perfil, recomeçar e sair. Link direto: `https://<usuario>.github.io/<repositorio>/?demo=admin` (ou `ministro`, `user`).
- **Modo claro/escuro**, toasts de feedback e layout com bottom nav (mobile) e sidebar (desktop).

---

## 🚀 Guia rápido (5 passos)

1. **Crie o projeto Firebase:** em <https://console.firebase.google.com> → *Adicionar projeto*. Depois *Configurações do projeto → Seus apps → Web (`</>`)*, registre o app e copie o objeto `firebaseConfig` para o arquivo **`firebase-config.js`**.
2. **Ative o login:** *Authentication → Primeiros passos → Método de login → E-mail/senha → Ativar*.
3. **Crie o banco e publique as regras:** *Firestore Database → Criar banco de dados* (modo produção, região `southamerica-east1`). Na aba **Regras**, cole todo o conteúdo de **`firestore.rules`** e clique em **Publicar**.
4. **Publique no GitHub Pages:** envie os arquivos para o repositório → *Settings → Pages → Build and deployment → Source: Deploy from a branch* → escolha a branch e a pasta `/ (root)` → *Save*. A URL será `https://<usuario>.github.io/<repositorio>/`.
   Em seguida, no Firebase: *Authentication → Configurações → Domínios autorizados → Adicionar domínio* → `<usuario>.github.io`.
5. **Crie o primeiro Admin:** abra o site, clique em **Criar conta** e cadastre-se. **O primeiro usuário vira Admin automaticamente.** Depois, peça para a equipe se cadastrar (ou cadastre-os em *Membros → Novo membro*) e defina os perfis *Ministro*/*User* e as funções de cada um.
6. **Aprovação de novos cadastros:** quem se cadastra pela tela **Criar conta** entra como *pendente* e não vê nenhum dado até um Admin aprovar. O Admin vê o aviso na tela de início e o contador no menu Membros, escolhe o perfil (Admin, Ministro ou User) e clica em **Aprovar** ou **Recusar**. Membros cadastrados pelo próprio Admin, ou recadastrados por convite, já entram aprovados. Quem já usava o sistema antes desta regra continua aprovado.

### Dicas
- Para testar localmente: `python3 -m http.server 8080` na pasta do projeto e acesse `http://localhost:8080` (ES Modules não funcionam via `file://`).
- Se precisar refazer o bootstrap do Admin, apague o documento `meta/bootstrap` pelo Console do Firebase (só o Console consegue, as regras bloqueiam).
- **Ícone e cores:** o ícone do sistema fica em `assets/` (aba do navegador, login, menu e tela inicial do celular). Tema claro com fundo `#efe6de` e tema escuro com fundo `#282828` (paleta `slate` redefinida em `index.html`).
- **Excluir membro × mesmo e-mail:** o navegador não consegue apagar a conta de login (Firebase Authentication) de outra pessoa, então o login antigo continua existindo, mas sem nenhum dado no banco. Para voltar com o mesmo e-mail:
  - **Admin em Membros → Novo membro:** o sistema detecta o login antigo, grava um recadastro em `invites` e envia ao e-mail um link para criar nova senha. Quando o membro entra, o cadastro é ativado com os dados e o perfil escolhidos pelo Admin. A lista "Aguardando primeiro acesso" (em Membros) permite reenviar o link ou cancelar.
  - **O próprio membro em Criar conta:** com a senha antiga o cadastro é refeito na hora; sem ela, use *Esqueci minha senha* e entre: o sistema pede para completar o cadastro.
  - Se quiser apagar o login de vez, remova o usuário em *Authentication → Users* no Console do Firebase.
- Quer um visual sem depender do Tailwind Play CDN em produção? Gere um CSS com o Tailwind CLI e troque o `<script src="https://cdn.tailwindcss.com">` por um `<link>`.
