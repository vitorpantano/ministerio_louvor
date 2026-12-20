# Escala Sim · Plano técnico multi-igreja

Objetivo: o mesmo app atende várias igrejas (clientes), cada uma com seus
dados separados. A Bola de Neve Sorocaba vira a primeira igreja.

Decisões tomadas:

| Pergunta | Decisão |
|---|---|
| Quem é o cliente | A **igreja**. Dentro dela ficam os ministérios (Louvor; Áudio como módulo). |
| Como a igreja começa | **Sozinha**: "Cadastrar minha igreja" cria a igreja, quem cadastrou vira Admin e ganha **15 dias grátis**. |
| Pessoa em várias igrejas | **Sim**: um login só, com troca de igreja no menu. O papel (Admin, Ministro, Membro) é por igreja. |
| Onde ficam os dados | **Mesmo projeto Firebase** (`ministerio-louvor-11289`). O nome interno não aparece para ninguém. |

## Modelo de dados

```
igrejas/{igrejaId}                     dados da igreja (cliente)
  nome, cidade, uf, codigo
  criadoPor, criadoEm
  plano: { status: "teste" | "ativa" | "bloqueada", testeAte: Timestamp }
  modulos: { audio: bool }

igrejas/{igrejaId}/membros/{uid}        antes: users/{uid} (mesmos campos)
igrejas/{igrejaId}/schedules/{id}       antes: schedules/{id}  (+ messages)
igrejas/{igrejaId}/songs/{id}           antes: songs/{id}
igrejas/{igrejaId}/unavailability/{id}  antes: unavailability/{id}
igrejas/{igrejaId}/events/{id}          antes: events/{id}
convites/{igrejaId}_{email}             antes: invites/{email} (campo igrejaId; aceito no login)
igrejas/{igrejaId}/audioSchedules/{id}  antes: audioSchedules/{id}
igrejas/{igrejaId}/audioConfig/{id}     antes: audioConfig/{id}
igrejas/{igrejaId}/audioPrivate/{uid}   antes: audioPrivate/{uid}

codigos/{CODIGO}      { igrejaId, nome }  código de convite (ex.: K7M2QX), único
contas/{uid}                    { email, nome, perfil: {name, phone, birthday} }
contas/{uid}/igrejas/{igrejaId}  { nome, cidade, entrouEm }   ("minhas igrejas")
                      "minhas igrejas": só um índice para o menu de troca;
                      quem decide o acesso é igrejas/{id}/membros/{uid}
pushTokens/{token}    continua global (a notificação leva o id da igreja)
plataforma/config     { admins: [uid] }  donos do Escala Sim (painel geral)
```

`meta/bootstrap` (regra do primeiro Admin) deixa de existir: o primeiro Admin
de cada igreja é quem a cadastrou.

## Fluxos

- **Cadastrar minha igreja**: nome, cidade/UF → cria `igrejas/{id}`, o
  `membros/{eu}` como Admin aprovado, o `codigos/{CODIGO}` e atualiza
  `contas/{eu}`. Tudo numa transação.
- **Entrar numa igreja**: link `…/?igreja=CODIGO` ou digitando o código →
  cria `membros/{eu}` como Membro **pendente**; o Admin aprova (fluxo que já
  existe).
- **Trocar de igreja**: "Minhas igrejas" (nome da igreja no topo, menu Mais
  e Perfil) lista `contas/{eu}/igrejas`; a última escolha fica no aparelho.
- **Teste grátis**: 15 dias. Acabou o teste e a igreja não está "ativa": o
  app fica **só leitura** (regras bloqueiam gravações) com aviso para falar
  com o Escala Sim. A BDN entra como "ativa".

## Transição sem parar o app

O app oficial continua no formato antigo até o dia da migração.

1. `firestore.rules` passa a ter as regras **novas e as antigas** juntas.
2. `functions` passam a ter os gatilhos **novos e os antigos** juntos.
3. **Dia da migração** (à noite, ~15 min):
   1. Deploy das regras e funções (o app antigo continua funcionando).
   2. Script de migração no Cloud Shell: copia tudo para
      `igrejas/bdn-sorocaba/...`, cria `contas/{uid}` de cada membro e o código
      de convite. Não apaga nada do formato antigo (fica como backup).
   3. `publicar` do app novo.
4. Depois de uns dias de uso normal: remover regras/funções antigas e, por
   fim, os dados antigos.

## Fases

1. App (dev) lendo e gravando dentro de `igrejas/{id}`; demo como uma igreja.
2. Cadastro de igreja, entrar por código/link, troca de igreja, marca Escala
   Sim no login e nome da igreja no topo.
3. Regras multi-igreja + testes no emulador.
4. Cloud Functions multi-igreja + script de migração (ensaiado no emulador).
5. Painel da plataforma (só o dono): igrejas, membros, teste, status.
   Feito: menu "Painel do dono" (só para quem está em `plataforma/config`).
   Mostra todos os ministérios e pessoas, e muda o plano (estender teste,
   ativar faixa, plano grátis, bloquear). Para liberar: no Console do
   Firebase, Firestore, coleção `plataforma`, documento `config`, campo
   `admins` (array) com o UID da sua conta (Authentication > Users).

