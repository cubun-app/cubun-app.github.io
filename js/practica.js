// Ejercicios de la sección Palabras. Todo es local: no usa servidor ni Gemini. `azar` se recibe para poder probarlo.
import { claveDe, sumarDias } from './vocabulario.js';

export const mezclar = (xs, azar) => xs.map((x) => [azar(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
/** Recuerda resultados: armar cada ejercicio compara la palabra con todas las demás. */
function conMemoria(f) {
  const m = new Map();
  return (t) => { let r = m.get(t); if (r === undefined) { if (m.size > 6000) m.clear(); m.set(t, r = f(t)); } return r; };
}
export const normal = conMemoria((t) => String(t).toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[-\u2013\u2014]/g, ' ').replace(/[^\p{L}\p{N}' ]/gu, ' ').replace(/\s+/g, ' ').trim());
const sinTildes = conMemoria((t) => normal(t).normalize('NFD').replace(/[\u0300-\u036f]/g, ''));

function distancia(a, b) {
  let fila = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) nueva[j] = Math.min(nueva[j - 1] + 1, fila[j] + 1, fila[j - 1] + (a[i - 1] !== b[j - 1]));
    fila = nueva;
  }
  return fila[b.length];
}

/** 'bien', 'casi' (un error de tecleo en una palabra larga) o 'mal'. Si lo escrito es otra palabra tuya, no es un error de tecleo. */
export function corregir(escrito, correcta, otras = []) {
  const a = normal(escrito), b = normal(correcta);
  if (a === b) return 'bien';
  if (b.length >= 6 && distancia(a, b) === 1 && a.replace(/s$/, '') !== b.replace(/s$/, '') && !otras.some((o) => normal(o) === a)) return 'casi';
  return 'mal';
}

const raiz = (t) => normal(t).replace(/^to /, '');
/** Dos palabras que no pueden salir juntas como opciones: misma familia, una dentro de otra o traducción en común. */
export function confusas(a, b) {
  if (a.ficha.base && a.ficha.base === b.ficha.base) return true;
  const [x, y] = [raiz(a.texto), raiz(b.texto)];
  if (x === y || ` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `)) return true;
  if (x.slice(0, 5) === y.slice(0, 5) && Math.min(x.length, y.length) >= 5) return true;
  const es = new Set(a.ficha.es.map(sinTildes));
  return b.ficha.es.some((t) => es.has(sinTildes(t)) || [...es].some((o) => o.slice(0, 6) === sinTildes(t).slice(0, 6) && o.length > 5));
}

/** Opciones: la correcta y tres más, del mismo tipo y, si se puede, del mismo tema. */
export function opciones(p, todas, azar, n = 3) {
  const orden = mezclar(todas, azar).filter((q) => q.texto !== p.texto)
    .map((q) => [(q.ficha.tipo === p.ficha.tipo ? 2 : 0) + (q.ficha.tema === p.ficha.tema ? 1 : 0), q]).sort((a, b) => b[0] - a[0]);
  const salida = [];
  for (const [, q] of orden) {
    if (salida.length === n) break;
    if (!confusas(p, q) && !salida.some((r) => confusas(q, r))) salida.push(q);
  }
  return mezclar([p, ...salida], azar);
}

const escapar = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Parte el ejemplo alrededor de la palabra. null si no aparece. */
export function hueco(frase, palabra) {
  const m = new RegExp(`(^|[^\\p{L}\\p{N}'-])(${escapar(palabra)})(?![\\p{L}\\p{N}-])`, 'iu').exec(frase);
  if (!m) return null;
  const i = m.index + m[1].length;
  return { antes: frase.slice(0, i), palabra: m[2], despues: frase.slice(i + m[2].length) };
}
export const fichasDe = (frase) => frase.replace(/[.!?,;:]+(?=\s|$)/g, '').split(/\s+/).filter(Boolean);

const ejemplo = (p, azar) => p.ficha.ejemplos[Math.floor(azar() * p.ficha.ejemplos.length)];
const PRODUCE = new Set(['inversa', 'completar', 'escribir', 'dictado', 'ordenar', 'definicion']);
export const produce = (e) => PRODUCE.has(e.tipo);

/** Crea un ejercicio. Todos llevan `palabra` (texto), salvo las parejas. */
export function ejercicio(tipo, p, todas, azar) {
  const base = { tipo, palabra: p.texto, ficha: p.ficha };
  const elegir = (texto) => { const ops = opciones(p, todas, azar); return { ...base, opciones: ops.map(texto), correcta: ops.indexOf(p) }; };
  const ej = ejemplo(p, azar);
  if (tipo === 'definicion' && !p.ficha.def) tipo = base.tipo = 'inversa';
  if (tipo === 'presentar') return { ...base, ejemplo: ej };
  if (tipo === 'significado') return elegir((q) => q.ficha.es[0]);
  if (tipo === 'inversa' || tipo === 'escuchar' || tipo === 'definicion') return elegir((q) => q.texto);
  if (tipo === 'completar') return { ...elegir((q) => q.texto), ejemplo: ej, hueco: hueco(ej.en, p.texto) };
  if (tipo === 'escribir') return { ...base, ejemplo: ej, hueco: hueco(ej.en, p.texto) };
  if (tipo === 'dictado') return base;
  if (tipo === 'ordenar') {
    const buenas = fichasDe(ej.en), usadas = new Set(buenas.map((x) => x.toLowerCase()));
    const extra = mezclar(todas.filter((q) => q.texto !== p.texto && !confusas(p, q) && !q.texto.includes(' ') && !usadas.has(q.texto.toLowerCase())), azar).slice(0, 2).map((q) => q.texto);
    return { ...base, ejemplo: ej, buenas, piezas: mezclar([...buenas, ...extra], azar) };
  }
  throw new Error(tipo);
}
function parejas(ps, azar) {
  const usar = [];
  for (const p of ps) if (usar.length < 5 && !usar.some((q) => confusas(p, q))) usar.push(p);
  if (usar.length < 3) return [];
  const pares = usar.map((p) => ({ en: p.texto, es: p.ficha.es[0] }));
  return [{ tipo: 'parejas', pares, izquierda: mezclar(pares.map((x) => x.en), azar), derecha: mezclar(pares.map((x) => x.es), azar) }];
}
const cortas = (p) => p.ficha.ejemplos.some((e) => fichasDe(e.en).length <= 11);
const larga = (p) => p.texto.split(' ').length > 3;

/** Lección: la ronda 1 presenta y reconoce, la 2 obliga a recordar y la 3 a escribir. `oir` = hay voz en el dispositivo. */
export function leccion(ps, ronda, todas, azar, oir = true) {
  const e = (tipo, p) => ejercicio(tipo, p, todas, azar);
  const orden = (lista) => mezclar(lista.filter(cortas), azar).slice(0, 2).map((p) => e('ordenar', p));
  if (ronda === 1) {
    const salida = [];
    ps.forEach((p, i) => {
      salida.push(e('presentar', p));
      if (i % 2 || i === ps.length - 1) for (const q of mezclar(ps.slice(i - (i % 2), i + 1), azar)) salida.push(e(oir && azar() < 0.4 ? 'escuchar' : 'significado', q));
    });
    return [...salida, ...parejas(ps, azar), ...mezclar(ps, azar).map((p, i) => e(i % 2 ? 'inversa' : 'completar', p)), ...orden(ps)];
  }
  if (ronda === 2) return [...mezclar(ps, azar).map((p, i) => e(oir && i % 2 ? 'escuchar' : 'definicion', p)), ...parejas(ps, azar), ...mezclar(ps, azar).map((p) => e('completar', p)), ...orden(ps), ...mezclar(ps, azar).slice(0, 2).map((p) => e(larga(p) ? 'inversa' : 'escribir', p))];
  return [...mezclar(ps, azar).map((p, i) => e(oir && i % 2 ? 'dictado' : larga(p) ? 'inversa' : 'escribir', p)), ...orden(ps), ...mezclar(ps, azar).map((p, i) => e(oir && !(i % 2) ? 'dictado' : 'definicion', p))];
}

/** Repaso: un ejercicio por palabra, más exigente cuanto mejor la sabes. */
export function repaso(ps, todas, azar, oir = true) {
  return mezclar(ps, azar).map((p) => {
    const tipos = p.nivel < 2 ? ['completar', 'inversa'] : p.nivel < 4 ? ['escribir', 'definicion', ...(cortas(p) ? ['ordenar'] : [])] : ['escribir', ...(oir ? ['dictado'] : [])];
    const tipo = tipos[Math.floor(azar() * tipos.length)];
    return ejercicio(tipo === 'escribir' && larga(p) ? 'inversa' : tipo, p, todas, azar);
  });
}
/** Prueba de etapa: hasta 15 palabras, siempre produciendo inglés. */
export const prueba = (ps, todas, azar, oir = true) => mezclar(ps, azar).slice(0, 15).map((p, i) => {
  const tipo = ['completar', 'escribir', 'definicion', 'inversa', oir ? 'dictado' : 'inversa'][i % 5];
  return ejercicio(tipo === 'escribir' && larga(p) ? 'inversa' : tipo, p, todas, azar);
});

const ESPERA_FRASE = [1, 3, 7, 14, 30];
/** Preply a veces da dos versiones, «A / B»: se practica la primera. */
const version = (e) => e.better.split(/\s+\/\s+/)[0];
export const claveFrase = (e) => normal(version(e));
/** Cuándo toca cada frase tuya, según las prácticas guardadas: { clave: fecha }. Acertarla la aleja; fallarla la trae mañana. */
export function agendaFrases(sesiones) {
  const m = new Map();
  for (const s of [...sesiones].sort((a, b) => a.fecha.localeCompare(b.fecha))) for (const { k, bien } of s.tipo === 'frases' ? s.frases ?? [] : []) {
    const f = m.get(k) ?? { nivel: 0, dia: '' };
    if (bien && f.dia === s.fecha) continue;           // repetirla el mismo día no la aleja más
    f.nivel = bien ? Math.min(f.nivel + 1, ESPERA_FRASE.length) : 0;
    m.set(k, { nivel: f.nivel, dia: s.fecha, toca: sumarDias(s.fecha, bien ? ESPERA_FRASE[f.nivel - 1] : 1) });
  }
  return new Map([...m].map(([k, f]) => [k, f.toca]));
}
/** Las que tocan hoy: primero las nunca practicadas y las vencidas. Si ninguna toca, todas sirven. */
export function frasesDeHoy(errores, sesiones, hoy) {
  const agenda = agendaFrases(sesiones), v = new Set(), utiles = errores.filter((e) => sirve(e, v)), tocan = utiles.filter((e) => (agenda.get(claveFrase(e)) ?? '') <= hoy);
  return tocan.length ? tocan : utiles;
}
const sirve = (e, vistos) => { const k = claveFrase(e), largo = fichasDe(version(e)).length; return largo >= 3 && largo <= 18 && k !== normal(e.said) && !vistos.has(k) && !!vistos.add(k); };
/** Cuántas frases distintas tocan hoy. */
export function pendientesFrases(errores, sesiones, hoy) { const agenda = agendaFrases(sesiones), v = new Set(); return errores.filter((e) => sirve(e, v) && (agenda.get(claveFrase(e)) ?? '') <= hoy).length; }

/** Tus errores reales de clase y de charlas: arma la frase corregida. */
export function frases(errores, azar, n = 8) {
  const vistos = new Set();
  return mezclar(errores, azar).filter((e) => sirve(e, vistos)).slice(0, n).map((e) => {
    const buenas = fichasDe(version(e)), tengo = new Set(buenas.map((x) => x.toLowerCase()));
    const extra = [...new Set(fichasDe(e.said).map((x) => x.replace(/^\.+/, '')).filter((x) => x && !tengo.has(x.toLowerCase())))].slice(0, 3);
    return { tipo: 'ordenar', dicho: e.said, clave: claveFrase(e), nota: e.nota ?? '', buenas, piezas: mezclar([...buenas, ...extra], azar) };
  });
}

// «This year we cannot…» vale igual que «We cannot… this year».
const TIEMPO = /^(.+) ((?:every|last|next|this) (?:day|week|weekend|month|year|morning|afternoon|evening|night|summer|winter|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?|(?:last|next) \w+day (?:night|morning)|(?:yesterday|tomorrow) (?:morning|afternoon|evening|night)|today|yesterday|tomorrow|tonight|right now|in the (?:morning|afternoon|evening)|at night)$/;
// «I think that…» vale igual que «I think…». Solo al agregarlo: quitarlo puede dejar la frase sin sujeto.
const QUE = /\b(think|thought|know|knew|believe|say|said|hope|guess|feel|sure|mean) that\b/g;
const ques = (t) => (t.match(/\bthat\b/g) ?? []).length;
const conQue = (suya, buena, dicho) => ques(suya) > ques(buena) && suya !== normal(dicho ?? '') && suya.replace(QUE, '$1') === buena.replace(QUE, '$1');
export function acierta(e, r, otras = []) {
  if (e.tipo === 'escribir' || e.tipo === 'dictado') return corregir(r, e.palabra, otras);
  if (e.tipo === 'ordenar') { const suya = normal(r.join(' ')), buena = normal(e.buenas.join(' ')); return suya === buena || suya === buena.replace(TIEMPO, '$2 $1') || suya.replace(TIEMPO, '$2 $1') === buena || conQue(suya, buena, e.dicho) ? 'bien' : 'mal'; }
  return r === e.correcta ? 'bien' : 'mal';
}

/** Lleva la cuenta de una práctica: lo fallado vuelve al final hasta acertarlo; en la prueba, `vidas` es cuántos fallos caben. */
export class Practica {
  constructor(ejercicios, { vidas = null } = {}) {
    this.cola = [...ejercicios];
    this.total = ejercicios.length;
    this.hechos = 0;
    this.vidas = vidas;
    this.seguidas = this.mejor = this.bien = this.calificados = 0;
    this.frases = [];                // tus frases corregidas: { k, bien }
    this.palabras = new Map();       // texto -> { fallo, produjo }
  }
  get actual() { return this.cola[0]; }
  get terminada() { return !this.cola.length || (this.vidas !== null && this.vidas < 0); }
  get superada() { return !this.cola.length && !(this.vidas < 0) && this.bien >= this.calificados * 0.8; }
  responder(ok) {
    const e = this.cola.shift();
    if (e.tipo === 'presentar') { this.hechos++; return; }
    if (!e.otraVez) {
      if (e.clave) this.frases.push({ k: e.clave, bien: !!ok });
      this.calificados++;
      this.bien += ok;
      if (e.palabra) {                 // otro orden también puede ser inglés correcto: «ordenar» suma, pero no castiga la palabra
        const p = this.palabras.get(e.palabra) ?? { fallo: false, produjo: false };
        this.palabras.set(e.palabra, { fallo: p.fallo || (!ok && e.tipo !== 'ordenar'), produjo: p.produjo || (produce(e) && (ok || e.tipo !== 'ordenar')) });
      }
    }
    this.seguidas = ok ? this.seguidas + 1 : 0;
    this.mejor = Math.max(this.mejor, this.seguidas);
    if (ok || this.vidas !== null || e.tipo === 'parejas') this.hechos++;
    else this.cola.push({ ...e, otraVez: true });
    if (!ok && this.vidas !== null) this.vidas--;
  }
  /** Palabras evaluadas: se acierta solo si nunca falló y produjo inglés al menos una vez. */
  resultados() {
    return [...this.palabras].filter(([, r]) => r.fallo || r.produjo).map(([texto, r]) => ({ texto, clave: claveDe(texto), bien: !r.fallo }));
  }
}
