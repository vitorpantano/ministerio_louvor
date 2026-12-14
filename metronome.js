// =====================================================================
//  metronome.js
//  Metrônomo de alta precisão com Web Audio API (sem arquivos de áudio).
//  Usa o padrão "lookahead scheduler": os cliques são agendados no
//  relógio do AudioContext (precisão de amostra) e um Web Worker mantém
//  o "tick" do agendador mesmo com a aba em segundo plano.
// =====================================================================

const TIME_SIGNATURES = {
  // clicks: cliques por compasso | perBeat: cliques por pulso do BPM
  // accents: 2 = tempo forte, 1 = acento secundário, 0 = fraco
  "4/4": { clicks: 4, perBeat: 1, accents: [2, 0, 0, 0] },
  "3/4": { clicks: 3, perBeat: 1, accents: [2, 0, 0] },
  // 6/8: o BPM se refere à semínima pontuada (2 pulsos por compasso),
  // e o metrônomo clica as 6 colcheias, acentuando 1 e 4.
  "6/8": { clicks: 6, perBeat: 3, accents: [2, 0, 0, 1, 0, 0] }
};

export const MIN_BPM = 30;
export const MAX_BPM = 260;

function createTickWorker() {
  const src = `
    let timer = null, interval = 25;
    self.onmessage = (e) => {
      if (e.data === 'start') { clearInterval(timer); timer = setInterval(() => postMessage('tick'), interval); }
      else if (e.data === 'stop') { clearInterval(timer); timer = null; }
      else if (e.data && e.data.interval) { interval = e.data.interval; if (timer) { clearInterval(timer); timer = setInterval(() => postMessage('tick'), interval); } }
    };`;
  try {
    const url = URL.createObjectURL(new Blob([src], { type: "application/javascript" }));
    return new Worker(url);
  } catch {
    return null; // fallback para setInterval
  }
}

export class Metronome {
  constructor() {
    this.bpm = 80;
    this.timeSig = "4/4";
    this.volume = 0.8;
    this.isPlaying = false;
    this.ctx = null;
    this.master = null;
    this.current = 0;
    this.nextNoteTime = 0;
    this.lookahead = 25; // ms
    this.scheduleAhead = 0.1; // s
    this.queue = [];
    this.listeners = new Set();
    this.stateListeners = new Set();
    this.raf = null;
    this.fallbackTimer = null;
    this.taps = [];
    this.worker = createTickWorker();
    if (this.worker) this.worker.onmessage = () => this.scheduler();
  }

  get pattern() {
    return TIME_SIGNATURES[this.timeSig] || TIME_SIGNATURES["4/4"];
  }

