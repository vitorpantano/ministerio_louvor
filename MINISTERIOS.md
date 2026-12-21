# Escala Sim 2.0: a igreja inteira no app (vários ministérios)

Plano técnico da atualização grande (versão **2.0.0**). Decisões do dono:

- A conta passa a ser a **Igreja** (ex.: "Bola de Neve Sorocaba"). Dentro dela ficam os
  **ministérios**: Louvor, Áudio, Recepção, Infantil, Mídia...
- O **Louvor** continua com a escala completa (músicas, chat, confirmação, repertório,
  metrônomo, relatórios). Os outros ministérios têm uma escala mais simples: **várias pessoas
  por culto**, cada uma com uma função opcional.
- Cada ministério tem **líderes**, escolhidos pelo Admin, que montam a escala dele (Louvor
  incluído, desde a 2.0.1). O **Ministro** não é líder: continua montando as escalas do Louvor
  como antes. O **Admin** vê e edita tudo.
- Cada pessoa diz no cadastro (e em Meu perfil) de quais ministérios participa e **só vê as
  escalas desses ministérios**.
- **Planos:** faixas maiores para igrejas grandes (valores a definir).

## 1. Modelo de dados

```
igrejas/{ig}                               (a conta: agora é a Igreja)
  ministerios/{mid}                        NOVO
    { nome, emoji, cor, tipo: "louvor" | "simples", ordem, ativo,
      cultos: ["Quinta", "Domingo Manhã", "Domingo Noite", "Extra"],   // tipos de culto
      funcoes: ["Porta", "Estacionamento", ...],                        // funções da escala
      avisos: { emailAtivo, pushAtivo, whatsappAtivo, lembretesDias: [7, 3] },
      criadoEm, criadoPor }
    escalas/{id}                           NOVO (ministérios "simples")
      { date, culto, titulo, obs,
        pessoas: [{ uid, nome, funcao }], pessoaIds: [uid],
        confirmacoes: { uid: true },
        avisos: { "<uid>": { email7: ts, push7: ts, whats2: ts } },   // marcas do servidor
        createdBy, createdAt, updatedAt }
  membros/{uid}
    + ministerios: ["louvor", "audio", ...]  // de quais participa (a pessoa escolhe)
    + lidera: ["audio", ...]                 // de quais é líder (só o Admin muda)
  schedules, songs  (Louvor: como hoje)
  events, unavailability  (Agenda e indisponibilidade: da igreja toda, como hoje)
```

- O ministério **Louvor** tem id fixo `louvor` e `tipo: "louvor"`. Suas escalas continuam em
  `schedules` e o repertório em `songs`.
- **Compatibilidade:** quem não tem o campo `ministerios` conta como `["louvor"]`. Assim as
  regras novas não quebram nada antes da migração.

## 2. Permissões

| Quem | Louvor | Outro ministério M | Agenda e indisponibilidade |
|---|---|---|---|
| Admin | tudo | tudo | tudo |
| Ministro | monta escalas (edita as que criou); não gerencia pendências nem Configurar | vê só se participa de M; edita se for líder de M | vê |
| Líder do Louvor | monta e edita todas as escalas, pendências e Configurar | vê só se participa de M | vê |
| Líder de M | vê só se participa do Louvor | monta a escala, equipe e avisos de M | vê |
| Membro | vê só se participa do Louvor | vê só se participa de M; confirma a própria presença | vê |

Regras do Firestore (resumo):
- `schedules`, `songs` e o chat: leitura para Admin ou para quem tem `louvor` em `ministerios`.
- `ministerios/{mid}`: leitura para qualquer membro da igreja (lista de ministérios);
  escrita só do Admin (líder muda só `avisos`, `cultos` e `funcoes` do seu ministério).
- `ministerios/{mid}/escalas`: leitura para Admin ou para quem participa de `mid`; criar,
  editar e excluir: Admin ou líder de `mid`; a própria pessoa escalada muda só a sua confirmação.
- `membros/{uid}`: a pessoa muda os próprios `ministerios`, mas **não** `lidera` (só Admin).

## 3. Telas

- **Menu:** "Áudio" vira **Ministérios**. "Escalas", "Repertório", "Metrônomo" e "Relatórios"
  aparecem só para quem é do Louvor (e para o Admin).
- **Ministérios:** lista os ministérios da igreja (Admin vê todos; os outros, os seus). Ao
  entrar: calendário do mês e lista das próximas escalas, equipe, líderes e avisos.
