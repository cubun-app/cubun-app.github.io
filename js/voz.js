// Voz del propio dispositivo (gratis y sin Gemini) y sonidos cortos de acierto y error.
const sintesis = globalThis.speechSynthesis;
const RARAS = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|ralph|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley/i;
let guardada;

const voces = () => sintesis?.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang) && !RARAS.test(v.name) && (v.localService || navigator.onLine)) ?? [];      // las voces de Google en Chrome necesitan internet
/** true si hay voz en inglés. Algunos navegadores cargan la lista un poco después. */
export async function hayVoz() {
  if (!sintesis) return false;
  if (!voces().length) await new Promise((r) => { sintesis.addEventListener('voiceschanged', r, { once: true }); setTimeout(r, 1200); });
  return voces().length > 0;
}
function mejor(acento) {
  const nota = (v) => (v.lang.replace('_', '-') === acento ? 4 : 0) + (v.localService ? 2 : 0) + (/natural|enhanced|premium|siri/i.test(v.name) ? 1 : 0);
  return voces().sort((a, b) => nota(b) - nota(a))[0];
}
/**
 * Dice un texto. La promesa termina cuando acaba o cuando alguien llama a callar(): true si se oyó entero.
 * Algunos navegadores olvidan avisar del final; un reloj evita que la charla se quede esperando.
 */
let cortar;
export function decir(texto, { acento = 'en-US', lento = false, ritmo = 0.92, alEmpezar } = {}) {
  callar();
  const v = sintesis && mejor(acento);
  if (!v || !texto) return Promise.resolve(null);
  return new Promise((listo) => {
    const u = guardada = new SpeechSynthesisUtterance(texto);     // se guarda: Safari descarta la frase si nadie la referencia
    u.voice = v;
    u.lang = v.lang;
    u.rate = lento ? 0.6 : ritmo;
    let reloj;
    const fin = (entero) => { clearTimeout(reloj); if (cortar === fin) cortar = null; u.onend = u.onerror = null; listo(entero); };
    const vigilar = (ms) => { clearTimeout(reloj); reloj = setTimeout(() => { sintesis.cancel(); fin(null); }, ms); };
    cortar = fin;
    u.onstart = () => { vigilar(4000 + (texto.length * 130) / u.rate); alEmpezar?.(); };
    u.onend = () => fin(true);
    u.onerror = (e) => fin(['canceled', 'interrupted'].includes(e?.error) ? false : null);
    vigilar(9000);              // si ni siquiera empieza
    sintesis.speak(u);
  });
}
export function callar() { guardada = null; const c = cortar; cortar = null; sintesis?.cancel(); c?.(false); }
/** El celular solo deja sonar después de un toque: se llama dentro del clic. */
export function despertar() { if (sintesis && !sintesis.speaking) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; sintesis.speak(u); } }
/** Separa en frases sin cortar abreviaturas ni números. */
export const frasesDe = (t) => t.replace(/\s+/g, ' ').match(/(?:[^.!?]|[.](?=\d|[a-z]))+(?:[.!?]+["'”’)]*|$)/gi)?.map((x) => x.trim()).filter(Boolean) ?? [];

/** Lee un texto largo frase por frase: se puede pausar, retroceder y cambiar la velocidad sin crear audio. */
export class Lector {
  constructor(texto, { acento = 'en-US', alCambiar = () => {} } = {}) { Object.assign(this, { frases: frasesDe(texto), acento, alCambiar, i: 0, ritmo: 0.92, sonando: false, vuelta: 0 }); }
  /** Mantiene la pantalla encendida mientras lee: si se bloquea, el celular corta la voz. */
  despierta(si) {
    this.pantalla?.then((w) => w?.release()).catch(() => {});
    this.pantalla = si ? navigator.wakeLock?.request('screen').catch(() => {}) : null;
    this.alOcultar ??= () => { if (document.hidden && matchMedia('(pointer: coarse)').matches) this.pausar(); };
    document[si ? 'addEventListener' : 'removeEventListener']('visibilitychange', this.alOcultar);
  }
  async tocar() {
    const mia = ++this.vuelta;
    this.despierta(true);
    if (this.i >= this.frases.length) this.i = 0;
    this.sonando = true;
    this.alCambiar();
    while (this.i < this.frases.length) {
      const entero = await decir(this.frases[this.i], { acento: this.acento, ritmo: this.ritmo });
      if (mia !== this.vuelta) return;
      if (!entero && !(await hayVoz())) { this.error = true; break; }
      this.i++;
      this.alCambiar();
    }
    this.sonando = false;
    this.despierta(false);
    this.alCambiar();
  }
  pausar() { this.vuelta++; this.sonando = false; this.despierta(false); callar(); this.alCambiar(); }
  ir(i) { const seguir = this.sonando; this.pausar(); this.i = Math.max(0, Math.min(i, this.frases.length - 1)); this.alCambiar(); if (seguir) this.tocar(); }
  cambiar(datos) { Object.assign(this, datos); this.ir(this.i); }
}

let ctx;
// Acierto: tres notas de campana que suben (mi, si, mi), cada una con un armónico suave y una cola que se apaga sola.
function campanilla(notas) {
  notas.forEach((f, i) => {
    const t = ctx.currentTime + i * 0.085;
    for (const [armonico, fuerza] of [[1, 0.13], [2, 0.03]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f * armonico;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(fuerza, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.6);
    }
  });
}

export function sonar(tipo) {
  try {
    ctx ??= new AudioContext();
    ctx.resume();
    if (tipo === 'bien') return campanilla([659.25, 987.77, 1318.51]);
    const notas = { mal: [220, 180], fin: [523, 659, 784, 1047] }[tipo];
    notas.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.09;
      o.frequency.value = f;
      o.type = tipo === 'mal' ? 'triangle' : 'sine';
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.25);
    });
  } catch { /* sin audio, la práctica sigue igual */ }
}
