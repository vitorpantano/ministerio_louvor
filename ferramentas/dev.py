#!/usr/bin/env python3
"""
Versão de teste (pasta dev/) do app.

  python3 ferramentas/dev.py atualizar   -> copia a versão oficial para dev/ (recomeça o teste)
  python3 ferramentas/dev.py publicar    -> leva o que está em dev/ para a versão oficial
  python3 ferramentas/dev.py diferencas  -> lista os arquivos que mudaram em dev/

A versão de teste abre sempre em modo demonstração (dados fictícios) e usa um
firebase-config.js falso: ela nunca lê nem grava no banco real.
"""
import filecmp, os, re, shutil, sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEV = os.path.join(RAIZ, "dev")

# Arquivos que vão e voltam entre a versão oficial e a de teste
# auth-logic.js: regras do login social importadas pelo app.js (sem ele, o login quebra)
CODIGO = ["app.js", "auth-logic.js", "styles.css", "metronome.js", "push.js", "index.html"]
PASTAS = ["demo", "assets"]

# Ícones e logo da versão oficial: NUNCA são copiados entre oficial e dev.
# Desde a mudança para app.escalasim.com.br, os dois usam o logo do Escala
# Sim, mas continuam separados para a versão de teste poder ter o seu.
PROTEGIDOS = {"assets/icon-192.png", "assets/icon-512.png", "assets/apple-touch-icon.png",
              "assets/favicon-64.png", "assets/logo.png"}

INICIO, FIM = "<!-- DEV:INICIO -->", "<!-- DEV:FIM -->"
BLOCO_DEV = f"""  {INICIO}
  <meta name="robots" content="noindex" />
  <script>
    // Versão de teste: sempre em modo demonstração (Admin, se nada foi escolhido)
    window.__LOUVOR_DEV = true;
    var K = "louvorDemo:" + location.pathname.replace(/[^/]*$/, "");
    if (!sessionStorage.getItem(K) && !/[?&]demo=/.test(location.search)) sessionStorage.setItem(K, "admin");
  </script>
  {FIM}
"""
ANCORA = "  <!-- Modo demonstração:"

CONFIG_DEV = '''// =====================================================================
//  firebase-config.js da VERSÃO DE TESTE (pasta dev/)
//  Configuração falsa de propósito: a versão de teste roda sempre em
//  modo demonstração e nunca pode acessar o banco de dados real.
// =====================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "VERSAO-DE-TESTE",
  authDomain: "versao-de-teste.invalid",
  projectId: "versao-de-teste",
  appId: "versao-de-teste"
};
export const isConfigured = true;
export const vapidKey = "COLE_NADA_AQUI";
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
'''

MANIFEST_DEV = '''{
  "name": "Escala Sim (TESTE)",
  "short_name": "Escala TESTE",
  "start_url": "./#/dashboard",
  "scope": "./",
  "display": "standalone",
  "background_color": "#282828",
  "theme_color": "#282828",
  "icons": [
    { "src": "assets/app-icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "assets/app-icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
    { "src": "assets/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "maskable" },
    { "src": "assets/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
'''

def para_dev(html):
    if INICIO in html:
        return html
    if ANCORA not in html:
        sys.exit("index.html: não achei o bloco do modo demonstração")
    return html.replace(ANCORA, BLOCO_DEV + "\n" + ANCORA, 1)

def para_oficial(html):
    return re.sub(r"  " + re.escape(INICIO) + r".*?" + re.escape(FIM) + r"\n\n?", "", html, flags=re.S)

def ler(p): return open(p, encoding="utf-8").read()
def gravar(p, t):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, "w", encoding="utf-8").write(t)

def copiar(origem, destino, html_fn):
    mudou = []
    for f in CODIGO:
        a, b = os.path.join(origem, f), os.path.join(destino, f)
        novo = html_fn(ler(a)) if f == "index.html" else ler(a)
        if not os.path.exists(b) or ler(b) != novo:
            gravar(b, novo); mudou.append(f)
    for pasta in PASTAS:
        for nome in sorted(os.listdir(os.path.join(origem, pasta))):
            if f"{pasta}/{nome}" in PROTEGIDOS:
                continue
            a, b = os.path.join(origem, pasta, nome), os.path.join(destino, pasta, nome)
            if os.path.isfile(a) and (not os.path.exists(b) or not filecmp.cmp(a, b, shallow=False)):
                os.makedirs(os.path.dirname(b), exist_ok=True); shutil.copy2(a, b); mudou.append(f"{pasta}/{nome}")
    return mudou

def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "atualizar":
        mudou = copiar(RAIZ, DEV, para_dev)
        gravar(os.path.join(DEV, "firebase-config.js"), CONFIG_DEV)
        gravar(os.path.join(DEV, "manifest.webmanifest"), MANIFEST_DEV)
        print("dev/ atualizado:", ", ".join(mudou) or "nada mudou")
    elif cmd == "publicar":
        mudou = copiar(DEV, RAIZ, para_oficial)
        print("Publicado na versão oficial:", ", ".join(mudou) or "nada mudou")
    elif cmd == "diferencas":
        tmp = []
        for f in CODIGO:
            a, b = os.path.join(RAIZ, f), os.path.join(DEV, f)
            novo = para_oficial(ler(b)) if f == "index.html" else ler(b)
            if ler(a) != novo: tmp.append(f)
        for pasta in PASTAS:
            for nome in sorted(os.listdir(os.path.join(DEV, pasta))):
                if f"{pasta}/{nome}" in PROTEGIDOS:
                    continue
                a, b = os.path.join(RAIZ, pasta, nome), os.path.join(DEV, pasta, nome)
                if not os.path.exists(a) or not filecmp.cmp(a, b, shallow=False): tmp.append(f"{pasta}/{nome}")
        print("Diferenças dev/ x oficial:", ", ".join(tmp) or "nenhuma")
    else:
        print(__doc__)

if __name__ == "__main__":
    main()
