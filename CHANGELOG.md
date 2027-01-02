# Histórico de versões do app (CHANGELOG)

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o app usa
[Versionamento Semântico](https://semver.org/lang/pt-BR/) (`MAJOR.MINOR.PATCH`):

- **MAJOR** (1.x.x → 2.0.0): mudança grande, que muda o jeito de usar o app.
- **MINOR** (1.2.x → 1.3.0): novidade, recurso novo.
- **PATCH** (1.3.0 → 1.3.1): correção ou ajuste pequeno.

A versão aparece no app em **Meu perfil** (toque para ver as novidades) e na tela de login.
Ao publicar, suba `APP_VERSAO` e acrescente a novidade no topo de `NOVIDADES` (em `dev/app.js`)
e aqui. Na versão de teste a versão aparece com `-dev` (ex.: `v1.3.0-dev`).

## [2.7.0] - 2027-01-02
### Adicionado
- **Foto de perfil.** Ordem: 1º a foto da conta Google (`membros/{uid}.fotoGoogle`, guardada/atualizada a
  cada login por `sincronizarFotoGoogle`, só links `lh*.googleusercontent.com`); 2º a foto enviada em
  Meu perfil (`foto`: recortada em quadrado e reduzida para 160 px JPEG, até ~30 KB, no próprio cadastro,
  sem Firebase Storage). "Usar outra foto" liga `fotoGoogleOff`. Sem foto: iniciais coloridas.
- `avatar()` mostra a foto em todo o app (busca o cadastro pelo id quando recebe só `{id, name}`).
- Regras: `validFotos()` no update de membros (formato e tamanho de `foto`, `fotoGoogle`, `fotoGoogleOff`).
- Demonstração: avatares ilustrados fictícios (`dev/demo/fotos/`); a Admin "entra com o Google".

## [2.6.0] - 2027-01-01
### Adicionado
- Início: no quadro **🎂 Aniversariantes do mês**, embaixo do nome, etiquetas curtas dos ministérios
  da pessoa (emoji + nome, abreviado acima de 12 letras). Função `minTagsCurtas(u)`.
### Alterado
- **Lembretes no WhatsApp só no teste grátis, na carência e nos planos pagos** (`whatsNoPlano()`).
  No plano grátis (até 5 usuários), Meu perfil mostra "Indisponível no plano grátis" (Admin vê "Ver planos"),
  o aviso do Início, o selo e os filtros de Membros somem, e a página Plano explica.
- Functions: `whatsNoPlano(plano)` / `whatsDoPlano(ig)` (mesma regra do app) — o servidor não envia
  WhatsApp de igrejas no plano grátis (Louvor e demais ministérios). E-mail e celular seguem iguais.

## [2.5.0] - 2027-01-01
### Adicionado
- Membros: selo **💬 WhatsApp** em quem ativou o lembrete no WhatsApp (`whatsLembretes`). Administradores
  veem o selo de todos, a contagem ("X de Y ativaram", só membros ativos) e os filtros
  **Com WhatsApp** / **Sem WhatsApp** (tocar de novo desliga). Cada membro vê só o próprio.
- Demonstração: alguns membros fictícios com o lembrete no WhatsApp ativado.

## [2.4.0] - 2026-12-29
### Adicionado
- Louvor: instrumento **Saxofone** (🎷) na lista padrão.
- Louvor: **Outros instrumentos** em Escalas → Configurar (`ministerios/louvor.funcoes`). Entram depois
  dos instrumentos padrão no cadastro e no perfil dos membros, na escolha dos participantes da escala,
  nos filtros de Membros e nos relatórios (ícone 🎵). A lista padrão fica em `FUNCTIONS_BASE`;
  `louvorFns()` junta as duas.

## [2.3.1] - 2026-12-28
### Alterado
- Configurar: tirado o ícone ✅ do texto "Pedir que cada pessoa confirme a escala", que parecia uma
  segunda caixa marcada. No Louvor, a explicação dos cultos agora fala do campo Culto.

## [2.3.0] - 2026-12-28
### Adicionado
- Confirmação da escala opcional por ministério (`ministerios/{id}.confirmacao`, padrão ligado). Em
  **Configurar** (no Louvor, em Escalas → Configurar), o líder escolhe: ligado, cada pessoa confirma
  a presença; desligado, quem é escalado já fica confirmado (sem botão Confirmar/Desfazer e sem
  "⏳ aguardando"). Vale também para escalas já criadas.
- Lembretes (e-mail, celular) deixam de pedir confirmação nos ministérios com a confirmação desligada.
- Louvor: cultos e horários pré-definidos em Escalas → Configurar (`ministerios/louvor.cultos` e
  `cultoHoras`). Em Nova escala aparece o campo **Culto** (lista suspensa com os cultos cadastrados
  e "Outro"): escolher o culto preenche o título e o horário, e o título continua editável.
- Louvor: na escolha dos participantes, cada pessoa mostra "N× no mês": quantas vezes já está
  escalada no mês da escala, somando todas as funções (sem contar a escala que está sendo editada).
  Cinza até 2, amarelo com 3, vermelho com 4 ou mais; ao passar o mouse, o total por função.
- Outros ministérios: o mesmo "N× no mês" na lista **+ Adicionar pessoa…** da escala, contando as
  escalas daquele ministério no mês.
- Regras do Firestore: líder do ministério pode alterar o campo `confirmacao`.

## [2.2.0] - 2026-12-23
### Adicionado
- Lembretes no WhatsApp liberados para todas as igrejas (`WHATS_ABERTO = true`): quem ativar em
  Meu perfil recebe o lembrete 2 dias antes, do número oficial do Escala Sim (API oficial da Meta,
  modelo `lembrete_escala`).

## [2.1.2] - 2026-12-22
### Alterado
- Ministérios: seção "Meus ministérios" no topo (os que a pessoa participa ou lidera) e, abaixo,
  "Outros ministérios" (para o Admin e para quem vê ministérios em que não está).

## [2.1.1] - 2026-12-22
### Alterado
- Ministérios em ordem alfabética em todo o app (o Louvor deixa de vir sempre primeiro).
- Membros: quem não é Admin vê só as pessoas dos ministérios de que participa ou que lidera
  (e os filtros mostram só esses ministérios). O Admin continua vendo todos.

## [2.1.0] - 2026-12-21
### Adicionado
- Login com Google, Microsoft e Apple, na mesma linha, nas abas Entrar e Criar conta (popup,
  telas de login em português).
- Apple: o nome (enviado só na primeira autorização) é salvo sem sobrescrever um nome existente; com
  e-mail oculto (@privaterelay.appleid.com), a tela inicial avisa que convites por e-mail não chegam
  e oferece Sair. Se o e-mail já tem conta, a Apple é ligada depois que a pessoa entra pelo método original.
- Excluir conta com a Apple ligada: confirma a identidade com a Apple e revoga o token antes de excluir.
- Regras do login social em `auth-logic.js` (publicado com o app) e testes em `ferramentas/testes/`.
- No primeiro login com Google, Microsoft ou Apple, a pessoa informa telefone (WhatsApp) e aniversário
  (obrigatório) e aceita os Termos de Uso e a Política de Privacidade antes de continuar.
- Quem entra com senha e usa Gmail recebe, depois do login, o convite para ligar a conta Google
  (mesmo uid e mesmos dados). Em Meu perfil, que mostra com o que a pessoa entra, dá para ligar Google, Microsoft ou Apple.
### Alterado
- Convite por e-mail (`convites`) só é aceito com e-mail confirmado: o app pede a confirmação por link
  (ou pela conta Google) antes de entrar na igreja.
- "Redefinir senha por e-mail" fica oculto para quem só entra com Google, Microsoft ou Apple.

## [2.0.2] - 2026-12-21
### Alterado
- Ministérios da igreja: um único botão "Cadastrar novo ministério" no lugar das sugestões.
- O ícone do ministério é escolhido numa lista com 43 ícones prontos (louvor, mídia, recepção,
  infantil, jovens, intercessão, diaconia, missões...); o app sugere um pelo nome digitado.

## [2.0.1] - 2026-12-21
### Alterado
- O Louvor tem líderes escolhidos pelo Admin, como os outros ministérios. O perfil Ministro
  deixa de ser líder (não gerencia pendências nem Configurar do Louvor), mas continua montando
  as escalas do Louvor como antes. O líder do Louvor monta e edita todas as escalas do Louvor.

## [2.0.0] - 2026-12-21
### Adicionado
- Vários ministérios por igreja (a conta passa a ser a **igreja**). Menu **Ministérios** com
  a lista da igreja; cada ministério tem calendário, escalas com várias pessoas e funções,
  confirmação de presença, equipe, resumo para o grupo e avisos.
- No cadastro e em Meu perfil a pessoa escolhe de quais ministérios participa e só vê as
  escalas deles. O Admin vê tudo; o Ministro, o Louvor e os ministérios de que participa.
- Líderes por ministério, escolhidos pelo Admin.
- Quem cadastra a igreja escolhe os ministérios que ela tem.
- Lista de pendências em cada ministério, com checkbox de concluída. Admin, Ministro (no Louvor)
  e o líder do ministério cadastram e gerenciam; os demais membros só visualizam.
- Conflito de horário entre ministérios: quem está escalado em dois lugares no mesmo culto
  (horários a menos de 2h, ou o mesmo culto) aparece em vermelho na escala, no Início e na
  página do ministério. Mesmo dia em outro horário é só um aviso. Horário de cada culto em
  **Configurar**.
- Membros: filtro por ministério e ministérios em cada cartão.
- Lembretes de cada ministério por e-mail e celular (dias configuráveis) e WhatsApp 2 dias antes.
- Faixas de plano maiores: 26 a 50 (R$ 29,90), 51 a 100 (R$ 39,90) e 101 ou mais (R$ 49,90).
### Alterado
- A aba **Áudio** virou o ministério Áudio (escalas antigas copiadas pela migração).
- "Áudio" deixou de ser uma função do Louvor.

## [1.3.0] - 2026-12-21
### Adicionado
- Lembretes no WhatsApp pela API oficial da Meta: um lembrete só, 2 dias antes da escala,
  para quem ativar em Meu perfil (visível só para o dono até o número ficar pronto).
- Versão do app e tela de Novidades em Meu perfil.
### Removido
- WhatsApp automático pelo CallMeBot (aba Áudio).

## [1.2.0] - 2026-12-21
### Adicionado
- Termos de Uso e Política de Privacidade, com aceite obrigatório na criação da conta.
- Botão "Como instalar o app" em Meu perfil.
### Removido
- Aviso de mudança de endereço.

## [1.1.0] - 2026-12-20
### Adicionado
- Assinatura no cartão de crédito (Asaas), com troca de faixa e cancelamento pelo app.
- Aviso de pagamento recusado para os Admins, com link da fatura.
- Excluir ministério (Admin e dono), excluir pessoa (dono) e excluir a própria conta.

## [1.0.0] - 2026-12-19
### Adicionado
- Escala Sim multi-ministério: cadastro de ministério, convite por código/link, troca de ministério.
- Painel do dono da plataforma, planos por faixa e teste grátis de 15 dias.
- Lembretes do louvor também por e-mail (contato@escalasim.com.br).
### Alterado
- Migração do Ministério de Louvor da BDN Sorocaba para o novo formato.

## [0.4.0] - 2026-12-19
### Adicionado
- Cadastrar música nova sem sair da escala; seletor de músicas maior e com busca.

## [0.3.0] - 2026-12-18
### Adicionado
- Confirmação de presença, visão do mês nas escalas e novo seletor de participantes.
- Botão de mostrar/ocultar senha.

## [0.2.0] - 2026-12-15
### Adicionado
- Aba Áudio: escala do ministério de áudio unificada no app.

## [0.1.0] - 2026-12-14
### Adicionado
- Primeira versão: escalas, repertório, chat da escala e notificações no celular
  (lembretes 7, 3 e 1 dia antes).
