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
└── README.md
```

## 🗄️ Modelagem do Firestore

| Coleção | Documento | Campos |
|---|---|---|
| `users` | `{uid}` (mesmo uid do Auth) | `name`, `email`, `phone`, `birthday` (`YYYY-MM-DD`), `role` (`admin` \| `ministro` \| `user`), `functions` (array: `Ministro`, `Vocalista`, `Backing vocal`, `Violão`, `Guitarra`, `Baixo`, `Teclado`, `Bateria`, `Cajon`, `Áudio`), `active` (bool), `createdAt` |
| `songs` | auto-id | `title`, `artist`, `key` (tom padrão), `bpm` (number), `cifraUrl`, `tags` (array: `Celebração`, `Adoração`, `Abertura`, `Ceia`, `Oferta`…), `createdBy`, `createdByName`, `createdAt`, `updatedAt` |
| `schedules` | auto-id | `title`, `date` (`YYYY-MM-DD`), `time` (`HH:mm`), `notes`, `participants` (array de `{uid, name, function}`), `participantIds` (array de uid, p/ filtro "Minhas escalas"), `songs` (array ordenado de `{songId, title, artist, key, bpm, cifraUrl, order}`; tom/BPM específicos da escala), `roteiro` (texto exibido como **Comentários**), `createdBy`, `createdByName`, `createdAt`, `updatedAt`, `updatedBy`, `updatedByName` |
| `unavailability` | auto-id | `userId`, `userName`, `start` (`YYYY-MM-DD`), `end` (`YYYY-MM-DD`, opcional p/ período), `reason`, `createdBy`, `createdAt` |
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
| Editar músicas/comentários da escala | ✅ | ✅ | ✅ |
| Cadastrar música no repertório | ✅ | ✅ | ❌ |
| Editar música do repertório | ✅ | ✅ só as que cadastrou | ❌ |
| Excluir música | ✅ | ❌ | ❌ |
| Gerenciar membros e perfis de acesso | ✅ | ❌ | ❌ |
| Suas datas indisponíveis | ✅ (+ de qualquer membro) | ✅ | ✅ |
| Relatórios | ✅ (+ participação) | ✅ | ❌ |

As permissões são aplicadas **na interface** (botões ocultos) **e no servidor** (`firestore.rules`).

### 👑 Regra do primeiro Admin
No primeiro login/cadastro, o app executa uma **transação**: se `meta/bootstrap` não existe, o perfil é criado com `role: "admin"` e `meta/bootstrap` é gravado com o `uid` dele. As regras só aceitam `role: "admin"` no auto-cadastro quando `meta/bootstrap` **ainda não existe** e passa a existir na mesma escrita (`existsAfter`/`getAfter`). Todos os cadastros seguintes entram como `user`, e o Admin promove quem quiser em **Membros → Editar**.

## ✨ Funcionalidades

- **Cadastro:** nome, telefone, **data de aniversário (obrigatória, não pode ser futura)** e **ao menos uma função no ministério (obrigatório)**, e-mail e senha. As mesmas validações valem no cadastro de membros feito pelo Admin.
- **Dashboard:** próximas escalas, total no mês/ano, card da próxima escala com músicas (cifra + metrônomo), atalho para indisponibilidade, aniversariantes do mês.
- **Escalas:** filtro *Todas* / *Minhas*, próximas/anteriores, busca; formulário com participantes agrupados por função e **alerta de indisponibilidade**; músicas com ordem (↑/↓), tom e BPM específicos; campo de comentários (com modelo); compartilhar no WhatsApp.
- **Repertório:** busca por nome/cantor, filtro por tom e classificação, link CifraClub (ou busca automática), contagem de execuções e última vez tocada.
- **Metrônomo:** Web Audio API (agendamento preciso + Web Worker), pulso visual, ±1/±5, Tap tempo, 4/4, 3/4 e 6/8, volume, mantém a tela acesa (Wake Lock) e mini-player flutuante enquanto toca.
- **Membros:** WhatsApp em 1 toque, funções múltiplas, Admin cria contas, define perfis, desativa ou exclui.
- **Relatórios:** músicas mais tocadas, última execução, filtro por período e ministro, músicas não tocadas, participação por membro (Admin), histórico.
- **Modo claro/escuro**, toasts de feedback e layout com bottom nav (mobile) e sidebar (desktop).

---

## 🚀 Guia rápido (5 passos)

1. **Crie o projeto Firebase:** em <https://console.firebase.google.com> → *Adicionar projeto*. Depois *Configurações do projeto → Seus apps → Web (`</>`)*, registre o app e copie o objeto `firebaseConfig` para o arquivo **`firebase-config.js`**.
2. **Ative o login:** *Authentication → Primeiros passos → Método de login → E-mail/senha → Ativar*.
3. **Crie o banco e publique as regras:** *Firestore Database → Criar banco de dados* (modo produção, região `southamerica-east1`). Na aba **Regras**, cole todo o conteúdo de **`firestore.rules`** e clique em **Publicar**.
4. **Publique no GitHub Pages:** envie os arquivos para o repositório → *Settings → Pages → Build and deployment → Source: Deploy from a branch* → escolha a branch e a pasta `/ (root)` → *Save*. A URL será `https://<usuario>.github.io/<repositorio>/`.
   Em seguida, no Firebase: *Authentication → Configurações → Domínios autorizados → Adicionar domínio* → `<usuario>.github.io`.
5. **Crie o primeiro Admin:** abra o site, clique em **Criar conta** e cadastre-se. **O primeiro usuário vira Admin automaticamente.** Depois, peça para a equipe se cadastrar (ou cadastre-os em *Membros → Novo membro*) e defina os perfis *Ministro*/*User* e as funções de cada um.

### Dicas
- Para testar localmente: `python3 -m http.server 8080` na pasta do projeto e acesse `http://localhost:8080` (ES Modules não funcionam via `file://`).
- Se precisar refazer o bootstrap do Admin, apague o documento `meta/bootstrap` pelo Console do Firebase (só o Console consegue, as regras bloqueiam).
- Excluir um membro remove o cadastro no Firestore, mas não a conta de login. Para bloquear o acesso, use **Desativar** ou remova o usuário em *Authentication*.
- Quer um visual sem depender do Tailwind Play CDN em produção? Gere um CSS com o Tailwind CLI e troque o `<script src="https://cdn.tailwindcss.com">` por um `<link>`.
