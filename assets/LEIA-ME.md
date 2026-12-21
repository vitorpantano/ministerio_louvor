# Ícone do sistema

- `icon-512.png` e `icon-192.png`: ícone do app (login, menu, manifest)
- `favicon-64.png`: ícone da aba do navegador
- `apple-touch-icon.png`: ícone ao adicionar à tela inicial do iPhone

Para trocar o ícone, substitua esses arquivos mantendo os mesmos nomes.

## Ícone do app instalado (computador e celular)

- `app-icon-512.png` e `app-icon-192.png`: o mesmo ícone com cantos arredondados e sombra,
  fundo transparente. O manifesto usa estes como `"purpose": "any"` (barra de tarefas,
  menu Iniciar, abertura do app).
- `icon-512.png` e `icon-192.png` continuam como `"purpose": "maskable"`: no Android o
  sistema recorta o formato sozinho.