  onBeat(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  onState(fn) { this.stateListeners.add(fn); return () => this.stateListeners.delete(fn); }
  emitBeat(i) { this.listeners.forEach((fn) => fn(i, this.pattern)); }
  emitState() { this.stateListeners.forEach((fn) => fn(this)); }

  setBpm(bpm) {
    const v = Math.round(Number(bpm));
    if (!Number.isFinite(v)) return;
    this.bpm = Math.min(MAX_BPM, Math.max(MIN_BPM, v));
    this.emitState();
  }

  setTimeSignature(sig) {
    if (!TIME_SIGNATURES[sig]) return;
    this.timeSig = sig;
    this.current = 0;
    this.emitState();
  }

  setVolume(v) {
    this.volume = Math.min(1, Math.max(0, Number(v)));
    if (this.master) this.master.gain.value = this.volume;
  }

  // Tap tempo: média dos últimos intervalos
  tap() {
    const now = performance.now();
    if (this.taps.length && now - this.taps[this.taps.length - 1] > 2000) this.taps = [];
    this.taps.push(now);
    if (this.taps.length > 5) this.taps.shift();
    if (this.taps.length >= 2) {
      const diffs = this.taps.slice(1).map((t, i) => t - this.taps[i]);
      const avg = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      this.setBpm(60000 / avg);
    }
    return this.bpm;
  }

  secondsPerClick() {
    return 60 / this.bpm / this.pattern.perBeat;
  }

  scheduleClick(index, time) {
    const accent = this.pattern.accents[index] ?? 0;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = accent === 2 ? "square" : "sine";
    osc.frequency.value = accent === 2 ? 1760 : accent === 1 ? 1320 : 990;
    const peak = accent === 2 ? 0.9 : accent === 1 ? 0.7 : 0.55;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.exponentialRampToValueAtTime(peak, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
    osc.connect(env).connect(this.master);
    osc.start(time);
    osc.stop(time + 0.07);
    this.queue.push({ index, time });
  }

  scheduler() {
    if (!this.isPlaying || !this.ctx) return;
    while (this.nextNoteTime < this.ctx.currentTime + this.scheduleAhead) {
      this.scheduleClick(this.current, this.nextNoteTime);
      this.nextNoteTime += this.secondsPerClick();
      this.current = (this.current + 1) % this.pattern.clicks;
    }
  }

  drawLoop = () => {
    if (!this.isPlaying) return;
    const now = this.ctx.currentTime;
    let last = null;
    while (this.queue.length && this.queue[0].time <= now) last = this.queue.shift();
    if (last) this.emitBeat(last.index);
    this.raf = requestAnimationFrame(this.drawLoop);
  };

  async start() {
    if (this.isPlaying) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error("Seu navegador não suporta Web Audio API.");
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") await this.ctx.resume();
    this.isPlaying = true;
    this.current = 0;
    this.queue = [];
    this.nextNoteTime = this.ctx.currentTime + 0.06;
    if (this.worker) this.worker.postMessage("start");
    else this.fallbackTimer = setInterval(() => this.scheduler(), this.lookahead);
    this.scheduler();
    this.raf = requestAnimationFrame(this.drawLoop);
    this.requestWakeLock();
    this.emitState();
  }

  stop() {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    if (this.worker) this.worker.postMessage("stop");
    clearInterval(this.fallbackTimer);
    cancelAnimationFrame(this.raf);
    this.queue = [];
    this.current = 0;
    this.releaseWakeLock();
    this.emitBeat(-1);
    this.emitState();
  }

  toggle() { return this.isPlaying ? this.stop() : this.start(); }

  // Mantém a tela acesa enquanto o metrônomo toca (quando suportado)
  async requestWakeLock() {
    try { if ("wakeLock" in navigator) this.wakeLock = await navigator.wakeLock.request("screen"); } catch { /* ignore */ }
  }
  releaseWakeLock() {
    try { this.wakeLock?.release(); } catch { /* ignore */ }
    this.wakeLock = null;
  }
}

// =====================================================================
//  MetronomePanel - interface (bottom sheet no mobile / modal no desktop)
//  + "mini player" flutuante quando o painel é fechado tocando.
// =====================================================================
export class MetronomePanel {
  constructor(metronome) {
    this.m = metronome;
    this.title = "";
    this.host = null;
    this.isOpen = false;
    this.m.onBeat((i, p) => this.renderBeat(i, p));
    this.m.onState(() => this.syncState());
    window.addEventListener("keydown", (e) => {
      if (!this.isOpen) return;
      const tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      if (e.code === "Space") { e.preventDefault(); this.m.toggle(); }
      if (e.key === "ArrowUp" || e.key === "ArrowRight") this.m.setBpm(this.m.bpm + 1);
      if (e.key === "ArrowDown" || e.key === "ArrowLeft") this.m.setBpm(this.m.bpm - 1);
      if (e.key === "Escape") this.close();
    });
  }

  mount(host) {
    this.host = host;
    host.innerHTML = `
      <div data-metro-overlay class="hidden fixed inset-0 z-[60] flex items-end sm:items-center justify-center">
        <div data-metro-close class="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"></div>
        <div class="relative w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl animate-sheet safe-bottom">
          <div class="flex justify-center pt-3 sm:hidden"><span class="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700"></span></div>
          <div class="flex items-start justify-between px-6 pt-4">
            <div class="min-w-0">
              <p class="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">Metrônomo</p>
              <h3 data-metro-title class="truncate text-lg font-bold text-slate-900 dark:text-white">Avulso</h3>
            </div>
            <button data-metro-close class="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800" aria-label="Fechar">
              <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12"/></svg>
            </button>
          </div>

          <div class="flex flex-col items-center px-6 pb-6 pt-4">
            <div class="relative my-2 flex h-44 w-44 items-center justify-center">
              <div data-metro-pulse class="metro-pulse absolute inset-0 rounded-full bg-brand-500/15 dark:bg-brand-400/15"></div>
              <div class="relative flex h-36 w-36 flex-col items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-xl shadow-brand-600/30">
                <span data-metro-bpm class="text-5xl font-extrabold tabular-nums leading-none">80</span>
                <span class="mt-1 text-xs font-semibold uppercase tracking-widest text-white/80">BPM</span>
              </div>
            </div>

            <div data-metro-dots class="mt-3 flex h-4 items-center gap-2"></div>

            <div class="mt-5 flex w-full items-center justify-between gap-2">
              <button data-metro-step="-5" class="metro-step">−5</button>
              <button data-metro-step="-1" class="metro-step">−1</button>
              <input data-metro-range type="range" min="${MIN_BPM}" max="${MAX_BPM}" value="80" class="mx-1 w-full accent-brand-600" aria-label="BPM">
              <button data-metro-step="1" class="metro-step">+1</button>
              <button data-metro-step="5" class="metro-step">+5</button>
            </div>

            <div class="mt-5 grid w-full grid-cols-3 gap-2" data-metro-sigs>
              ${Object.keys(TIME_SIGNATURES).map((s) => `<button data-metro-sig="${s}" class="rounded-xl border px-3 py-2 text-sm font-semibold transition">${s}</button>`).join("")}
            </div>
            <p data-metro-hint class="mt-2 h-4 text-center text-[11px] text-slate-400"></p>

            <div class="mt-4 flex w-full items-center gap-3">
              <button data-metro-tap class="flex-1 rounded-2xl bg-slate-100 py-3.5 text-sm font-bold text-slate-700 transition active:scale-95 dark:bg-slate-800 dark:text-slate-200">TAP</button>
              <button data-metro-play class="flex-[2] rounded-2xl bg-brand-600 py-3.5 text-base font-bold text-white shadow-lg shadow-brand-600/30 transition hover:bg-brand-700 active:scale-95">▶ Play</button>
            </div>

            <label class="mt-4 flex w-full items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>🔈</span>
              <input data-metro-vol type="range" min="0" max="1" step="0.05" value="0.8" class="w-full accent-brand-600" aria-label="Volume">
              <span>🔊</span>
            </label>
            <p class="mt-3 hidden text-center text-[11px] text-slate-400 sm:block">Atalhos: Espaço (play/stop) · ↑↓ (BPM) · Esc (fechar)</p>
          </div>
        </div>
      </div>

      <button data-metro-mini class="hidden fixed bottom-24 right-4 z-40 lg:bottom-6 flex items-center gap-2 rounded-full bg-slate-900 py-2 pl-2 pr-4 text-sm font-semibold text-white shadow-xl dark:bg-brand-600">
        <span data-metro-mini-dot class="metro-mini-dot h-8 w-8 rounded-full bg-brand-500 grid place-items-center">♪</span>
        <span data-metro-mini-label>80 BPM</span>
        <span data-metro-mini-stop class="ml-1 rounded-full bg-white/15 px-2 py-0.5 text-xs">■ Parar</span>
      </button>`;

    const $ = (s) => host.querySelector(s);
    this.el = {
      overlay: $("[data-metro-overlay]"),
      title: $("[data-metro-title]"),
      bpm: $("[data-metro-bpm]"),
      range: $("[data-metro-range]"),
      dots: $("[data-metro-dots]"),
      pulse: $("[data-metro-pulse]"),
      play: $("[data-metro-play]"),
      hint: $("[data-metro-hint]"),
      vol: $("[data-metro-vol]"),
      mini: $("[data-metro-mini]"),
      miniLabel: $("[data-metro-mini-label]"),
      miniDot: $("[data-metro-mini-dot]")
    };

    host.querySelectorAll("[data-metro-close]").forEach((b) => b.addEventListener("click", () => this.close()));
    host.querySelectorAll("[data-metro-step]").forEach((b) =>
      b.addEventListener("click", () => this.m.setBpm(this.m.bpm + Number(b.dataset.metroStep)))
    );
    host.querySelectorAll("[data-metro-sig]").forEach((b) =>
      b.addEventListener("click", () => this.m.setTimeSignature(b.dataset.metroSig))
    );
    this.el.range.addEventListener("input", (e) => this.m.setBpm(e.target.value));
    this.el.vol.addEventListener("input", (e) => this.m.setVolume(e.target.value));
    $("[data-metro-tap]").addEventListener("click", () => this.m.tap());
    this.el.play.addEventListener("click", () => this.safeToggle());
    this.el.mini.addEventListener("click", (e) => {
      if (e.target.closest("[data-metro-mini-stop]")) { this.m.stop(); return; }
      this.open();
    });
    this.syncState();
  }

  async safeToggle() {
    try { await this.m.toggle(); } catch (err) { alert(err.message); }
  }

  /**
   * Abre o painel. Opções: { bpm, title, timeSig, autoplay }
   */
  open(opts = {}) {
    if (!this.host) return;
    if (opts.bpm) {
      const wasPlaying = this.m.isPlaying;
      this.m.setBpm(opts.bpm);
      if (opts.title !== undefined) this.title = opts.title;
      if (wasPlaying) { this.m.stop(); this.m.start(); }
    } else if (opts.title !== undefined) {
      this.title = opts.title;
    }
    if (opts.timeSig) this.m.setTimeSignature(opts.timeSig);
    this.el.overlay.classList.remove("hidden");
    this.isOpen = true;
    this.syncState();
    if (opts.autoplay) this.m.start().catch(() => {});
  }

  close() {
    if (!this.el) return;
    this.el.overlay.classList.add("hidden");
    this.isOpen = false;
    this.syncState();
  }

  syncState() {
    if (!this.el) return;
    const { bpm, timeSig, isPlaying } = this.m;
    this.el.bpm.textContent = bpm;
    this.el.range.value = bpm;
    this.el.title.textContent = this.title || "Avulso";
    this.el.play.textContent = isPlaying ? "■ Stop" : "▶ Play";
    this.el.play.classList.toggle("bg-rose-600", isPlaying);
    this.el.play.classList.toggle("hover:bg-rose-700", isPlaying);
    this.el.play.classList.toggle("bg-brand-600", !isPlaying);
    this.el.hint.textContent = timeSig === "6/8" ? "6/8: BPM na semínima pontuada (clique em cada colcheia)" : "";
    this.host.querySelectorAll("[data-metro-sig]").forEach((b) => {
      const active = b.dataset.metroSig === timeSig;
      b.className = "rounded-xl border px-3 py-2 text-sm font-semibold transition " +
        (active
          ? "border-brand-600 bg-brand-600 text-white"
          : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800");
    });
    this.el.miniLabel.textContent = `${bpm} BPM${this.title ? " · " + this.title : ""}`;
    this.el.mini.classList.toggle("hidden", !(isPlaying && !this.isOpen));
    this.el.mini.classList.toggle("flex", isPlaying && !this.isOpen);
    if (!this.el.dots.children.length || this.el.dots.children.length !== this.m.pattern.clicks) this.renderDots(-1);
  }

  renderDots(active) {
    const p = this.m.pattern;
    this.el.dots.innerHTML = p.accents.map((a, i) => {
      const on = i === active;
      const base = a === 2 ? "h-4 w-4" : a === 1 ? "h-3.5 w-3.5" : "h-3 w-3";
      const color = on
        ? (a === 2 ? "bg-amber-400 scale-125" : "bg-brand-500 scale-125")
        : "bg-slate-200 dark:bg-slate-700";
      return `<span class="${base} ${color} rounded-full transition-transform duration-75"></span>`;
    }).join("");
  }

  renderBeat(i, p) {
    if (!this.el) return;
    this.renderDots(i);
    if (i < 0) return;
    const strong = p.accents[i] === 2;
    for (const el of [this.el.pulse, this.el.miniDot]) {
      el.classList.remove("beat", "beat-strong");
      void el.offsetWidth; // reinicia a animação
      el.classList.add(strong ? "beat-strong" : "beat");
    }
  }
}