- **Escala de um ministério:** data, culto, título e as pessoas (cada uma com função opcional).
  Aviso de **conflito** quando a pessoa já está em outro ministério no mesmo dia e culto, ou
  marcou a data como indisponível.
- **Início:** "Minhas próximas escalas" junta todos os ministérios da pessoa, com o botão
  Confirmar.
- **Cadastro e Meu perfil:** escolha dos ministérios; as funções de instrumento aparecem só
  para quem marca Louvor.
- **Admin › Ministérios:** criar, editar, ordenar e desativar ministérios; escolher os líderes.
  Sugestões prontas: Recepção, Infantil, Mídia, Intercessão, Limpeza, Estacionamento.
- **Membros:** filtro por ministério; o líder vê a equipe do seu ministério.
- **Textos:** "ministério" (a conta) vira **igreja**: "Minhas igrejas", "Cadastrar minha
  igreja", "Excluir igreja", "Plano da igreja"...

## 4. Lembretes (Cloud Functions)

- Um lembrete genérico para todos os ministérios simples, no lugar do `lembretesAudio`:
  e-mail e celular nos dias configurados em cada ministério (padrão 7 e 3), **WhatsApp só 2
  dias antes**. Mesmo modelo de WhatsApp (`lembrete_escala`), com o nome do ministério.
- Exclusões (`excluirMinisterio` → excluir igreja, `excluirPessoa`, `excluirMinhaConta`)
  passam a limpar também `ministerios/*/escalas`.

## 5. Migração (BDN Sorocaba)

1. Cria `ministerios/louvor` e `ministerios/audio`.
2. Todos os membros recebem `ministerios: ["louvor"]`; quem tem a função "Áudio" recebe também
   `"audio"`. A função "Áudio" sai da lista de instrumentos.
3. `audioSchedules` vira `ministerios/audio/escalas` (o responsável vira a 1ª pessoa, com a
   confirmação). `audioConfig` vira `ministerios/audio.avisos`. Os dados antigos ficam
   guardados (não são apagados) até conferir.
4. Ministros com a função Áudio viram líderes do Áudio.

Script: `ferramentas/migrar_ministerios.js` (roda no Cloud Shell, com simulação antes).

## 6. Planos

| Usuários ativos | Valor mensal |
|---|---|
| até 5 | grátis |
| 6 a 15 | R$ 9,90 |
| 16 a 25 | R$ 19,90 |
| 26 a 50 | R$ 29,90 |
| 51 a 100 | R$ 39,90 |
| 101 ou mais | R$ 49,90 |

No app (`FAIXAS`), nas functions do Asaas (`FAIXAS_PAGAS`), no site e nos Termos. Assinaturas
que já existem no Asaas mantêm o valor até o Admin trocar de faixa. Os Termos prometem aviso de
30 dias antes de qualquer aumento: quem tem mais de 25 usuários e já paga precisa ser avisado.

## 7. Fases

1. Modelo, regras do Firestore e testes no emulador.
2. App (dev): Igreja + ministérios, cadastro e perfil, Admin › Ministérios, menu.
3. App (dev): tela do ministério, escala com várias pessoas, Início unificado, conflitos.
4. Functions (lembretes genéricos, exclusões) e script de migração, com testes.
5. Planos com faixas maiores (app, functions, site, Termos).
6. Demonstração (igreja com 4 ministérios), verificação completa e publicação.

**Ordem de publicação:** regras → functions → migração da BDN → app oficial → site.

## 8. Publicação (checklist)

Tudo já está na versão de teste (`dev/`). No dia, só depois do "pode publicar":

1. **Regras** (Cloud Shell): `cd ~/ministerio_louvor && git pull && npx firebase-tools deploy --only firestore:rules`
2. **Functions**: `npx firebase-tools deploy --only functions`
3. **Migração da BDN**: `cd functions && npm install && node ../ferramentas/migrar_ministerios.js`
   (simulação: conferir quem vai para o Áudio e quem vira líder) e depois o mesmo com `--confirmar`.
4. **App oficial**: `python3 ferramentas/dev.py publicar` (checagem dos ícones e das rotas antes e depois).
5. **Site**: preços e textos dos ministérios (index e Termos), versão do site no rodapé.

Entre o passo 3 e o 4, quem ficou só no Áudio perde a leitura do repertório no app antigo:
por isso o app é publicado logo depois da migração.

