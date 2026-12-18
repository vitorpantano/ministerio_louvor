// =====================================================================
//  Modo demonstração: dados fictícios
//  Todas as datas são calculadas a partir de hoje, para a demonstração
//  sempre ter escalas da semana, próximas escalas e histórico.
// =====================================================================

const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function addDays(base, n) { const d = new Date(base); d.setDate(d.getDate() + n); return d; }
// Próximo domingo (hoje, se hoje for domingo) + semanas
function sunday(weeks = 0) { const t = new Date(); t.setHours(12, 0, 0, 0); return addDays(t, (7 - t.getDay()) % 7 + weeks * 7); }
function weekday(dow, weeks = 0) { const t = new Date(); t.setHours(12, 0, 0, 0); return addDays(t, (dow - t.getDay() + 7) % 7 + weeks * 7); }

export function buildSeed(Timestamp, P) {
  const out = [];
  const now = Date.now();
  const ts = (msAgo = 0) => Timestamp.fromMillis(now - msAgo);
  const DAY = 864e5;
  const month = new Date().getMonth() + 1;

  // ---------------------------------------------------------------
  // Membros
  // ---------------------------------------------------------------
  const people = [
    { uid: P.admin.uid, name: P.admin.name, email: P.admin.email, role: "admin", functions: ["Ministro", "Vocalista", "Áudio"], birthday: `1988-${pad(month)}-${pad(Math.min(new Date().getDate() + 3, 28))}`, phone: "(15) 90000-0001" },
    { uid: P.ministro.uid, name: P.ministro.name, email: P.ministro.email, role: "ministro", functions: ["Ministro", "Violão"], birthday: "1992-03-14", phone: "(15) 90000-0002" },
    { uid: P.user.uid, name: P.user.name, email: P.user.email, role: "user", functions: ["Bateria", "Cajon", "Áudio"], birthday: "1999-07-22", phone: "(15) 90000-0003" },
    { uid: "demo-bianca", name: "Bianca Lima", email: "bianca@demo.louvor", role: "user", functions: ["Vocalista", "Backing vocal"], birthday: `1995-${pad(month)}-08`, phone: "(15) 90000-0004" },
    { uid: "demo-pedro", name: "Pedro Henrique", email: "pedro@demo.louvor", role: "user", functions: ["Guitarra"], birthday: "1997-11-02", phone: "(15) 90000-0005" },
    { uid: "demo-julia", name: "Júlia Rocha", email: "julia@demo.louvor", role: "user", functions: ["Teclado"], birthday: "2000-05-19", phone: "(15) 90000-0006" },
    { uid: "demo-thiago", name: "Thiago Martins", email: "thiago@demo.louvor", role: "user", functions: ["Baixo"], birthday: "1993-01-30", phone: "(15) 90000-0007" },
    { uid: "demo-camila", name: "Camila Ferreira", email: "camila@demo.louvor", role: "ministro", functions: ["Ministro", "Backing vocal"], birthday: "1990-09-12", phone: "(15) 90000-0008" },
    { uid: "demo-gabriel", name: "Gabriel Nunes", email: "gabriel@demo.louvor", role: "user", functions: ["Bateria", "Áudio"], birthday: "2001-04-05", phone: "(15) 90000-0009" },
    { uid: "demo-andre", name: "André Silva", email: "andre@demo.louvor", role: "user", functions: ["Áudio"], birthday: "1985-12-01", phone: "(15) 90000-0010" },
    { uid: "demo-larissa", name: "Larissa Prado", email: "larissa@demo.louvor", role: "user", functions: ["Violão", "Vocalista"], birthday: "1998-06-27", phone: "(15) 90000-0011" }
  ];
  for (const p of people) {
    const { uid, ...data } = p;
    out.push([`users/${uid}`, { ...data, active: true, status: "approved", createdAt: ts(120 * DAY) }]);
  }
  // Novo cadastro aguardando aprovação do Admin
  out.push(["users/demo-felipe", { name: "Felipe Ramos", email: "felipe@demo.louvor", phone: "(15) 90000-0012", birthday: "2002-02-17", functions: ["Guitarra", "Violão"], role: "user", active: true, status: "pending", createdAt: ts(DAY) }]);
  out.push(["meta/bootstrap", { adminUid: P.admin.uid, createdAt: ts(120 * DAY) }]);
  const U = Object.fromEntries(people.map((p) => [p.uid, p]));

  // ---------------------------------------------------------------
  // Repertório
  // ---------------------------------------------------------------
  const songs = [
    ["s-bondade", "Bondade de Deus", "Isaías Saad", "G", 68, ["Adoração"]],
    ["s-explica", "Ninguém Explica Deus", "Preto no Branco", "A", 74, ["Celebração", "Abertura"]],
    ["s-secreto", "Lugar Secreto", "Gabriela Rocha", "D", 70, ["Adoração"]],
    ["s-grande", "Grande É o Senhor", "Adhemar de Campos", "C", 120, ["Celebração", "Abertura"]],
    ["s-aleluia", "Aleluia", "Gabriela Rocha", "G", 72, ["Adoração"]],
    ["s-ousado", "Ousado Amor", "Isaías Saad", "C", 72, ["Adoração", "Apelo"]],
    ["s-promessas", "Deus de Promessas", "Davi Sacer", "B", 76, ["Adoração"]],
    ["s-louvarei", "Te Louvarei", "Toque no Altar", "E", 128, ["Celebração"]],
    ["s-raridade", "Raridade", "Anderson Freire", "C", 66, ["Adoração", "Apelo"]],
    ["s-espirito", "Santo Espírito", "Laura Souguellis", "E", 70, ["Adoração"]],
    ["s-meama", "Me Ama", "Diante do Trono", "G", 132, ["Celebração", "Abertura"]],
    ["s-galileu", "Galileu", "Fernandinho", "E", 76, ["Adoração"]],
    ["s-sangue", "Nada Além do Sangue", "Fernandinho", "G", 70, ["Ceia"]],
    ["s-vive", "Porque Ele Vive", "Harpa Cristã", "G", 76, ["Oferta", "Encerramento"]],
    ["s-pai", "Abba Pai", "Fernanda Brum", "D", 66, ["Adoração", "Ceia"]]
  ];
  const S = {};
  songs.forEach(([id, title, artist, key, bpm, tags], i) => {
    const by = i % 2 ? P.ministro : P.admin;
    S[id] = { title, artist, key, bpm, tags };
    out.push([`songs/${id}`, {
      title, artist, key, bpm, tags,
      cifraUrl: "", youtubeUrl: "https://www.youtube.com/results?search_query=" + encodeURIComponent(`${title} ${artist}`),
      extraUrl: "", extraLabel: "",
      createdBy: by.uid, createdByName: by.name, createdAt: ts((100 - i) * DAY)
    }]);
  });
  const setlist = (...ids) => ids.map((id, i) => {
    const s = S[id];
    return { songId: id, title: s.title, artist: s.artist, key: s.key, bpm: s.bpm, cifraUrl: "", order: i };
  });

  // ---------------------------------------------------------------
  // Escalas
  // ---------------------------------------------------------------
  const part = (...pairs) => pairs.map(([uid, fn]) => ({ uid, name: U[uid].name, function: fn }));
  const teamA = (min) => part([min, "Ministro"], ["demo-bianca", "Vocalista"], [P.ministro.uid === min ? "demo-larissa" : P.ministro.uid, "Violão"], ["demo-julia", "Teclado"], ["demo-thiago", "Baixo"], [P.user.uid, "Bateria"], ["demo-andre", "Áudio"]);
  const teamB = (min) => part([min, "Ministro"], ["demo-camila", "Backing vocal"], ["demo-larissa", "Violão"], ["demo-pedro", "Guitarra"], ["demo-julia", "Teclado"], ["demo-gabriel", "Bateria"], ["demo-andre", "Áudio"]);
  const roteiro = "18:00 - Passagem de som\n18:40 - Oração com a equipe\n19:00 - Abertura / Celebração\n19:20 - Adoração\n20:30 - Ministração da Palavra\n21:10 - Apelo e encerramento";

  // Confirmação de presença: escalas passadas já confirmadas; nas próximas,
  // o criador entra confirmado e parte da equipe ainda não respondeu.
  // O usuário da demonstração (Rafa) fica pendente para ver o aviso.
  const demoConfirmations = (id, date, participants, creator) => {
    const past = iso(date) < iso(new Date());
    const out = {};
    [...new Set(participants.map((p) => p.uid))].forEach((uid, i) => {
      const yes = past || uid === creator.uid || (uid !== P.user.uid && (id.length + i) % 3 !== 0);
      if (yes) out[uid] = ts((past ? 10 : 1) * DAY - i * 36e5);
    });
    return out;
  };

  const schedules = [];
  const sch = (id, title, date, time, team, songIds, creator, extra = {}) => {
    const participants = team;
    schedules.push(id);
    out.push([`schedules/${id}`, {
      title, date: iso(date), time, notes: extra.notes || "",
      participants, participantIds: [...new Set(participants.map((p) => p.uid))],
      songs: setlist(...songIds), roteiro: extra.roteiro || "",
      confirmations: demoConfirmations(id, date, participants, creator),
      createdBy: creator.uid, createdByName: creator.name, createdAt: ts(20 * DAY),
      updatedAt: ts(2 * DAY), updatedBy: creator.uid, updatedByName: creator.name,
      ...(extra.chat || {})
    }]);
  };

  // Histórico (últimos domingos) para relatórios e "músicas mais tocadas"
  const hist = [
    ["s-explica", "s-bondade", "s-secreto", "s-ousado"],
    ["s-meama", "s-aleluia", "s-promessas", "s-sangue"],
    ["s-grande", "s-bondade", "s-raridade", "s-vive"],
    ["s-louvarei", "s-espirito", "s-galileu", "s-bondade"],
    ["s-explica", "s-secreto", "s-pai", "s-ousado"],
    ["s-meama", "s-bondade", "s-aleluia", "s-vive"]
  ];
  hist.forEach((ids, i) => {
    const min = i % 3 === 0 ? P.admin : i % 3 === 1 ? P.ministro : U["demo-camila"];
    sch(`h${i}`, "Culto de Domingo", sunday(-(i + 1)), "18:00", i % 2 ? teamB(min.uid) : teamA(min.uid), ids, min, { roteiro });
  });

  // Próximas escalas
  const nextSun = sunday(0);
  const chatMsgs = [
    [P.ministro.uid, "Pessoal, montei o repertório de domingo. Deem uma olhada e me falem se o tom de Lugar Secreto fica bom pra vocês 🙏", 30],
    ["demo-bianca", "Pra mim fica ótimo em D!", 28],
    [P.user.uid, "Chego 16:50 pra montar a bateria 🥁", 20],
    ["demo-andre", "Combinado, a mesa de som já vai estar ligada.", 18],
    [P.admin.uid, "Bora! Lembrando que a oração com a equipe é às 17:40 😉", 6]
  ];
  const lastMsg = chatMsgs.at(-1);
  sch("e1", "Culto de Domingo", nextSun, "18:00", teamA(P.ministro.uid).concat(part([P.admin.uid, "Backing vocal"])),
    ["s-explica", "s-grande", "s-secreto", "s-bondade", "s-vive"], P.ministro,
    { roteiro, notes: "Santa Ceia neste culto.", chat: { messageCount: chatMsgs.length, lastMessageAt: now - lastMsg[2] * 60e3, lastMessageBy: lastMsg[0], lastMessageName: U[lastMsg[0]].name } });
  chatMsgs.forEach(([uid, text, minAgo], i) => {
    out.push([`schedules/e1/messages/m${i}`, { text, uid, name: U[uid].name, createdAt: ts(minAgo * 60e3), clientAt: now - minAgo * 60e3 }]);
  });

  sch("e2", "Culto de Jovens", weekday(6, 0), "20:00",
    part([U["demo-camila"].uid, "Ministro"], ["demo-larissa", "Vocalista"], ["demo-pedro", "Guitarra"], ["demo-thiago", "Baixo"], ["demo-gabriel", "Bateria"], ["demo-andre", "Áudio"]),
    ["s-meama", "s-louvarei", "s-galileu", "s-raridade"], P.admin);
  sch("e3", "Culto de Domingo", sunday(1), "18:00", teamB(P.admin.uid), ["s-meama", "s-aleluia", "s-espirito", "s-promessas"], P.admin, { roteiro });
  sch("e4", "Culto de Domingo", sunday(2), "18:00", teamA(U["demo-camila"].uid).concat(part([P.ministro.uid, "Vocalista"])), ["s-grande", "s-ousado", "s-pai", "s-sangue"], P.admin);
  sch("e5", "Culto de Domingo", sunday(3), "18:00", teamB(P.ministro.uid), [], P.ministro);
  // Quintas (20h) e domingos de manhã (10h): aparecem na visão do mês
  for (let w = -2; w <= 3; w++) {
    sch(`q${w + 2}`, "Culto de Quinta", weekday(4, w), "20:00", w % 2 ? teamA(U["demo-camila"].uid) : teamB(P.ministro.uid), w < 0 ? hist[w + 2] : [], U["demo-camila"]);
    sch(`m${w + 2}`, "Culto de Domingo - Manhã", sunday(w), "10:00", w % 2 ? teamB(P.admin.uid) : teamA(U["demo-camila"].uid), w < 0 ? hist[w + 4] : [], P.admin);
  }

  // ---------------------------------------------------------------
  // Indisponibilidades (um dia por documento, como o app grava)
  // ---------------------------------------------------------------
  const block = (uid, start, days) => {
    for (let i = 0; i < days; i++) {
      out.push([`unavailability/u-${uid}-${iso(addDays(start, i))}`, { userId: uid, userName: U[uid].name, start: iso(addDays(start, i)), end: iso(addDays(start, i)), createdBy: uid, createdAt: ts(3 * DAY) }]);
    }
  };
  block(P.user.uid, addDays(sunday(4), -2), 3);   // viagem: sexta a domingo
  block("demo-julia", addDays(sunday(1), 3), 1);
  block("demo-pedro", sunday(1), 1);              // conflito: Pedro está escalado neste domingo
  block("demo-bianca", addDays(sunday(2), 5), 4);

  // ---------------------------------------------------------------
  // Agenda da igreja
  // ---------------------------------------------------------------
  const ev = (id, title, type, date, time, extra = {}) => out.push([`events/${id}`, {
    title, type, date: iso(date), time, endTime: extra.endTime || "", location: extra.location || "Igreja",
    description: extra.description || "", seriesId: extra.seriesId || null,
    createdBy: P.admin.uid, createdByName: P.admin.name, createdAt: ts(30 * DAY)
  }]);
  for (let w = -2; w <= 5; w++) ev(`ev-culto-${w + 2}`, "Culto de Domingo", "Culto", sunday(w), "18:00", { endTime: "20:30", seriesId: "demo-cultos" });
  for (let w = 0; w <= 3; w++) ev(`ev-ensaio-${w}`, "Ensaio do louvor", "Ensaio", weekday(4, w), "20:00", { endTime: "22:00", seriesId: "demo-ensaios" });
  ev("ev-conf", "Conferência de Adoração", "Conferência", addDays(sunday(3), -1), "09:00", { endTime: "18:00", description: "Inscrições na secretaria." });
  ev("ev-reuniao", "Reunião da equipe de louvor", "Reunião", weekday(2, 1), "20:00", { location: "Sala 2" });

  // ---------------------------------------------------------------
  // Ministério de áudio (aba Áudio: só quem tem a função Áudio vê)
  // ---------------------------------------------------------------
  const audioTeam = ["demo-andre", P.admin.uid, P.user.uid, "demo-gabriel"];
  const nameOf = (uid) => U[uid]?.name || uid;
  let k = 0;
  const aud = (date, tipo, who, confirmado, extra = {}) => {
    const d = iso(date);
    const id = `a-${d}-${tipo.replace(/\W+/g, "")}`;
    out.push([`audioSchedules/${id}`, {
      date: d, tipo, titulo: extra.titulo || "",
      responsavelId: who && U[who] ? who : null,
      responsavel: who ? (U[who] ? nameOf(who) : who) : "VAGO",
      confirmado: !!confirmado, avisadoWhatsEm: null, avisadoEmailEm: null,
      createdBy: P.admin.uid, createdByName: P.admin.name, createdAt: ts(40 * DAY), ...(extra.data || {})
    }]);
  };
  for (let w = -3; w <= 4; w++) {
    const past = w < 0;
    const pick = (n) => audioTeam[(k++ + n) % audioTeam.length];
    // Quinta (semana w) e domingo manhã/noite
    const qui = weekday(4, w);
    aud(qui, "Quinta", pick(0), past || w === 0);
    aud(sunday(w), "Domingo Manhã", pick(0), past || (w === 0 || w === 2));
    aud(sunday(w), "Domingo Noite", pick(0), past);
  }
  // Histórico do sistema antigo: nome sem cadastro no app
  aud(addDays(sunday(-2), -1), "Extra", "Vinicius", true, { titulo: "Batismo" });
  // Escala vaga e um evento extra
  aud(addDays(sunday(3), -1), "Extra", null, false, { titulo: "Conferência de Adoração" });
  // Garante as escalas de quem entra na demonstração (Início, selo e "Confirmar")
  aud(sunday(1), "Domingo Noite", P.user.uid, false, { data: { autoPush7d: P.user.uid, autoEmail7d: P.user.uid } });
  aud(sunday(0), "Domingo Noite", P.admin.uid, false, { data: { avisadoWhatsEm: new Date(now - DAY).toISOString() } });
  aud(sunday(4), "Domingo Manhã", P.user.uid, false); // conflito: Rafa marcou indisponibilidade
  out.push(["audioConfig/notificacoes", {
    whatsappAtivo: true, emailAtivo: true, pushAtivo: true, automaticoAtivo: true,
    lembretesDias: [7, 3], antecedenciaDias: 7, emailsCopia: "",
    assunto: "Escala Áudio — {data} ({tipo})",
    importadoEm: ts(30 * DAY), importadoPor: P.admin.uid
  }]);
  out.push(["audioPrivate/demo-andre", { callmebotKey: "123456", updatedAt: ts(30 * DAY) }]);

  return out;
}
