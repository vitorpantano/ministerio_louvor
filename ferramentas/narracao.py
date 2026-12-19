#!/usr/bin/env python3
"""Gera a narração do vídeo de divulgação (Google Text-to-Speech, vozes Chirp 3 HD).
Rodar no Cloud Shell (já logado):  python3 ferramentas/narracao.py
Gera narracao.zip com cada frase em 3 vozes masculinas. Limite: 10 mil caracteres.
Para no primeiro erro (inclusive qualquer aviso de cobrança/faturamento)."""
import json, base64, subprocess, urllib.request, urllib.error, zipfile, sys, os

PROJETO = "ministerio-louvor-11289"
VOZES = ["pt-BR-Chirp3-HD-Charon", "pt-BR-Chirp3-HD-Orus", "pt-BR-Chirp3-HD-Fenrir"]
LINHAS = [
    "Sábado à noite... e ninguém sabe quem toca domingo?",
    "Grupo lotado, planilha velha... qual o tom? Ninguém sabe!",
    "Agora tem Escala Sim!",
    "Veja a escala do mês inteiro.",
    "Confirme sua presença com um toque.",
    "Monte o repertório com tom e link.",
    "E receba o lembrete no celular e no e-mail.",
    "E a equipe toda responde... e chega preparada!",
    "Escala Sim. Quinze dias grátis, sem limite. Acesse escala sim ponto com ponto bê erre.",
]
total = sum(len(l) for l in LINHAS) * len(VOZES)
print(f"Caracteres a gerar: {total} (cota grátis: 1.000.000/mês)")
if total > 10000:
    sys.exit("Passou do limite combinado de 10 mil caracteres. Parando.")

token = subprocess.check_output(["gcloud", "auth", "print-access-token"], text=True).strip()
z = zipfile.ZipFile("narracao.zip", "w")
for v in VOZES:
    for i, txt in enumerate(LINHAS):
        body = {"input": {"text": txt}, "voice": {"languageCode": "pt-BR", "name": v},
                "audioConfig": {"audioEncoding": "LINEAR16", "sampleRateHertz": 48000}}
        req = urllib.request.Request(
            "https://texttospeech.googleapis.com/v1/text:synthesize",
            data=json.dumps(body).encode(),
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}",
                     "x-goog-user-project": PROJETO})
        try:
            d = json.load(urllib.request.urlopen(req))
        except urllib.error.HTTPError as e:
            print(e.read().decode()[:600])
            sys.exit("Erro do Google, parei sem gerar mais nada.")
        nome = f"{v.split('-')[-1]}/{i:02d}.wav"
        z.writestr(nome, base64.b64decode(d["audioContent"]))
        print("ok", nome)
z.close()
print("\nPronto! Baixe o arquivo narracao.zip (menu ⋮ > Fazer download) e envie no chat.")
