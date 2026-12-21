# Histórico de versões do app (CHANGELOG)

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o app usa
[Versionamento Semântico](https://semver.org/lang/pt-BR/) (`MAJOR.MINOR.PATCH`):

- **MAJOR** (1.x.x → 2.0.0): mudança grande, que muda o jeito de usar o app.
- **MINOR** (1.2.x → 1.3.0): novidade, recurso novo.
- **PATCH** (1.3.0 → 1.3.1): correção ou ajuste pequeno.

A versão aparece no app em **Meu perfil** (toque para ver as novidades) e na tela de login.
Ao publicar, suba `APP_VERSAO` e acrescente a novidade no topo de `NOVIDADES` (em `dev/app.js`)
e aqui. Na versão de teste a versão aparece com `-dev` (ex.: `v1.3.0-dev`).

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
