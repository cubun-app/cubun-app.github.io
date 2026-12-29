import { hoyLocal, sumarDias } from './vocabulario.js';

const CONECTORES = ['because', 'so', 'but', 'although', 'though', 'however', 'therefore', 'while', 'since', 'unless', 'if', 'then', 'also',
  'besides', 'instead', 'even though', 'as well', 'for example', 'for instance', 'on the other hand', 'in addition', 'as a result', 'that is why', "that's why", 'first', 'finally', 'after that', 'before', 'when', 'until', 'actually', 'in fact', 'despite'];
export const palabrasDe = (t) => (t ?? '').toLowerCase().replace(/[\u2018\u2019]/g, "'").match(/[a-z]+(?:['-][a-z]+)*/g) ?? [];
const PAUSA = 250, CORTE = 3000;       // ms: menos no es pausa; más, ya no estabas hablando

/** Tiempo y pausas de tu voz, medidos con el micrófono (no con la transcripción). */
export class Habla {
  constructor() { this.reiniciar(); }
  reiniciar() { this.inicio = this.ultima = null; this.muerto = 0; this.pausas = []; }
  bloque(hayVoz, ahora) {
    if (!hayVoz) return;
    if (this.inicio === null) this.inicio = ahora;
    else {
      const hueco = ahora - this.ultima;
      if (hueco > CORTE) this.muerto += hueco;
      else if (hueco >= PAUSA) this.pausas.push(Math.round(hueco));
    }
    this.ultima = ahora;
  }
  tomar() {
    const r = { hablaMs: this.inicio === null ? 0 : Math.round(this.ultima - this.inicio - this.muerto + 40), pausas: this.pausas };
    this.reiniciar();
    return r;
  }
}

const suma = (xs) => xs.reduce((a, b) => a + b, 0);
const div = (a, b) => (b ? a / b : null);

/** Métricas de una o varias charlas a partir de sus eventos. null = no hay datos suficientes. */
export function resumir(eventos) {
  const de = (t) => eventos.filter((e) => e.t === t);
  const mios = de('yo').map((e) => ({ ...e, palabras: palabrasDe(e.texto) })).filter((e) => e.palabras.length);
  const total = suma(mios.map((e) => e.palabras.length));
  const conVoz = mios.filter((e) => e.hablaMs > 500);
  const pausas = mios.flatMap((e) => e.pausas ?? []);
  const texto = mios.map((e) => ` ${e.palabras.join(' ')} `).join(' ');
  const conectores = suma(CONECTORES.map((c) => texto.split(` ${c} `).length - 1));
  const errores = de('error');
  const ayudas = Object.fromEntries(['repetir', 'lento', 'otras', 'ver'].map((c) => [c, de('ayuda').filter((e) => e.cual === c).length]));
  return {
    hablaMs: suma(mios.map((e) => e.hablaMs ?? 0)),
    turnos: mios.length, palabras: total, distintas: new Set(mios.flatMap((e) => e.palabras)).size,
    ppm: div(suma(conVoz.map((e) => e.palabras.length)) * 60000, suma(conVoz.map((e) => e.hablaMs))),
    porRespuesta: div(total, mios.length),
    conectores100: total >= 20 ? (conectores * 100) / total : null,
    pausaSeg: div(suma(pausas) / 1000, pausas.length),
    completas: div(mios.filter((e) => e.palabras.length >= 6).length * 100, mios.length),
    errores: errores.length, errores100: total >= 20 ? (errores.length * 100) / total : null,
    ayudas, respuestasCoach: de('coach').length,
    sinTexto: div((de('coach').length - Math.min(ayudas.ver, de('coach').length)) * 100, de('coach').length),
  };
}

/** Duración activa: suma de los tramos entre eventos, sin contar pausas largas ni una ventana olvidada. */
export function duracionMs(eventos) {
  let total = 0;
  for (let i = 1; i < eventos.length; i++) if (eventos[i - 1].t !== 'pausa') total += Math.min(Math.max(0, eventos[i].ms - eventos[i - 1].ms), 120000);
  return total;
}

export const fechaDe = (id) => `${id.slice(0, 4)}-${id.slice(4, 6)}-${id.slice(6, 8)}`;

export function porDia(charlas, dias, hoy = hoyLocal()) {
  const mapa = new Map(Array.from({ length: dias }, (_, i) => [sumarDias(hoy, i - dias + 1), 0]));
  for (const c of charlas) if (mapa.has(fechaDe(c.id))) mapa.set(fechaDe(c.id), mapa.get(fechaDe(c.id)) + duracionMs(c.eventos) / 60000);
  return [...mapa].map(([fecha, min]) => ({ fecha, min }));
}

export const TIPOS_ERROR = {
  'verb tense': 'Tiempos verbales', agreement: 'Concordancia', article: 'Artículos', preposition: 'Preposiciones', 'word choice': 'Elección de palabras',
  'word order': 'Orden de la frase', pronoun: 'Pronombres', plural: 'Plurales', 'verb pattern': 'Verbo + to / -ing', other: 'Otros',
};
/** Une los tipos de Preply («Articles», «Present simple»…) con los de la app. */
export function tipoDe(texto = '') {
  const t = texto.toLowerCase();
  for (const [clave, patron] of [['verb pattern', /pattern|gerund|infinitive/], ['article', /article|determiner/], ['preposition', /preposition/], ['agreement', /agreement/],
    ['verb tense', /tense|present|past|future|perfect|conditional|continuous/], ['word order', /order|structure|clause/], ['pronoun', /pronoun/], ['plural', /plural|noun/], ['word choice', /choice|vocab|collocation/]]) if (patron.test(t)) return clave;
  return 'other';
}
export function frecuentes(errores) {
  const grupos = new Map();
  for (const e of errores) {
    const tipo = TIPOS_ERROR[e.tipo] ? e.tipo : tipoDe(e.tipo);
    if (!grupos.has(tipo)) grupos.set(tipo, []);
    grupos.get(tipo).push(e);
  }
  return [...grupos].map(([tipo, lista]) => ({ tipo, nombre: TIPOS_ERROR[tipo], lista })).sort((a, b) => b.lista.length - a.lista.length);
}
