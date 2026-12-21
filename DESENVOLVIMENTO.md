# 🧪 Versão de teste (dev)

Para não quebrar o app de quem já usa, toda alteração passa primeiro por uma **versão de teste**:

| | Endereço | Dados |
|---|---|---|
| **Oficial** | `https://vitorpantano.github.io/ministerio_louvor/` | Firebase real |
| **Teste** | `https://vitorpantano.github.io/ministerio_louvor/dev/` | Fictícios (modo demonstração) |

A versão de teste:
- abre direto como **Admin**, com a faixa **🧪 Versão de teste** no topo, onde dá para trocar para Ministro ou Membro;
- **nunca** acessa o banco real. Ela roda sempre em modo demonstração e usa um `firebase-config.js` falso;
- guarda os dados fictícios só naquela aba. "Recomeçar" ou "Sair" voltam aos dados iniciais.

## Fluxo

1. Você pede a alteração ao Claude.
2. O Claude altera **só a pasta `dev/`**. O app oficial não muda.
3. Você testa em `…/ministerio_louvor/dev/`. Espere 1 ou 2 minutos para o GitHub publicar e recarregue com Ctrl+F5.
4. Se estiver bom, diga **"pode publicar"**. O Claude roda `python3 ferramentas/dev.py publicar`, que leva as mudanças para a versão oficial sem levar a configuração falsa nem a faixa de teste.
5. Se algo der errado depois de publicado, o histórico do git permite voltar à versão anterior.

## Comandos (`ferramentas/dev.py`)

- `python3 ferramentas/dev.py diferencas`: lista o que mudou em `dev/` e ainda não foi publicado.
- `python3 ferramentas/dev.py publicar`: copia `app.js`, `styles.css`, `metronome.js`, `push.js`, `index.html` (sem o bloco `DEV:INICIO…DEV:FIM`), `demo/` e `assets/` para a versão oficial.
- `python3 ferramentas/dev.py atualizar`: recria `dev/` a partir da versão oficial (por exemplo, para descartar um teste).

## Versão do app

O app usa Versionamento Semântico (`MAJOR.MINOR.PATCH`). Antes de publicar uma novidade, suba
`APP_VERSAO` e acrescente a mudança no topo de `NOVIDADES` (em `dev/app.js`) e no
[CHANGELOG.md](CHANGELOG.md). Na versão de teste a versão aparece com `-dev`.

## O que a versão de teste **não** cobre

Ela não usa o Firebase, então não testa:
- as regras de segurança (`firestore.rules`);
- as Cloud Functions (`functions/`);
- as notificações;
- o login de verdade.

Mudanças nessas partes são publicadas direto e com cuidado redobrado.
