// Tus clases de Preply: gramática, vocabulario y pronunciación de cada una, y qué practicar de ellas. Todo es local.
import { actualizar, charlas, leer, pedir } from './almacen.js';
import { cargarContenido } from './cerebros.js';
import { hueco } from './practica.js';
import { claveDe, hoyLocal, sumarDias } from './vocabulario.js';

const MESES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** «Dec 28» → 2026-12-28. Preply no da el año: es el último en que esa fecha ya pasó. */
export function diaDe(fecha, hoy = hoyLocal()) {
  const [, m, d] = String(fecha).match(/^([A-Z][a-z]{2}) (\d{1,2})/) ?? [], mes = MESES.indexOf(m?.toLowerCase());
  if (mes < 0) return '';
  const con = (a) => `${a}-${String(mes + 1).padStart(2, '0')}-${d.padStart(2, '0')}`, a = +hoy.slice(0, 4);
  return con(a) <= sumarDias(hoy, 1) ? con(a) : con(a - 1);
}
const cuando = (i) => `${i.dia || diaDe(i.fecha)} ${i.hora ?? ''}`;
/** De la más reciente a la más antigua. Los campos nuevos pueden faltar en clases guardadas antes. */
export async function clases() {
  return ((await leer('clases')).informes ?? []).map((i) => ({ sonidos: [], sinonimos: [], ...i, dia: i.dia || diaDe(i.fecha) })).sort((a, b) => cuando(b).localeCompare(cuando(a)));
}
/** Traer otra vez una clase la reemplaza, pero no pierde lo que la copia nueva no trae. */
export const guardarClases = (nuevas) => actualizar('clases', (doc) => {
  const mapa = new Map((doc.informes ?? []).map((x) => [x.id, x]));
  for (let n of nuevas) {
    // Pegada a mano no trae el número de Preply: si es una que ya tenías, conserva el suyo.
    const igual = !mapa.has(n.id) && n.hora && [...mapa.values()].find((x) => claveDe(x.titulo) === claveDe(n.titulo) && x.dia === n.dia && x.hora === n.hora);
    if (igual) { if (/^\d+$/.test(n.id)) mapa.delete(igual.id); else n = { ...n, id: igual.id }; }
    const ya = mapa.get(n.id) ?? {};
    mapa.set(n.id, { ...n, cuando: Date.now(), ...Object.fromEntries(['errores', 'palabras', 'sonidos', 'sinonimos'].filter((k) => !n[k]?.length && ya[k]?.length).map((k) => [k, ya[k]])) });
  }
  doc.informes = [...mapa.values()];
});

/** Palabras que te costó pronunciar, sin repetir: {palabra, trozos, clases, veces, ultima}. Primero las menos practicadas y, entre ellas, las que salieron en más clases. */
export async function sonidos(lista) {
  const mapa = new Map();
  for (const c of lista) for (const s of c.sonidos) {
    const k = claveDe(s.palabra), ya = mapa.get(k);
    if (ya) { ya.trozos.push(s.frase); ya.clases++; } else mapa.set(k, { palabra: s.palabra, trozos: [s.frase], clases: 1, veces: 0, ultima: '' });
  }
  for (const c of await charlas(90)) for (const e of c.eventos) {
    const s = e.t === 'repite' && e.foco && mapa.get(claveDe(e.foco));
    if (s && e.focoBien !== false) { s.veces++; s.ultima = c.id > s.ultima ? c.id : s.ultima; }
  }
  return [...mapa.values()].sort((a, b) => a.veces - b.veces || b.clases - a.clases || (a.veces ? a.ultima.localeCompare(b.ultima) : 0));
}
let banco;
/** Una frase completa con esa palabra: Preply solo da tres palabras sueltas. {en, es, foco} */
export async function fraseCon({ palabra, trozos }, azar = Math.random) {
  const [f, lista] = await Promise.all([leer('fichas'), clases()]);
  banco ??= Promise.all([cargarContenido('lecciones'), cargarContenido('historias'), fetch('js/paquete.json').then((r) => r.json())]).then(([l, hs, p]) => ({
    con: [...l.flatMap((x) => x.examples), ...p.flatMap((x) => x.ficha.ejemplos)], sin: hs.flatMap((x) => x.text.replace(/\s+/g, ' ').match(/[^.!?"“”]+[.!?]/g) ?? []).map((x) => ({ en: x.trim() })) })).catch((e) => { banco = null; throw e; });
  const b = await banco, largo = (x) => x.en.split(' ').length;
  const sirve = (xs) => xs.filter((x) => x.en && largo(x) >= 3 && largo(x) <= 13 && hueco(x.en, palabra));
  for (const grupo of [[...Object.values(f.fichas ?? {}).flatMap((x) => x.ejemplos ?? []), ...b.con], lista.flatMap((c) => c.errores.map((e) => ({ en: e.better }))), b.sin]) {
    const buenas = sirve(grupo);
    if (buenas.length) { const { en, es } = buenas[Math.floor(azar() * buenas.length)]; return { en, es, foco: palabra }; }
  }
  return { en: palabra, es: `In your class: “${trozos[0]}”`, foco: palabra };
}

/** Traducción y ejemplos con Gemini, de a treinta. Guarda cada tanda y devuelve cuántas no salieron. */
export async function prepararFichas(textos, alGuardar = () => {}) {
  let sin = 0;
  for (let i = 0; i < textos.length; i += 30) {
    const r = await pedir('/api/estudio/fichas', { palabras: textos.slice(i, i + 30) });
    const todas = await actualizar('fichas', (doc) => (doc.fichas = { ...doc.fichas, ...Object.fromEntries(Object.entries(r.fichas).map(([t, f]) => [claveDe(t), f])) }));
    alGuardar(todas);
    sin += r.faltan.length;
  }
  return sin;
}