Depois: domínio `app.escalasim.com.br`, cobrança, LGPD/backups e ministérios
genéricos (mídia, recepção…) além de Louvor e Áudio.

## Planos por número de usuários

| Usuários ativos | Preço |
|---|---|
| 1 a 5 | Grátis |
| 6 a 15 | R$ 9,90/mês |
| 16 a 25 | R$ 19,90/mês |
| 26 ou mais | R$ 24,90/mês |

- **Contam** só membros aprovados e ativos (pedidos em análise, recusados e
  desativados não contam). Convites aguardando o primeiro acesso reservam vaga.
- **Teste grátis (15 dias):** sem limite de usuários. Nos últimos 3 dias, o
  Admin vê o aviso com a faixa que vai precisar assinar.
- **Carência (2 dias depois do teste):** tudo funciona, com aviso forte para o
  Admin. Novas aprovações já seguem o limite de 5.
- **Depois da carência, com mais de 5 usuários e sem assinar:** o ministério
  fica **somente leitura** para todos (dá para ver, não para criar/editar). O
  Admin ainda abre o Plano e pode desativar membros; voltando a 5, tudo volta.
  Assinando, tudo volta na hora. Nenhum dado é perdido.
- **Faixa assinada (status "ativa" com limite):** quem passa do limite não
  consegue aprovar, cadastrar nem reativar ninguém até subir de faixa.
- **Tela "Plano"** (só Admin): uso, faixas e pedido de assinatura por e-mail
  (contato@escalasim.com.br), pagamento por Pix.
- **Ativação manual (por enquanto)**, no Console do Firebase, em
  `igrejas/{id}`: `plano = { status: "ativa", limite: 15 }` (ou 25; sem
  `limite` = sem limite, como a BDN). `status: "bloqueada"` deixa a igreja
  somente leitura.
- **Falta no servidor (Fases 3 e 4):** uma Cloud Function mantém
  `igrejas/{id}.contagem.ativos`, e as regras só deixam aprovar/reativar quando
  `ativos < limite` e bloqueiam gravações no modo somente leitura. Assim ninguém burla o limite pelo navegador.
- **Depois:** cobrança automática (Asaas ou Mercado Pago, Pix e cartão) com
  webhook que ativa/suspende a igreja. Pede MEI ou CNPJ.

## Virada para o multi-ministério (passo a passo)

Regras e Cloud Functions já entendem os **dois formatos** (o antigo, na raiz
do banco, e o novo, em `igrejas/{id}`). Por isso dá para publicar regras e
funções antes, sem mudar nada para quem usa o app hoje.

1. **Regras + funções** (Cloud Shell), a qualquer momento:
   ```
   cd ~/ministerio_louvor && git pull
   npx firebase-tools deploy --only functions,firestore:rules
   ```
   Cria as funções novas `notificarChatMinisterio`,
   `notificarConfirmacaoMinisterio` e `contarMembros`. O app antigo continua
   igual.
2. **No dia da virada**, logo antes de publicar o app novo:
   ```
   cd ~/ministerio_louvor/functions && npm install
   node ../ferramentas/migrar_bdn.js              # simulação: só conta
   node ../ferramentas/migrar_bdn.js --confirmar  # copia de verdade
   ```
   Copia tudo para `igrejas/bdn-sorocaba` (plano "ativa", sem limite, logo da
   BDN) e grava `meta/migracao`. **Nada é apagado**: a raiz fica como backup.
   Se aparecer "Could not load the default credentials", rode antes
   `gcloud auth application-default login`.
3. **Publicar** o app (`python3 ferramentas/dev.py publicar`). Ícones, logo e
   nome do app instalado (manifest) e o título da aba da versão oficial
   **não mudam** (arquivos protegidos em `ferramentas/dev.py`).
4. Depois de alguns dias funcionando, apagar as regras/funções do formato
   antigo e (se quiser) os dados antigos da raiz.

Testado no emulador: regras antigas (115), regras novas (69), funções antigas
e novas, e a migração (dados copiados, acesso de cada perfil, código mantido
ao rodar de novo).

## Exclusões (funções no servidor)
- `excluirMinisterio`: dono do Escala Sim ou Admin do ministério; precisa digitar o nome do ministério.
  Apaga `igrejas/{id}` inteiro (escalas, músicas, chat, agenda, áudio, membros), código, convites,
  `contas/*/igrejas/{id}` e os dados de pagamento; cancela a assinatura no Asaas.
- `excluirPessoa`: só o dono. Apaga o login, `contas/{uid}`, os cadastros em todos os ministérios,
  indisponibilidades, dados do áudio, convites e aparelhos (push). Escalas antigas guardam o nome.
- `excluirMinhaConta`: a própria pessoa (Meu perfil). Se for a única Admin de um ministério com mais
  gente, é recusado até passar a liderança; se estiver sozinha num ministério, ele é excluído junto.
  A conta do dono não é excluída pelo app.
